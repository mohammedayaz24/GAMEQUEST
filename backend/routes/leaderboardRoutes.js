const express = require('express');
const { getLeaderboardSnapshot } = require('../services/leaderboardService');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const snapshot = await getLeaderboardSnapshot();
    return res.json(snapshot);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load leaderboard.' });
  }
});

module.exports = router;
