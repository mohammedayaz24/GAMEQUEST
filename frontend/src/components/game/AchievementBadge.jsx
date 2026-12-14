import { Award, Compass, Cookie, Crown, Lock, Sparkles } from 'lucide-react';

export const BADGE_CATALOG = [
  {
    type: 'Early Bird',
    xp: 50,
    description: 'Joined the CHIPS QUEST squad early before race departure.',
    icon: Sparkles,
    color: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  },
  {
    type: 'Explorer',
    xp: 100,
    description: 'Shared live GPS coordinates on the Vellore 3D adventure map.',
    icon: Compass,
    color: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    type: 'Chips Collector',
    xp: 75,
    description: 'Contributed your chips packet to the viral chips chaat bowl.',
    icon: Cookie,
    color: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  },
  {
    type: 'First Arrival',
    xp: 250,
    description: 'First explorer verified inside the Periyar Park geofence.',
    icon: Crown,
    color: 'border-yellow-400/50 bg-yellow-500/20 text-yellow-200',
  },
];

export default function AchievementBadge({ badge, unlockedRecord }) {
  const Icon = badge.icon || Award;
  const unlocked = Boolean(unlockedRecord);

  return (
    <div
      className={`rounded-2xl border p-4 transition-all ${
        unlocked
          ? badge.color
          : 'border-white/10 bg-black/25 text-slate-500 opacity-75'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="h-9 w-9 rounded-xl border border-current/30 bg-black/25 flex items-center justify-center">
          {unlocked ? <Icon className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        </div>
        <span className="rounded-full bg-black/35 px-2 py-0.5 text-[11px] font-bold">
          +{badge.xp} XP
        </span>
      </div>

      <h3 className={`mt-3 font-display text-sm font-bold ${unlocked ? 'text-white' : 'text-slate-300'}`}>
        {badge.type}
      </h3>
      <p className="mt-1 text-xs leading-relaxed opacity-85">{badge.description}</p>
    </div>
  );
}
