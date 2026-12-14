const LiveLocation = require('../models/LiveLocation');
const Player = require('../models/Player');
const { getOrCreateEvent } = require('../services/eventService');
const {
  validateCoordinates,
  evaluateGeofenceArrival,
} = require('../services/geofenceService');
const { calculateHaversineMeters } = require('../services/distanceService');
const {
  updatePlayerNavigation,
  getCachedPlayerRoute,
  clearPlayerRoute,
} = require('../services/routingService');
const { calculateRouteProgress } = require('../services/routeProgressService');
const {
  evaluateConvoys,
  getActiveConvoys,
  getConvoyById,
} = require('../services/convoyService');
const {
  recordPlayerArrival,
  getLeaderboardSnapshot,
} = require('../services/leaderboardService');
const { unlockAchievement } = require('../services/achievementService');
const { PARTICIPANTS_ROOM } = require('../utils/constants');

async function buildPlayerStates(event) {
  const [locations, players] = await Promise.all([
    LiveLocation.find({}).lean(),
    Player.find({}).lean(),
  ]);

  const playerMap = new Map(players.map((p) => [p.playerId, p]));

  return locations
    .map((loc) => {
      const p = playerMap.get(loc.playerId);
      if (!p || !p.locationSharingEnabled) return null;
      const straightDist = calculateHaversineMeters(
        loc.latitude,
        loc.longitude,
        event.destination.lat,
        event.destination.lng
      );
      return {
        playerId: loc.playerId,
        name: p.name,
        characterId: p.characterId,
        playerStatus: p.playerStatus,
        locationSharingEnabled: p.locationSharingEnabled,
        convoyOptOut: Boolean(p.convoyOptOut),
        convoyConfirmedId: p.convoyConfirmedId || null,
        arrivalRank: p.arrivalRank || null,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracy: loc.accuracy,
        lastUpdated: loc.lastUpdated,
        remainingDistanceMeters:
          loc.remainingRouteMeters > 0 ? loc.remainingRouteMeters : straightDist,
        progressPercent: loc.progressPercent || 0,
        routeColor: loc.routeColor || '#EF4444',
        estimatedTravelSeconds: loc.estimatedTravelSeconds || 0,
      };
    })
    .filter(Boolean);
}

async function runConvoyReevaluation({ event, io, nowMs, stabilityWindowMs }) {
  const activeEvent = event || (await getOrCreateEvent());
  const playerStates = await buildPlayerStates(activeEvent);
  return evaluateConvoys({
    playerStates,
    destName: activeEvent.destination.name,
    destCoords: activeEvent.destination,
    io,
    nowMs,
    stabilityWindowMs,
  });
}

/**
 * Shared processor for REST and Socket.IO location updates.
 * Validates coordinates, updates individual road navigation & progress,
 * verifies arrival geofence, updates proximity convoys, and emits Socket.IO events.
 */
