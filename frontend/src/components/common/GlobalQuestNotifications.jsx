import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Award, Bell, Play, Utensils } from 'lucide-react';
import { getSocket } from '../../services/socket';
import { usePlayer } from '../../context/PlayerContext';

export default function GlobalQuestNotifications() {
  const { player, setPlayer, setAchievements } = usePlayer();
  const [alerts, setAlerts] = useState([]);

  const pushAlert = (title, detail, tone = 'amber') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setAlerts((prev) => [{ id, title, detail, tone }, ...prev].slice(0, 3));
    setTimeout(() => {
      setAlerts((prev) => prev.filter((item) => item.id !== id));
    }, 5500);
  };

  useEffect(() => {
    const socket = getSocket();

    const onAchievement = (evt) => {
      if (!evt) return;
      setAchievements((prev) => {
        if (prev.some((a) => a.achievementType === evt.achievementType)) return prev;
        return [...prev, { achievementType: evt.achievementType, unlockedAt: evt.unlockedAt }];
      });
      if (player && typeof evt.totalXp === 'number') {
        setPlayer({ ...player, xp: evt.totalXp });
      }
      pushAlert(
        `Badge Unlocked: ${evt.achievementType}`,
        `+${evt.bonusXp} XP added to your quest profile!`,
        'emerald'
      );
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.25 } });
      }
    };

    const onStarted = () => {
      pushAlert('Quest Started!', 'Head towards Periyar Park and share your GPS!', 'amber');
    };

    const onPaused = () => {
      pushAlert('Quest Paused', 'The event admin paused live tracking.', 'sky');
    };

    const onOrderingActivated = () => {
      pushAlert('Lunch Ordering Open!', 'Visit the Lunch page to submit your meal order.', 'emerald');
    };

    socket.on('achievement:unlocked', onAchievement);
    socket.on('event:started', onStarted);
    socket.on('event:paused', onPaused);
    socket.on('ordering:activated', onOrderingActivated);

    return () => {
      socket.off('achievement:unlocked', onAchievement);
      socket.off('event:started', onStarted);
      socket.off('event:paused', onPaused);
      socket.off('ordering:activated', onOrderingActivated);
    };
  }, [player, setPlayer, setAchievements]);

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 w-72 sm:w-80 space-y-2 pointer-events-none">
      <AnimatePresence>
        {alerts.map((alert) => {
          const Icon =
            alert.tone === 'emerald'
              ? Award
              : alert.tone === 'amber'
              ? Play
              : alert.title.includes('Lunch')
              ? Utensils
              : Bell;
          return (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              className="pointer-events-auto rounded-2xl border border-amber-400/35 bg-[#121826]/95 backdrop-blur-xl p-3.5 shadow-2xl flex items-start gap-3"
            >
              <div className="h-8 w-8 shrink-0 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-xs font-bold text-white">{alert.title}</p>
                <p className="text-[11px] text-slate-300 mt-0.5">{alert.detail}</p>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
