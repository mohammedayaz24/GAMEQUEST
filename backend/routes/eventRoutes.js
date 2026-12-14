const express = require('express');
const { getEvent, getEventRoute } = require('../controllers/eventController');

const router = express.Router();

router.get('/', getEvent);
router.get('/route', getEventRoute);

module.exports = router;
