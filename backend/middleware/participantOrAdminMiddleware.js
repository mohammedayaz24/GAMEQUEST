const Player = require('../models/Player');
const { safeTokenCompare } = require('./playerSessionMiddleware');

/**
 * Limits sensitive live location visibility to registered event participants or admin.
 */
async function requireParticipantOrAdmin(req, res, next) {
  try {
    const adminSecret = req.headers['x-admin-secret'];
    if (adminSecret && process.env.ADMIN_SECRET && safeTokenCompare(adminSecret, process.env.ADMIN_SECRET)) {
      req.viewerRole = 'admin';
      return next();
    }

    const token = req.headers['x-player-token'];
    const playerId = req.headers['x-player-id'];

    if (!token || !playerId) {
      return res.status(401).json({
        message: 'Register as a participant to view live player locations.',
      });
    }

    const player = await Player.findOne({ playerId }).select('+sessionToken');
    if (!player || !safeTokenCompare(token, player.sessionToken)) {
      return res.status(403).json({
        message: 'Invalid participant credentials for live location access.',
      });
    }

    req.viewerRole = 'player';
    req.player = player;
    return next();
  } catch {
    return res.status(500).json({ message: 'Failed to verify location access.' });
  }
}

module.exports = { requireParticipantOrAdmin };
