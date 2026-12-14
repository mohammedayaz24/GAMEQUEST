import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { EVENT_INFO } from '../../data/eventSchedule';

function computeTimeParts(targetIso) {
  const targetMs = new Date(targetIso).getTime();
  const diff = Math.max(0, targetMs - Date.now());

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return { diff, days, hours, minutes, seconds };
}

export default function CountdownTimer({ targetIso = EVENT_INFO.gatherIso, label = 'Quest Kickoff (IST)' }) {
  const [parts, setParts] = useState(() => computeTimeParts(targetIso));

  useEffect(() => {
    const id = setInterval(() => {
      setParts(computeTimeParts(targetIso));
    }, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const blocks = [
    { label: 'Days', value: parts.days },
    { label: 'Hrs', value: parts.hours },
    { label: 'Min', value: parts.minutes },
    { label: 'Sec', value: parts.seconds },
  ];

  return (
    <div className="game-panel p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
          <Clock className="h-3.5 w-3.5" />
          {label}
        </span>
        <span className="text-[11px] text-slate-400">15 Dec 2026 · 10:00 AM IST</span>
      </div>

      {parts.diff === 0 ? (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-center">
          <p className="font-display text-sm font-bold text-emerald-300">
            QUEST TIME IS LIVE — HEAD TO VELLORE NEW BUS STAND!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {blocks.map((block) => (
            <div
              key={block.label}
              className="rounded-xl border border-white/10 bg-black/30 px-2 py-2.5 text-center"
            >
              <span className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums block">
                {String(block.value).padStart(2, '0')}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                {block.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
