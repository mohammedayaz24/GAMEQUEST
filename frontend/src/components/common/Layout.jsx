import { motion } from 'framer-motion';
import Navbar from './Navbar';
import GlobalQuestNotifications from './GlobalQuestNotifications';

export default function Layout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-slate-100 quest-grid-bg">
      <Navbar />
      <GlobalQuestNotifications />
      <motion.main
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex-1 pb-24 lg:pb-12"
      >
        {children}
      </motion.main>
    </div>
  );
}
