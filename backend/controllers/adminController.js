const Player = require('../models/Player');
const LiveLocation = require('../models/LiveLocation');
const LunchOrder = require('../models/LunchOrder');
const Achievement = require('../models/Achievement');
const {
  EVENT_STATUSES,
  ORDER_STATUSES,
  PARTICIPANTS_ROOM,
  PLAYER_STATUSES,
} = require('../utils/constants');
const { getOrCreateEvent } = require('../services/eventService');
const { unlockAchievement } = require('../services/achievementService');
const { recalculateArrivalRanks } = require('../services/leaderboardService');
const { clearPlayerRoute, clearAllPlayerRoutes } = require('../services/routingService');
const { resetConvoys } = require('../services/convoyService');
const { sanitizeText } = require('../utils/validators');
const { getOrderingState } = require('./orderController');
const { runConvoyReevaluation } = require('./locationController');

async function verifyAdmin(req, res) {
  return res.json({ authorized: true });
}

async function getAdminOverview(req, res) {
  try {
    const [event, players, orders, locations] = await Promise.all([
      getOrCreateEvent(),
      Player.find({}).sort({ arrivalRank: 1, registrationTime: 1 }).lean(),
      LunchOrder.find({}).sort({ createdAt: -1 }).lean(),
      LiveLocation.find({}).lean(),
    ]);

    const totalRegistered = players.length;
    const travellingCount = players.filter((p) => p.playerStatus === 'Travelling').length;
    const reachedCount = players.filter((p) => p.playerStatus === 'Reached Destination').length;
    const chipsCollectedCount = players.filter((p) => p.chipsCollected).length;
    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) => o.orderStatus !== 'Completed').length;

    const sanitizedPlayers = players.map((p) => ({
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
      registrationTime: p.registrationTime,
    }));

    return res.json({
      metrics: {
        totalRegistered,
        travellingCount,
        reachedCount,
        chipsCollectedCount,
        totalOrders,
        pendingOrders,
      },
      event,
      orderingState: getOrderingState(event),
      players: sanitizedPlayers,
      orders,
      locationsCount: locations.length,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load admin overview.' });
  }
}

async function updatePlayerRecord(req, res) {
  try {
    const { playerId } = req.params;
    const { action, playerStatus, arrivalRank } = req.body || {};

    const player = await Player.findOne({ playerId });
    if (!player) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    if (action === 'clear_arrival') {
      player.arrivalTime = null;
      player.arrivalRank = null;
      player.playerStatus = player.locationSharingEnabled ? 'Travelling' : 'Ready';
      await player.save();
    } else if (action === 'mark_arrived') {
      if (!player.arrivalTime) {
        player.arrivalTime = new Date();
      }
      player.playerStatus = 'Reached Destination';
      await player.save();
    } else {
      if (playerStatus && PLAYER_STATUSES.includes(playerStatus)) {
        player.playerStatus = playerStatus;
        if (playerStatus !== 'Reached Destination') {
          player.arrivalTime = null;
          player.arrivalRank = null;
        } else if (!player.arrivalTime) {
          player.arrivalTime = new Date();
        }
      }
      if (arrivalRank !== undefined && arrivalRank !== null) {
        const parsedRank = Number(arrivalRank);
        if (Number.isInteger(parsedRank) && parsedRank >= 1) {
          player.arrivalRank = parsedRank;
          if (!player.arrivalTime) player.arrivalTime = new Date();
          player.playerStatus = 'Reached Destination';
        }
      }
      await player.save();
    }

    const leaderboard = await recalculateArrivalRanks();
    const refreshed = await Player.findOne({ playerId });
    const publicPlayer = refreshed.toPublicJSON();

    const io = req.app.get('io');
    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('player:updated', publicPlayer);
      io.to(PARTICIPANTS_ROOM).emit('leaderboard:updated', leaderboard);
    }
    await runConvoyReevaluation({ io });

    return res.json({ player: publicPlayer, leaderboard });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update player record.' });
  }
}

async function deletePlayerRecord(req, res) {
  try {
    const { playerId } = req.params;
    const deleted = await Player.findOneAndDelete({ playerId });
    if (!deleted) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    await Promise.all([
      LiveLocation.deleteOne({ playerId }),
      LunchOrder.deleteOne({ playerId }),
      Achievement.deleteMany({ playerId }),
    ]);

    clearPlayerRoute(playerId);

    const leaderboard = await recalculateArrivalRanks();
    const io = req.app.get('io');
    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('location:stopped', { playerId });
      io.to(PARTICIPANTS_ROOM).emit('leaderboard:updated', leaderboard);
    }
    await runConvoyReevaluation({ io });

    return res.json({ deletedPlayerId: playerId, leaderboard });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete player.' });
  }
}

