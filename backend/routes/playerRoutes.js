const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  registerPlayer,
  listPlayers,
  getPlayerById,
  updateMyStatus,
  updateConvoyPreference,
} = require('../controllers/playerController');
const { requirePlayerSession } = require('../middleware/playerSessionMiddleware');

const router = express.Router();

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many registration attempts from this network. Please wait a few minutes.' },
});

router.get('/', listPlayers);
router.post('/register', registerLimiter, registerPlayer);
router.get('/:playerId', getPlayerById);
router.patch('/:playerId/status', requirePlayerSession, updateMyStatus);
router.patch('/:playerId/convoy-preferences', requirePlayerSession, updateConvoyPreference);

module.exports = router;
