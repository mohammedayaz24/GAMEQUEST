import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Cookie,
  Flame,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { usePlayer } from '../context/PlayerContext';
import { getCharacterById } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';

const CHAAT_INGREDIENTS = [
  'Chopped Tomatoes',
  'Diced Onions',
  'Grated Carrots',
  'Fresh Coriander',
  'Lemon Juice',
  'Chaat Masala & Spices',
];

const PACKET_ACCENTS = [
  'from-amber-500/25 to-orange-500/10 border-amber-400/35',
  'from-rose-500/25 to-pink-500/10 border-rose-400/35',
  'from-emerald-500/25 to-teal-500/10 border-emerald-400/35',
  'from-sky-500/25 to-indigo-500/10 border-sky-400/35',
];

export default function ChipsPage() {
  const { player } = usePlayer();
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');

  const loadPlayers = useCallback(async () => {
    try {
      const res = await api.get('/players');
      setPlayers(res.data.players || []);
    } catch {
      // Retain existing list
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  useEffect(() => {
    const socket = getSocket();

    const upsert = (updated) => {
      if (!updated?.playerId) return;
      setPlayers((prev) => {
        const exists = prev.some((p) => p.playerId === updated.playerId);
        return exists
          ? prev.map((p) => (p.playerId === updated.playerId ? updated : p))
          : [...prev, updated];
      });
    };

    socket.on('chips:collected', upsert);
    socket.on('player:joined', upsert);
    socket.on('player:updated', upsert);

    return () => {
      socket.off('chips:collected', upsert);
      socket.off('player:joined', upsert);
      socket.off('player:updated', upsert);
    };
  }, []);

  const stats = useMemo(() => {
    const totalPackets = players.length;
    const collectedCount = players.filter((p) => p.chipsCollected).length;
    const pct = totalPackets > 0 ? Math.round((collectedCount / totalPackets) * 100) : 0;

    // Group flavours for the visual chips wall
    const flavourMap = new Map();
    players.forEach((p) => {
      const key = p.chipsChoice.trim();
      const entry = flavourMap.get(key) || { flavour: key, total: 0, collected: 0 };
      entry.total += 1;
      if (p.chipsCollected) entry.collected += 1;
      flavourMap.set(key, entry);
    });

    return {
      totalPackets,
      collectedCount,
      pendingCount: totalPackets - collectedCount,
      pct,
      flavours: Array.from(flavourMap.values()),
    };
  }, [players]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      const matchesFilter =
        filter === 'All' ||
        (filter === 'Collected' && p.chipsCollected) ||
        (filter === 'Pending' && !p.chipsCollected);
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.chipsChoice.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [players, filter, search]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Post-Arrival Snack Feast
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Chips Chaat Contribution Vault
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Every player contributes their packet to the giant viral-style Vellore chips chaat mix.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/admin" className="game-btn-secondary text-xs">
            <Shield className="h-4 w-4 text-amber-400" />
            Admin Collect
          </Link>
          <button
            type="button"
            onClick={loadPlayers}
            className="game-btn-secondary px-3.5"
            title="Refresh Chips Vault"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Chaat Bowl Progress + Mix Ingredients */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 game-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Viral Chips Chaat Bowl
                </h2>
                <p className="text-xs text-slate-400">
                  {stats.collectedCount} of {stats.totalPackets} packets poured into the mix
                </p>
              </div>
            </div>
            <span className="font-display text-2xl font-bold text-amber-300">{stats.pct}%</span>
          </div>

          <div className="h-3 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${stats.pct}%` }}
              transition={{ duration: 0.5 }}
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs pt-1">
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-slate-400 block">Total Packets</span>
              <span className="font-display text-xl font-bold text-white">
                {stats.totalPackets}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-slate-400 block">Collected</span>
              <span className="font-display text-xl font-bold text-emerald-300">
                {stats.collectedCount}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-slate-400 block">Pending</span>
              <span className="font-display text-xl font-bold text-amber-300">
                {stats.pendingCount}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 game-panel p-5 sm:p-6 space-y-3">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            Chaat Mixing Station
          </h2>
          <p className="text-xs text-slate-400">
            Once all packets arrive at Periyar Park, combine with fresh prep ingredients:
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {CHAAT_INGREDIENTS.map((item) => (
              <span
                key={item}
                className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-200"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Visual Collection of Chips Brands */}
      {stats.flavours.length > 0 && (
        <section className="game-panel p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Cookie className="h-4 w-4 text-amber-400" />
            Chips Flavour Stash ({stats.flavours.length} Varieties)
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {stats.flavours.map((item, idx) => (
              <div
                key={item.flavour}
                className={`rounded-2xl border bg-gradient-to-br p-4 ${
                  PACKET_ACCENTS[idx % PACKET_ACCENTS.length]
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl" aria-hidden="true">
                    🥔
                  </span>
                  <span className="rounded-full bg-black/40 px-2.5 py-0.5 text-xs font-bold text-white">
                    x{item.total}
                  </span>
                </div>
                <p className="mt-2.5 font-display text-sm font-bold text-white leading-snug">
                  {item.flavour}
                </p>
                <p className="mt-1 text-[11px] text-slate-300">
                  {item.collected} / {item.total} collected
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-2">
          {['All', 'Collected', 'Pending'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player or chips..."
            className="w-full rounded-xl border border-white/15 bg-black/35 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Player Contributions Grid */}
      {loading ? (
        <div className="game-panel p-8 text-center text-sm text-slate-400">
          Loading chips contributions...
        </div>
      ) : filtered.length === 0 ? (
        <div className="game-panel p-8 text-center text-sm text-slate-400">
          No matching chips contributions yet.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => {
            const char = getCharacterById(p.characterId);
            const isMe = player?.playerId === p.playerId;
            return (
              <div
                key={p.playerId}
                className={`game-panel p-4 flex items-center justify-between gap-3 ${
                  isMe ? 'border-amber-400/50' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CharacterAvatar character={char} size="sm" selected={p.chipsCollected} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {p.name} {isMe ? '(You)' : ''}
                    </p>
                    <p className="text-xs text-amber-300 truncate">{p.chipsChoice}</p>
                  </div>
                </div>

                {p.chipsCollected ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Collected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-500/30 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 shrink-0">
                    <Clock className="h-3.5 w-3.5 text-amber-400" />
                    Pending
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