async function updateChipsCollection(req, res) {
  try {
    const { playerId } = req.params;
    const { collected } = req.body || {};

    const player = await Player.findOne({ playerId });
    if (!player) {
      return res.status(404).json({ message: 'Player not found.' });
    }

    const nextCollected = typeof collected === 'boolean' ? collected : !player.chipsCollected;
    player.chipsCollected = nextCollected;
    await player.save();

    const io = req.app.get('io');
    if (nextCollected) {
      await unlockAchievement(playerId, 'Chips Collector', io);
    }

    const refreshed = await Player.findOne({ playerId });
    const publicPlayer = refreshed.toPublicJSON();

    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('chips:collected', publicPlayer);
      io.to(PARTICIPANTS_ROOM).emit('player:updated', publicPlayer);
    }

    return res.json({ player: publicPlayer });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update chips collection status.' });
  }
}

async function listAllOrders(req, res) {
  try {
    const orders = await LunchOrder.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ orders });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to list orders.' });
  }
}

async function adminUpdateOrder(req, res) {
  try {
    const { orderId } = req.params;
    const { orderStatus, orderDescription, additionalInstructions } = req.body || {};

    const order = await LunchOrder.findOne({ orderId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    if (orderStatus) {
      if (!ORDER_STATUSES.includes(orderStatus)) {
        return res.status(400).json({ message: 'Invalid order status.' });
      }
      order.orderStatus = orderStatus;
    }

    if (typeof orderDescription === 'string') {
      const cleanDesc = sanitizeText(orderDescription, 300);
      if (cleanDesc.length < 2) {
        return res.status(400).json({ message: 'Order description is too short.' });
      }
      order.orderDescription = cleanDesc;
    }

    if (typeof additionalInstructions === 'string') {
      order.additionalInstructions = sanitizeText(additionalInstructions, 300);
    }

    await order.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`player:${order.playerId}`).emit('order:updated', order);
    }

    return res.json({ order });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update order.' });
  }
}

async function adminDeleteOrder(req, res) {
  try {
    const { orderId } = req.params;
    const deleted = await LunchOrder.findOneAndDelete({ orderId });
    if (!deleted) {
      return res.status(404).json({ message: 'Order not found.' });
    }
    return res.json({ deletedOrderId: orderId });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete order.' });
  }
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function exportOrdersCsv(req, res) {
  try {
    const orders = await LunchOrder.find({}).sort({ createdAt: 1 }).lean();
    const header = [
      'Order ID',
      'Player ID',
      'Player Name',
      'Order Description',
      'Additional Instructions',
      'Order Status',
      'Created At (IST)',
    ];

    const rows = orders.map((o) => [
      o.orderId,
      o.playerId,
      o.playerName,
      o.orderDescription,
      o.additionalInstructions || '',
      o.orderStatus,
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(o.createdAt)),
    ]);

    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chips-quest-lunch-orders.csv"');
    return res.send(csv);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to export CSV.' });
  }
}

async function updateLunchOrderingState(req, res) {
  try {
    const { lunchOrderingEnabled, lunchOrderingLocked } = req.body || {};
    const event = await getOrCreateEvent();

    const prevEnabled = event.lunchOrderingEnabled;
    const prevLocked = event.lunchOrderingLocked;

    if (typeof lunchOrderingEnabled === 'boolean') {
      event.lunchOrderingEnabled = lunchOrderingEnabled;
    }
    if (typeof lunchOrderingLocked === 'boolean') {
      event.lunchOrderingLocked = lunchOrderingLocked;
    }
    await event.save();

    const orderingState = getOrderingState(event);
    const io = req.app.get('io');
    if (io) {
      if (!prevEnabled && event.lunchOrderingEnabled) {
        io.to(PARTICIPANTS_ROOM).emit('ordering:activated', orderingState);
      }
      if (prevLocked !== event.lunchOrderingLocked) {
        io.to(PARTICIPANTS_ROOM).emit('ordering:locked', orderingState);
      }
      io.to(PARTICIPANTS_ROOM).emit('event:updated', event);
    }

    return res.json({ event, orderingState });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update lunch ordering controls.' });
  }
}

