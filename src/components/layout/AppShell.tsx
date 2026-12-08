import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Outlet, useLocation } from 'react-router-dom';
import { useAudio } from '@/features/audio/useAudio';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { pathname } = useLocation();
  const { bgmPausedForGameOver, resumeAfterGameOver } = useAudio();

  const prevPathRef = useRef(pathname);
  const bgmPausedRef = useRef(bgmPausedForGameOver);
  const resumeRef = useRef(resumeAfterGameOver);

  useEffect(() => {
    bgmPausedRef.current = bgmPausedForGameOver;
    resumeRef.current = resumeAfterGameOver;
  }, [bgmPausedForGameOver, resumeAfterGameOver]);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (bgmPausedRef.current) {
        void resumeRef.current();
      }
    }
  }, [pathname]);

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      />
      <div className="min-w-0 flex-1 flex flex-col">
        <Topbar />
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="max-w-6xl mx-auto"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