async function processLocationUpdate({
  playerId,
  latitude,
  longitude,
  accuracy,
  io,
  nowMs,
  stabilityWindowMs,
}) {
  const coordCheck = validateCoordinates(latitude, longitude, accuracy);
  if (!coordCheck.valid) {
    return { ok: false, status: 400, message: coordCheck.message };
  }

  const event = await getOrCreateEvent();
  if (!event.trackingEnabled || event.eventStatus === 'Completed' || event.eventStatus === 'Paused') {
    return {
      ok: false,
      status: 403,
      message:
        event.eventStatus === 'Paused'
          ? 'Location tracking is paused by the admin.'
          : 'Event tracking is currently closed.',
    };
  }

  const player = await Player.findOne({ playerId });
  if (!player) {
    return { ok: false, status: 404, message: 'Player not found.' };
  }

  let statusChanged = false;
  if (!player.locationSharingEnabled) {
    player.locationSharingEnabled = true;
    statusChanged = true;
  }
  if (
    player.playerStatus === 'Registered' ||
    player.playerStatus === 'Ready' ||
    player.playerStatus === 'Disconnected'
  ) {
    player.playerStatus = 'Travelling';
    statusChanged = true;
  }

  if (statusChanged) {
    await player.save();
    await unlockAchievement(playerId, 'Explorer', io);
  }

  const geofenceEval = evaluateGeofenceArrival({
    latitude: coordCheck.latitude,
    longitude: coordCheck.longitude,
    accuracy: coordCheck.accuracy,
    destinationLat: event.destination.lat,
    destinationLng: event.destination.lng,
    geofenceRadiusMeters: event.geofenceRadiusMeters,
  });

  let arrivalResult = null;
  if (geofenceEval.arrived && player.playerStatus !== 'Reached Destination') {
    arrivalResult = await recordPlayerArrival(playerId, io);
    if (arrivalResult.recorded) {
      statusChanged = true;
    }
  }

  const latestPlayer = arrivalResult?.recorded ? arrivalResult.player : player;
  const hasReached = latestPlayer.playerStatus === 'Reached Destination';

  // Individual OSRM road route & dynamic route colour progress
  const navigation = await updatePlayerNavigation({
    playerId,
    latitude: coordCheck.latitude,
    longitude: coordCheck.longitude,
    destLat: event.destination.lat,
    destLng: event.destination.lng,
    reachedDestination: hasReached,
  });

  const timestampDate = nowMs ? new Date(nowMs) : new Date();
  const liveLocation = await LiveLocation.findOneAndUpdate(
    { playerId },
    {
      playerId,
      latitude: coordCheck.latitude,
      longitude: coordCheck.longitude,
      accuracy: coordCheck.accuracy,
      remainingRouteMeters: navigation.remainingDistanceMeters,
      progressPercent: navigation.progressPercent,
      routeColor: navigation.routeColor,
      estimatedTravelSeconds: navigation.estimatedTravelSeconds,
      lastUpdated: timestampDate,
    },
    { upsert: true, new: true }
  );

  const payload = {
    playerId,
    name: latestPlayer.name,
    characterId: latestPlayer.characterId,
    playerStatus: latestPlayer.playerStatus,
    locationSharingEnabled: latestPlayer.locationSharingEnabled,
    convoyOptOut: Boolean(latestPlayer.convoyOptOut),
    convoyConfirmedId: latestPlayer.convoyConfirmedId || null,
    arrivalRank: latestPlayer.arrivalRank || null,
    latitude: liveLocation.latitude,
    longitude: liveLocation.longitude,
    accuracy: liveLocation.accuracy,
    lastUpdated: liveLocation.lastUpdated,
    remainingDistanceMeters: navigation.remainingDistanceMeters,
    travelledDistanceMeters: navigation.travelledDistanceMeters,
    progressPercent: navigation.progressPercent,
    routeColor: navigation.routeColor,
    estimatedTravelSeconds: navigation.estimatedTravelSeconds,
  };

  if (io) {
    io.to(PARTICIPANTS_ROOM).emit('location:updated', payload);
    io.to(PARTICIPANTS_ROOM).emit('player:locationUpdated', payload);

    io.to(PARTICIPANTS_ROOM).emit('route:updated', navigation);
    if (navigation.recalculated) {
      io.to(PARTICIPANTS_ROOM).emit('route:recalculated', navigation);
    }
    io.to(PARTICIPANTS_ROOM).emit('route:progress', {
      playerId,
      progressPercent: navigation.progressPercent,
      routeColor: navigation.routeColor,
      progressTierLabel: navigation.progressTierLabel,
      remainingDistanceMeters: navigation.remainingDistanceMeters,
      travelledDistanceMeters: navigation.travelledDistanceMeters,
      estimatedTravelSeconds: navigation.estimatedTravelSeconds,
    });

    if (statusChanged) {
      const refreshed = await Player.findOne({ playerId });
      io.to(PARTICIPANTS_ROOM).emit('player:updated', refreshed.toPublicJSON());
    }
    if (arrivalResult?.recorded) {
      io.to(PARTICIPANTS_ROOM).emit('player:reached', {
        player: arrivalResult.player,
        arrivalRank: arrivalResult.arrivalRank,
        arrivalTime: arrivalResult.arrivalTime,
        distanceMeters: navigation.remainingDistanceMeters,
      });
      const snapshot = await getLeaderboardSnapshot();
      io.to(PARTICIPANTS_ROOM).emit('leaderboard:updated', snapshot);
    }
  }

  // Re-evaluate automatic proximity convoys
  const convoys = await runConvoyReevaluation({
    event,
    io,
    nowMs: nowMs || Date.now(),
    stabilityWindowMs,
  });

  return {
    ok: true,
    status: 200,
    location: payload,
    route: navigation,
    convoys,
    arrived: Boolean(arrivalResult?.recorded),
    arrivalRank: arrivalResult?.arrivalRank || latestPlayer.arrivalRank || null,
    accuracyRejected: geofenceEval.insideGeofence && !geofenceEval.accuracyOk,
  };
}

