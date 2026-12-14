const crypto = require('crypto');
const Player = require('../models/Player');

function safeTokenCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies that the caller owns the playerId specified in req.params.playerId
 * (or req.body.playerId / req.headers['x-player-id']) using the device sessionToken.
 */
async function requirePlayerSession(req, res, next) {
  try {
    const token = req.headers['x-player-token'];
    const targetPlayerId = req.params.playerId || req.body?.playerId || req.headers['x-player-id'];

    if (!token || !targetPlayerId) {
      return res.status(401).json({ message: 'Player session credentials are required.' });
    }

    const player = await Player.findOne({ playerId: targetPlayerId }).select('+sessionToken');
    if (!player) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    if (!safeTokenCompare(token, player.sessionToken)) {
      return res.status(403).json({ message: 'Unauthorized: invalid player session token.' });
    }

    req.player = player;
    return next();
  } catch (error) {
    return res.status(500).json({ message: 'Failed to verify player session.' });
  }
}

module.exports = { requirePlayerSession, safeTokenCompare };
