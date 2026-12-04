/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  DeviceGuard,
  checkIsUnsupportedMobileDevice,
  DesktopRequiredScreen,
} from './components/DeviceGuard';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AudioProvider } from './context/AudioContext';
import { AuthScreen } from './components/AuthScreen';
import { SidebarLayout } from './components/SidebarLayout';
import { DashboardView } from './components/DashboardView';
import { TypingTestView } from './components/TypingTestView';
import { AIPracticeView } from './components/AIPracticeView';
import { StatisticsView } from './components/StatisticsView';
import { LeaderboardView } from './components/LeaderboardView';
import { SettingsView } from './components/SettingsView';
import { ProfileView } from './components/ProfileView';
import { PublicReceiptView } from './components/PublicReceiptView';
import { NavigationTab, PracticeSessionConfig } from './types';
import { Sparkles } from 'lucide-react';

function parsePublicReceiptIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/receipt\/([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

const AppWorkspace: React.FC = () => {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [publicReceiptId, setPublicReceiptId] = useState<string | null>(() =>
    parsePublicReceiptIdFromLocation()
  );
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() =>
    checkIsUnsupportedMobileDevice()
  );
  const [practiceConfig, setPracticeConfig] =
    useState<Partial<PracticeSessionConfig> | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setPublicReceiptId(parsePublicReceiptIdFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenPublicReceipt = (receiptId: string) => {
    window.history.pushState({}, '', `/receipt/${encodeURIComponent(receiptId)}`);
    setPublicReceiptId(receiptId);
  };

  const handleClosePublicReceipt = () => {
    window.history.pushState({}, '', '/');
    setPublicReceiptId(null);
  };

  // Public shareable receipt link view (/receipt/UNIQUE_RECEIPT_ID)
  if (publicReceiptId) {
    return (
      <PublicReceiptView
        receiptId={publicReceiptId}
        onBackToApp={handleClosePublicReceipt}
      />
    );
  }

  const handleSelectTab = (tab: NavigationTab) => {
    if (checkIsUnsupportedMobileDevice()) {
      setIsMobileDevice(true);
      return;
    }
    setActiveTab(tab);
  };

  if (isMobileDevice) {
    return <DesktopRequiredScreen />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-3">
        <Sparkles className="w-7 h-7 text-violet-400 animate-spin" />
        <p className="text-xs font-medium text-slate-400">
          Initializing TypeRush Desktop Telemetry...
        </p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const handleLaunchPractice = (config: PracticeSessionConfig) => {
    if (checkIsUnsupportedMobileDevice()) {
      setIsMobileDevice(true);
      return;
    }
    setPracticeConfig(config);
    setActiveTab('typing-test');
  };

  return (
    <AudioProvider>
      <SidebarLayout activeTab={activeTab} onSelectTab={handleSelectTab}>
        {activeTab === 'dashboard' && (
          <DashboardView
            onSelectTab={handleSelectTab}
            onOpenPublicReceipt={handleOpenPublicReceipt}
          />
        )}
        {activeTab === 'typing-test' && (
          <TypingTestView
            initialConfig={practiceConfig}
            onClearInitialConfig={() => setPracticeConfig(null)}
            onOpenAIPractice={() => handleSelectTab('ai-practice')}
            onOpenPublicReceipt={handleOpenPublicReceipt}
          />
        )}
        {activeTab === 'ai-practice' && (
          <AIPracticeView onLaunchSession={handleLaunchPractice} />
        )}
        {activeTab === 'statistics' && (
          <StatisticsView onSelectTab={handleSelectTab} />
        )}
        {activeTab === 'leaderboard' && <LeaderboardView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'profile' && <ProfileView />}
      </SidebarLayout>
    </AudioProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <DeviceGuard>
        <AuthProvider>
          <AppWorkspace />
        </AuthProvider>
      </DeviceGuard>
    </ErrorBoundary>
  );
}
