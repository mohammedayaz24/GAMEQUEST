import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Cookie,
  Link2,
  MapPin,
  Radio,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { usePlayer } from '../context/PlayerContext';
import { getCharacterById } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';
import AchievementBadge, { BADGE_CATALOG } from '../components/game/AchievementBadge';

function formatIST(dateValue) {
  if (!dateValue) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateValue));
}

function getLevelInfo(xp = 100) {
  const level = Math.floor(xp / 150) + 1;
  const titles = ['Quest Rookie', 'Trailblazer', 'Vellore Pathfinder', 'Park Legend', 'Chaat Champion'];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  const currentFloor = (level - 1) * 150;
  const nextCap = level * 150;
  const pct = Math.min(100, Math.round(((xp - currentFloor) / (nextCap - currentFloor)) * 100));
  return { level, title, nextCap, pct };
}

export default function ProfilePage() {
  const { player, setPlayer, achievements, refreshPlayer } = usePlayer();
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!player) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-10">
        <div className="game-panel p-6 sm:p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">No Player Pass Found</h1>
          <p className="text-sm text-slate-400">
            Register with your name, character, and chips packet to generate your CHIPS QUEST pass.
          </p>
          <Link to="/register" className="game-btn-primary">
            Register Now
          </Link>
        </div>
      </div>
    );
  }

  const character = getCharacterById(player.characterId);
  const isReady = player.playerStatus === 'Ready';
  const xpInfo = getLevelInfo(player.xp || 100);

  async function handleToggleReady() {
    setUpdating(true);
    setFeedback('');
    try {
      const nextStatus = isReady ? 'Registered' : 'Ready';
      const res = await api.patch(`/players/${player.playerId}/status`, {
        playerStatus: nextStatus,
      });
      setPlayer({ ...res.data.player, sessionToken: player.sessionToken });
      setFeedback(`Status updated to ${nextStatus}`);
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Failed to update status.');
    } finally {
      setUpdating(false);
    }
  }

  async function handleCopyPassLink() {
    if (!player?.playerId || !player?.sessionToken) return;
    const url = `${window.location.origin}/profile#restore=${encodeURIComponent(
      `${player.playerId}.${player.sessionToken}`
    )}`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Pass recovery link copied! Open it on any browser (e.g., Chrome) to restore your player.');
    } catch {
      setFeedback(`Save this Pass Link: ${url}`);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      {/* Player Pass Card */}
      <div className="game-panel p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CharacterAvatar character={character} size="lg" selected />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                  {player.playerId}
                </span>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                  Lv.{xpInfo.level} {xpInfo.title}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                {player.name}
              </h1>
              <p className="text-xs text-slate-400">
                {character.name} · {character.role}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {player.playerStatus !== 'Reached Destination' && (
              <button
                type="button"
                disabled={updating}
                onClick={handleToggleReady}
                className={isReady ? 'game-btn-secondary' : 'game-btn-primary'}
              >
                <CheckCircle2 className="h-4 w-4" />
                {updating ? 'Updating...' : isReady ? 'Set Not Ready' : 'Ready for Quest'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPassLink}
              className="game-btn-secondary px-3.5"
              title="Copy link to restore this player on another browser or phone"
            >
              <Link2 className="h-4 w-4 text-sky-400" />
              Copy Pass Link
            </button>
            <button
              type="button"
              onClick={refreshPlayer}
              className="game-btn-secondary px-3.5"
              title="Sync profile from MongoDB"
            >
              Sync
            </button>
          </div>
        </div>

        {/* XP Level Bar */}
        <div className="rounded-xl border border-white/10 bg-black/25 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-300">{player.xp || 100} XP Earned</span>
            <span className="text-slate-400">Next Level: {xpInfo.nextCap} XP</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${xpInfo.pct}%` }}
            />
          </div>
        </div>

        {feedback && (
          <p className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
            {feedback}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <Cookie className="h-3.5 w-3.5 text-amber-400" />
              Chips Choice
            </p>
            <p className="font-semibold text-white">{player.chipsChoice}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              Current Status
            </p>
            <p className="font-semibold text-white">{player.playerStatus}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              GPS Sharing
            </p>
            <p className="font-semibold text-white">
              {player.locationSharingEnabled ? 'Active' : 'Disabled'}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              Registered At (IST)
            </p>
            <p className="font-semibold text-white">{formatIST(player.registrationTime)}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Arrival Rank
            </p>
            <p className="font-semibold text-white">
              {player.arrivalRank ? `#${player.arrivalRank}` : 'Not arrived yet'}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
              <MapPin className="h-3.5 w-3.5 text-emerald-400" />
              Arrival Time (IST)
            </p>
            <p className="font-semibold text-white">{formatIST(player.arrivalTime)}</p>
          </div>
        </div>
      </div>

      {/* Achievement Badges Grid */}
      <div className="game-panel p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-400" />
            Achievement Badges ({achievements.length} / {BADGE_CATALOG.length})
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {BADGE_CATALOG.map((badge) => {
            const unlockedRecord = achievements.find((a) => a.achievementType === badge.type);
            async function handleCopyPassLink() {
    if (!player?.playerId || !player?.sessionToken) return;
    const url = `${window.location.origin}/profile#restore=${encodeURIComponent(
      `${player.playerId}.${player.sessionToken}`
    )}`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Pass recovery link copied! Open it on any browser (e.g., Chrome) to restore your player.');
    } catch {
      setFeedback(`Save this Pass Link: ${url}`);
    }
  }

  return (
              <AchievementBadge
                key={badge.type}
                badge={badge}
                unlockedRecord={unlockedRecord}
              />
            );
          })}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-3">
        <Link to="/lobby" className="game-btn-primary">
          <Users className="h-4 w-4" />
          Open Multiplayer Lobby
        </Link>
        <Link to="/map" className="game-btn-secondary">
          <MapPin className="h-4 w-4" />
          Go to Live 3D Map
        </Link>
      </div>
    </div>
  );
}
