const mongoose = require('mongoose');
const { VALID_CHARACTER_IDS, PLAYER_STATUSES } = require('../utils/constants');

const playerSchema = new mongoose.Schema(
  {
    playerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    normalizedName: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    characterId: {
      type: String,
      required: true,
      enum: VALID_CHARACTER_IDS,
    },
    chipsChoice: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    chipsCollected: {
      type: Boolean,
      default: false,
    },
    playerStatus: {
      type: String,
      enum: PLAYER_STATUSES,
      default: 'Registered',
      index: true,
    },
    locationSharingEnabled: {
      type: Boolean,
      default: false,
    },
    arrivalTime: {
      type: Date,
      default: null,
    },
    arrivalRank: {
      type: Number,
      default: null,
      index: true,
    },
    xp: {
      type: Number,
      default: 100,
      min: 0,
    },
    convoyOptOut: {
      type: Boolean,
      default: false,
    },
    convoyConfirmedId: {
      type: String,
      default: null,
    },
    // Per-device session token prevents other players from impersonating or modifying this player's data
    sessionToken: {
      type: String,
      required: true,
      select: false,
    },
  },
  {
    timestamps: { createdAt: 'registrationTime', updatedAt: 'updatedAt' },
  }
);

playerSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    playerId: this.playerId,
    name: this.name,
    characterId: this.characterId,
    chipsChoice: this.chipsChoice,
    chipsCollected: this.chipsCollected,
    playerStatus: this.playerStatus,
    locationSharingEnabled: this.locationSharingEnabled,
    arrivalTime: this.arrivalTime,
    arrivalRank: this.arrivalRank,
    xp: this.xp,
    convoyOptOut: Boolean(this.convoyOptOut),
    convoyConfirmedId: this.convoyConfirmedId || null,
    registrationTime: this.registrationTime,
  };
};

module.exports = mongoose.model('Player', playerSchema);
