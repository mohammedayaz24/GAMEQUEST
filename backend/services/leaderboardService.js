const Event = require('../models/Event');
const Player = require('../models/Player');
const { DEFAULT_EVENT_ID } = require('../utils/constants');
const { unlockAchievement } = require('./achievementService');

/**
 * Builds the live sorted leaderboard snapshot from MongoDB.
 */
async function getLeaderboardSnapshot() {
  const [arrivedPlayers, totalRegistered] = await Promise.all([
    Player.find({ playerStatus: 'Reached Destination', arrivalRank: { $ne: null } })
      .sort({ arrivalRank: 1, arrivalTime: 1 })
      .lean(),
    Player.countDocuments({}),
  ]);

  const leaderboard = arrivedPlayers.map((p) => ({
    playerId: p.playerId,
    name: p.name,
    characterId: p.characterId,
    chipsChoice: p.chipsChoice,
    arrivalRank: p.arrivalRank,
    arrivalTime: p.arrivalTime,
    xp: p.xp,
  }));

  return {
    leaderboard,
    totalReached: leaderboard.length,
    totalRegistered,
  };
}

/**
 * Atomically records a player's arrival once and assigns a unique arrival rank.
 * Prevents duplicate arrival events even under concurrent GPS updates.
 */
async function recordPlayerArrival(playerId, io = null) {
  const arrivalTime = new Date();

  // Atomically claim the player's arrival slot only if they have not already arrived
  const claimedPlayer = await Player.findOneAndUpdate(
    {
      playerId,
      arrivalRank: null,
      playerStatus: { $ne: 'Reached Destination' },
    },
    {
      $set: {
        playerStatus: 'Reached Destination',
        arrivalTime,
      },
    },
    { new: true }
  );

  if (!claimedPlayer) {
    return { recorded: false };
  }

  // Atomically increment arrivedCount on the Event document for collision-free ranking
  const updatedEvent = await Event.findOneAndUpdate(
    { eventId: DEFAULT_EVENT_ID },
    { $inc: { arrivedCount: 1 } },
    { new: true }
  );

  const assignedRank = updatedEvent?.arrivedCount || (await Player.countDocuments({ arrivalRank: { $ne: null } })) + 1;
  const arrivalBonusXp = assignedRank === 1 ? 200 : assignedRank <= 3 ? 150 : 100;

  const finalPlayer = await Player.findOneAndUpdate(
    { playerId },
    {
      $set: { arrivalRank: assignedRank },
      $inc: { xp: arrivalBonusXp },
    },
    { new: true }
  );

  if (assignedRank === 1) {
    await unlockAchievement(playerId, 'First Arrival', io);
  }

  const refreshed = await Player.findOne({ playerId });
  return {
    recorded: true,
    player: refreshed.toPublicJSON(),
    arrivalRank: assignedRank,
    arrivalTime,
  };
}

/**
 * Recalculates arrivalRank sequentially based on arrivalTime after admin edits/removals.
 */
async function recalculateArrivalRanks() {
  const finishers = await Player.find({
    playerStatus: 'Reached Destination',
    arrivalTime: { $ne: null },
  }).sort({ arrivalTime: 1 });

  await Promise.all(
    finishers.map((p, idx) =>
      Player.updateOne({ _id: p._id }, { $set: { arrivalRank: idx + 1 } })
    )
  );

  await Event.updateOne(
    { eventId: DEFAULT_EVENT_ID },
    { $set: { arrivedCount: finishers.length } }
  );

  return getLeaderboardSnapshot();
}

module.exports = {
  getLeaderboardSnapshot,
  recordPlayerArrival,
  recalculateArrivalRanks,
};
