import { CheckCircle2, MapPin, ShieldOff, Users } from 'lucide-react';
import { getCharacterById } from '../../data/characters';
import { formatDistance } from '../../utils/geo';
import { getVehicleVisual } from './vehicleIcons';
import Vehicle3DPreview from '../three/Vehicle3DPreview';

export default function ConvoyPanel({
  convoys = [],
  selectedConvoyId,
  onSelectConvoy,
  currentPlayer,
  onConfirmTogether,
  onToggleOptOut,
  onFocusConvoy,
  busyAction,
}) {
  const selectedConvoy =
    convoys.find((c) => c.convoyId === selectedConvoyId) || convoys[0] || null;

  const isMemberOfSelected =
    selectedConvoy &&
    currentPlayer &&
    selectedConvoy.memberIds.includes(currentPlayer.playerId);

  const alreadyConfirmedSelected =
    isMemberOfSelected && currentPlayer?.convoyConfirmedId === selectedConvoy?.convoyId;

  return (
    <div className="game-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400">
            Proximity Grouping (≤10m)
          </p>
          <h2 className="font-display text-lg font-bold text-white">
            Active Convoys ({convoys.length})
          </h2>
        </div>

        {currentPlayer && (
          <button
            type="button"
            disabled={busyAction}
            onClick={() => onToggleOptOut(!currentPlayer.convoyOptOut)}
            className={`rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
              currentPlayer.convoyOptOut
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <ShieldOff className="h-3 w-3 inline mr-1" />
            {currentPlayer.convoyOptOut ? 'Opted Out (Tap to Join)' : 'Opt Out of Convoys'}
          </button>
        )}
      </div>

      {convoys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-5 text-center text-xs text-slate-400 space-y-1">
          <Users className="h-5 w-5 mx-auto text-slate-500" />
          <p>No active convoys yet.</p>
          <p>When 2+ players stay within 10m with reliable GPS, a shared vehicle appears here.</p>
        </div>
      ) : (
        <>
          {/* Convoy Selector Chips */}
          <div className="flex flex-wrap gap-2">
            {convoys.map((c) => {
              const vis = getVehicleVisual(c.vehicleType);
              const active = selectedConvoy?.convoyId === c.convoyId;
              return (
                <button
                  key={c.convoyId}
                  type="button"
                  onClick={() => onSelectConvoy(c.convoyId)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>{vis.emoji}</span>
                  <span>{c.convoyId}</span>
                  <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[10px]">
                    {c.memberCount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detailed Convoy Card */}
          {selectedConvoy && (
            <div className="rounded-2xl border border-white/10 bg-black/30 p-4 space-y-4">
              <div className="flex items-center gap-3.5">
                <Vehicle3DPreview vehicleType={selectedConvoy.vehicleType} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-amber-500/20 border border-amber-400/30 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                      {selectedConvoy.convoyId}
                    </span>
                    <span className="text-xs font-semibold text-sky-300">
                      {selectedConvoy.vehicleLabel}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white">
                    {selectedConvoy.memberCount} Explorers Travelling Nearby
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Destination: <strong className="text-slate-200">{selectedConvoy.destination}</strong>
                  </p>
                </div>
              </div>

              {/* Group Progress Bar */}
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Group Progress</span>
                  <span className="font-bold text-emerald-300">
                    {selectedConvoy.groupProgressPercent}% ·{' '}
                    {formatDistance(selectedConvoy.remainingDistanceMeters)} left
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${selectedConvoy.groupProgressPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <span className="text-slate-400 block">Average Location</span>
                  <span className="font-mono text-slate-200">
                    {selectedConvoy.centroid.latitude.toFixed(5)},{' '}
                    {selectedConvoy.centroid.longitude.toFixed(5)}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <span className="text-slate-400 block">Confirmed Together</span>
                  <span className="font-semibold text-emerald-300">
                    {selectedConvoy.confirmedCount} / {selectedConvoy.memberCount} confirmed
                  </span>
                </div>
              </div>

              {/* Member Roster */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Convoy Members
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedConvoy.members.map((m) => {
                    const char = getCharacterById(m.characterId);
                    return (
                      <span
                        key={m.playerId}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200"
                      >
                        <span>{char.emoji}</span>
                        <span>{m.name}</span>
                        {m.confirmedTogether && (
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" title="Confirmed riding together" />
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onFocusConvoy(selectedConvoy)}
                  className="game-btn-secondary py-2 px-3 text-xs"
                >
                  <MapPin className="h-3.5 w-3.5 text-sky-400" />
                  Focus Convoy
                </button>

                {isMemberOfSelected && (
                  <button
                    type="button"
                    disabled={busyAction || alreadyConfirmedSelected}
                    onClick={() => onConfirmTogether(selectedConvoy.convoyId)}
                    className="game-btn-primary py-2 px-3 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {alreadyConfirmedSelected
                      ? 'Confirmed Together'
                      : 'Confirm Travelling Together'}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
