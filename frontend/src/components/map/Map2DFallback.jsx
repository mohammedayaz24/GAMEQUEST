import { useMemo } from 'react';
import { Flag, Navigation } from 'lucide-react';
import { getCharacterById } from '../../data/characters';
import { formatDistance } from '../../utils/geo';
import { getVehicleVisual } from './vehicleIcons';

/**
 * Pure 2D SVG/HTML fallback radar map used when WebGL/MapLibre is unavailable
 * or when the user prefers ultra-lightweight 2D Eco mode on older Android devices.
 */
export default function Map2DFallback({
  startCoords,
  destCoords,
  routeGeometry,
  locations = [],
  playerRoutes = [],
  convoys = [],
  mapFilter = 'all',
  currentPlayerId,
  geofenceRadiusMeters = 120,
  onSelectConvoy,
}) {
  const confirmedMemberSet = useMemo(() => {
    const set = new Set();
    convoys.forEach((c) => {
      if ((c.confirmedCount || 0) >= 2) {
        c.members.forEach((m) => {
          if (m.confirmedTogether) set.add(m.playerId);
        });
      }
    });
    return set;
  }, [convoys]);

  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      if (mapFilter === 'reached') return loc.playerStatus === 'Reached Destination';
      if (mapFilter === 'convoys') return false;
      if (mapFilter === 'individual') return true;
      return !confirmedMemberSet.has(loc.playerId);
    });
  }, [locations, mapFilter, confirmedMemberSet]);

  const filteredConvoys = useMemo(() => {
    if (mapFilter === 'individual' || mapFilter === 'reached') return [];
    if (mapFilter === 'convoys') return convoys;
    return convoys.filter((c) => (c.confirmedCount || 0) >= 2);
  }, [convoys, mapFilter]);
  const bounds = useMemo(() => {
    const lats = [
      startCoords.lat,
      destCoords.lat,
      ...locations.map((l) => l.latitude),
      ...convoys.map((c) => c.centroid.latitude),
    ];
    const lngs = [
      startCoords.lng,
      destCoords.lng,
      ...locations.map((l) => l.longitude),
      ...convoys.map((c) => c.centroid.longitude),
    ];
    return {
      minLat: Math.min(...lats) - 0.003,
      maxLat: Math.max(...lats) + 0.003,
      minLng: Math.min(...lngs) - 0.003,
      maxLng: Math.max(...lngs) + 0.003,
    };
  }, [startCoords, destCoords, locations, convoys]);

  const project = (lat, lng) => {
    const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng || 0.01)) * 100;
    const y = (1 - (lat - bounds.minLat) / (bounds.maxLat - bounds.minLat || 0.01)) * 100;
    return {
      x: Math.min(94, Math.max(6, x)),
      y: Math.min(92, Math.max(8, y)),
    };
  };

  const startPos = project(startCoords.lat, startCoords.lng);
  const destPos = project(destCoords.lat, destCoords.lng);

  const toPoints = (coords = []) =>
    coords
      .map(([lng, lat]) => {
        const p = project(lat, lng);
        return `${p.x},${p.y}`;
      })
      .join(' ');

  const baseRoutePoints = useMemo(() => {
    return toPoints(
      routeGeometry?.coordinates || [
        [startCoords.lng, startCoords.lat],
        [destCoords.lng, destCoords.lat],
      ]
    );
  }, [routeGeometry, startCoords, destCoords, bounds]);

  return (
    <div className="relative h-[440px] sm:h-[560px] w-full rounded-2xl border border-white/10 bg-[#0d1422] overflow-hidden">
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.18) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <polyline
          fill="none"
          stroke="#38BDF8"
          strokeWidth="0.6"
          strokeDasharray="2 1.5"
          strokeOpacity="0.4"
          points={baseRoutePoints}
        />
        {playerRoutes.map((r) => (
          <polyline
            key={r.playerId}
            fill="none"
            stroke={r.routeColor || '#EF4444'}
            strokeWidth={r.playerId === currentPlayerId ? '1.2' : '0.8'}
            strokeOpacity="0.9"
            points={toPoints(r.geometry?.coordinates)}
          />
        ))}
        <circle
          cx={destPos.x}
          cy={destPos.y}
          r="5"
          fill="rgba(16,185,129,0.18)"
          stroke="#10B981"
          strokeWidth="0.5"
        />
      </svg>

      {/* Start Pin */}
      <div
        style={{ left: `${startPos.x}%`, top: `${startPos.y}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
      >
        <div className="h-7 w-7 rounded-full border border-amber-400 bg-amber-500/25 flex items-center justify-center text-amber-300 shadow">
          <Navigation className="h-3.5 w-3.5" />
        </div>
        <span className="mt-1 rounded bg-[#0B0F17]/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
          Vellore New Bus Stand
        </span>
      </div>

      {/* Destination Pin */}
      <div
        style={{ left: `${destPos.x}%`, top: `${destPos.y}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
      >
        <div className="h-8 w-8 rounded-full border-2 border-emerald-400 bg-emerald-500/30 flex items-center justify-center text-emerald-200 shadow-lg animate-pulse">
          <Flag className="h-4 w-4" />
        </div>
        <span className="mt-1 rounded bg-[#0B0F17]/90 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
          Periyar Park ({geofenceRadiusMeters}m)
        </span>
      </div>

      {/* Individual Player Markers */}
      {filteredLocations.map((loc) => {
        const pos = project(loc.latitude, loc.longitude);
        const char = getCharacterById(loc.characterId);
        const isMe = loc.playerId === currentPlayerId;
        return (
          <div
            key={loc.playerId}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-500 z-10"
          >
            <div
              style={{
                borderColor: isMe ? '#F59E0B' : loc.routeColor || char.primaryColor,
                boxShadow: `0 0 14px ${char.primaryColor}80`,
              }}
              className="h-9 w-9 rounded-full border-2 bg-[#0B0F17] flex items-center justify-center text-base"
            >
              {char.emoji}
            </div>
            <span className="mt-1 rounded-md border border-white/15 bg-[#0B0F17]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
              {loc.name} · {formatDistance(loc.remainingDistanceMeters)} · {loc.progressPercent ?? 0}%
            </span>
          </div>
        );
      })}

      {/* Convoy Markers */}
      {filteredConvoys.map((convoy) => {
        const pos = project(convoy.centroid.latitude, convoy.centroid.longitude);
        const vis = getVehicleVisual(convoy.vehicleType);
        return (
          <button
            key={convoy.convoyId}
            type="button"
            onClick={() => onSelectConvoy && onSelectConvoy(convoy.convoyId)}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20"
          >
            <div
              style={{ borderColor: vis.accent }}
              className="h-11 w-11 rounded-2xl border-2 bg-[#0B0F17] flex items-center justify-center text-xl shadow-xl relative"
            >
              <span>{vis.emoji}</span>
              <span
                style={{ backgroundColor: vis.accent }}
                className="absolute -top-2 -right-2 rounded-full px-1.5 text-[10px] font-bold text-slate-950"
              >
                {convoy.memberCount}
              </span>
            </div>
            <span className="mt-1 rounded-md border border-white/15 bg-[#0B0F17]/95 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
              {vis.label} · {convoy.groupProgressPercent}%
            </span>
          </button>
        );
      })}

      <div className="absolute top-3 left-3 rounded-xl border border-white/10 bg-[#0B0F17]/85 px-3 py-1.5 text-[11px] text-sky-300">
        2D Eco Radar Mode · Coloured Routes & Convoys
      </div>
    </div>
  );
}
