const mongoose = require('mongoose');
const { ACHIEVEMENT_TYPES } = require('../utils/constants');

const achievementSchema = new mongoose.Schema(
  {
    playerId: {
      type: String,
      required: true,
      index: true,
    },
    achievementType: {
      type: String,
      required: true,
      enum: ACHIEVEMENT_TYPES,
    },
    unlockedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

achievementSchema.index({ playerId: 1, achievementType: 1 }, { unique: true });

module.exports = mongoose.model('Achievement', achievementSchema);
