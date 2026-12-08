import { useCallback, useEffect, useRef, useState } from 'react';
import { STAGES, type GameLevelsResponse } from '@shared/index';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, ErrorState, ProgressBar, SkeletonCard } from '@/components/common';
import { StageSection } from '@/components/levels';
import { fetchGameLevels } from '@/services/api/gameApi';

interface LevelsPageProps {
  loadLevels?: () => Promise<GameLevelsResponse>;
}

export function LevelsPage({ loadLevels = fetchGameLevels }: LevelsPageProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<GameLevelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<number | 'all'>('all');

  const loadLevelsRef = useRef(loadLevels);
  useEffect(() => {
    loadLevelsRef.current = loadLevels;
  }, [loadLevels]);

  useEffect(() => {
    let active = true;
    loadLevelsRef
      .current()
      .then((res) => {
        if (!active) return;
        setData(res);
        setErrorMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load campaign levels.',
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
      const res = await loadLevelsRef.current();
      setData(res);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load campaign levels.');
    } finally {
      setLoading(false);
    }
  }, []);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading campaign levels">
        <SkeletonCard />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (errorMessage || !data) {
    return (
      <ErrorState
        title="Campaign Unavailable"
        description={errorMessage ?? 'Unable to load campaign levels.'}
        onRetry={() => void retryLoad()}
      />
    );
  }

  const visibleStages =
    selectedStage === 'all' ? STAGES : STAGES.filter((stage) => stage.stage === selectedStage);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">25-Level Campaign</Badge>
              <Badge variant="neutral">Current Level: {data.currentLevel} / 25</Badge>
            </div>
            <h2 className="mt-2 text-xl font-bold text-[var(--text-primary)]">
              Campaign Progression Map
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Pass each level&apos;s verified speed and accuracy thresholds to unlock the next challenge.
            </p>
          </div>

          <div className="w-full lg:w-64 shrink-0">
            <ProgressBar
              value={data.completedLevelsCount}
              max={data.totalLevels}
              label={`${data.completedLevelsCount} of ${data.totalLevels} levels cleared`}
              showPercentage
            />
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
          <Button
            variant={selectedStage === 'all' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setSelectedStage('all')}
          >
            All Stages
          </Button>
          {STAGES.map((stage) => (
            <Button
              key={stage.stage}
              variant={selectedStage === stage.stage ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSelectedStage(stage.stage)}
            >
              Stage {stage.stage}: {stage.name}
            </Button>
          ))}
        </div>
      </Card>

      <div className="space-y-8">
        {visibleStages.map((stage) => {
          const stageLevels = data.levels.filter((lvl) => lvl.stage === stage.stage);
          return (
            <StageSection
              key={stage.stage}
              stage={stage}
              levels={stageLevels}
              onPlayLevel={(lvl) => navigate(`/play/${lvl}`)}
            />
          );
        })}
      </div>
    </div>
  );
}
