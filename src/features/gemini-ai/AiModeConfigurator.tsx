import { useState, type FormEvent } from 'react';
import {
  GeneratePassageRequestSchema,
  type GeneratePassageRequest,
  type LevelDifficulty,
  type PassageLength,
  type WritingStyle,
} from '@shared/index';
import { BookOpen, PenTool, Sparkles, Wand2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Select,
} from '@/components/common';

export type SelectableAiMode = 'ai_my_choice' | 'ai_choice' | 'ai_custom';

interface AiModeConfiguratorProps {
  mode: SelectableAiMode;
  difficulty: LevelDifficulty;
  length: PassageLength;
  generating: boolean;
  errorMessage: string | null;
  onModeChange: (mode: SelectableAiMode) => void;
  onDifficultyChange: (difficulty: LevelDifficulty) => void;
  onLengthChange: (length: PassageLength) => void;
  onGenerate: (request: GeneratePassageRequest) => Promise<void>;
  onUseOfflineFallback: () => void;
}

const MODE_TABS: ReadonlyArray<{
  id: SelectableAiMode;
  label: string;
  description: string;
  icon: typeof Sparkles;
}> = [
  {
    id: 'ai_my_choice',
    label: 'My Choice',
    description: 'Choose the exact topic, difficulty, writing style, language, and length.',
    icon: BookOpen,
  },
  {
    id: 'ai_choice',
    label: 'AI Choice',
    description: 'Gemini independently picks a fresh topic, subject, and writing style.',
    icon: Sparkles,
  },
  {
    id: 'ai_custom',
    label: 'Custom Writing',
    description: 'Provide your own custom prompt instructions for Gemini to follow.',
    icon: PenTool,
  },
];

const DIFFICULTY_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'expert', label: 'Expert' },
  { value: 'master', label: 'Master' },
];

const LENGTH_OPTIONS = [
  { value: 'short', label: 'Short (35–55 words)' },
  { value: 'medium', label: 'Medium (65–95 words)' },
  { value: 'long', label: 'Long (110–150 words)' },
];

const STYLE_OPTIONS = [
  { value: 'informative', label: 'Informative' },
  { value: 'technical', label: 'Technical' },
  { value: 'narrative', label: 'Narrative' },
  { value: 'conversational', label: 'Conversational' },
  { value: 'creative', label: 'Creative' },
];

export function AiModeConfigurator({
  mode,
  difficulty,
  length,
  generating,
  errorMessage,
  onModeChange,
  onDifficultyChange,
  onLengthChange,
  onGenerate,
  onUseOfflineFallback,
}: AiModeConfiguratorProps) {
  const [topic, setTopic] = useState('Python Programming');
  const [language, setLanguage] = useState('English');
  const [writingStyle, setWritingStyle] = useState<WritingStyle>('informative');
  const [customPrompt, setCustomPrompt] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeTab = MODE_TABS.find((t) => t.id === mode) ?? MODE_TABS[0]!;

  const submitGeneration = async (event?: FormEvent) => {
    event?.preventDefault();
    const payload: GeneratePassageRequest = {
      mode,
      difficulty,
      length,
      language,
      writingStyle,
      ...(mode === 'ai_my_choice' ? { topic } : {}),
      ...(mode === 'ai_custom' ? { customPrompt } : {}),
    };

    const parsed = GeneratePassageRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Please check your AI options.');
      return;
    }

    setValidationError(null);
    await onGenerate(parsed.data);
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <div className="flex items-center gap-2">
            <CardTitle>Gemini Passage Studio</CardTitle>
            <Badge variant="accent" size="sm">
              Server-Verified AI
            </Badge>
          </div>
          <CardDescription>{activeTab.description}</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div role="tablist" aria-label="AI Passage Modes" className="flex flex-wrap gap-2">
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = tab.id === mode;
            return (
              <Button
                key={tab.id}
                role="tab"
                aria-selected={selected}
                variant={selected ? 'primary' : 'secondary'}
                size="sm"
                leftIcon={<Icon className="w-3.5 h-3.5" />}
                onClick={() => {
                  setValidationError(null);
                  onModeChange(tab.id);
                }}
              >
                {tab.label}
              </Button>
            );
          })}
        </div>

        <form onSubmit={(e) => void submitGeneration(e)} className="space-y-4">
          {mode === 'ai_my_choice' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Python Programming, Space Exploration"
                maxLength={80}
              />
              <Select
                label="Writing Style"
                value={writingStyle}
                onChange={(e) => setWritingStyle(e.target.value as WritingStyle)}
                options={STYLE_OPTIONS}
              />
              <Input
                label="Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="English"
                maxLength={30}
              />
            </div>
          ) : null}

          {mode === 'ai_custom' ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-custom-prompt"
                  className="text-xs font-semibold text-[var(--text-primary)] tracking-wide"
                >
                  Custom Instructions
                </label>
                <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                  {customPrompt.length} / 300
                </span>
              </div>
              <textarea
                id="ai-custom-prompt"
                rows={3}
                maxLength={300}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="e.g., Generate a passage about artificial intelligence, robotics, and future technology using intermediate-level English."
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Difficulty"
              value={difficulty}
              onChange={(e) => onDifficultyChange(e.target.value as LevelDifficulty)}
              options={DIFFICULTY_OPTIONS}
            />
            <Select
              label="Passage Length"
              value={length}
              onChange={(e) => onLengthChange(e.target.value as PassageLength)}
              options={LENGTH_OPTIONS}
            />
          </div>

          {validationError ? (
            <p role="alert" className="text-xs font-medium text-[var(--semantic-danger)]">
              {validationError}
            </p>
          ) : null}

          {errorMessage ? (
            <div className="space-y-3">
              <ErrorState
                title="Gemini Passage Generation Failed"
                description={errorMessage}
                onRetry={() => void submitGeneration()}
                retryLabel="Retry Gemini Generation"
              />
              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2.5 text-xs">
                <span className="text-[var(--text-secondary)]">
                  Want to keep practicing offline while AI is unavailable? (Labeled clearly as
                  non-AI, unranked practice)
                </span>
                <Button variant="secondary" size="sm" onClick={onUseOfflineFallback}>
                  Use Offline Practice
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-end">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={generating}
              leftIcon={<Wand2 className="w-4 h-4" />}
            >
              {generating ? 'Generating with Gemini...' : 'Generate Passage'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
