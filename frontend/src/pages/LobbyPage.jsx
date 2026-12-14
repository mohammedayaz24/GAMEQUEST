import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { usePlayer } from '../context/PlayerContext';
import { EVENT_INFO } from '../data/eventSchedule';
import { getCharacterById } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';
import PlayerCard from '../components/game/PlayerCard';
import EventProgressBar from '../components/game/EventProgressBar';

const STATUS_FILTERS = ['All', 'Ready', 'Travelling', 'Reached Destination', 'Registered', 'Disconnected'];

export default function LobbyPage() {
  const { player, setPlayer } = usePlayer();
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [notifications, setNotifications] = useState([]);
  const [togglingReady, setTogglingReady] = useState(false);

  const pushToast = useCallback((message, tone = 'amber') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setNotifications((prev) => [{ id, message, tone }, ...prev].slice(0, 4));
    setTimeout(() => {
      setNotifications((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const fetchPlayers = useCallback(async () => {
    try {
      const res = await api.get('/players');
      setPlayers(res.data.players || []);
    } catch {
      // Keep current list on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlayers();
  }, [fetchPlayers]);

  useEffect(() => {
    const socket = getSocket();

    const upsertPlayer = (incoming) => {
      if (!incoming?.playerId) return;
      setPlayers((prev) => {
        const exists = prev.some((p) => p.playerId === incoming.playerId);
        if (exists) {
          return prev.map((p) => (p.playerId === incoming.playerId ? incoming : p));
        }
        return [...prev, incoming];
      });

      if (player?.playerId === incoming.playerId) {
        setPlayer({ ...incoming, sessionToken: player.sessionToken });
      }
    };

    const onJoined = (joinedPlayer) => {
      upsertPlayer(joinedPlayer);
      pushToast(`${joinedPlayer.name} joined the CHIPS QUEST squad!`, 'emerald');
    };

    const onUpdated = (updatedPlayer) => {
      upsertPlayer(updatedPlayer);
      pushToast(`${updatedPlayer.name} is now ${updatedPlayer.playerStatus}.`, 'sky');
    };

    const onDisconnected = (leftPlayer) => {
      upsertPlayer(leftPlayer);
      pushToast(`${leftPlayer.name} went offline.`, 'amber');
    };

    socket.on('player:joined', onJoined);
    socket.on('player:updated', onUpdated);
    socket.on('player:disconnected', onDisconnected);

    return () => {
      socket.off('player:joined', onJoined);
      socket.off('player:updated', onUpdated);
      socket.off('player:disconnected', onDisconnected);
    };
  }, [player?.playerId, player?.sessionToken, pushToast, setPlayer]);

  const counts = useMemo(() => {
    return players.reduce(
      (acc, p) => {
        acc.total += 1;
        acc[p.playerStatus] = (acc[p.playerStatus] || 0) + 1;
        return acc;
      },
      { total: 0, Ready: 0, Travelling: 0, 'Reached Destination': 0, Registered: 0, Disconnected: 0 }
    );
  }, [players]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      const matchesStatus = statusFilter === 'All' || p.playerStatus === statusFilter;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.chipsChoice.toLowerCase().includes(q) ||
        p.playerId.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [players, search, statusFilter]);

  async function handleToggleReady() {
    if (!player) return;
    setTogglingReady(true);
    try {
      const nextStatus = player.playerStatus === 'Ready' ? 'Registered' : 'Ready';
      const res = await api.patch(`/players/${player.playerId}/status`, {
        playerStatus: nextStatus,
      });
      setPlayer({ ...res.data.player, sessionToken: player.sessionToken });
    } catch (err) {
      pushToast(err?.response?.data?.message || 'Unable to update status.', 'amber');
    } finally {
      setTogglingReady(false);
    }
  }

  const progressPct = Math.min(100, Math.round((counts.total / EVENT_INFO.expectedParticipants) * 100));

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      {/* Live Toast Notification Stack */}
      <div className="fixed top-20 right-4 z-50 w-72 sm:w-80 space-y-2 pointer-events-none">
        <AnimatePresence>
          {notifications.map((note) => (
            <motion.div
              key={note.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className="pointer-events-auto rounded-xl border border-white/15 bg-[#121826]/95 backdrop-blur-xl px-4 py-3 text-xs text-slate-100 shadow-2xl flex items-center gap-2.5"
            >
              <Bell className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{note.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Header + Squad Progress */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Real-Time Squad Staging
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Multiplayer Game Lobby
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live sync via Socket.IO · {counts.total} / {EVENT_INFO.expectedParticipants} players
            registered
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {player ? (
            player.playerStatus !== 'Reached Destination' && (
              <button
                type="button"
                disabled={togglingReady}
                onClick={handleToggleReady}
                className={player.playerStatus === 'Ready' ? 'game-btn-secondary' : 'game-btn-primary'}
              >
                <CheckCircle2 className="h-4 w-4" />
                {togglingReady
                  ? 'Updating...'
                  : player.playerStatus === 'Ready'
                  ? 'Set Not Ready'
                  : 'I Am Ready!'}
              </button>
            )
          ) : (
            <Link to="/register" className="game-btn-primary">
              <UserPlus className="h-4 w-4" />
              Register to Join Live
            </Link>
          )}

          <Link to="/map" className="game-btn-secondary">
            <MapPin className="h-4 w-4 text-sky-400" />
            Open Live Map
          </Link>

          <button
            type="button"
            onClick={fetchPlayers}
            className="game-btn-secondary px-3.5"
            title="Refresh Lobby"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!player && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
          <span>
            Register your player pass to unlock live Socket.IO event notifications and GPS race
            tracking.
          </span>
          <Link to="/register" className="font-bold underline shrink-0">
            Register Now
          </Link>
        </div>
      )}

      <EventProgressBar />

      {/* Animated Squad Arena Stage */}
      <section className="game-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Vellore Bus Stand Squad Formation
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-400">
              Capacity: <strong className="text-white">{counts.total}</strong> /{' '}
              {EVENT_INFO.expectedParticipants}
            </span>
            <div className="h-2 w-28 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {players.length === 0 && !loading ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-black/20 py-10 text-center text-sm text-slate-400">
            No explorers have joined the arena yet. Be the first to register!
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 py-3 px-2 rounded-xl border border-white/10 bg-black/25">
            {players.map((p, idx) => {
              const char = getCharacterById(p.characterId);
              const isMe = player?.playerId === p.playerId;
              return (
                <motion.div
                  key={p.playerId}
                  animate={{ y: [0, -5, 0] }}
                  transition={{
                    repeat: Infinity,
                    duration: 2.6 + (idx % 4) * 0.4,
                    ease: 'easeInOut',
                  }}
                  className="flex flex-col items-center gap-1.5 w-16 text-center"
                >
                  <CharacterAvatar character={char} size="md" selected={isMe || p.playerStatus === 'Ready'} />
                  <span className="text-[11px] font-semibold text-white truncate w-full">
                    {p.name}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate w-full">
                    {p.arrivalRank ? `#${p.arrivalRank}` : p.playerStatus}
                  </span>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Status Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          {[
            { label: 'Total', value: counts.total, tone: 'text-white' },
            { label: 'Ready', value: counts.Ready, tone: 'text-emerald-400' },
            { label: 'Travelling', value: counts.Travelling, tone: 'text-sky-400' },
            { label: 'Reached', value: counts['Reached Destination'], tone: 'text-amber-400' },
            { label: 'Offline', value: counts.Disconnected, tone: 'text-rose-400' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">{stat.label}</span>
              <span className={`font-display font-bold ${stat.tone}`}>{stat.value}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === status
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, chips, ID..."
            className="w-full rounded-xl border border-white/15 bg-black/35 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Player Cards Grid */}
      {loading ? (
        <div className="game-panel p-8 text-center text-sm text-slate-400">
          Loading squad roster...
        </div>
      ) : filteredPlayers.length === 0 ? (
        <div className="game-panel p-8 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
          <Users className="h-6 w-6 text-slate-500" />
          <span>No players match the current filter.</span>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filteredPlayers.map((p) => (
              <PlayerCard
                key={p.playerId}
                player={p}
                isCurrentUser={player?.playerId === p.playerId}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
