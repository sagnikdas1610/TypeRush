import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardProgressData, PlayerProfile } from '@shared/index';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/app/providers/useToast';
import { ErrorState, SkeletonCard } from '@/components/common';
import {
  DailyChallengeWidget,
  DashboardStatsGrid,
  EditProfileModal,
  RecentAchievementsCard,
  RecentActivityCard,
  WelcomeHero,
} from '@/components/dashboard';
import { useAuth } from '@/features/authentication/useAuth';
import { fetchGameProgress, updatePlayerProfile } from '@/services/api/playerApi';

interface DashboardPageProps {
  loadProgress?: () => Promise<DashboardProgressData>;
  saveProfile?: (displayName: string) => Promise<{ user: PlayerProfile }>;
}

export function DashboardPage({
  loadProgress = fetchGameProgress,
  saveProfile = (displayName) => updatePlayerProfile({ displayName }),
}: DashboardPageProps) {
  const navigate = useNavigate();
  const { user, progress: authProgress, updateLocalUser, updateLocalProgress } = useAuth();
  const { showToast } = useToast();

  const [dashboardData, setDashboardData] = useState<DashboardProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const loadProgressRef = useRef(loadProgress);
  const updateLocalProgressRef = useRef(updateLocalProgress);

  useEffect(() => {
    loadProgressRef.current = loadProgress;
    updateLocalProgressRef.current = updateLocalProgress;
  }, [loadProgress, updateLocalProgress]);

  useEffect(() => {
    let active = true;
    loadProgressRef
      .current()
      .then((data) => {
        if (!active) return;
        setDashboardData(data);
        setErrorMessage(null);
        updateLocalProgressRef.current(data.progress);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load player dashboard data.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const retryLoad = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await loadProgressRef.current();
      setDashboardData(data);
      updateLocalProgressRef.current(data.progress);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load player dashboard data.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveDisplayName = async (nextDisplayName: string) => {
    const result = await saveProfile(nextDisplayName);
    updateLocalUser(result.user);
    showToast({
      title: 'Profile Updated',
      description: `Display name set to ${result.user.displayName}.`,
      variant: 'success',
    });
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading player dashboard">
        <SkeletonCard />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (errorMessage || !dashboardData || !user) {
    return (
      <ErrorState
        title="Dashboard Unavailable"
        description={errorMessage ?? 'Unable to load player progression.'}
        onRetry={() => void retryLoad()}
      />
    );
  }

  const activeProgress = dashboardData.progress ?? authProgress;

  return (
    <div className="space-y-6">
      <WelcomeHero
        user={user}
        progress={activeProgress}
        currentStageName={dashboardData.currentStageName}
        nextLevelNumber={dashboardData.nextLevelNumber}
        xpMilestone={dashboardData.xpMilestone}
        onContinuePlaying={() => navigate('/levels')}
        onEditProfile={() => setEditOpen(true)}
      />

      <DashboardStatsGrid progress={activeProgress} />

      <DailyChallengeWidget
        dailyStatus={dashboardData.dailyStatus}
        onOpenDaily={() => navigate('/daily')}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RecentActivityCard
          sessions={dashboardData.recentSessions}
          onOpenStatistics={() => navigate('/statistics')}
        />
        <RecentAchievementsCard
          achievements={dashboardData.recentAchievements}
          onOpenAchievements={() => navigate('/achievements')}
        />
      </div>

      <EditProfileModal
        open={editOpen}
        user={user}
        onClose={() => setEditOpen(false)}
        onSave={handleSaveDisplayName}
      />
    </div>
  );
}
