import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cookie,
  Download,
  Edit3,
  KeyRound,
  Link2,
  LogOut,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Trash2,
  Trophy,
  Users,
  Utensils,
} from 'lucide-react';
import api from '../services/api';
import { authenticateSocket, getSocket } from '../services/socket';
import { useEvent } from '../context/EventContext';
import { getCharacterById } from '../data/characters';
import { formatDistance } from '../utils/geo';
import CharacterAvatar from '../components/game/CharacterAvatar';
import LiveMap3D from '../components/map/LiveMap3D';

const ADMIN_SESSION_KEY = 'chips_quest_admin_secret';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Shield },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'map', label: 'Live Map', icon: MapPin },
  { id: 'chips', label: 'Chips', icon: Cookie },
  { id: 'orders', label: 'Lunch Orders', icon: Utensils },
  { id: 'controls', label: 'Event Controls', icon: Sliders },
];

const ORDER_STATUSES = ['Submitted', 'Confirmed', 'Preparing', 'Completed'];

function formatIST(dateValue) {
  if (!dateValue) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(dateValue));
}

export default function AdminDashboardPage() {
  const { eventConfig } = useEvent();

  const [adminSecret, setAdminSecret] = useState(
    () => sessionStorage.getItem(ADMIN_SESSION_KEY) || ''
  );
  const [authorized, setAuthorized] = useState(false);
  const [secretInput, setSecretInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [locations, setLocations] = useState([]);
  const [playerRoutes, setPlayerRoutes] = useState([]);
  const [convoys, setConvoys] = useState([]);
  const [routeGeometry, setRouteGeometry] = useState(null);
  const [mode3D, setMode3D] = useState(true);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  const [playerSearch, setPlayerSearch] = useState('');
  const [recoveryInfo, setRecoveryInfo] = useState(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [editingOrder, setEditingOrder] = useState(null);
  const [geofenceInput, setGeofenceInput] = useState('120');
  const [resetConfirmText, setResetConfirmText] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }, []);

  const adminHeaders = useCallback(
    (secretOverride) => ({
      'x-admin-secret': secretOverride || adminSecret,
    }),
    [adminSecret]
  );

  const fetchAdminData = useCallback(
    async (secretOverride) => {
      const secret = secretOverride || adminSecret;
      if (!secret) return;
      setLoading(true);
      try {
        const [ovRes, locRes, routesRes, convRes, routeRes] = await Promise.all([
          api.get('/admin/overview', { headers: { 'x-admin-secret': secret } }),
          api.get('/locations', { headers: { 'x-admin-secret': secret } }),
          api.get('/locations/routes', { headers: { 'x-admin-secret': secret } }),
          api.get('/locations/convoys', { headers: { 'x-admin-secret': secret } }),
          api.get('/event/route'),
        ]);
        setOverview(ovRes.data);
        setLocations(locRes.data.locations || []);
        setPlayerRoutes(routesRes.data.routes || []);
        setConvoys(convRes.data.convoys || []);
        setRouteGeometry(routeRes.data.geometry || null);
        if (ovRes.data?.event?.geofenceRadiusMeters) {
          setGeofenceInput(String(ovRes.data.event.geofenceRadiusMeters));
        }
        setAuthorized(true);
      } catch (err) {
        if (err?.response?.status === 401) {
          sessionStorage.removeItem(ADMIN_SESSION_KEY);
          setAdminSecret('');
          setAuthorized(false);
        }
      } finally {
        setLoading(false);
      }
    },
    [adminSecret]
  );

  // Auto-verify stored session secret on mount
  useEffect(() => {
    if (adminSecret) {
      authenticateSocket({ adminSecret });
      fetchAdminData(adminSecret);
    }
  }, [adminSecret, fetchAdminData]);

  // Live Socket.IO sync while authorized
  useEffect(() => {
    if (!authorized) return undefined;
    const socket = getSocket();

    const refresh = () => fetchAdminData();
    const onLocationUpdated = (loc) => {
      setLocations((prev) => {
        const exists = prev.some((l) => l.playerId === loc.playerId);
        return exists ? prev.map((l) => (l.playerId === loc.playerId ? loc : l)) : [...prev, loc];
      });
    };
    const onLocationStopped = ({ playerId }) => {
      setLocations((prev) => prev.filter((l) => l.playerId !== playerId));
      setPlayerRoutes((prev) => prev.filter((r) => r.playerId !== playerId));
    };
    const onRouteUpdated = (nav) => {
      if (!nav?.playerId) return;
      setPlayerRoutes((prev) => {
        const exists = prev.some((r) => r.playerId === nav.playerId);
        return exists ? prev.map((r) => (r.playerId === nav.playerId ? nav : r)) : [...prev, nav];
      });
    };

    socket.on('player:joined', refresh);
    socket.on('player:updated', refresh);
    socket.on('player:disconnected', refresh);
    socket.on('player:reached', refresh);
    socket.on('chips:collected', refresh);
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('event:updated', refresh);
    socket.on('convoy:created', refresh);
    socket.on('convoy:updated', refresh);
    socket.on('convoy:merged', refresh);
    socket.on('convoy:split', refresh);
    socket.on('convoy:deleted', refresh);
    socket.on('route:updated', onRouteUpdated);
    socket.on('location:updated', onLocationUpdated);
    socket.on('location:stopped', onLocationStopped);

    return () => {
      socket.off('player:joined', refresh);
      socket.off('player:updated', refresh);
      socket.off('player:disconnected', refresh);
      socket.off('player:reached', refresh);
      socket.off('chips:collected', refresh);
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('event:updated', refresh);
      socket.off('convoy:created', refresh);
      socket.off('convoy:updated', refresh);
      socket.off('convoy:merged', refresh);
      socket.off('convoy:split', refresh);
      socket.off('convoy:deleted', refresh);
      socket.off('route:updated', onRouteUpdated);
      socket.off('location:updated', onLocationUpdated);
      socket.off('location:stopped', onLocationStopped);
    };
  }, [authorized, fetchAdminData]);

  async function handleAdminLogin(e) {
    e.preventDefault();
    setAuthError('');
    setVerifying(true);
    try {
      await api.post('/admin/verify', {}, { headers: { 'x-admin-secret': secretInput.trim() } });
      const cleanSecret = secretInput.trim();
      sessionStorage.setItem(ADMIN_SESSION_KEY, cleanSecret);
      setAdminSecret(cleanSecret);
      authenticateSocket({ adminSecret: cleanSecret });
      setSecretInput('');
    } catch (err) {
      setAuthError(err?.response?.data?.message || 'Invalid admin secret key.');
    } finally {
      setVerifying(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setAdminSecret('');
    setAuthorized(false);
    setOverview(null);
  }

  async function handleArrivalAction(playerId, action) {
    try {
      await api.patch(
        `/admin/players/${playerId}/arrival`,
        { action },
        { headers: adminHeaders() }
      );
      showToast(action === 'clear_arrival' ? 'Arrival record cleared & ranks updated.' : 'Arrival marked.');
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update arrival record.');
    }
  }

  async function handleCopyRecoveryLink(playerId, name) {
    try {
      const res = await api.post(
        `/admin/players/${playerId}/recovery`,
        {},
        { headers: adminHeaders() }
      );
      const url = `${window.location.origin}/profile#restore=${encodeURIComponent(
        `${res.data.playerId}.${res.data.sessionToken}`
      )}`;
      setRecoveryInfo({ playerId: res.data.playerId, name, url });
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Recovery link copied for ${name}!`);
      } catch {
        showToast(`Recovery link ready for ${name} below.`);
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to generate recovery link.');
    }
  }

  async function handleDeletePlayer(playerId, name) {
    if (!window.confirm(`Remove player "${name}" (${playerId}) and their data?`)) return;
    try {
      await api.delete(`/admin/players/${playerId}`, { headers: adminHeaders() });
      showToast(`Removed ${name}.`);
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to delete player.');
    }
  }

  async function handleToggleChips(playerId, collected) {
    try {
      await api.patch(
        `/admin/chips/${playerId}`,
        { collected },
        { headers: adminHeaders() }
      );
      showToast(collected ? 'Chips marked as collected!' : 'Chips marked pending.');
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update chips.');
    }
  }

  async function handleOrderStatus(orderId, orderStatus) {
    try {
      await api.patch(
        `/admin/orders/${orderId}`,
        { orderStatus },
        { headers: adminHeaders() }
      );
      showToast(`Order ${orderId} → ${orderStatus}`);
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update order status.');
    }
  }

  async function handleSaveOrderEdit(e) {
    e.preventDefault();
    if (!editingOrder) return;
    try {
      await api.patch(
        `/admin/orders/${editingOrder.orderId}`,
        {
          orderDescription: editingOrder.orderDescription,
          additionalInstructions: editingOrder.additionalInstructions,
        },
        { headers: adminHeaders() }
      );
      setEditingOrder(null);
      showToast('Order updated.');
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save order edit.');
    }
  }

  async function handleDeleteOrder(orderId) {
    if (!window.confirm(`Delete lunch order ${orderId}?`)) return;
    try {
      await api.delete(`/admin/orders/${orderId}`, { headers: adminHeaders() });
      showToast(`Order ${orderId} deleted.`);
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to delete order.');
    }
  }

  async function handleExportCsv() {
    try {
      const res = await api.get('/admin/orders/export', {
        headers: adminHeaders(),
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'chips-quest-lunch-orders.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to export CSV.');
    }
  }

  async function handleEventUpdate(payload, label) {
    try {
      await api.patch('/admin/event/controls', payload, { headers: adminHeaders() });
      showToast(label || 'Event controls updated.');
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to update event controls.');
    }
  }

  async function handleResetEvent() {
    try {
      await api.post(
        '/admin/event/reset',
        { confirmText: resetConfirmText.trim() },
        { headers: adminHeaders() }
      );
      setResetConfirmText('');
      showToast('All event data has been reset.');
      fetchAdminData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Reset failed.');
    }
  }

  const players = overview?.players || [];
  const orders = overview?.orders || [];
  const metrics = overview?.metrics || {};
  const event = overview?.event || {};

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.playerId.toLowerCase().includes(q) ||
        p.chipsChoice.toLowerCase().includes(q)
    );
  }, [players, playerSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.playerName.toLowerCase().includes(q) ||
        o.orderDescription.toLowerCase().includes(q) ||
        o.orderId.toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  if (!authorized) {
    return (
      <div className="mx-auto max-w-md px-4 sm:px-6 pt-12">
        <form onSubmit={handleAdminLogin} className="game-panel p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
                Organizer Access
              </p>
              <h1 className="font-display text-2xl font-bold text-white">Admin Dashboard</h1>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Enter your server-side <code className="text-amber-300">ADMIN_SECRET</code> key to
            manage players, live GPS tracking, chips collection, and lunch orders.
          </p>

          <div>
            <label htmlFor="admin-secret" className="block text-xs font-semibold text-slate-300 mb-2">
              Admin Secret Key
            </label>
            <input
              id="admin-secret"
              type="password"
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="Enter admin secret..."
              className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white focus:border-amber-400 focus:outline-none"
              required
            />
          </div>

          {authError && (
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {authError}
            </p>
          )}

          <button type="submit" disabled={verifying} className="game-btn-primary w-full">
            <Shield className="h-4 w-4" />
            {verifying ? 'Verifying...' : 'Unlock Admin Control Center'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Command Center · Event Status: {event.eventStatus || 'Scheduled'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            CHIPS QUEST Admin Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fetchAdminData()}
            className="game-btn-secondary py-2 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button type="button" onClick={handleLogout} className="game-btn-secondary py-2 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5" />
            Lock Admin
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-200">
          {toast}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === id
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* A. OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Total Registered Players', value: metrics.totalRegistered || 0, color: 'text-white' },
              { label: 'Currently Travelling', value: metrics.travellingCount || 0, color: 'text-sky-300' },
              { label: 'Reached Destination', value: metrics.reachedCount || 0, color: 'text-emerald-300' },
              { label: 'Chips Packets Collected', value: metrics.chipsCollectedCount || 0, color: 'text-amber-300' },
              { label: 'Total Lunch Orders', value: metrics.totalOrders || 0, color: 'text-white' },
              { label: 'Pending Orders', value: metrics.pendingOrders || 0, color: 'text-orange-300' },
            ].map((card) => (
              <div key={card.label} className="game-panel p-5">
                <p className="text-xs text-slate-400">{card.label}</p>
                <p className={`mt-1.5 font-display text-3xl font-bold ${card.color}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="game-panel p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm text-slate-300 space-y-1">
              <p>
                <strong>GPS Tracking:</strong>{' '}
                {event.trackingEnabled ? 'Enabled' : 'Disabled'} ·{' '}
                <strong>Geofence:</strong> {event.geofenceRadiusMeters || 120}m
              </p>
              <p>
                <strong>Lunch Ordering:</strong>{' '}
                {event.lunchOrderingLocked
                  ? 'Locked'
                  : event.lunchOrderingEnabled
                  ? 'Active'
                  : 'Scheduled (1:00 PM IST)'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleEventUpdate({ eventStatus: 'Active', trackingEnabled: true }, 'Event started!')}
                className="game-btn-primary py-2 px-4 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                Start Event
              </button>
              <button
                type="button"
                onClick={() => handleEventUpdate({ eventStatus: 'Paused' }, 'Event paused.')}
                className="game-btn-secondary py-2 px-4 text-xs"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause Event
              </button>
            </div>
          </div>
        </div>
      )}

      {/* B. PLAYER MANAGEMENT */}
      {activeTab === 'players' && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              placeholder="Search players by name, ID, chips..."
              className="w-full rounded-xl border border-white/15 bg-black/35 pl-9 pr-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          {recoveryInfo && (
            <div className="game-panel p-4 border-sky-400/40 bg-sky-500/10 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sky-200">
                  Pass Recovery Link for {recoveryInfo.name} ({recoveryInfo.playerId})
                </span>
                <button
                  type="button"
                  onClick={() => setRecoveryInfo(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={recoveryInfo.url}
                onFocus={(e) => e.target.select()}
                className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-[11px] text-amber-200"
              />
              <div className="flex flex-wrap gap-2">
                <a
                  href={recoveryInfo.url}
                  className="game-btn-primary py-1.5 px-3 text-xs"
                >
                  Open & Restore on This Browser
                </a>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(recoveryInfo.url)}
                  className="game-btn-secondary py-1.5 px-3 text-xs"
                >
                  Copy Link
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {filteredPlayers.map((p) => {
              const char = getCharacterById(p.characterId);
              return (
                <div
                  key={p.playerId}
                  className="game-panel p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CharacterAvatar character={char} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {p.name} <span className="text-xs font-normal text-amber-300">({p.playerId})</span>
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {char.name} · Chips: {p.chipsChoice}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Status: <strong className="text-slate-200">{p.playerStatus}</strong> · Rank:{' '}
                        {p.arrivalRank ? `#${p.arrivalRank}` : '—'} · Arrival:{' '}
                        {formatIST(p.arrivalTime)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    {p.playerStatus === 'Reached Destination' ? (
                      <button
                        type="button"
                        onClick={() => handleArrivalAction(p.playerId, 'clear_arrival')}
                        className="game-btn-secondary py-1.5 px-3 text-xs"
                      >
                        Clear Invalid Arrival
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleArrivalAction(p.playerId, 'mark_arrived')}
                        className="game-btn-secondary py-1.5 px-3 text-xs"
                      >
                        <Trophy className="h-3.5 w-3.5 text-amber-400" />
                        Mark Arrived
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyRecoveryLink(p.playerId, p.name)}
                      className="game-btn-secondary py-1.5 px-3 text-xs"
                      title="Copy one-tap pass restore link for this player"
                    >
                      <Link2 className="h-3.5 w-3.5 text-sky-400" />
                      Pass Link
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePlayer(p.playerId, p.name)}
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline mr-1" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredPlayers.length === 0 && (
              <div className="game-panel p-8 text-center text-sm text-slate-400">
                No matching participants found.
              </div>
            )}
          </div>
        </div>
      )}

      {/* C. LIVE MAP */}
      {activeTab === 'map' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">
                Monitoring {locations.length} active GPS beacons
              </span>
              <button
                type="button"
                onClick={() => setMode3D((v) => !v)}
                className="game-btn-secondary py-1.5 px-3 text-xs"
              >
                {mode3D ? 'Switch to 2D' : 'Switch to 3D'}
              </button>
            </div>
            <LiveMap3D
              mode3D={mode3D}
              startCoords={eventConfig.startCoords}
              destCoords={eventConfig.destCoords}
              routeGeometry={routeGeometry}
              locations={locations}
              playerRoutes={playerRoutes}
              convoys={convoys}
              geofenceRadiusMeters={event.geofenceRadiusMeters || 120}
            />
          </div>

          <div className="lg:col-span-4 game-panel p-4 space-y-3 max-h-[540px] overflow-y-auto">
            <h2 className="font-display text-base font-bold text-white">
              Player GPS Telemetry ({players.length})
            </h2>
            {players.map((p) => {
              const live = locations.find((l) => l.playerId === p.playerId);
              return (
                <div
                  key={p.playerId}
                  className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs space-y-1"
                >
                  <div className="flex justify-between font-semibold text-white">
                    <span>{p.name}</span>
                    <span className={p.locationSharingEnabled ? 'text-emerald-400' : 'text-slate-500'}>
                      {p.locationSharingEnabled ? 'GPS ON' : 'GPS OFF'}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    {p.playerStatus}{' '}
                    {live ? `· ${formatDistance(live.remainingDistanceMeters)} left (±${live.accuracy}m)` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* D. CHIPS CONTRIBUTION */}
      {activeTab === 'chips' && (
        <div className="space-y-4">
          <div className="game-panel p-4 flex items-center justify-between text-sm">
            <span className="text-slate-300">Packets Collected for Chaat</span>
            <span className="font-display text-xl font-bold text-amber-300">
              {metrics.chipsCollectedCount || 0} / {metrics.totalRegistered || 0}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {players.map((p) => (
              <div
                key={p.playerId}
                className="game-panel p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{p.name}</p>
                  <p className="text-xs text-amber-300 truncate">{p.chipsChoice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleChips(p.playerId, !p.chipsCollected)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold shrink-0 transition ${
                    p.chipsCollected
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 inline mr-1" />
                  {p.chipsCollected ? 'Collected' : 'Mark Collected'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* E. LUNCH ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search orders by participant or dish..."
                className="w-full rounded-xl border border-white/15 bg-black/35 pl-9 pr-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  handleEventUpdate(
                    { lunchOrderingLocked: !event.lunchOrderingLocked },
                    event.lunchOrderingLocked ? 'Lunch ordering unlocked.' : 'Lunch ordering locked.'
                  )
                }
                className="game-btn-secondary py-2 px-3 text-xs"
              >
                {event.lunchOrderingLocked ? 'Unlock Ordering' : 'Lock Ordering'}
              </button>
              <button type="button" onClick={handleExportCsv} className="game-btn-primary py-2 px-3 text-xs">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {editingOrder && (
            <form onSubmit={handleSaveOrderEdit} className="game-panel p-4 space-y-3 border-amber-400/40">
              <p className="text-xs font-bold text-amber-300">
                Editing {editingOrder.orderId} ({editingOrder.playerName})
              </p>
              <input
                type="text"
                value={editingOrder.orderDescription}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, orderDescription: e.target.value })
                }
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
                required
              />
              <input
                type="text"
                value={editingOrder.additionalInstructions || ''}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, additionalInstructions: e.target.value })
                }
                placeholder="Additional instructions"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
              />
              <div className="flex gap-2">
                <button type="submit" className="game-btn-primary py-1.5 px-3 text-xs">
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="game-btn-secondary py-1.5 px-3 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {filteredOrders.map((o) => (
              <div
                key={o.orderId}
                className="game-panel p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    {o.playerName}{' '}
                    <span className="text-xs font-normal text-amber-300">({o.orderId})</span>
                  </p>
                  <p className="text-sm text-slate-200">{o.orderDescription}</p>
                  {o.additionalInstructions && (
                    <p className="text-xs text-slate-400">Note: {o.additionalInstructions}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={o.orderStatus}
                    onChange={(e) => handleOrderStatus(o.orderId, e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setEditingOrder(o)}
                    className="game-btn-secondary py-1.5 px-2.5 text-xs"
                    title="Edit Order"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteOrder(o.orderId)}
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                    title="Delete Order"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {filteredOrders.length === 0 && (
              <div className="game-panel p-8 text-center text-sm text-slate-400">
                No lunch orders submitted yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* F. EVENT CONTROLS */}
      {activeTab === 'controls' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="game-panel p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Race & GPS Controls</h2>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleEventUpdate({ eventStatus: 'Active', trackingEnabled: true }, 'Event is now Active.')}
                className="game-btn-primary py-2 px-4 text-xs"
              >
                Start Event
              </button>
              <button
                type="button"
                onClick={() => handleEventUpdate({ eventStatus: 'Paused' }, 'Event Paused.')}
                className="game-btn-secondary py-2 px-4 text-xs"
              >
                Pause Event
              </button>
              <button
                type="button"
                onClick={() => handleEventUpdate({ eventStatus: 'Completed', trackingEnabled: false }, 'Event Completed & tracking closed.')}
                className="game-btn-secondary py-2 px-4 text-xs"
              >
                Complete Event
              </button>
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between">
              <span className="text-sm text-slate-300">Live GPS Tracking</span>
              <button
                type="button"
                onClick={() =>
                  handleEventUpdate(
                    { trackingEnabled: !event.trackingEnabled },
                    event.trackingEnabled ? 'GPS tracking disabled.' : 'GPS tracking enabled.'
                  )
                }
                className="game-btn-secondary py-1.5 px-3 text-xs"
              >
                {event.trackingEnabled ? 'Disable Tracking' : 'Enable Tracking'}
              </button>
            </div>

            <div className="pt-2 border-t border-white/10 flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs text-slate-400 mb-1">
                  Periyar Park Geofence Radius (meters)
                </label>
                <input
                  type="number"
                  min={25}
                  max={1000}
                  value={geofenceInput}
                  onChange={(e) => setGeofenceInput(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  handleEventUpdate(
                    { geofenceRadiusMeters: Number(geofenceInput) },
                    `Geofence radius updated to ${geofenceInput}m.`
                  )
                }
                className="game-btn-secondary py-2 px-3 text-xs"
              >
                Apply Radius
              </button>
            </div>
          </div>

          <div className="game-panel p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Lunch & Data Reset Controls</h2>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  handleEventUpdate(
                    { lunchOrderingEnabled: !event.lunchOrderingEnabled },
                    event.lunchOrderingEnabled
                      ? 'Lunch ordering deactivated.'
                      : 'Lunch ordering activated!'
                  )
                }
                className="game-btn-primary py-2 px-4 text-xs"
              >
                {event.lunchOrderingEnabled ? 'Deactivate Lunch Ordering' : 'Activate Lunch Ordering'}
              </button>

              <button
                type="button"
                onClick={() =>
                  handleEventUpdate(
                    { lunchOrderingLocked: !event.lunchOrderingLocked },
                    event.lunchOrderingLocked ? 'Lunch ordering unlocked.' : 'Lunch ordering locked.'
                  )
                }
                className="game-btn-secondary py-2 px-4 text-xs"
              >
                {event.lunchOrderingLocked ? 'Unlock Lunch Ordering' : 'Lock Lunch Ordering'}
              </button>
            </div>

            <div className="pt-4 border-t border-rose-500/25 space-y-3">
              <div className="flex items-center gap-2 text-rose-300 text-xs font-semibold">
                <AlertTriangle className="h-4 w-4" />
                <span>Danger Zone: Reset All Event Data</span>
              </div>
              <p className="text-xs text-slate-400">
                Type <code className="text-rose-300">RESET CHIPS QUEST</code> to clear all players,
                GPS locations, lunch orders, and achievements.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET CHIPS QUEST"
                  className="flex-1 rounded-xl border border-rose-500/30 bg-black/35 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={resetConfirmText.trim() !== 'RESET CHIPS QUEST'}
                  onClick={handleResetEvent}
                  className="rounded-xl border border-rose-500/50 bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <RotateCcw className="h-3.5 w-3.5 inline mr-1" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
