import { Check, Compass, Cookie, Flag, Users, Utensils } from 'lucide-react';
import { useEvent } from '../../context/EventContext';

const STAGES = [
  { id: 'gather', label: 'Gather @ Bus Stand', icon: Users },
  { id: 'race', label: 'Live GPS Race', icon: Compass },
  { id: 'park', label: 'Periyar Park Arrival', icon: Flag },
  { id: 'chaat', label: 'Chips Chaat Prep', icon: Cookie },
  { id: 'lunch', label: '1:00 PM Lunch', icon: Utensils },
];

export default function EventProgressBar() {
  const { eventState } = useEvent();

  let activeStep = 0;
  if (eventState?.eventStatus === 'Active') activeStep = 1;
  if ((eventState?.arrivedCount || 0) > 0) activeStep = 2;
  if (eventState?.lunchOrderingEnabled) activeStep = 4;
  if (eventState?.eventStatus === 'Completed') activeStep = 5;

  const pct = Math.min(100, Math.round(((activeStep + 1) / STAGES.length) * 100));

  return (
    <div className="game-panel p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wider text-amber-400">
          Quest Progress · {eventState?.eventStatus || 'Scheduled'}
        </span>
        <span className="text-slate-400">
          Stage {Math.min(activeStep + 1, STAGES.length)} of {STAGES.length}
        </span>
      </div>

      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const done = idx < activeStep;
          const current = idx === activeStep;
          return (
            <div
              key={stage.id}
              className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 text-[11px] font-medium ${
                done
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : current
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-black/20 text-slate-400'
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" /> : <Icon className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{stage.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
