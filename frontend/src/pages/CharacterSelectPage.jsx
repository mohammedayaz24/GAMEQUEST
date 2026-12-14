import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Compass, Cookie, Sparkles, Zap } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import CharacterAvatar from '../components/game/CharacterAvatar';
import CharacterPreviewStage3D from '../components/three/CharacterPreviewStage3D';

function StatBar({ label, value, colorClass }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-semibold text-slate-200">{value}</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export default function CharacterSelectPage() {
  const [selected, setSelected] = useState(CHARACTERS[0]);
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            3D Walkable Hero Roster
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Choose Your Quest Character
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Rotate and preview Idle, Walk, and Run animations for all 12 3D characters before
            registering.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Character Grid */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 self-start">
          {CHARACTERS.map((char) => {
            const isSelected = selected.id === char.id;
            return (
              <button
                key={char.id}
                type="button"
                onClick={() => setSelected(char)}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                    : 'border-white/10 bg-[#121826]/70 hover:border-white/25 hover:bg-[#161e30]'
                }`}
              >
                <CharacterAvatar character={char} size="md" selected={isSelected} />
                <p className="mt-3 font-display text-sm font-bold text-white">{char.name}</p>
                <p className="text-[11px] text-slate-400">{char.role}</p>
                <p className="text-[10px] font-mono text-amber-300/80 mt-0.5">{char.id}</p>
              </button>
            );
          })}
        </div>

        {/* Selected 3D Character Inspector Panel */}
        <div className="lg:col-span-5">
          <div className="game-panel p-5 sm:p-6 sticky top-24 space-y-5">
            <CharacterPreviewStage3D character={selected} initialAnimation="Idle" heightClass="h-64" />

            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  <Sparkles className="h-3 w-3" />
                  {selected.role}
                </span>
                <h2 className="font-display text-2xl font-bold text-white">{selected.name}</h2>
              </div>
              <span className="rounded-xl border border-white/10 bg-white/5 px-3 py-1 font-mono text-xs text-slate-300">
                #{selected.id}
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{selected.tagline}</p>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <StatBar label="Race Speed" value={selected.stats.speed} colorClass="bg-amber-400" />
              <StatBar
                label="Chaat Crafting"
                value={selected.stats.snackSkill}
                colorClass="bg-emerald-400"
              />
              <StatBar
                label="Vellore Navigation"
                value={selected.stats.navigation}
                colorClass="bg-sky-400"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-slate-400 pt-1">
              <div className="rounded-xl bg-white/5 p-2">
                <Zap className="h-3.5 w-3.5 mx-auto mb-1 text-amber-400" />
                3D GLB Rig
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <Compass className="h-3.5 w-3.5 mx-auto mb-1 text-sky-400" />
                Walks on Map
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <Cookie className="h-3.5 w-3.5 mx-auto mb-1 text-emerald-400" />
                Chaat Ready
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/register?character=${selected.id}`)}
              className="game-btn-primary w-full"
            >
              Select {selected.name} & Register
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
