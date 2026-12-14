const Achievement = require('../models/Achievement');
const Player = require('../models/Player');

const ACHIEVEMENT_XP = {
  'Early Bird': 50,
  'First Arrival': 250,
  Explorer: 100,
  'Chips Collector': 75,
};

async function unlockAchievement(playerId, achievementType, io = null) {
  const existing = await Achievement.findOne({ playerId, achievementType });
  if (existing) {
    return { unlocked: false, achievement: existing };
  }

  const achievement = await Achievement.create({ playerId, achievementType });
  const bonusXp = ACHIEVEMENT_XP[achievementType] || 50;
  const updatedPlayer = await Player.findOneAndUpdate(
    { playerId },
    { $inc: { xp: bonusXp } },
    { new: true }
  );

  if (io) {
    io.to(`player:${playerId}`).emit('achievement:unlocked', {
      playerId,
      achievementType,
      bonusXp,
      unlockedAt: achievement.unlockedAt,
      totalXp: updatedPlayer?.xp,
    });
  }

  return { unlocked: true, achievement, bonusXp };
}

async function getPlayerAchievements(playerId) {
  return Achievement.find({ playerId }).sort({ unlockedAt: 1 }).lean();
}

module.exports = {
  ACHIEVEMENT_XP,
  unlockAchievement,
  getPlayerAchievements,
};