async function updateEventControls(req, res) {
  try {
    const {
      eventStatus,
      trackingEnabled,
      geofenceRadiusMeters,
      lunchOrderingEnabled,
      lunchOrderingLocked,
    } = req.body || {};

    const event = await getOrCreateEvent();
    const prevStatus = event.eventStatus;
    const prevLunchEnabled = event.lunchOrderingEnabled;
    const prevLunchLocked = event.lunchOrderingLocked;

    if (eventStatus) {
      if (!EVENT_STATUSES.includes(eventStatus)) {
        return res.status(400).json({ message: 'Invalid event status.' });
      }
      event.eventStatus = eventStatus;
      if (eventStatus === 'Completed') {
        event.trackingEnabled = false;
      }
    }

    if (typeof trackingEnabled === 'boolean') {
      event.trackingEnabled = trackingEnabled;
    }

    if (geofenceRadiusMeters !== undefined) {
      const radius = Number(geofenceRadiusMeters);
      if (!Number.isFinite(radius) || radius < 25 || radius > 1000) {
        return res.status(400).json({
          message: 'Geofence radius must be between 25 and 1000 meters.',
        });
      }
      event.geofenceRadiusMeters = Math.round(radius);
    }

    if (typeof lunchOrderingEnabled === 'boolean') {
      event.lunchOrderingEnabled = lunchOrderingEnabled;
    }
    if (typeof lunchOrderingLocked === 'boolean') {
      event.lunchOrderingLocked = lunchOrderingLocked;
    }

    await event.save();

    const orderingState = getOrderingState(event);
    const io = req.app.get('io');
    if (io) {
      if (prevStatus !== event.eventStatus) {
        if (event.eventStatus === 'Active') {
          io.to(PARTICIPANTS_ROOM).emit('event:started', event);
        } else if (event.eventStatus === 'Paused') {
          io.to(PARTICIPANTS_ROOM).emit('event:paused', event);
        }
      }
      if (!prevLunchEnabled && event.lunchOrderingEnabled) {
        io.to(PARTICIPANTS_ROOM).emit('ordering:activated', orderingState);
      }
      if (prevLunchLocked !== event.lunchOrderingLocked) {
        io.to(PARTICIPANTS_ROOM).emit('ordering:locked', orderingState);
      }
      io.to(PARTICIPANTS_ROOM).emit('event:updated', event);
    }

    return res.json({ event, orderingState });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update event controls.' });
  }
}

async function resetEventData(req, res) {
  try {
    const { confirmText } = req.body || {};
    if (confirmText !== 'RESET CHIPS QUEST') {
      return res.status(400).json({
        message: 'Confirmation text must equal "RESET CHIPS QUEST".',
      });
    }

    await Promise.all([
      Player.deleteMany({}),
      LiveLocation.deleteMany({}),
      LunchOrder.deleteMany({}),
      Achievement.deleteMany({}),
    ]);

    const event = await getOrCreateEvent();
    event.eventStatus = 'Scheduled';
    event.trackingEnabled = true;
    event.lunchOrderingEnabled = false;
    event.lunchOrderingLocked = false;
    event.arrivedCount = 0;
    await event.save();

    const io = req.app.get('io');
    clearAllPlayerRoutes();
    resetConvoys(io);

    if (io) {
      io.to(PARTICIPANTS_ROOM).emit('event:updated', event);
      io.to(PARTICIPANTS_ROOM).emit('leaderboard:updated', {
        leaderboard: [],
        totalReached: 0,
        totalRegistered: 0,
      });
    }

    return res.json({ reset: true, event });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to reset event data.' });
  }
}

async function getPlayerRecoveryCredentials(req, res) {
  try {
    const { playerId } = req.params;
    const player = await Player.findOne({ playerId }).select('+sessionToken');
    if (!player) {
      return res.status(404).json({ message: 'Player not found.' });
    }
    return res.json({
      playerId: player.playerId,
      name: player.name,
      sessionToken: player.sessionToken,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load recovery credentials.' });
  }
}

module.exports = {
  verifyAdmin,
  getAdminOverview,
  updatePlayerRecord,
  deletePlayerRecord,
  getPlayerRecoveryCredentials,
  updateChipsCollection,
  listAllOrders,
  adminUpdateOrder,
  adminDeleteOrder,
  exportOrdersCsv,
  updateLunchOrderingState,
  updateEventControls,
  resetEventData,
};
