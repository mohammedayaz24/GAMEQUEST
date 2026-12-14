const crypto = require('crypto');
const {
  calculateHaversineMeters,
  computeBearingDegrees,
  computeCentroid,
} = require('./distanceService');
const { PARTICIPANTS_ROOM } = require('../utils/constants');

const PROXIMITY_JOIN_METERS = Number(process.env.CONVOY_PROXIMITY_METERS || 30);
const PROXIMITY_SEPARATE_METERS = Number(process.env.CONVOY_HYSTERESIS_METERS || 40);
const STABILITY_WINDOW_MS = Number(process.env.CONVOY_STABLE_MS || 5000);
const MAX_CONVOY_ACCURACY_METERS = Number(process.env.CONVOY_MAX_ACCURACY_METERS || 250);
const STALE_GPS_MS = 60000;

// In-memory state for active convoys and pair stability tracking
const activeConvoys = new Map(); // convoyId -> ConvoyObject
const pairCloseSince = new Map(); // "idA|idB" -> timestamp ms

function getPairKey(idA, idB) {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

function classifyVehicle(memberCount) {
  if (memberCount <= 2) {
    return { vehicleType: 'bike', vehicleLabel: 'Two-Player Bike' };
  }
  if (memberCount <= 6) {
    return { vehicleType: 'car_van', vehicleLabel: 'Squad Van' };
  }
  if (memberCount <= 12) {
    return { vehicleType: 'bus', vehicleLabel: 'Adventure Bus' };
  }
  return { vehicleType: 'large_convoy', vehicleLabel: 'Mega Convoy' };
}

function createConvoyId() {
  return `CNV-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function buildConvoyPayload({ convoyId, members, destName, destCoords, previousConvoy }) {
  const centroid = computeCentroid(members);
  const { vehicleType, vehicleLabel } = classifyVehicle(members.length);

  const avgRemaining = Math.round(
    members.reduce((sum, m) => sum + (m.remainingDistanceMeters ?? 0), 0) / members.length
  );
  const avgProgress = Math.round(
    members.reduce((sum, m) => sum + (m.progressPercent ?? 0), 0) / members.length
  );

  let heading = previousConvoy?.heading ?? 0;
  if (previousConvoy?.centroid) {
    const moved = calculateHaversineMeters(
      previousConvoy.centroid.latitude,
      previousConvoy.centroid.longitude,
      centroid.latitude,
      centroid.longitude
    );
    if (moved >= 3) {
      heading = computeBearingDegrees(
        previousConvoy.centroid.latitude,
        previousConvoy.centroid.longitude,
        centroid.latitude,
        centroid.longitude
      );
    }
  } else if (destCoords) {
    heading = computeBearingDegrees(
      centroid.latitude,
      centroid.longitude,
      destCoords.lat,
      destCoords.lng
    );
  }

  return {
    convoyId,
    vehicleType,
    vehicleLabel,
    memberCount: members.length,
    memberIds: members.map((m) => m.playerId),
    members: members.map((m) => ({
      playerId: m.playerId,
      name: m.name,
      characterId: m.characterId,
      confirmedTogether: m.convoyConfirmedId === convoyId,
      remainingDistanceMeters: m.remainingDistanceMeters ?? 0,
      progressPercent: m.progressPercent ?? 0,
    })),
    confirmedCount: members.filter((m) => m.convoyConfirmedId === convoyId).length,
    centroid,
    heading,
    remainingDistanceMeters: avgRemaining,
    groupProgressPercent: avgProgress,
    destination: destName || 'Periyar Park, Vellore',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Evaluates all active, accurate, non-stale, non-opted-out players and updates
 * proximity convoys with hysteresis, stability windows, merge/split detection,
 * and Socket.IO broadcasts.
 */
function evaluateConvoys({
  playerStates = [],
  destName = 'Periyar Park, Vellore',
  destCoords = { lat: 12.91765, lng: 79.12886 },
  io = null,
  nowMs = Date.now(),
  stabilityWindowMs = STABILITY_WINDOW_MS,
}) {
  // Filter eligible players: sharing GPS, reliable accuracy, fresh ping, not arrived, not opted out
  const eligible = playerStates.filter((p) => {
    if (!p.locationSharingEnabled) return false;
    if (p.convoyOptOut) return false;
    if (p.playerStatus === 'Reached Destination') return false;
    if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) return false;
    if (!Number.isFinite(p.accuracy) || p.accuracy > MAX_CONVOY_ACCURACY_METERS) return false;
    const lastMs = new Date(p.lastUpdated).getTime();
    if (!Number.isFinite(lastMs) || nowMs - lastMs > STALE_GPS_MS) return false;
    return true;
  });

  const eligibleMap = new Map(eligible.map((p) => [p.playerId, p]));

  // Map each player to their previous convoyId (if any)
  const prevMembership = new Map();
  for (const [cid, convoy] of activeConvoys.entries()) {
    convoy.memberIds.forEach((pid) => prevMembership.set(pid, cid));
  }

  // Build proximity adjacency list
  const adj = new Map(eligible.map((p) => [p.playerId, []]));
  const seenPairs = new Set();

  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      const a = eligible[i];
      const b = eligible[j];
      const key = getPairKey(a.playerId, b.playerId);
      seenPairs.add(key);

      const dist = calculateHaversineMeters(a.latitude, a.longitude, b.latitude, b.longitude);
      const samePrevConvoy =
        prevMembership.get(a.playerId) &&
        prevMembership.get(a.playerId) === prevMembership.get(b.playerId);

      if (samePrevConvoy) {
        // Hysteresis buffer keeps existing convoy members grouped up to PROXIMITY_SEPARATE_METERS
        if (dist <= PROXIMITY_SEPARATE_METERS) {
          adj.get(a.playerId).push(b.playerId);
          adj.get(b.playerId).push(a.playerId);
          if (!pairCloseSince.has(key)) pairCloseSince.set(key, nowMs);
        } else {
          pairCloseSince.delete(key);
        }
      } else if (dist <= PROXIMITY_JOIN_METERS) {
        if (!pairCloseSince.has(key)) {
          pairCloseSince.set(key, nowMs);
        }
        const closeDuration = nowMs - pairCloseSince.get(key);
        if (closeDuration >= stabilityWindowMs) {
          adj.get(a.playerId).push(b.playerId);
          adj.get(b.playerId).push(a.playerId);
        }
      } else if (dist > PROXIMITY_SEPARATE_METERS) {
        pairCloseSince.delete(key);
      }
    }
  }

  // Clean up stale pair timers for offline players
  for (const key of pairCloseSince.keys()) {
    if (!seenPairs.has(key)) {
      pairCloseSince.delete(key);
    }
  }

  // Connected components >= 2 players form convoys
  const visited = new Set();
  const clusters = [];
  for (const p of eligible) {
    if (visited.has(p.playerId)) continue;
    const queue = [p.playerId];
    const component = [];
    visited.add(p.playerId);

    while (queue.length > 0) {
      const curr = queue.shift();
      component.push(eligibleMap.get(curr));
      for (const neighbor of adj.get(curr) || []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }

    if (component.length >= 2) {
      clusters.push(component);
    }
  }

  // Match new clusters against previous convoys to emit exact lifecycle events
  const prevSnapshot = new Map(activeConvoys);
  const nextConvoys = new Map();

  // Track which previous convoys map to which new clusters
  const prevToNewClusters = new Map(); // prevCid -> array of { clusterIndex, overlapCount }
  const clusterPrevOverlaps = clusters.map((members, idx) => {
    const counts = new Map();
    members.forEach((m) => {
      const prevCid = prevMembership.get(m.playerId);
      if (prevCid) counts.set(prevCid, (counts.get(prevCid) || 0) + 1);
    });
    for (const [prevCid, count] of counts.entries()) {
      if (!prevToNewClusters.has(prevCid)) prevToNewClusters.set(prevCid, []);
      prevToNewClusters.get(prevCid).push({ clusterIndex: idx, overlapCount: count });
    }
    return counts;
  });

  const claimedPrevIds = new Set();
  const assignedClusterIds = new Array(clusters.length).fill(null);

  // Assign existing IDs to matching clusters (largest overlap wins)
  clusters.forEach((members, idx) => {
    const overlaps = Array.from(clusterPrevOverlaps[idx].entries()).sort((a, b) => b[1] - a[1]);
    for (const [prevCid] of overlaps) {
      if (!claimedPrevIds.has(prevCid)) {
        claimedPrevIds.add(prevCid);
        assignedClusterIds[idx] = prevCid;
        break;
      }
    }
    if (!assignedClusterIds[idx]) {
      assignedClusterIds[idx] = createConvoyId();
    }

    const convoyId = assignedClusterIds[idx];
    const prevConvoy = prevSnapshot.get(convoyId) || null;
    const payload = buildConvoyPayload({
      convoyId,
      members,
      destName,
      destCoords,
      previousConvoy: prevConvoy,
    });
    nextConvoys.set(convoyId, payload);
  });

  // Detect splits (one previous convoy produced >= 2 new clusters)
  const splitSources = new Set();
  for (const [prevCid, targets] of prevToNewClusters.entries()) {
    if (targets.length >= 2) {
      splitSources.add(prevCid);
      const splitConvoys = targets.map((t) => nextConvoys.get(assignedClusterIds[t.clusterIndex]));
      if (io) {
        io.to(PARTICIPANTS_ROOM).emit('convoy:split', {
          sourceConvoyId: prevCid,
          convoys: splitConvoys,
        });
      }
    }
  }

  // Detect merges (>= 2 previous convoys combined into 1 cluster)
  const mergedAbsorbedIds = new Set();
  clusters.forEach((_, idx) => {
    const overlaps = Array.from(clusterPrevOverlaps[idx].keys());
    if (overlaps.length >= 2) {
      const targetId = assignedClusterIds[idx];
      const mergedFromIds = overlaps.filter((id) => id !== targetId);
      mergedFromIds.forEach((id) => mergedAbsorbedIds.add(id));
      if (io) {
        io.to(PARTICIPANTS_ROOM).emit('convoy:merged', {
          convoy: nextConvoys.get(targetId),
          mergedFromIds,
        });
      }
    }
  });

  // Emit created, memberJoined, memberLeft, updated for each active convoy
  for (const [cid, convoy] of nextConvoys.entries()) {
    const prev = prevSnapshot.get(cid);
    if (!prev) {
      if (io) io.to(PARTICIPANTS_ROOM).emit('convoy:created', convoy);
      continue;
    }

    const prevSet = new Set(prev.memberIds);
    const currSet = new Set(convoy.memberIds);

    const joined = convoy.members.filter((m) => !prevSet.has(m.playerId));
    const leftIds = prev.memberIds.filter((id) => !currSet.has(id));

    if (io) {
      joined.forEach((member) => {
        io.to(PARTICIPANTS_ROOM).emit('convoy:memberJoined', {
          convoyId: cid,
          member,
          convoy,
        });
      });

      if (!splitSources.has(cid)) {
        leftIds.forEach((playerId) => {
          io.to(PARTICIPANTS_ROOM).emit('convoy:memberLeft', {
            convoyId: cid,
            playerId,
            convoy,
          });
        });
      }

      io.to(PARTICIPANTS_ROOM).emit('convoy:updated', convoy);
    }
  }

  // Emit deleted for dissolved previous convoys (excluding merged ones which emitted convoy:merged)
  for (const [prevCid, prevConvoy] of prevSnapshot.entries()) {
    if (!nextConvoys.has(prevCid) && !mergedAbsorbedIds.has(prevCid)) {
      if (io) {
        io.to(PARTICIPANTS_ROOM).emit('convoy:deleted', {
          convoyId: prevCid,
          formerMemberIds: prevConvoy.memberIds,
        });
      }
    }
  }

  activeConvoys.clear();
  for (const [cid, convoy] of nextConvoys.entries()) {
    activeConvoys.set(cid, convoy);
  }

  return Array.from(activeConvoys.values());
}

function getActiveConvoys() {
  return Array.from(activeConvoys.values());
}

function getConvoyById(convoyId) {
  return activeConvoys.get(convoyId) || null;
}

function resetConvoys(io = null) {
  const prevIds = Array.from(activeConvoys.keys());
  activeConvoys.clear();
  pairCloseSince.clear();
  if (io) {
    prevIds.forEach((convoyId) => {
      io.to(PARTICIPANTS_ROOM).emit('convoy:deleted', { convoyId });
    });
  }
}

module.exports = {
  PROXIMITY_JOIN_METERS,
  PROXIMITY_SEPARATE_METERS,
  STABILITY_WINDOW_MS,
  MAX_CONVOY_ACCURACY_METERS,
  STALE_GPS_MS,
  classifyVehicle,
  evaluateConvoys,
  getActiveConvoys,
  getConvoyById,
  resetConvoys,
};
