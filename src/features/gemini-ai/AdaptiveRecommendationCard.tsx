import type { LevelDifficulty, PassageLength, RecommendDifficultyResponse } from '@shared/index';
import { BrainCircuit, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/common';

interface AdaptiveRecommendationCardProps {
  recommendation: RecommendDifficultyResponse | null;
  loading: boolean;
  onApply: (difficulty: LevelDifficulty, length: PassageLength) => void;
}

export function AdaptiveRecommendationCard({
  recommendation,
  loading,
  onApply,
}: AdaptiveRecommendationCardProps) {
  if (loading) {
    return (
      <Card padding="md">
        <div className="space-y-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </Card>
    );
  }

  if (!recommendation) return null;

  return (
    <Card padding="md">
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <BrainCircuit className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">Adaptive Difficulty Coach</CardTitle>
              <Badge
                variant={recommendation.source === 'gemini_ai' ? 'accent' : 'neutral'}
                size="sm"
              >
                {recommendation.source === 'gemini_ai'
                  ? `Gemini (${recommendation.modelUsed})`
                  : 'Baseline Rules'}
              </Badge>
            </div>
            <CardDescription className="text-xs mt-1">{recommendation.rationale}</CardDescription>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          onClick={() =>
            onApply(recommendation.recommendedDifficulty, recommendation.recommendedLength)
          }
          className="shrink-0"
        >
          Apply ({recommendation.recommendedDifficulty} • {recommendation.recommendedLength})
        </Button>
      </CardHeader>

      <CardContent className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
        <span>
          Focus: <strong className="text-[var(--text-primary)]">{recommendation.suggestedFocus}</strong>
        </span>
        {recommendation.metricsSummary.sessionCount > 0 ? (
          <span className="font-mono tabular-nums text-[var(--text-muted)]">
            Rolling ({recommendation.metricsSummary.sessionCount} runs):{' '}
            {recommendation.metricsSummary.avgWpm} WPM • {recommendation.metricsSummary.avgAccuracy}% Acc
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}
