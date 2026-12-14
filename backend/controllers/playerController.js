const crypto = require('crypto');
const Player = require('../models/Player');
const { validateRegistrationPayload } = require('../utils/validators');
const { unlockAchievement, getPlayerAchievements } = require('../services/achievementService');
const { PARTICIPANTS_ROOM } = require('../utils/constants');
const { runConvoyReevaluation } = require('./locationController');

async function generateUniquePlayerId() {
  for (let i = 0; i < 6; i += 1) {
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidate = `CQ-${suffix}`;
    const exists = await Player.exists({ playerId: candidate });
    if (!exists) return candidate;
  }
  return `CQ-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

async function registerPlayer(req, res) {
  try {
    const { valid, errors, data } = validateRegistrationPayload(req.body);
    if (!valid) {
      return res.status(400).json({ message: errors[0], errors });
    }

    const normalizedName = data.name.toLowerCase();
    const existing = await Player.findOne({ normalizedName });
    if (existing) {
      return res.status(409).json({
        message: `A player named "${existing.name}" is already registered. Please choose a unique name or nickname.`,
      });
    }

    const playerId = await generateUniquePlayerId();
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const player = await Player.create({
      playerId,
      name: data.name,
      normalizedName,
      characterId: data.characterId,
      chipsChoice: data.chipsChoice,
      playerStatus: 'Registered',
      xp: 100,
      sessionToken,
    });

    // Unlock Early Bird achievement for early registrants (before departure or first 10)
    const count = await Player.countDocuments();
    const departureTime = new Date('2026-12-15T10:30:00+05:30');
    if (count <= 10 || new Date() < departureTime) {
      await unlockAchievement(playerId, 'Early Bird');
    }

    const refreshed = await Player.findOne({ playerId });
    const achievements = await getPlayerAchievements(playerId);
    const publicPlayer = refreshed.toPublicJSON();

    const io = req.app.get('io');
    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('player:joined', publicPlayer);
    }

    return res.status(201).json({
      player: publicPlayer,
      sessionToken,
      achievements,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: 'A player with that name is already registered.',
      });
    }
    return res.status(500).json({ message: 'Registration failed. Please try again.' });
  }
}

async function listPlayers(req, res) {
  try {
    const players = await Player.find({})
      .sort({ arrivalRank: 1, registrationTime: 1 })
      .lean();

    const sanitized = players.map((p) => ({
      playerId: p.playerId,
      name: p.name,
      characterId: p.characterId,
      chipsChoice: p.chipsChoice,
      chipsCollected: p.chipsCollected,
      playerStatus: p.playerStatus,
      locationSharingEnabled: p.locationSharingEnabled,
      arrivalTime: p.arrivalTime,
      arrivalRank: p.arrivalRank,
      xp: p.xp,
      convoyOptOut: Boolean(p.convoyOptOut),
      convoyConfirmedId: p.convoyConfirmedId || null,
      registrationTime: p.registrationTime,
    }));

    return res.json({ players: sanitized, total: sanitized.length });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load players.' });
  }
}

async function getPlayerById(req, res) {
  try {
    const { playerId } = req.params;
    const player = await Player.findOne({ playerId });
    if (!player) {
      return res.status(404).json({ message: 'Player not found.' });
    }
    const achievements = await getPlayerAchievements(playerId);
    return res.json({
      player: player.toPublicJSON(),
      achievements,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load player profile.' });
  }
}

async function updateMyStatus(req, res) {
  try {
    const { playerStatus } = req.body || {};
    const allowedSelfStatuses = ['Registered', 'Ready', 'Disconnected'];
    if (!allowedSelfStatuses.includes(playerStatus)) {
      return res.status(400).json({
        message: 'Players can only toggle between Registered, Ready, or Disconnected.',
      });
    }

    if (req.player.playerStatus === 'Reached Destination') {
      return res.status(400).json({
        message: 'Cannot change status after reaching Periyar Park.',
      });
    }

    req.player.playerStatus = playerStatus;
    await req.player.save();

    const publicPlayer = req.player.toPublicJSON();
    const io = req.app.get('io');
    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('player:updated', publicPlayer);
    }

    return res.json({ player: publicPlayer });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update player status.' });
  }
}

async function updateConvoyPreference(req, res) {
  try {
    const { convoyOptOut } = req.body || {};
    if (typeof convoyOptOut !== 'boolean') {
      return res.status(400).json({ message: 'convoyOptOut boolean is required.' });
    }

    req.player.convoyOptOut = convoyOptOut;
    if (convoyOptOut) {
      req.player.convoyConfirmedId = null;
    }
    await req.player.save();

    const publicPlayer = req.player.toPublicJSON();
    const io = req.app.get('io');
    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('player:updated', publicPlayer);
    }

    const convoys = await runConvoyReevaluation({ io });
    return res.json({ player: publicPlayer, convoys });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update convoy preference.' });
  }
}

module.exports = {
  registerPlayer,
  listPlayers,
  getPlayerById,
  updateMyStatus,
  updateConvoyPreference,
};
