const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle Haversine distance in meters between two WGS84 points.
 */
function calculateHaversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Projects lat/lng onto a local tangent plane centered at refLat for fast segment geometry math.
 */
function toLocalXY(lat, lng, refLat) {
  const latRad = toRadians(refLat);
  const x = toRadians(lng) * EARTH_RADIUS_METERS * Math.cos(latRad);
  const y = toRadians(lat) * EARTH_RADIUS_METERS;
  return { x, y };
}

/**
 * Computes shortest distance (meters) from a point to a GeoJSON LineString polyline,
 * plus the cumulative road distance remaining from the closest point on the route to the end.
 */
function analyzePointOnRoute(lat, lng, coordinates = []) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return {
      distanceToRouteMeters: Infinity,
      remainingRouteMeters: 0,
      totalRouteMeters: 0,
      closestSegmentIndex: 0,
    };
  }

  // Precompute segment lengths
  const segLengths = [];
  let totalRouteMeters = 0;
  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const [lng1, lat1] = coordinates[i];
    const [lng2, lat2] = coordinates[i + 1];
    const len = calculateHaversineMeters(lat1, lng1, lat2, lng2);
    segLengths.push(len);
    totalRouteMeters += len;
  }

  const p = toLocalXY(lat, lng, lat);
  let bestDist = Infinity;
  let bestSegIdx = 0;
  let bestT = 0;

  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const [lng1, lat1] = coordinates[i];
    const [lng2, lat2] = coordinates[i + 1];
    const a = toLocalXY(lat1, lng1, lat);
    const b = toLocalXY(lat2, lng2, lat);

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    }

    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    const dist = Math.hypot(p.x - projX, p.y - projY);

    if (dist < bestDist) {
      bestDist = dist;
      bestSegIdx = i;
      bestT = t;
    }
  }

  let remainingRouteMeters = segLengths[bestSegIdx] * (1 - bestT);
  for (let j = bestSegIdx + 1; j < segLengths.length; j += 1) {
    remainingRouteMeters += segLengths[j];
  }

  return {
    distanceToRouteMeters: Math.round(bestDist),
    remainingRouteMeters: Math.round(remainingRouteMeters),
    totalRouteMeters: Math.round(totalRouteMeters),
    closestSegmentIndex: bestSegIdx,
  };
}

function computeCentroid(points = []) {
  if (!points.length) return null;
  const sum = points.reduce(
    (acc, pt) => {
      acc.lat += pt.latitude;
      acc.lng += pt.longitude;
      return acc;
    },
    { lat: 0, lng: 0 }
  );
  return {
    latitude: Number((sum.lat / points.length).toFixed(6)),
    longitude: Number((sum.lng / points.length).toFixed(6)),
  };
}

function computeBearingDegrees(lat1, lng1, lat2, lng2) {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dLambda = toRadians(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return Math.round(((theta * 180) / Math.PI + 360) % 360);
}

module.exports = {
  calculateHaversineMeters,
  analyzePointOnRoute,
  computeCentroid,
  computeBearingDegrees,
};
