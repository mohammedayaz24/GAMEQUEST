const {
  analyzePointOnRoute,
  calculateHaversineMeters,
} = require('./distanceService');
const { calculateRouteProgress } = require('./routeProgressService');

const OFF_ROUTE_THRESHOLD_METERS = 65;
const RECALC_MAX_AGE_MS = 45000;
const RECALC_MIN_MOVE_METERS = 90;
const GRID_CACHE_TTL_MS = 120000;

// Per-player cached route state: playerId -> { geometry, totalRouteMeters, totalDurationSeconds, initialRouteDistanceMeters, originLat, originLng, updatedAt }
const playerRouteCache = new Map();
// Spatial grid cache (~55m cells) avoids redundant OSRM calls when 25 friends start near the same spot
const gridRouteCache = new Map();

function getGridKey(lat, lng, destLat, destLng) {
  return `${lat.toFixed(3)}:${lng.toFixed(3)}->${destLat.toFixed(4)}:${destLng.toFixed(4)}`;
}

/**
 * Queries OSRM for an actual road-based driving/travel route to Periyar Park.
 * Uses grid cache first, falling back cleanly if OSRM is temporarily unreachable.
 */
async function fetchRoadRoute(startLat, startLng, destLat, destLng) {
  const gridKey = getGridKey(startLat, startLng, destLat, destLng);
  const gridHit = gridRouteCache.get(gridKey);
  if (gridHit && Date.now() - gridHit.cachedAt < GRID_CACHE_TTL_MS) {
    // Prepend exact player start point so the line originates smoothly at their marker
    return {
      ...gridHit.route,
      geometry: {
        type: 'LineString',
        coordinates: [[startLng, startLat], ...gridHit.route.geometry.coordinates.slice(1)],
      },
    };
  }

  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${destLng},${destLat}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(osrmUrl, { signal: controller.signal });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      const route = data?.routes?.[0];
      if (route?.geometry?.coordinates?.length >= 2) {
        const result = {
          source: 'osrm',
          distanceMeters: Math.round(route.distance),
          durationSeconds: Math.round(route.duration),
          geometry: route.geometry,
        };
        gridRouteCache.set(gridKey, { route: result, cachedAt: Date.now() });
        return result;
      }
    }
  } catch {
    // Fall through to resilient Vellore road-corridor estimation below
  }

  const directDist = calculateHaversineMeters(startLat, startLng, destLat, destLng);
  const midLat = (startLat + destLat) / 2;
  const midLng = (startLng + destLng) / 2;
  return {
    source: 'corridor-fallback',
    distanceMeters: Math.max(100, Math.round(directDist * 1.25)),
    durationSeconds: Math.max(30, Math.round((directDist * 1.25) / 5.5)),
    geometry: {
      type: 'LineString',
      coordinates: [
        [startLng, startLat],
        [midLng, midLat],
        [destLng, destLat],
      ],
    },
  };
}

/**
 * Computes or updates a player's individual live route & progress to Periyar Park.
 * Recalculates via OSRM only when no route exists, player goes off-route (>65m),
 * or cache expires after significant movement.
 */
async function updatePlayerNavigation({
  playerId,
  latitude,
  longitude,
  destLat,
  destLng,
  reachedDestination = false,
}) {
  const existing = playerRouteCache.get(playerId);
  let recalculated = false;
  let routeRecord = existing;

  if (!existing) {
    const fetched = await fetchRoadRoute(latitude, longitude, destLat, destLng);
    routeRecord = {
      geometry: fetched.geometry,
      source: fetched.source,
      totalRouteMeters: fetched.distanceMeters,
      totalDurationSeconds: fetched.durationSeconds,
      initialRouteDistanceMeters: fetched.distanceMeters,
      originLat: latitude,
      originLng: longitude,
      updatedAt: Date.now(),
    };
    playerRouteCache.set(playerId, routeRecord);
    recalculated = true;
  } else {
    const analysis = analyzePointOnRoute(
      latitude,
      longitude,
      existing.geometry?.coordinates || []
    );
    const movedSinceOrigin = calculateHaversineMeters(
      existing.originLat,
      existing.originLng,
      latitude,
      longitude
    );
    const cacheAge = Date.now() - existing.updatedAt;

    const wentOffRoute = analysis.distanceToRouteMeters > OFF_ROUTE_THRESHOLD_METERS;
    const staleAndMoved = cacheAge > RECALC_MAX_AGE_MS && movedSinceOrigin > RECALC_MIN_MOVE_METERS;

    if (!reachedDestination && (wentOffRoute || staleAndMoved)) {
      const fetched = await fetchRoadRoute(latitude, longitude, destLat, destLng);
      // Preserve initial baseline distance if player started further away so progress doesn't jump to 0%
      const baseline = Math.max(
        existing.initialRouteDistanceMeters || fetched.distanceMeters,
        fetched.distanceMeters
      );

      routeRecord = {
        geometry: fetched.geometry,
        source: fetched.source,
        totalRouteMeters: fetched.distanceMeters,
        totalDurationSeconds: fetched.durationSeconds,
        initialRouteDistanceMeters: baseline,
        originLat: latitude,
        originLng: longitude,
        updatedAt: Date.now(),
      };
      playerRouteCache.set(playerId, routeRecord);
      recalculated = true;
    }
  }

  const routeAnalysis = analyzePointOnRoute(
    latitude,
    longitude,
    routeRecord.geometry?.coordinates || []
  );

  // Use exact polyline remaining distance from projected position to Periyar Park
  const remainingAlongRoad =
    routeAnalysis.remainingRouteMeters > 0
      ? routeAnalysis.remainingRouteMeters
      : routeRecord.totalRouteMeters;

  const progress = calculateRouteProgress({
    initialRouteDistanceMeters: routeRecord.initialRouteDistanceMeters,
    remainingRouteDistanceMeters: reachedDestination ? 0 : remainingAlongRoad,
    totalDurationSeconds: routeRecord.totalDurationSeconds,
    reachedDestination,
  });

  // Slice visible active route from closest segment onward for cleaner road display
  const coords = routeRecord.geometry?.coordinates || [];
  const sliceIdx = Math.max(0, Math.min(coords.length - 2, routeAnalysis.closestSegmentIndex));
  const activeCoordinates = reachedDestination
    ? coords
    : [[longitude, latitude], ...coords.slice(sliceIdx + 1)];

  return {
    playerId,
    recalculated,
    source: routeRecord.source,
    geometry: {
      type: 'LineString',
      coordinates: activeCoordinates.length >= 2 ? activeCoordinates : coords,
    },
    initialRouteDistanceMeters: routeRecord.initialRouteDistanceMeters,
    ...progress,
    updatedAt: new Date().toISOString(),
  };
}

function getCachedPlayerRoute(playerId) {
  return playerRouteCache.get(playerId) || null;
}

function clearPlayerRoute(playerId) {
  playerRouteCache.delete(playerId);
}

function clearAllPlayerRoutes() {
  playerRouteCache.clear();
}

module.exports = {
  OFF_ROUTE_THRESHOLD_METERS,
  fetchRoadRoute,
  updatePlayerNavigation,
  getCachedPlayerRoute,
  clearPlayerRoute,
  clearAllPlayerRoutes,
};