async function processLocationStop({ playerId, io }) {
  const player = await Player.findOne({ playerId });
  if (!player) {
    return { ok: false, status: 404, message: 'Player not found.' };
  }

  player.locationSharingEnabled = false;
  player.convoyConfirmedId = null;
  if (player.playerStatus === 'Travelling') {
    player.playerStatus = 'Ready';
  }
  await player.save();
  clearPlayerRoute(playerId);

  const publicPlayer = player.toPublicJSON();
  if (io) {
    io.to(PARTICIPANTS_ROOM).emit('location:stopped', { playerId });
    io.to(PARTICIPANTS_ROOM).emit('player:updated', publicPlayer);
  }

  await runConvoyReevaluation({ io });

  return { ok: true, status: 200, player: publicPlayer };
}

async function getLiveLocations(req, res) {
  try {
    const event = await getOrCreateEvent();
    const locations = await buildPlayerStates(event);
    return res.json({ locations });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load live locations.' });
  }
}

async function getActiveRoutes(req, res) {
  try {
    const event = await getOrCreateEvent();
    const playerStates = await buildPlayerStates(event);
    const routes = [];

    for (const p of playerStates) {
      const cached = getCachedPlayerRoute(p.playerId);
      if (cached) {
        const progress = calculateRouteProgress({
          initialRouteDistanceMeters: cached.initialRouteDistanceMeters,
          remainingRouteDistanceMeters: p.remainingDistanceMeters,
          totalDurationSeconds: cached.totalDurationSeconds,
          reachedDestination: p.playerStatus === 'Reached Destination',
        });
        routes.push({
          playerId: p.playerId,
          source: cached.source,
          geometry: cached.geometry,
          initialRouteDistanceMeters: cached.initialRouteDistanceMeters,
          ...progress,
        });
      } else {
        const nav = await updatePlayerNavigation({
          playerId: p.playerId,
          latitude: p.latitude,
          longitude: p.longitude,
          destLat: event.destination.lat,
          destLng: event.destination.lng,
          reachedDestination: p.playerStatus === 'Reached Destination',
        });
        routes.push(nav);
      }
    }

    return res.json({ routes });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load player routes.' });
  }
}

async function getConvoysList(req, res) {
  try {
    const event = await getOrCreateEvent();
    await runConvoyReevaluation({ event, io: null });
    return res.json({ convoys: getActiveConvoys() });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load convoys.' });
  }
}

async function confirmConvoyMembership(req, res) {
  try {
    const { convoyId } = req.params;
    const convoy = getConvoyById(convoyId);
    if (!convoy) {
      return res.status(404).json({ message: 'Convoy no longer exists.' });
    }
    if (!convoy.memberIds.includes(req.player.playerId)) {
      return res.status(403).json({ message: 'You are not a member of this convoy.' });
    }

    req.player.convoyConfirmedId = convoyId;
    await req.player.save();

    const io = req.app.get('io');
    const convoys = await runConvoyReevaluation({ io });
    const updated = convoys.find((c) => c.convoyId === convoyId) || null;

    return res.json({ convoy: updated, player: req.player.toPublicJSON() });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to confirm convoy.' });
  }
}

async function updateLocation(req, res) {
  try {
    const io = req.app.get('io');
    const result = await processLocationUpdate({
      playerId: req.player.playerId,
      latitude: req.body?.latitude,
      longitude: req.body?.longitude,
      accuracy: req.body?.accuracy,
      io,
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.json({
      location: result.location,
      route: result.route,
      convoys: result.convoys,
      arrived: result.arrived,
      arrivalRank: result.arrivalRank,
      accuracyRejected: result.accuracyRejected,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update location.' });
  }
}

async function stopLocation(req, res) {
  try {
    const io = req.app.get('io');
    const result = await processLocationStop({
      playerId: req.player.playerId,
      io,
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.json({ player: result.player });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to stop location sharing.' });
  }
}

module.exports = {
  processLocationUpdate,
  processLocationStop,
  runConvoyReevaluation,
  getLiveLocations,
  getActiveRoutes,
  getConvoysList,
  confirmConvoyMembership,
  updateLocation,
  stopLocation,
};
