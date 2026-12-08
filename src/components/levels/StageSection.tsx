import type { LevelWithProgress, StageDefinition } from '@shared/index';
import { Badge, Card, ProgressBar } from '@/components/common';
import { LevelCard } from './LevelCard';

interface StageSectionProps {
  stage: StageDefinition;
  levels: readonly LevelWithProgress[];
  onPlayLevel: (levelNumber: number) => void;
}

export function StageSection({ stage, levels, onPlayLevel }: StageSectionProps) {
  const completedCount = levels.filter((lvl) => lvl.completed).length;

  return (
    <section aria-label={`Stage ${stage.stage}: ${stage.name}`} className="space-y-4">
      <Card padding="md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Badge variant="accent">Stage {stage.stage}</Badge>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">{stage.name}</h2>
              <Badge variant={completedCount === levels.length ? 'success' : 'neutral'} size="sm">
                {completedCount} / {levels.length} Cleared
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{stage.description}</p>
          </div>
          <div className="w-full md:w-56 shrink-0">
            <ProgressBar
              value={completedCount}
              max={levels.length}
              variant={completedCount === levels.length ? 'success' : 'accent'}
              size="sm"
              showPercentage
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {levels.map((level) => (
          <LevelCard key={level.levelNumber} level={level} onPlay={onPlayLevel} />
        ))}
      </div>
    </section>
  );
}
