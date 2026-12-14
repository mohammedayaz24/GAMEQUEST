const crypto = require('crypto');
const LunchOrder = require('../models/LunchOrder');
const { getOrCreateEvent } = require('../services/eventService');
const { sanitizeText } = require('../utils/validators');
const { ADMIN_ROOM } = require('../utils/constants');

const LUNCH_UNLOCK_ISO = '2026-12-15T13:00:00+05:30';

function getOrderingState(event) {
  const isTimeReached = Date.now() >= new Date(LUNCH_UNLOCK_ISO).getTime();
  const isAvailable = Boolean(event?.lunchOrderingEnabled || isTimeReached);
  const isLocked = Boolean(event?.lunchOrderingLocked);
  return {
    isAvailable,
    isLocked,
    canOrderOrEdit: isAvailable && !isLocked,
    unlockTimeIso: LUNCH_UNLOCK_ISO,
  };
}

async function generateOrderId() {
  for (let i = 0; i < 6; i += 1) {
    const candidate = `ORD-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const exists = await LunchOrder.exists({ orderId: candidate });
    if (!exists) return candidate;
  }
  return `ORD-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

async function getMyOrder(req, res) {
  try {
    const [event, order] = await Promise.all([
      getOrCreateEvent(),
      LunchOrder.findOne({ playerId: req.player.playerId }).lean(),
    ]);

    return res.json({
      order: order || null,
      orderingState: getOrderingState(event),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load lunch order.' });
  }
}

async function createOrder(req, res) {
  try {
    const event = await getOrCreateEvent();
    const orderingState = getOrderingState(event);

    if (!orderingState.isAvailable) {
      return res.status(403).json({
        message: 'Lunch ordering is not open yet. It unlocks at 1:00 PM IST or when activated by admin.',
      });
    }
    if (orderingState.isLocked) {
      return res.status(403).json({
        message: 'Lunch ordering has been locked by the admin.',
      });
    }

    const existing = await LunchOrder.findOne({ playerId: req.player.playerId });
    if (existing) {
      return res.status(409).json({
        message: 'You have already submitted a lunch order. You can edit it until ordering is locked.',
      });
    }

    const orderDescription = sanitizeText(req.body?.orderDescription, 300);
    const additionalInstructions = sanitizeText(req.body?.additionalInstructions || '', 300);

    if (orderDescription.length < 2) {
      return res.status(400).json({ message: 'Please enter your food order.' });
    }

    const orderId = await generateOrderId();
    const order = await LunchOrder.create({
      orderId,
      playerId: req.player.playerId,
      playerName: req.player.name,
      orderDescription,
      additionalInstructions,
      orderStatus: 'Submitted',
    });

    const io = req.app.get('io');
    if (io) {
      io.to(ADMIN_ROOM).emit('order:created', order);
      io.to(`player:${req.player.playerId}`).emit('order:created', order);
    }

    return res.status(201).json({ order, orderingState });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Duplicate lunch order prevented.' });
    }
    return res.status(500).json({ message: 'Failed to submit lunch order.' });
  }
}

async function updateMyOrder(req, res) {
  try {
    const event = await getOrCreateEvent();
    const orderingState = getOrderingState(event);

    if (!orderingState.canOrderOrEdit) {
      return res.status(403).json({
        message: orderingState.isLocked
          ? 'Lunch ordering is locked by the admin and can no longer be edited.'
          : 'Lunch ordering is not active yet.',
      });
    }

    const order = await LunchOrder.findOne({ playerId: req.player.playerId });
    if (!order) {
      return res.status(404).json({ message: 'No existing lunch order found to edit.' });
    }

    const orderDescription = sanitizeText(req.body?.orderDescription, 300);
    const additionalInstructions = sanitizeText(req.body?.additionalInstructions || '', 300);

    if (orderDescription.length < 2) {
      return res.status(400).json({ message: 'Please enter a valid food order.' });
    }

    order.orderDescription = orderDescription;
    order.additionalInstructions = additionalInstructions;
    await order.save();

    const io = req.app.get('io');
    if (io) {
      io.to(ADMIN_ROOM).emit('order:updated', order);
      io.to(`player:${req.player.playerId}`).emit('order:updated', order);
    }

    return res.json({ order, orderingState });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update lunch order.' });
  }
}

module.exports = {
  LUNCH_UNLOCK_ISO,
  getOrderingState,
  getMyOrder,
  createOrder,
  updateMyOrder,
};
