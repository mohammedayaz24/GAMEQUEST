const express = require('express');
const { requirePlayerSession } = require('../middleware/playerSessionMiddleware');
const { getMyOrder, createOrder, updateMyOrder } = require('../controllers/orderController');

const router = express.Router();

router.use(requirePlayerSession);

router.get('/me', getMyOrder);
router.post('/', createOrder);
router.put('/me', updateMyOrder);

module.exports = router;
