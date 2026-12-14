import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Compass,
  Cookie,
  MapPin,
  Menu,
  Shield,
  Sparkles,
  Trophy,
  User,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useEvent } from '../../context/EventContext';
import { usePlayer } from '../../context/PlayerContext';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home', icon: Compass },
  { to: '/lobby', label: 'Lobby', icon: Users },
  { to: '/map', label: 'Live Map', icon: MapPin },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chips', label: 'Chips', icon: Cookie },
  { to: '/lunch', label: 'Lunch', icon: Utensils },
];

const EXTRA_LINKS = [
  { to: '/characters', label: 'Characters', icon: Sparkles },
  { to: '/register', label: 'Register', icon: User },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/admin', label: 'Admin', icon: Shield },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { serverOnline, socketConnected } = useEvent();
  const { player } = usePlayer();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0F17]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15 text-amber-400 transition-transform group-hover:scale-105">
              <Compass className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-base font-bold tracking-tight text-white block">
                CHIPS QUEST
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-400">
                Vellore Adventure
              </span>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {PRIMARY_LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right HUD status + quick actions */}
          <div className="flex items-center gap-2">
            <div
              title={
                serverOnline
                  ? socketConnected
                    ? 'Live Server & Socket Connected'
                    : 'API Online'
                  : 'Connecting to Server'
              }
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  serverOnline && socketConnected
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                    : serverOnline
                    ? 'bg-amber-400'
                    : 'bg-slate-500'
                }`}
              />
              <span>{serverOnline ? 'LIVE' : 'SYNC'}</span>
            </div>

            <Link
              to={player ? '/profile' : '/register'}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition"
            >
              <User className="h-3.5 w-3.5" />
              {player ? player.name : 'Join Quest'}
            </Link>

            <Link
              to="/admin"
              className="hidden md:inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 transition"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet drawer */}
        {menuOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#0B0F17]/95 backdrop-blur-xl px-4 py-4">
            <div className="grid grid-cols-2 gap-2">
              {[...PRIMARY_LINKS, ...EXTRA_LINKS].map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium border ${
                      isActive
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Mobile-first bottom HUD bar for Android smartphones */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-white/10 bg-[#0B0F17]/90 backdrop-blur-xl px-2 py-1.5"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {[
            { to: '/', label: 'Quest', icon: Compass },
            { to: '/lobby', label: 'Lobby', icon: Users },
            { to: '/map', label: 'Map', icon: MapPin },
            { to: '/leaderboard', label: 'Ranks', icon: Trophy },
            { to: player ? '/profile' : '/register', label: player ? 'Me' : 'Join', icon: User },
          ].map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  isActive ? 'text-amber-400 bg-amber-500/10' : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}
