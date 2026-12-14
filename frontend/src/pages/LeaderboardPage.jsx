import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Crown, Flag, MapPin, Medal, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { usePlayer } from '../context/PlayerContext';
import { getCharacterById } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';

function formatArrivalIST(dateValue) {
  if (!dateValue) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(dateValue));
}

function fireWinnerConfetti() {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  confetti({
    particleCount: 80,
    spread: 70,
    origin: { y: 0.6 },
    colors: ['#F59E0B', '#10B981', '#38BDF8', '#FDE68A'],
  });
}

const PODIUM_STYLES = {
  1: {
    border: 'border-amber-400/60 bg-gradient-to-b from-amber-500/20 via-[#121826] to-[#121826]',
    badge: 'bg-amber-400 text-slate-950',
    iconColor: 'text-amber-400',
    title: '1st Place · Gold',
    Icon: Crown,
  },
  2: {
    border: 'border-slate-300/45 bg-gradient-to-b from-slate-400/15 via-[#121826] to-[#121826]',
    badge: 'bg-slate-200 text-slate-950',
    iconColor: 'text-slate-200',
    title: '2nd Place · Silver',
    Icon: Trophy,
  },
  3: {
    border: 'border-orange-400/45 bg-gradient-to-b from-orange-500/15 via-[#121826] to-[#121826]',
    badge: 'bg-orange-400 text-slate-950',
    iconColor: 'text-orange-400',
    title: '3rd Place · Bronze',
    Icon: Medal,
  },
};

export default function LeaderboardPage() {
  const { player } = usePlayer();
  const [leaderboard, setLeaderboard] = useState([]);
  const [totalReached, setTotalReached] = useState(0);
  const [totalRegistered, setTotalRegistered] = useState(0);
  const [loading, setLoading] = useState(true);
  const [recentArrival, setRecentArrival] = useState(null);
  const celebratedRef = useRef(false);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await api.get('/leaderboard');
      setLeaderboard(res.data.leaderboard || []);
      setTotalReached(res.data.totalReached || 0);
      setTotalRegistered(res.data.totalRegistered || 0);

      if ((res.data.leaderboard || []).length > 0 && !celebratedRef.current) {
        celebratedRef.current = true;
        fireWinnerConfetti();
      }
    } catch {
      // Keep existing state on transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    const socket = getSocket();

    const onLeaderboardUpdated = (snapshot) => {
      if (!snapshot) return;
      setLeaderboard(snapshot.leaderboard || []);
      setTotalReached(snapshot.totalReached || 0);
      setTotalRegistered(snapshot.totalRegistered || 0);
    };

    const onPlayerReached = (evt) => {
      if (evt?.player) {
        setRecentArrival(`${evt.player.name} reached Periyar Park in #${evt.arrivalRank} place!`);
        if (evt.arrivalRank <= 3 || evt.player.playerId === player?.playerId) {
          fireWinnerConfetti();
        }
      }
    };

    socket.on('leaderboard:updated', onLeaderboardUpdated);
    socket.on('player:reached', onPlayerReached);

    return () => {
      socket.off('leaderboard:updated', onLeaderboardUpdated);
      socket.off('player:reached', onPlayerReached);
    };
  }, [player?.playerId]);

  const topThree = leaderboard.slice(0, 3);
  const remaining = leaderboard.slice(3);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Periyar Park Finish Line · Live Standings
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Quest Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            <strong className="text-emerald-300">{totalReached}</strong> of{' '}
            <strong className="text-white">{totalRegistered}</strong> registered explorers have
            reached Periyar Park.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {leaderboard.length > 0 && (
            <button type="button" onClick={fireWinnerConfetti} className="game-btn-secondary text-xs">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Celebrate
            </button>
          )}
          <Link to="/map" className="game-btn-primary text-xs">
            <MapPin className="h-4 w-4" />
            Live Race Map
          </Link>
          <button
            type="button"
            onClick={loadLeaderboard}
            className="game-btn-secondary px-3.5"
            title="Refresh Leaderboard"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {recentArrival && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-medium text-emerald-200 flex items-center gap-2.5"
        >
          <Trophy className="h-4 w-4 text-amber-400 shrink-0" />
          <span>{recentArrival}</span>
        </motion.div>
      )}

      {loading ? (
        <div className="game-panel p-10 text-center text-sm text-slate-400">
          Loading live leaderboard...
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="game-panel p-8 sm:p-10 text-center space-y-4">
          <div className="h-14 w-14 mx-auto rounded-2xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
            <Flag className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            The Race to Periyar Park Awaits!
          </h2>
          <p className="max-w-md mx-auto text-sm text-slate-400">
            No one has entered the Periyar Park geofence yet. Share your live GPS on the map to
            claim the Gold Trophy!
          </p>
          <Link to="/map" className="game-btn-primary">
            Go to Live 3D Map
          </Link>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <section className="grid gap-4 md:grid-cols-3">
            {topThree.map((entry) => {
              const rank = entry.arrivalRank;
              const style = PODIUM_STYLES[rank] || PODIUM_STYLES[3];
              const Icon = style.Icon;
              const char = getCharacterById(entry.characterId);
              const isMe = player?.playerId === entry.playerId;

              return (
                <motion.div
                  key={entry.playerId}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`rounded-2xl border p-5 shadow-2xl space-y-4 ${style.border} ${
                    isMe ? 'ring-2 ring-amber-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${style.badge}`}>
                      #{rank}
                    </span>
                    <div className={`flex items-center gap-1.5 text-xs font-semibold ${style.iconColor}`}>
                      <Icon className="h-4 w-4" />
                      <span>{style.title}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <CharacterAvatar character={char} size="lg" selected />
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-bold text-white truncate">
                        {entry.name} {isMe ? '(You)' : ''}
                      </h3>
                      <p className="text-xs text-slate-300">{char.name}</p>
                      <p className="text-[11px] text-amber-300 font-semibold mt-0.5">
                        Arrived {formatArrivalIST(entry.arrivalTime)} IST
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10 text-slate-300">
                    <span className="truncate">{entry.chipsChoice}</span>
                    <span className="font-bold text-emerald-300 shrink-0">{entry.xp} XP</span>
                  </div>
                </motion.div>
              );
            })}
          </section>

          {/* Remaining Finishers */}
          {remaining.length > 0 && (
            <section className="game-panel p-5 sm:p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Remaining Finishers</h2>
              <div className="space-y-2.5">
                <AnimatePresence>
                  {remaining.map((entry) => {
                    const char = getCharacterById(entry.characterId);
                    const isMe = player?.playerId === entry.playerId;
                    return (
                      <motion.div
                        key={entry.playerId}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                          isMe
                            ? 'border-amber-400/50 bg-amber-500/10'
                            : 'border-white/10 bg-black/25'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-display text-sm font-bold text-slate-300 w-8 text-center">
                            #{entry.arrivalRank}
                          </span>
                          <CharacterAvatar character={char} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {entry.name} {isMe ? '(You)' : ''}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {char.name} · {entry.chipsChoice}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-xs font-semibold text-emerald-300">
                            {formatArrivalIST(entry.arrivalTime)} IST
                          </p>
                          <p className="text-[11px] text-slate-400">{entry.xp} XP</p>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
