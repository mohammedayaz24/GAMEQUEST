import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { authenticateSocket } from '../services/socket';

const STORAGE_KEY = 'chips_quest_player';
const PlayerContext = createContext(null);

function extractHashRestoreCredentials() {
  try {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#restore=')) return null;
    const raw = decodeURIComponent(hash.slice('#restore='.length)).trim();
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0) return null;
    const playerId = raw.slice(0, dotIdx).trim();
    const sessionToken = raw.slice(dotIdx + 1).trim();
    if (!playerId || !sessionToken) return null;

    const restored = { playerId, sessionToken };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return restored;
  } catch {
    return null;
  }
}

function loadStoredPlayer() {
  const fromHash = extractHashRestoreCredentials();
  if (fromHash) return fromHash;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function PlayerProvider({ children }) {
  const [player, setPlayerState] = useState(loadStoredPlayer);
  const [achievements, setAchievements] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const setPlayer = useCallback((nextPlayer) => {
    setPlayerState(nextPlayer);
    if (nextPlayer) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPlayer));
      if (nextPlayer.playerId && nextPlayer.sessionToken) {
        authenticateSocket({
          playerId: nextPlayer.playerId,
          sessionToken: nextPlayer.sessionToken,
        });
      }
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const refreshPlayer = useCallback(async () => {
    const current = loadStoredPlayer();
    if (!current?.playerId) return null;

    setSyncing(true);
    try {
      const res = await api.get(`/players/${current.playerId}`);
      const merged = {
        ...res.data.player,
        sessionToken: current.sessionToken,
      };
      setPlayer(merged);
      setAchievements(res.data.achievements || []);
      return merged;
    } catch (error) {
      if (error?.response?.status === 404) {
        setPlayer(null);
        setAchievements([]);
      }
      return null;
    } finally {
      setSyncing(false);
    }
  }, [setPlayer]);

  useEffect(() => {
    refreshPlayer();
    const onHashChange = () => {
      const restored = extractHashRestoreCredentials();
      if (restored) {
        setPlayerState(restored);
        refreshPlayer();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [refreshPlayer]);

  return (
    <PlayerContext.Provider
      value={{
        player,
        setPlayer,
        achievements,
        setAchievements,
        refreshPlayer,
        syncing,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}
