import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AchievementsPage } from '@/app/pages/AchievementsPage';
import { AiArenaPage } from '@/app/pages/AiArenaPage';
import { DailyChallengePage } from '@/app/pages/DailyChallengePage';
import { DashboardPage } from '@/app/pages/DashboardPage';
import { LeaderboardPage } from '@/app/pages/LeaderboardPage';
import { LevelsPage } from '@/app/pages/LevelsPage';
import { PlayLevelPage } from '@/app/pages/PlayLevelPage';
import { PublicReceiptPage } from '@/app/pages/PublicReceiptPage';
import { RoutePlaceholderPage } from '@/app/pages/RoutePlaceholderPage';
import { SettingsPage } from '@/app/pages/SettingsPage';
import { StatisticsPage } from '@/app/pages/StatisticsPage';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { ToastProvider } from '@/app/providers/ToastProvider';
import { ErrorBoundary } from '@/components/common';
import { AppShell } from '@/components/layout/AppShell';
import { NAV_ITEMS } from '@/components/layout/navigation';
import { AudioProvider } from '@/features/audio/AudioContext';
import { AuthGuard } from '@/features/authentication/AuthGuard';
import { AuthProvider } from '@/features/authentication/AuthProvider';
import type { AuthAdapter } from '@/features/authentication/authContextInstance';
import { DeviceGate } from '@/features/device-gate/DeviceGate';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/receipt/:receiptId" element={<PublicReceiptPage />} />
      <Route
        path="/*"
        element={
          <AuthGuard>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/levels" element={<LevelsPage />} />
                <Route path="/play/:levelNumber" element={<PlayLevelPage />} />
                <Route path="/ai" element={<AiArenaPage />} />
                <Route path="/daily" element={<DailyChallengePage />} />
                <Route path="/statistics" element={<StatisticsPage />} />
                <Route path="/achievements" element={<AchievementsPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                {NAV_ITEMS.filter(
                  (item) =>
                    item.path !== '/' &&
                    item.path !== '/levels' &&
                    item.path !== '/ai' &&
                    item.path !== '/daily' &&
                    item.path !== '/statistics' &&
                    item.path !== '/achievements' &&
                    item.path !== '/leaderboard' &&
                    item.path !== '/settings',
                ).map((item) => (
                  <Route
                    key={item.path}
                    path={item.path}
                    element={<RoutePlaceholderPage route={item} />}
                  />
                ))}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </AuthGuard>
        }
      />
    </Routes>
  );
}

interface AppProvidersProps {
  children: React.ReactNode;
  deviceSignals?: DeviceSignals;
  authAdapter?: AuthAdapter;
}

export function AppProviders({ children, deviceSignals, authAdapter }: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <DeviceGate signals={deviceSignals}>
            <AudioProvider>
              <ToastProvider>
                <AuthProvider adapter={authAdapter}>{children}</AuthProvider>
              </ToastProvider>
            </AudioProvider>
          </DeviceGate>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export function App({
  deviceSignals,
  authAdapter,
}: {
  deviceSignals?: DeviceSignals;
  authAdapter?: AuthAdapter;
}) {
  return (
    <AppProviders deviceSignals={deviceSignals} authAdapter={authAdapter}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}

export default App;
