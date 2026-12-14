import { motion } from 'framer-motion';
import { Compass } from 'lucide-react';

export default function LoadingScreen({ label = 'Loading Vellore Adventure...' }) {
  return (
    <div className="min-h-[70vh] w-full flex flex-col items-center justify-center px-6 py-12 text-center">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="relative mb-6"
      >
        <div className="absolute inset-0 rounded-full bg-amber-500/20 blur-xl animate-pulse" />
        <div className="relative h-16 w-16 rounded-2xl border border-amber-400/40 bg-[#121826]/90 flex items-center justify-center text-amber-400 shadow-lg">
          <Compass className="h-8 w-8 animate-spin" style={{ animationDuration: '5s' }} />
        </div>
      </motion.div>

      <p className="font-display text-lg font-bold tracking-wide text-slate-100">
        CHIPS QUEST
      </p>
      <p className="mt-1 text-xs uppercase tracking-[0.22em] text-amber-400/90">
        {label}
      </p>

      <div className="mt-5 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full w-1/2 rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-sky-400"
          animate={{ x: ['-100%', '200%'] }}
          transition={{ repeat: Infinity, duration: 1.3, ease: 'easeInOut' }}
        />
      </div>
    </div>
  );
}
