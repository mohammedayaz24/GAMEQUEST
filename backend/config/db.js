const mongoose = require('mongoose');

/**
 * Connects to MongoDB using MONGO_URI from environment variables.
 * Returns true if connected, false if MONGO_URI is missing or connection fails.
 */
async function connectDB() {
  const uri = process.env.MONGO_URI?.trim();

  if (!uri) {
    console.warn('[DB] MONGO_URI is not set in backend/.env. Waiting for database configuration.');
    return false;
  }

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.error(`[DB] MongoDB connection error: ${error.message}`);
    return false;
  }
}

module.exports = { connectDB };
