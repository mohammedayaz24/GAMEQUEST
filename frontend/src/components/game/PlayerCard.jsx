import { motion } from 'framer-motion';
import { Cookie, MapPin, Radio, Trophy } from 'lucide-react';
import { getCharacterById } from '../../data/characters';
import CharacterAvatar from './CharacterAvatar';

const STATUS_BADGE = {
  Registered: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  Ready: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  Travelling: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  'Reached Destination': 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  Disconnected: 'border-rose-400/30 bg-rose-500/10 text-rose-300',
};

export default function PlayerCard({ player, isCurrentUser = false }) {
  const character = getCharacterById(player.characterId);
  const badgeStyle = STATUS_BADGE[player.playerStatus] || STATUS_BADGE.Registered;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.22 }}
      className={`game-panel p-4 flex flex-col justify-between gap-3 ${
        isCurrentUser ? 'border-amber-400/50 bg-amber-500/[0.06]' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <CharacterAvatar character={character} size="md" selected={isCurrentUser} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-base font-bold text-white truncate">
                {player.name}
              </h3>
              {isCurrentUser && (
                <span className="rounded-md bg-amber-500/20 border border-amber-400/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  YOU
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 truncate">
              {character.name} · {player.playerId}
            </p>
          </div>
        </div>

        {player.arrivalRank && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-1 text-xs font-bold text-amber-300 shrink-0">
            <Trophy className="h-3.5 w-3.5" />#{player.arrivalRank}
          </span>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex items-center gap-2 text-xs text-slate-300">
        <Cookie className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span className="truncate">{player.chipsChoice}</span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}>
          {player.playerStatus}
        </span>

        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            player.locationSharingEnabled ? 'text-emerald-400' : 'text-slate-500'
          }`}
        >
          {player.locationSharingEnabled ? (
            <>
              <Radio className="h-3 w-3 animate-pulse" />
              GPS Live
            </>
          ) : (
            <>
              <MapPin className="h-3 w-3" />
              GPS Off
            </>
          )}
        </span>
      </div>
    </motion.div>
  );
}
