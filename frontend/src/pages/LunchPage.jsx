import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  Lock,
  RefreshCw,
  Utensils,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { usePlayer } from '../context/PlayerContext';
import CountdownTimer from '../components/common/CountdownTimer';
import { EVENT_INFO } from '../data/eventSchedule';

const ORDER_STATUS_STYLE = {
  Submitted: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  Confirmed: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  Preparing: 'border-orange-400/40 bg-orange-500/15 text-orange-300',
  Completed: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
};

const QUICK_IDEAS = [
  'Chicken Biryani + Raita',
  'Veg Fried Rice + Gobi Manchurian',
  'Paneer Roll + Fresh Lime Soda',
  '2 Parotta + Veg Kurma',
];

function formatIST(dateValue) {
  if (!dateValue) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateValue));
}

export default function LunchPage() {
  const { player } = usePlayer();
  const [order, setOrder] = useState(null);
  const [orderingState, setOrderingState] = useState({
    isAvailable: false,
    isLocked: false,
    canOrderOrEdit: false,
    unlockTimeIso: EVENT_INFO.lunchIso,
  });
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const [orderDescription, setOrderDescription] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadOrder = useCallback(async () => {
    if (!player?.playerId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/orders/me');
      setOrder(res.data.order || null);
      if (res.data.orderingState) {
        setOrderingState(res.data.orderingState);
      }
      if (res.data.order) {
        setOrderDescription(res.data.order.orderDescription);
        setAdditionalInstructions(res.data.order.additionalInstructions || '');
      }
    } catch {
      // Keep current state
    } finally {
      setLoading(false);
    }
  }, [player?.playerId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (!player?.playerId) return undefined;
    const socket = getSocket();

    const onActivated = (state) => {
      if (state) setOrderingState(state);
    };
    const onLocked = (state) => {
      if (state) {
        setOrderingState(state);
        if (state.isLocked) setEditing(false);
      }
    };
    const onOrderUpdate = (updatedOrder) => {
      if (updatedOrder?.playerId === player.playerId) {
        setOrder(updatedOrder);
      }
    };

    socket.on('ordering:activated', onActivated);
    socket.on('ordering:locked', onLocked);
    socket.on('order:created', onOrderUpdate);
    socket.on('order:updated', onOrderUpdate);

    return () => {
      socket.off('ordering:activated', onActivated);
      socket.off('ordering:locked', onLocked);
      socket.off('order:created', onOrderUpdate);
      socket.off('order:updated', onOrderUpdate);
    };
  }, [player?.playerId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (orderDescription.trim().length < 2) {
      setError('Please enter your lunch food order.');
      return;
    }

    setSubmitting(true);
    try {
      const res = order
        ? await api.put('/orders/me', {
            orderDescription: orderDescription.trim(),
            additionalInstructions: additionalInstructions.trim(),
          })
        : await api.post('/orders', {
            orderDescription: orderDescription.trim(),
            additionalInstructions: additionalInstructions.trim(),
          });

      setOrder(res.data.order);
      if (res.data.orderingState) setOrderingState(res.data.orderingState);
      setEditing(false);
      setSuccessMsg(order ? 'Your lunch order has been updated!' : 'Lunch order submitted!');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save your lunch order.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!player) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-10">
        <div className="game-panel p-6 sm:p-8 text-center space-y-4">
          <div className="h-12 w-12 mx-auto rounded-2xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
            <Utensils className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Lunch Ordering Portal</h1>
          <p className="text-sm text-slate-300">
            Register your CHIPS QUEST player pass first—no separate lunch login required!
          </p>
          <Link to="/register" className="game-btn-primary">
            Register Now
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            1:00 PM IST · Group Feast
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Lunch Ordering
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ordering as <strong className="text-white">{player.name}</strong> ({player.playerId})
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrder}
          className="game-btn-secondary px-3.5"
          title="Refresh Order Status"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {loading ? (
        <div className="game-panel p-8 text-center text-sm text-slate-400">
          Checking lunch ordering status...
        </div>
      ) : !orderingState.isAvailable ? (
        /* Pre-1:00 PM Locked Countdown Screen */
        <div className="space-y-4">
          <div className="game-panel p-6 sm:p-8 text-center space-y-4">
            <div className="h-14 w-14 mx-auto rounded-2xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400">
              <Clock className="h-7 w-7" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Lunch Ordering Opens at 1:00 PM IST
            </h2>
            <p className="max-w-md mx-auto text-sm text-slate-300">
              Finish the race to Periyar Park and enjoy the chips chaat first! This screen unlocks
              automatically at 1:00 PM IST or when activated by the event admin.
            </p>
          </div>
          <CountdownTimer
            targetIso={orderingState.unlockTimeIso || EVENT_INFO.lunchIso}
            label="Time Until Lunch Ordering Opens"
          />
        </div>
      ) : order && !editing ? (
        /* Order Confirmation View */
        <div className="game-panel p-6 sm:p-8 space-y-5 border-emerald-400/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl border border-emerald-400/30 bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Order Confirmed · {order.orderId}
                </p>
                <h2 className="font-display text-xl font-bold text-white">Your Lunch Order</h2>
              </div>
            </div>

            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold ${
                ORDER_STATUS_STYLE[order.orderStatus] || ORDER_STATUS_STYLE.Submitted
              }`}
            >
              {order.orderStatus}
            </span>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              {successMsg}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-400 block">Food Order</span>
              <p className="font-semibold text-white mt-0.5">{order.orderDescription}</p>
            </div>
            {order.additionalInstructions && (
              <div>
                <span className="text-xs text-slate-400 block">Additional Instructions</span>
                <p className="text-slate-200 mt-0.5">{order.additionalInstructions}</p>
              </div>
            )}
            <div className="pt-2 border-t border-white/10 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
              <span>Submitted: {formatIST(order.createdAt)}</span>
              <span>Updated: {formatIST(order.updatedAt)}</span>
            </div>
          </div>

          {orderingState.isLocked ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Lunch ordering has been locked by the admin. No further edits allowed.</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSuccessMsg('');
                setEditing(true);
              }}
              className="game-btn-secondary"
            >
              <Edit3 className="h-4 w-4" />
              Edit My Order
            </button>
          )}
        </div>
      ) : orderingState.isLocked && !order ? (
        <div className="game-panel p-6 sm:p-8 text-center space-y-3">
          <Lock className="h-8 w-8 mx-auto text-amber-400" />
          <h2 className="font-display text-xl font-bold text-white">Lunch Ordering is Locked</h2>
          <p className="text-sm text-slate-400">
            The administrator has locked lunch orders. Contact the organizer if you need help adding
            an order.
          </p>
        </div>
      ) : (
        /* Order Submission / Edit Form */
        <form onSubmit={handleSubmit} className="game-panel p-6 sm:p-8 space-y-5">
          <div>
            <label
              htmlFor="order-description"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
            >
              What Would You Like for Lunch?
            </label>
            <input
              id="order-description"
              type="text"
              maxLength={300}
              value={orderDescription}
              onChange={(e) => setOrderDescription(e.target.value)}
              placeholder="e.g., Chicken Biryani + Coke"
              className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              required
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {QUICK_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setOrderDescription(idea)}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-400 hover:text-white transition"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="order-instructions"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
            >
              Additional Instructions (Optional)
            </label>
            <textarea
              id="order-instructions"
              rows={3}
              maxLength={300}
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="Spice level, allergies, veg/non-veg note, extra raita..."
              className="w-full rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={submitting} className="game-btn-primary">
              <Utensils className="h-4 w-4" />
              {submitting ? 'Saving Order...' : order ? 'Save Changes' : 'Submit Lunch Order'}
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="game-btn-secondary"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
