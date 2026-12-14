import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  Compass,
  Cookie,
  Flag,
  MapPin,
  Sparkles,
  Trophy,
  Users,
  Utensils,
} from 'lucide-react';
import HeroScene3D from '../components/three/HeroScene3D';
import CountdownTimer from '../components/common/CountdownTimer';
import CharacterAvatar from '../components/game/CharacterAvatar';
import EventProgressBar from '../components/game/EventProgressBar';
import { CHARACTERS } from '../data/characters';
import { EVENT_INFO, EVENT_SCHEDULE } from '../data/eventSchedule';
import { usePlayer } from '../context/PlayerContext';

const QUEST_FEATURES = [
  {
    title: 'Pick Your Hero & Chips',
    description: 'Choose from 12 stylized characters and lock in the chips packet you are bringing.',
    icon: Sparkles,
    to: '/characters',
    accent: 'text-amber-400 bg-amber-500/15 border-amber-400/25',
  },
  {
    title: 'Live 3D GPS Race',
    description: 'Track all 25 friends moving in real time from Vellore New Bus Stand to Periyar Park.',
    icon: MapPin,
    to: '/map',
    accent: 'text-sky-400 bg-sky-500/15 border-sky-400/25',
  },
  {
    title: 'Chips Chaat & Leaderboard',
    description: 'Compete for first-arrival trophies, contribute chips, and order lunch at 1:00 PM.',
    icon: Trophy,
    to: '/leaderboard',
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-400/25',
  },
];

export default function LandingPage() {
  const { player } = usePlayer();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-10 space-y-12">
      {/* HERO SECTION */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="lg:col-span-7 space-y-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="game-badge border-amber-400/30 bg-amber-500/10 text-amber-300">
              <Calendar className="h-3.5 w-3.5" />
              {EVENT_INFO.dateLabel} · Asia/Kolkata
            </span>
            <span className="game-badge">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              {EVENT_INFO.expectedParticipants} Players Squad
            </span>
          </div>

          <div className="space-y-3">
            <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.26em] text-amber-400">
              {EVENT_INFO.subtitle}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.05]">
              CHIPS QUEST
            </h1>
            <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
              Gear up at <strong className="text-white">{EVENT_INFO.startLocation.name}</strong>,
              share your live GPS beacon, race 25 friends across Vellore to{' '}
              <strong className="text-white">{EVENT_INFO.destination.name}</strong>, and mix every
              packet into an epic chips chaat feast.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to={player ? '/lobby' : '/register'} className="game-btn-primary">
              {player ? 'Enter Game Lobby' : 'Join the Quest'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/characters" className="game-btn-secondary">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Explore 12 Characters
            </Link>
            <Link to="/map" className="game-btn-secondary">
              <MapPin className="h-4 w-4 text-sky-400" />
              Live 3D Map
            </Link>
          </div>

          {/* Route Summary Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="game-panel p-4 flex items-start gap-3">
              <div className="h-9 w-9 shrink-0 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                <Compass className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Starting Point · 10:00 AM</p>
                <p className="text-sm font-semibold text-white">{EVENT_INFO.startLocation.name}</p>
                <p className="text-xs text-slate-400">{EVENT_INFO.startLocation.area}</p>
              </div>
            </div>

            <div className="game-panel p-4 flex items-start gap-3">
              <div className="h-9 w-9 shrink-0 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                <Flag className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Finish Geofence</p>
                <p className="text-sm font-semibold text-white">{EVENT_INFO.destination.name}</p>
                <p className="text-xs text-slate-400">{EVENT_INFO.destination.area}</p>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="lg:col-span-5 space-y-4"
        >
          <HeroScene3D />
          <CountdownTimer />
        </motion.div>
      </section>

      {/* EVENT PROGRESS BAR */}
      <EventProgressBar />

      {/* CORE GAMEPLAY LOOP */}
      <section className="grid gap-4 md:grid-cols-3">
        {QUEST_FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} to={item.to} className="game-panel-hover p-5 block">
              <div className={`h-10 w-10 rounded-xl border flex items-center justify-center mb-4 ${item.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="font-display text-lg font-bold text-white">{item.title}</h2>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">{item.description}</p>
            </Link>
          );
        })}
      </section>

      {/* CHARACTER ROSTER STRIP */}
      <section className="game-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-400 font-semibold">
              Playable Squad
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              12 Adventure Characters
            </h2>
          </div>
          <Link to="/characters" className="game-btn-secondary py-2 px-4 text-xs">
            View Full Roster
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {CHARACTERS.map((char) => (
            <Link
              key={char.id}
              to={`/register?character=${char.id}`}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col items-center text-center transition hover:border-amber-400/40 hover:bg-white/[0.07]"
            >
              <CharacterAvatar character={char} size="md" />
              <p className="mt-2.5 text-xs font-semibold text-white group-hover:text-amber-300 transition">
                {char.name}
              </p>
              <p className="text-[11px] text-slate-400">{char.role}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* OFFICIAL EVENT SCHEDULE */}
      <section className="game-panel p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-400 font-semibold">
              15 December 2026 · IST Timeline
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Official Adventure Schedule
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cookie className="h-4 w-4 text-amber-400" />
            <span>Viral Chips Chaat + 1:00 PM Lunch</span>
          </div>
        </div>

        <div className="space-y-3">
          {EVENT_SCHEDULE.map((slot, index) => (
            <div
              key={slot.id}
              className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 rounded-xl border border-white/10 bg-black/25 p-4"
            >
              <div className="flex items-center gap-3 sm:w-44 shrink-0">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-400/30 text-xs font-bold text-amber-300">
                  {index + 1}
                </span>
                <span className="font-display text-sm font-bold text-amber-300">{slot.time}</span>
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-semibold text-white">{slot.title}</h3>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    {slot.tag}
                  </span>
                </div>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">{slot.description}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Utensils className="h-4 w-4 text-emerald-400" />
            <span>Lunch ordering unlocks automatically or via admin control at 1:00 PM IST.</span>
          </div>
          <Link to="/register" className="game-btn-primary py-2.5 px-4 text-xs">
            Lock In Your Spot
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
