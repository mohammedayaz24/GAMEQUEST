const express = require('express');
const {
  getLiveLocations,
  getActiveRoutes,
  getConvoysList,
  confirmConvoyMembership,
  updateLocation,
  stopLocation,
} = require('../controllers/locationController');
const { requireParticipantOrAdmin } = require('../middleware/participantOrAdminMiddleware');
const { requirePlayerSession } = require('../middleware/playerSessionMiddleware');

const router = express.Router();

router.get('/', requireParticipantOrAdmin, getLiveLocations);
router.get('/routes', requireParticipantOrAdmin, getActiveRoutes);
router.get('/convoys', requireParticipantOrAdmin, getConvoysList);
router.post('/convoys/:convoyId/confirm', requirePlayerSession, confirmConvoyMembership);
router.post('/update', requirePlayerSession, updateLocation);
router.post('/stop', requirePlayerSession, stopLocation);

module.exports = router;
