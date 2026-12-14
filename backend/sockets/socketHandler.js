const Player = require('../models/Player');
const { safeTokenCompare } = require('../middleware/playerSessionMiddleware');
const { PARTICIPANTS_ROOM, ADMIN_ROOM } = require('../utils/constants');
const {
  processLocationUpdate,
  processLocationStop,
  runConvoyReevaluation,
} = require('../controllers/locationController');
const { clearPlayerRoute } = require('../services/routingService');

// Tracks active socket IDs per playerId and pending disconnect timers
const activePlayerSockets = new Map();
const disconnectTimers = new Map();

async function verifySocketIdentity(auth = {}) {
  const { playerId, sessionToken, adminSecret } = auth;

  if (adminSecret && process.env.ADMIN_SECRET) {
    if (safeTokenCompare(adminSecret, process.env.ADMIN_SECRET)) {
      return { role: 'admin', playerId: null };
    }
  }

  if (playerId && sessionToken) {
    const player = await Player.findOne({ playerId }).select('+sessionToken');
    if (player && safeTokenCompare(sessionToken, player.sessionToken)) {
      return { role: 'player', player };
    }
  }

  return { role: 'guest', player: null };
}

async function attachSocketIdentity(io, socket, auth) {
  const identity = await verifySocketIdentity(auth);

  if (identity.role === 'admin') {
    socket.data.role = 'admin';
    socket.join(PARTICIPANTS_ROOM);
    socket.join(ADMIN_ROOM);
    socket.emit('socket:authenticated', { role: 'admin' });
    return identity;
  }

  if (identity.role === 'player' && identity.player) {
    const { player } = identity;
    socket.data.role = 'player';
    socket.data.playerId = player.playerId;
    socket.join(PARTICIPANTS_ROOM);
    socket.join(`player:${player.playerId}`);

    // Cancel pending disconnect mark if reconnected quickly
    if (disconnectTimers.has(player.playerId)) {
      clearTimeout(disconnectTimers.get(player.playerId));
      disconnectTimers.delete(player.playerId);
    }

    if (!activePlayerSockets.has(player.playerId)) {
      activePlayerSockets.set(player.playerId, new Set());
    }
    activePlayerSockets.get(player.playerId).add(socket.id);

    // Restore player from Disconnected -> Registered on reconnect
    if (player.playerStatus === 'Disconnected') {
      player.playerStatus = 'Registered';
      await player.save();
      io.to(PARTICIPANTS_ROOM).emit('player:updated', player.toPublicJSON());
    }

    socket.emit('socket:authenticated', {
      role: 'player',
      playerId: player.playerId,
    });
    return identity;
  }

  socket.data.role = 'guest';
  socket.emit('socket:authenticated', { role: 'guest' });
  return identity;
}

function registerSocketHandlers(io) {
  io.on('connection', async (socket) => {
    try {
      await attachSocketIdentity(io, socket, socket.handshake?.auth || {});
    } catch (error) {
      console.error('[Socket] Auth error on connection:', error.message);
    }

    // Allows an already-open tab to upgrade into event:participants right after registration or admin login
    socket.on('event:authenticate', async (authPayload, ack) => {
      try {
        const identity = await attachSocketIdentity(io, socket, authPayload || {});
        if (typeof ack === 'function') {
          ack({ ok: identity.role !== 'guest', role: identity.role });
        }
      } catch (error) {
        if (typeof ack === 'function') {
          ack({ ok: false, message: 'Authentication failed' });
        }
      }
    });

    socket.on('location:update', async (coords, ack) => {
      try {
        if (socket.data?.role !== 'player' || !socket.data?.playerId) {
          if (typeof ack === 'function') ack({ ok: false, message: 'Unauthorized location emit.' });
          return;
        }
        const result = await processLocationUpdate({
          playerId: socket.data.playerId,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          accuracy: coords?.accuracy,
          io,
        });
        if (typeof ack === 'function') ack(result);
      } catch (error) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Failed to process location.' });
      }
    });

    socket.on('location:stop', async (ack) => {
      try {
        if (socket.data?.role !== 'player' || !socket.data?.playerId) {
          if (typeof ack === 'function') ack({ ok: false, message: 'Unauthorized.' });
          return;
        }
        const result = await processLocationStop({
          playerId: socket.data.playerId,
          io,
        });
        if (typeof ack === 'function') ack(result);
      } catch (error) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Failed to stop location.' });
      }
    });

    socket.on('disconnect', () => {
      const playerId = socket.data?.playerId;
      if (!playerId) return;

      const sockets = activePlayerSockets.get(playerId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size > 0) {
          return;
        }
        activePlayerSockets.delete(playerId);
      }

      // Grace delay prevents page refresh from briefly flipping playerStatus to Disconnected
      const timer = setTimeout(async () => {
        disconnectTimers.delete(playerId);
        if (activePlayerSockets.has(playerId)) return;

        try {
          const player = await Player.findOne({ playerId });
          if (!player) return;

          if (player.playerStatus !== 'Reached Destination' && player.playerStatus !== 'Disconnected') {
            player.playerStatus = 'Disconnected';
            player.locationSharingEnabled = false;
            player.convoyConfirmedId = null;
            await player.save();
            clearPlayerRoute(playerId);
            io.to(PARTICIPANTS_ROOM).emit('player:disconnected', player.toPublicJSON());
            io.to(PARTICIPANTS_ROOM).emit('location:stopped', { playerId });
            await runConvoyReevaluation({ io });
          }
        } catch (err) {
          console.error('[Socket] Disconnect cleanup error:', err.message);
        }
      }, 4000);

      disconnectTimers.set(playerId, timer);
    });
  });
}

module.exports = {
  PARTICIPANTS_ROOM,
  ADMIN_ROOM,
  registerSocketHandlers,
};
