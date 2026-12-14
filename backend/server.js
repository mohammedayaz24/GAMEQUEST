require('dotenv').config();

const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const { connectDB } = require('./config/db');
const playerRoutes = require('./routes/playerRoutes');
const eventRoutes = require('./routes/eventRoutes');
const locationRoutes = require('./routes/locationRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { getOrCreateEvent } = require('./services/eventService');
const { registerSocketHandlers } = require('./sockets/socketHandler');
const { runConvoyReevaluation } = require('./controllers/locationController');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const corsOptions = {
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-admin-secret', 'x-player-token', 'x-player-id'],
  credentials: true,
};

app.use(helmet());
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '256kb' }));

const io = new Server(server, {
  cors: corsOptions,
});

app.set('io', io);

// Health check endpoint for verifying server, Socket.IO, and MongoDB readiness
app.get('/api/health', (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.json({
    status: 'ok',
    service: 'chips-quest-backend',
    timezone: 'Asia/Kolkata',
    dbConnected: dbReady,
    eventConfig: {
      startName: process.env.EVENT_START_NAME || 'Vellore New Bus Stand',
      startCoords: {
        lat: Number(process.env.EVENT_START_LAT || 12.9346),
        lng: Number(process.env.EVENT_START_LNG || 79.1366),
      },
      destName: process.env.EVENT_DEST_NAME || 'Periyar Park, Vellore',
      destCoords: {
        lat: Number(process.env.EVENT_DEST_LAT || 12.91765),
        lng: Number(process.env.EVENT_DEST_LNG || 79.12886),
      },
      geofenceRadiusMeters: Number(process.env.GEOFENCE_RADIUS_METERS || 120),
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/players', playerRoutes);
app.use('/api/event', eventRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

registerSocketHandlers(io);

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  const connected = await connectDB();
  if (connected) {
    await getOrCreateEvent();
  }
  server.listen(PORT, () => {
    console.log(`[Server] CHIPS QUEST backend running on http://localhost:${PORT}`);
  });

  // Periodically drop stale GPS participants (>30s) from active convoys
  const staleSweepTimer = setInterval(() => {
    if (mongoose.connection.readyState === 1) {
      runConvoyReevaluation({ io }).catch(() => {});
    }
  }, 15000);
  staleSweepTimer.unref();
}

startServer();

module.exports = { app, server, io };
