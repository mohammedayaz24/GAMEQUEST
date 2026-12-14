const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAdmin } = require('../middleware/adminMiddleware');
const {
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
} = require('../controllers/adminController');

const router = express.Router();

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many admin verification attempts. Please wait a few minutes.' },
});

router.post('/verify', verifyLimiter, requireAdmin, verifyAdmin);

router.use(requireAdmin);

router.get('/overview', getAdminOverview);
router.patch('/players/:playerId/arrival', updatePlayerRecord);
router.post('/players/:playerId/recovery', getPlayerRecoveryCredentials);
router.delete('/players/:playerId', deletePlayerRecord);
router.patch('/chips/:playerId', updateChipsCollection);

router.get('/orders', listAllOrders);
router.get('/orders/export', exportOrdersCsv);
router.patch('/orders/:orderId', adminUpdateOrder);
router.delete('/orders/:orderId', adminDeleteOrder);

router.patch('/event/ordering', updateLunchOrderingState);
router.patch('/event/controls', updateEventControls);
router.post('/event/reset', resetEventData);

module.exports = router;
