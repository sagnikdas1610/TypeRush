import { type FormEvent, useState } from 'react';
import { APP_NAME, APP_TAGLINE } from '@shared/index';
import {
  AlertTriangle,
  Award,
  Flame,
  Keyboard,
  Lock,
  Mail,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ErrorState } from '@/components/common';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useAuth } from './useAuth';

const HIGHLIGHTS = [
  {
    icon: Flame,
    title: '25-Level Campaign',
    detail: 'Progress through 5 stages from Beginner to AI Master.',
  },
  {
    icon: Sparkles,
    title: 'Gemini AI Passages',
    detail: 'My Choice, AI Choice, Custom Writing & Adaptive Difficulty.',
  },
  {
    icon: ShieldCheck,
    title: 'Boss Encounters',
    detail: 'High-accuracy stage trials with server-verified progression.',
  },
  {
    icon: Award,
    title: 'Verified Receipts',
    detail: 'Export PNG & PDF performance cards and share safely.',
  },
] as const;

export function LoginScreen() {
  const {
    isConfigured,
    missingConfigKeys,
    isSigningIn,
    errorMessage,
    canRetrySessionSync,
    canSignInAsGuest,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signInAsGuest,
    retrySessionSync,
    signOut,
  } = useAuth();

  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleEmailSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (emailMode === 'signup') {
      void signUpWithEmail(email, password, displayName);
    } else {
      void signInWithEmail(email, password);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="h-16 px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white shadow-sm">
            <Keyboard className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">{APP_NAME}</p>
            <p className="text-[11px] font-medium text-[var(--accent-primary)]">{APP_TAGLINE}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Badge variant="accent" size="sm" icon={<Monitor className="w-3 h-3" />}>
            Desktop Verified
          </Badge>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <Card className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <Badge variant="accent" icon={<Keyboard className="w-3.5 h-3.5" />}>
                AI-Powered Typing Platform
              </Badge>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Master Speed &amp; Precision.
              </h1>
              <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                Compete across 25 progressive levels, unlock stage Boss Challenges, and practice with
                real-time Google Gemini passages—all backed by persistent cloud progression.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <Icon className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span>{item.title}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                All XP, level unlocks, and leaderboard rankings are verified server-side.
              </span>
            </div>
          </Card>

          <Card className="lg:col-span-5 flex flex-col justify-center">
            <CardHeader>
              <div>
                <CardTitle>Sign In to Play</CardTitle>
                <CardDescription>
                  Google authentication is required to save levels, XP, streaks, and receipts.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {!isConfigured ? (
                <div
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-[var(--semantic-warning)]/40 bg-amber-500/10 p-4 text-xs space-y-2"
                >
                  <div className="flex items-center gap-2 font-semibold text-[var(--semantic-warning)]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Firebase Configuration Needed</span>
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    Add your Firebase Web App credentials to{' '}
                    <code className="font-mono text-[var(--text-primary)]">.env.local</code> before
                    signing in:
                  </p>
                  <ul className="font-mono text-[11px] text-[var(--text-muted)] space-y-0.5 list-disc pl-4">
                    {missingConfigKeys.map((key) => (
                      <li key={key}>{key}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {errorMessage ? (
                <ErrorState
                  title="Authentication Error"
                  description={errorMessage}
                  onRetry={canRetrySessionSync ? () => void retrySessionSync() : undefined}
                  retryLabel="Retry Session Sync"
                />
              ) : null}

              <Button
                variant="primary"
                size="lg"
                className="w-full"
                loading={isSigningIn}
                disabled={!isConfigured || isSigningIn}
                onClick={() => void signInWithGoogle()}
                leftIcon={
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                }
              >
                {isSigningIn ? 'Signing in with Google...' : 'Continue with Google'}
              </Button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[var(--border-subtle)]" />
                <span className="mx-3 shrink-0 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  or continue with verified email
                </span>
                <div className="flex-grow border-t border-[var(--border-subtle)]" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                <div className="grid grid-cols-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setEmailMode('signin')}
                    className={`rounded-[var(--radius-sm)] py-1 font-medium transition-colors ${
                      emailMode === 'signin'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Email Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailMode('signup')}
                    className={`rounded-[var(--radius-sm)] py-1 font-medium transition-colors ${
                      emailMode === 'signup'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {emailMode === 'signup' ? (
                  <input
                    type="text"
                    placeholder="Display Name (2-40 chars)"
                    aria-label="Display Name"
                    disabled={!isConfigured || isSigningIn}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    minLength={2}
                    maxLength={40}
                    required
                    className="w-full h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-50"
                  />
                ) : null}

                <input
                  type="email"
                  placeholder="Email address"
                  aria-label="Email address"
                  disabled={!isConfigured || isSigningIn}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-50"
                />

                <input
                  type="password"
                  placeholder="Password (min 6 characters)"
                  aria-label="Password"
                  disabled={!isConfigured || isSigningIn}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                  className="w-full h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-50"
                />

                <Button
                  type="submit"
                  variant="secondary"
                  size="md"
                  className="w-full"
                  disabled={!isConfigured || isSigningIn}
                  loading={isSigningIn}
                  leftIcon={<Mail className="w-3.5 h-3.5" />}
                >
                  {emailMode === 'signup' ? 'Create Account & Send Verification' : 'Sign In with Email'}
                </Button>
              </form>

              {canSignInAsGuest ? (
                <Button
                  variant="secondary"
                  size="lg"
                  className="w-full"
                  loading={isSigningIn}
                  disabled={isSigningIn}
                  onClick={() => void signInAsGuest()}
                >
                  Continue as Guest (Local Test Mode)
                </Button>
              ) : null}

              {canRetrySessionSync ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => void signOut()}
                >
                  Sign Out &amp; Switch Account
                </Button>
              ) : null}

              <p className="text-center text-[11px] text-[var(--text-muted)]">
                {canSignInAsGuest
                  ? 'Local test preview active (automatically disabled in production builds and once Firebase is configured).'
                  : 'Google account required. Guest mode is not available.'}
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
