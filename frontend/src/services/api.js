import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach player session token if registered on this device
api.interceptors.request.use((config) => {
  try {
    const raw = localStorage.getItem('chips_quest_player');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.sessionToken) {
        config.headers['x-player-token'] = parsed.sessionToken;
      }
      if (parsed?.playerId) {
        config.headers['x-player-id'] = parsed.playerId;
      }
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return config;
});

export default api;
