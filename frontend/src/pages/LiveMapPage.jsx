import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Flag,
  Layers,
  Lock,
  Maximize2,
  Navigation,
  Radio,
  ShieldAlert,
  Square,
  Trophy,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { authenticateSocket, getSocket } from '../services/socket';
import { useEvent } from '../context/EventContext';
import { usePlayer } from '../context/PlayerContext';
import { getCharacterById } from '../data/characters';
import {
  calculateDistanceMeters,
  formatDistance,
  formatEta,
  ROUTE_LEGEND,
} from '../utils/geo';
import LiveMap3D from '../components/map/LiveMap3D';
import Map2DFallback from '../components/map/Map2DFallback';
import MapBeacon3D from '../components/three/MapBeacon3D';
import ConvoyPanel from '../components/map/ConvoyPanel';

const WEAK_GPS_ACCURACY_METERS = 80;
const MIN_EMIT_INTERVAL_MS = 3500;
const MIN_MOVE_METERS = 12;

const MAP_FILTERS = [
  { id: 'all', label: 'All Players' },
  { id: 'individual', label: 'Individual' },
  { id: 'convoys', label: 'Convoys Only' },
  { id: 'reached', label: 'Reached Park' },
];

export default function LiveMapPage() {
  const { eventConfig } = useEvent();
  const { player, setPlayer } = usePlayer();

  const [players, setPlayers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [playerRoutes, setPlayerRoutes] = useState([]);
  const [convoys, setConvoys] = useState([]);
  const [selectedConvoyId, setSelectedConvoyId] = useState(null);
  const [routeGeometry, setRouteGeometry] = useState(null);

  const [mode3D, setMode3D] = useState(true);
  const [usePure2DFallback, setUsePure2DFallback] = useState(false);
  const [mapFilter, setMapFilter] = useState('all');

  const [sharing, setSharing] = useState(false);
  const [myCoords, setMyCoords] = useState(null);
  const [gpsError, setGpsError] = useState('');
  const [arrivalBanner, setArrivalBanner] = useState('');
  const [convoyToast, setConvoyToast] = useState('');
  const [focusTarget, setFocusTarget] = useState(null);
  const [fitBoundsNonce, setFitBoundsNonce] = useState(0);
  const [busyConvoyAction, setBusyConvoyAction] = useState(false);

  const watchIdRef = useRef(null);
  const lastEmitRef = useRef({ time: 0, lat: null, lng: null });

  const startCoords = eventConfig.startCoords;
  const destCoords = eventConfig.destCoords;

  const showConvoyToast = useCallback((msg) => {
    setConvoyToast(msg);
    setTimeout(() => setConvoyToast(''), 4500);
  }, []);

  // Load initial roster, base corridor, live locations, individual routes, and convoys
  useEffect(() => {
    let active = true;

    api
      .get('/players')
      .then((res) => active && setPlayers(res.data.players || []))
      .catch(() => {});

    api
      .get('/event/route')
      .then((res) => active && setRouteGeometry(res.data.geometry || null))
      .catch(() => {});

    if (player?.playerId) {
      api
        .get('/locations')
        .then((res) => active && setLocations(res.data.locations || []))
        .catch(() => {});

      api
        .get('/locations/routes')
        .then((res) => active && setPlayerRoutes(res.data.routes || []))
        .catch(() => {});

      api
        .get('/locations/convoys')
        .then((res) => active && setConvoys(res.data.convoys || []))
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [player?.playerId]);

  // Listen for live Socket.IO location, route, progress, and convoy updates
  useEffect(() => {
    if (!player?.playerId) return undefined;
    const socket = getSocket();

    const onLocationUpdated = (loc) => {
      setLocations((prev) => {
        const exists = prev.some((item) => item.playerId === loc.playerId);
        return exists
          ? prev.map((item) => (item.playerId === loc.playerId ? loc : item))
          : [...prev, loc];
      });
    };

    const onLocationStopped = ({ playerId: stoppedId }) => {
      setLocations((prev) => prev.filter((item) => item.playerId !== stoppedId));
      setPlayerRoutes((prev) => prev.filter((r) => r.playerId !== stoppedId));
    };

    const onRouteUpdated = (nav) => {
      if (!nav?.playerId) return;
      setPlayerRoutes((prev) => {
        const exists = prev.some((r) => r.playerId === nav.playerId);
        return exists ? prev.map((r) => (r.playerId === nav.playerId ? nav : r)) : [...prev, nav];
      });
    };

    const onRouteProgress = (prog) => {
      if (!prog?.playerId) return;
      setLocations((prev) =>
        prev.map((loc) =>
          loc.playerId === prog.playerId
            ? {
                ...loc,
                progressPercent: prog.progressPercent,
                routeColor: prog.routeColor,
                remainingDistanceMeters: prog.remainingDistanceMeters,
                estimatedTravelSeconds: prog.estimatedTravelSeconds,
              }
            : loc
        )
      );
      setPlayerRoutes((prev) =>
        prev.map((r) =>
          r.playerId === prog.playerId
            ? {
                ...r,
                progressPercent: prog.progressPercent,
                routeColor: prog.routeColor,
                remainingDistanceMeters: prog.remainingDistanceMeters,
                estimatedTravelSeconds: prog.estimatedTravelSeconds,
              }
            : r
        )
      );
    };

    const onConvoyCreated = (convoy) => {
      setConvoys((prev) => [...prev.filter((c) => c.convoyId !== convoy.convoyId), convoy]);
      showConvoyToast(`New ${convoy.vehicleLabel} formed (${convoy.convoyId})!`);
    };

    const onConvoyUpdated = (convoy) => {
      setConvoys((prev) => {
        const exists = prev.some((c) => c.convoyId === convoy.convoyId);
        return exists
          ? prev.map((c) => (c.convoyId === convoy.convoyId ? convoy : c))
          : [...prev, convoy];
      });
    };

    const onConvoyMerged = ({ convoy, mergedFromIds = [] }) => {
      setConvoys((prev) => {
        const filtered = prev.filter(
          (c) => c.convoyId !== convoy.convoyId && !mergedFromIds.includes(c.convoyId)
        );
        return [...filtered, convoy];
      });
      showConvoyToast(`Convoys merged into ${convoy.convoyId} (${convoy.memberCount} players)!`);
    };

    const onConvoySplit = ({ sourceConvoyId, convoys: splitList = [] }) => {
      setConvoys((prev) => {
        const splitIds = new Set(splitList.map((c) => c.convoyId));
        const kept = prev.filter(
          (c) => c.convoyId !== sourceConvoyId && !splitIds.has(c.convoyId)
        );
        return [...kept, ...splitList];
      });
      showConvoyToast(`Convoy ${sourceConvoyId} split into ${splitList.length} groups.`);
    };

    const onConvoyDeleted = ({ convoyId }) => {
      setConvoys((prev) => prev.filter((c) => c.convoyId !== convoyId));
    };

    const onPlayerUpdated = (updatedPlayer) => {
      setPlayers((prev) => {
        const exists = prev.some((p) => p.playerId === updatedPlayer.playerId);
        return exists
          ? prev.map((p) => (p.playerId === updatedPlayer.playerId ? updatedPlayer : p))
          : [...prev, updatedPlayer];
      });
      if (updatedPlayer.playerId === player.playerId) {
        setPlayer({ ...updatedPlayer, sessionToken: player.sessionToken });
      }
    };

    const onPlayerReached = (evt) => {
      if (!evt?.player) return;
      if (evt.player.playerId === player.playerId) {
        setArrivalBanner(
          `You reached Periyar Park in #${evt.arrivalRank} place! View the Leaderboard!`
        );
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
      } else {
        setArrivalBanner(`${evt.player.name} just arrived at Periyar Park (#${evt.arrivalRank})!`);
      }
    };

    socket.on('player:locationUpdated', onLocationUpdated);
    socket.on('location:updated', onLocationUpdated);
    socket.on('location:stopped', onLocationStopped);
    socket.on('route:updated', onRouteUpdated);
    socket.on('route:recalculated', onRouteUpdated);
    socket.on('route:progress', onRouteProgress);
    socket.on('convoy:created', onConvoyCreated);
    socket.on('convoy:updated', onConvoyUpdated);
    socket.on('convoy:merged', onConvoyMerged);
    socket.on('convoy:split', onConvoySplit);
    socket.on('convoy:deleted', onConvoyDeleted);
    socket.on('player:updated', onPlayerUpdated);
    socket.on('player:joined', onPlayerUpdated);
    socket.on('player:reached', onPlayerReached);

    return () => {
      socket.off('player:locationUpdated', onLocationUpdated);
      socket.off('location:updated', onLocationUpdated);
      socket.off('location:stopped', onLocationStopped);
      socket.off('route:updated', onRouteUpdated);
      socket.off('route:recalculated', onRouteUpdated);
      socket.off('route:progress', onRouteProgress);
      socket.off('convoy:created', onConvoyCreated);
      socket.off('convoy:updated', onConvoyUpdated);
      socket.off('convoy:merged', onConvoyMerged);
      socket.off('convoy:split', onConvoySplit);
      socket.off('convoy:deleted', onConvoyDeleted);
      socket.off('player:updated', onPlayerUpdated);
      socket.off('player:joined', onPlayerUpdated);
      socket.off('player:reached', onPlayerReached);
    };
  }, [player?.playerId, player?.sessionToken, setPlayer, showConvoyToast]);

  const stopGpsWatch = useCallback(
    async (notifyServer = true) => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharing(false);

      if (notifyServer && player?.playerId) {
        const socket = getSocket();
        if (socket.connected) {
          socket.emit('location:stop');
        } else {
          api.post('/locations/stop').catch(() => {});
        }
      }
    },
    [player?.playerId]
  );

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Keep stationary GPS sessions alive so friends waiting together don't appear stale
  useEffect(() => {
    if (!sharing || !myCoords) return undefined;
    const heartbeat = setInterval(() => {
      if (Date.now() - lastEmitRef.current.time >= 15000) {
        emitLocation({
          latitude: myCoords.latitude,
          longitude: myCoords.longitude,
          accuracy: myCoords.accuracy,
        });
      }
    }, 5000);
    return () => clearInterval(heartbeat);
  }, [sharing, myCoords]);

  const emitLocation = useCallback((coords) => {
    const { latitude, longitude, accuracy } = coords;
    const now = Date.now();
    const last = lastEmitRef.current;

    const elapsed = now - last.time;
    const movedMeters =
      last.lat !== null
        ? calculateDistanceMeters(last.lat, last.lng, latitude, longitude)
        : Infinity;

    if (elapsed < MIN_EMIT_INTERVAL_MS && movedMeters < MIN_MOVE_METERS) {
      return;
    }

    lastEmitRef.current = { time: now, lat: latitude, lng: longitude };
    const payload = { latitude, longitude, accuracy: Math.round(accuracy || 0) };

    const socket = getSocket();
    if (socket.connected) {
      socket.emit('location:update', payload, (ack) => {
        if (ack && !ack.ok) {
          if (ack.message === 'Unauthorized location emit.') {
            // Re-authenticate socket and fall back to REST so GPS updates never drop
            authenticateSocket();
            api.post('/locations/update', payload).catch((err) => {
              const msg = err?.response?.data?.message;
              if (msg) setGpsError(msg);
            });
            return;
          }
          if (ack.message) setGpsError(ack.message);
        } else if (ack?.accuracyRejected) {
          setGpsError(
            'You appear near Periyar Park, but GPS accuracy is too coarse to verify arrival yet.'
          );
        }
      });
    } else {
      api.post('/locations/update', payload).catch((err) => {
        const msg = err?.response?.data?.message;
        if (msg) setGpsError(msg);
      });
    }
  }, []);

  function handleStartTracking() {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }

    setSharing(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const remaining = calculateDistanceMeters(
          latitude,
          longitude,
          destCoords.lat,
          destCoords.lng
        );
        setMyCoords({ latitude, longitude, accuracy: Math.round(accuracy || 0), remaining });
        setGpsError('');
        emitLocation(position.coords);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission denied. Enable GPS access in your browser site settings and tap Start again.'
          );
          stopGpsWatch(false);
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('GPS position unavailable right now. Move near an open sky and wait a moment.');
        } else if (err.code === err.TIMEOUT) {
          setGpsError('GPS signal timed out. Trying again automatically...');
        } else {
          setGpsError('Unable to read GPS signal.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 12000,
      }
    );
  }

  async function handleConfirmTogether(convoyId) {
    setBusyConvoyAction(true);
    try {
      const res = await api.post(`/locations/convoys/${convoyId}/confirm`);
      if (res.data?.player) {
        setPlayer({ ...res.data.player, sessionToken: player.sessionToken });
      }
      if (res.data?.convoy) {
        setConvoys((prev) =>
          prev.map((c) => (c.convoyId === convoyId ? res.data.convoy : c))
        );
      }
      showConvoyToast(`Confirmed travelling together in ${convoyId}!`);
    } catch (err) {
      showConvoyToast(err?.response?.data?.message || 'Unable to confirm convoy.');
    } finally {
      setBusyConvoyAction(false);
    }
  }

  async function handleToggleOptOut(nextOptOut) {
    if (!player?.playerId) return;
    setBusyConvoyAction(true);
    try {
      const res = await api.patch(`/players/${player.playerId}/convoy-preferences`, {
        convoyOptOut: nextOptOut,
      });
      if (res.data?.player) {
        setPlayer({ ...res.data.player, sessionToken: player.sessionToken });
      }
      if (Array.isArray(res.data?.convoys)) {
        setConvoys(res.data.convoys);
      }
      showConvoyToast(
        nextOptOut
          ? 'Opted out of automatic convoy grouping.'
          : 'Re-enabled automatic convoy grouping.'
      );
    } catch (err) {
      showConvoyToast(err?.response?.data?.message || 'Unable to update convoy preference.');
    } finally {
      setBusyConvoyAction(false);
    }
  }

  const travellingCount = useMemo(
    () => players.filter((p) => p.playerStatus === 'Travelling').length,
    [players]
  );
  const reachedCount = useMemo(
    () => players.filter((p) => p.playerStatus === 'Reached Destination').length,
    [players]
  );

  const sortedLocations = useMemo(() => {
    return [...locations].sort(
      (a, b) => (b.progressPercent ?? 0) - (a.progressPercent ?? 0)
    );
  }, [locations]);

  const myLiveEntry = locations.find((l) => l.playerId === player?.playerId);
  const myRemaining = myLiveEntry?.remainingDistanceMeters ?? myCoords?.remaining ?? null;
  const myProgress = myLiveEntry?.progressPercent ?? 0;
  const myAccuracy = myCoords?.accuracy ?? myLiveEntry?.accuracy ?? null;
  const isWeakSignal = typeof myAccuracy === 'number' && myAccuracy > WEAK_GPS_ACCURACY_METERS;

  if (!player) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-10">
        <div className="game-panel p-6 sm:p-8 text-center space-y-4">
          <div className="h-12 w-12 mx-auto rounded-2xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Participant-Only Live GPS Map
          </h1>
          <p className="text-sm text-slate-300">
            For player privacy, live GPS routes and convoys are shared only with registered squad
            participants and the event admin.
          </p>
          <Link to="/register" className="game-btn-primary">
            Register to Unlock Live Map
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-5">
      {/* Header + GPS Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Individual Road Navigation & Proximity Convoys
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Live 3D Adventure Map
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!sharing ? (
            <button type="button" onClick={handleStartTracking} className="game-btn-primary">
              <Navigation className="h-4 w-4" />
              Start Live GPS Tracking
            </button>
          ) : (
            <button
              type="button"
              onClick={() => stopGpsWatch(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/20 px-5 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/30 transition"
            >
              <Square className="h-4 w-4" />
              Stop Sharing GPS
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!mode3D && !usePure2DFallback) {
                setUsePure2DFallback(true);
              } else if (usePure2DFallback) {
                setUsePure2DFallback(false);
                setMode3D(true);
              } else {
                setMode3D(false);
              }
            }}
            className="game-btn-secondary py-2.5 px-3.5 text-xs"
            title="Switch between 3D Buildings, 2D Map, and 2D Eco Radar"
          >
            <Layers className="h-4 w-4 text-sky-400" />
            {usePure2DFallback ? '2D Radar' : mode3D ? '3D Mode' : '2D Flat'}
          </button>
        </div>
      </div>

      {/* Mandatory Mobile Keep-Open Notice */}
      <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-100 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
        <span>
          <strong>Mobile Race Tip:</strong> Keep this browser tab open and your screen awake while
          travelling. Android/iOS browsers pause background GPS when minimized or closed.
        </span>
      </div>

      {/* Banners */}
      {arrivalBanner && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100 flex items-center justify-between gap-2.5">
          <span className="flex items-center gap-2 font-semibold">
            <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
            {arrivalBanner}
          </span>
          <Link to="/leaderboard" className="font-bold underline shrink-0 text-amber-300">
            Leaderboard
          </Link>
        </div>
      )}

      {convoyToast && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {convoyToast}
        </div>
      )}

      {gpsError && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <span>{gpsError}</span>
        </div>
      )}

      {isWeakSignal && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Weak GPS signal detected (±{myAccuracy}m accuracy). Convoy grouping pauses above ±250m
            to prevent false groups.
          </span>
        </div>
      )}

      {/* Telemetry HUD Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="game-panel p-3.5 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-sky-400" />
            Travelling
          </span>
          <span className="font-display text-lg font-bold text-sky-300">{travellingCount}</span>
        </div>

        <div className="game-panel p-3.5 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Flag className="h-4 w-4 text-emerald-400" />
            Reached Park
          </span>
          <span className="font-display text-lg font-bold text-emerald-300">{reachedCount}</span>
        </div>

        <div className="game-panel p-3.5 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Compass className="h-4 w-4 text-amber-400" />
            Your Route
          </span>
          <span className="font-display text-sm font-bold text-amber-300">
            {formatDistance(myRemaining)} · {myProgress}%
          </span>
        </div>

        <div className="game-panel p-3.5 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Radio className="h-4 w-4 text-emerald-400" />
            Active Convoys
          </span>
          <span className="font-display text-lg font-bold text-white">{convoys.length}</span>
        </div>
      </div>

      {/* Filters & Route Colour Legend */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {MAP_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setMapFilter(f.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                mapFilter === f.id
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="game-panel px-3 py-2 flex flex-wrap items-center gap-2.5 text-[11px]">
          <span className="text-slate-400 font-semibold">Route Progress:</span>
          {ROUTE_LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1 text-slate-200">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Main Map + Side Squad & Convoy Panels */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 relative">
          {usePure2DFallback ? (
            <Map2DFallback
              startCoords={startCoords}
              destCoords={destCoords}
              routeGeometry={routeGeometry}
              locations={locations}
              playerRoutes={playerRoutes}
              convoys={convoys}
              mapFilter={mapFilter}
              currentPlayerId={player.playerId}
              geofenceRadiusMeters={eventConfig.geofenceRadiusMeters}
              onSelectConvoy={setSelectedConvoyId}
            />
          ) : (
            <LiveMap3D
              mode3D={mode3D}
              startCoords={startCoords}
              destCoords={destCoords}
              routeGeometry={routeGeometry}
              locations={locations}
              playerRoutes={playerRoutes}
              convoys={convoys}
              mapFilter={mapFilter}
              currentPlayerId={player.playerId}
              geofenceRadiusMeters={eventConfig.geofenceRadiusMeters}
              focusTarget={focusTarget}
              fitBoundsNonce={fitBoundsNonce}
              onSelectConvoy={setSelectedConvoyId}
            />
          )}

          {/* Camera Controls */}
          {!usePure2DFallback && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFitBoundsNonce((n) => n + 1)}
                className="game-btn-secondary py-2 px-3 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
                Fit All Players & Routes
              </button>
              <button
                type="button"
                onClick={() =>
                  setFocusTarget({
                    lat: destCoords.lat,
                    lng: destCoords.lng,
                    zoom: 16,
                    ts: Date.now(),
                  })
                }
                className="game-btn-secondary py-2 px-3 text-xs"
              >
                <Flag className="h-3.5 w-3.5 text-emerald-400" />
                Periyar Park
              </button>
              {(myCoords || myLiveEntry) && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusTarget({
                      lat: myCoords?.latitude ?? myLiveEntry.latitude,
                      lng: myCoords?.longitude ?? myLiveEntry.longitude,
                      zoom: 16.2,
                      ts: Date.now(),
                    })
                  }
                  className="game-btn-secondary py-2 px-3 text-xs"
                >
                  <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                  Focus Me
                </button>
              )}
            </div>
          )}

          {mode3D && !usePure2DFallback && (
            <div className="hidden sm:block absolute bottom-16 left-3 z-10">
              <MapBeacon3D remainingMeters={myRemaining} />
            </div>
          )}
        </div>

        {/* Right Sidebar: Convoy Information Panel + Squad Progress List */}
        <div className="lg:col-span-4 space-y-5">
          <ConvoyPanel
            convoys={convoys}
            selectedConvoyId={selectedConvoyId}
            onSelectConvoy={setSelectedConvoyId}
            currentPlayer={player}
            onConfirmTogether={handleConfirmTogether}
            onToggleOptOut={handleToggleOptOut}
            onFocusConvoy={(c) =>
              setFocusTarget({
                lat: c.centroid.latitude,
                lng: c.centroid.longitude,
                zoom: 16.5,
                ts: Date.now(),
              })
            }
            busyAction={busyConvoyAction}
          />

          <div className="game-panel p-5 flex flex-col gap-3 max-h-[360px]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Individual Route Progress
              </h2>
              <span className="text-xs text-slate-400">{sortedLocations.length} active</span>
            </div>

            {sortedLocations.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 space-y-1">
                <Navigation className="h-5 w-5 mx-auto text-slate-500" />
                <p>No active GPS beacons yet. Tap Start Live GPS Tracking!</p>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1">
                {sortedLocations.map((loc) => {
                  const char = getCharacterById(loc.characterId);
                  const isMe = loc.playerId === player.playerId;
                  const pct = loc.progressPercent ?? 0;
                  const isStale =
                    loc.lastUpdated && Date.now() - new Date(loc.lastUpdated).getTime() > 25000;
                  return (
                    <button
                      key={loc.playerId}
                      type="button"
                      onClick={() =>
                        setFocusTarget({
                          lat: loc.latitude,
                          lng: loc.longitude,
                          zoom: 16,
                          ts: Date.now(),
                        })
                      }
                      className={`w-full text-left rounded-xl border p-3 space-y-2 transition ${
                        isMe
                          ? 'border-amber-400/50 bg-amber-500/10'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-lg shrink-0">{char.emoji}</span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {loc.name} {isMe ? '(You)' : ''}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {loc.playerStatus} · ±{loc.accuracy}m{' '}
                              {isStale ? '· Stale GPS' : ''}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-display text-xs font-bold text-amber-300 block">
                            {formatDistance(loc.remainingDistanceMeters)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {pct}% · {formatEta(loc.estimatedTravelSeconds)}
                          </span>
                        </div>
                      </div>

                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: loc.routeColor || '#EF4444',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
