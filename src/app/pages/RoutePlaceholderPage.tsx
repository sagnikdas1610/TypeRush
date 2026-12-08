import { useState } from 'react';
import { Bell, Layers, Sparkles } from 'lucide-react';
import { useTheme } from '@/app/providers/useTheme';
import { useToast } from '@/app/providers/useToast';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  ProgressBar,
  SkeletonCard,
} from '@/components/common';
import type { NavItem } from '@/components/layout/navigation';
import { useAudio } from '@/features/audio/useAudio';

interface RoutePlaceholderPageProps {
  route: NavItem;
}

export function RoutePlaceholderPage({ route }: RoutePlaceholderPageProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { bgmPausedForGameOver, playGameOver, resumeAfterGameOver } = useAudio();
  const [modalOpen, setModalOpen] = useState(false);

  const isDashboard = route.path === '/';

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <div className="flex items-center gap-2.5">
              <CardTitle>{route.label}</CardTitle>
              <Badge variant="accent">{route.phaseLabel} Target</Badge>
            </div>
            <CardDescription>{route.description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<Layers className="w-5 h-5" />}
            title={`${route.label} Shell Ready`}
            description={`This module will be connected to live Firebase & backend services in ${route.phaseLabel}. Zero simulated player metrics are displayed.`}
          />
        </CardContent>
      </Card>

      {isDashboard ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Design System Verification</CardTitle>
                <CardDescription>
                  Interactive check for Phase 02 tokens, Light/Dark theme, Toast stack, Modal dialog,
                  and AudioManager controls.
                </CardDescription>
              </div>
              <Badge variant="neutral">{resolvedTheme === 'dark' ? 'Dark' : 'Light'} Mode</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgressBar value={2} max={16} label="Roadmap Shell Progress (Phase 02 / 16)" showPercentage />
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button variant="primary" size="sm" onClick={toggleTheme}>
                  Toggle Theme
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Bell className="w-3.5 h-3.5" />}
                  onClick={() =>
                    showToast({
                      title: 'Design System Ready',
                      description: 'Toast notifications and theme tokens are active.',
                      variant: 'success',
                    })
                  }
                >
                  Trigger Toast
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                  onClick={() => setModalOpen(true)}
                >
                  Open Modal
                </Button>
                {bgmPausedForGameOver ? (
                  <Button variant="primary" size="sm" onClick={() => void resumeAfterGameOver()}>
                    Resume BGM
                  </Button>
                ) : (
                  <Button
                    variant="boss"
                    size="sm"
                    onClick={() => void playGameOver('phase-02-check')}
                  >
                    Test Game Over Audio
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Loading State Preview</CardTitle>
                <CardDescription>
                  Skeleton placeholders reserved for authenticated Firestore player statistics in
                  Phase 05.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SkeletonCard />
              <SkeletonCard />
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="TypeRush 2.0 Modal Primitive"
        description="Supports Escape dismissal, backdrop click, and accessible dialog roles."
        footer={
          <Button variant="primary" size="sm" onClick={() => setModalOpen(false)}>
            Done
          </Button>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          Modals automatically respect Light and Dark tokens as well as user reduced-motion
          preferences.
        </p>
      </Modal>
    </div>
  );
}
