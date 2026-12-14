import { io } from 'socket.io-client';

export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

let socketInstance = null;

function readSocketAuth() {
  const auth = {};
  try {
    const raw = localStorage.getItem('chips_quest_player');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.playerId && parsed?.sessionToken) {
        auth.playerId = parsed.playerId;
        auth.sessionToken = parsed.sessionToken;
      }
    }
    const adminSecret = sessionStorage.getItem('chips_quest_admin_secret');
    if (adminSecret) {
      auth.adminSecret = adminSecret;
    }
  } catch {
    // Ignore storage read errors
  }
  return auth;
}

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: true,
      auth: (cb) => cb(readSocketAuth()),
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 15,
      reconnectionDelay: 1500,
    });
  }
  return socketInstance;
}

export function authenticateSocket(customAuth) {
  const socket = getSocket();
  const payload = { ...readSocketAuth(), ...(customAuth || {}) };
  if (socket.connected) {
    socket.emit('event:authenticate', payload);
  } else {
    socket.auth = (cb) => cb({ ...readSocketAuth(), ...(customAuth || {}) });
    socket.connect();
  }
}
