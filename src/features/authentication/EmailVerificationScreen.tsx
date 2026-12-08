import { APP_NAME } from '@shared/index';
import { CheckCircle2, Keyboard, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, ErrorState } from '@/components/common';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useAuth } from './useAuth';

export function EmailVerificationScreen() {
  const {
    pendingVerificationEmail,
    isSigningIn,
    errorMessage,
    checkEmailVerification,
    resendVerificationEmail,
    signOut,
  } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="h-16 px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white shadow-sm">
            <Keyboard className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="text-sm font-bold leading-tight">{APP_NAME}</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <Card padding="lg" className="max-w-md w-full space-y-5">
          <div className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <MailCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <Badge variant="warning" size="sm">
              Email Verification Required
            </Badge>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Verify Your Email Address
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {pendingVerificationEmail ?? 'your email'}
              </span>
              . Your Firestore player record and campaign progress unlock immediately once your email
              is verified.
            </p>
          </div>

          {errorMessage ? (
            <ErrorState title="Verification Pending" description={errorMessage} />
          ) : null}

          <div className="space-y-2.5">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={isSigningIn}
              onClick={() => void checkEmailVerification()}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
            >
              I&apos;ve Verified My Email — Continue
            </Button>

            <Button
              variant="secondary"
              size="md"
              className="w-full"
              disabled={isSigningIn}
              onClick={() => void resendVerificationEmail()}
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              Resend Verification Email
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={isSigningIn}
              onClick={() => void signOut()}
              leftIcon={<LogOut className="w-4 h-4" />}
            >
              Sign Out &amp; Switch Account
            </Button>
          </div>
        </Card>
      </main>
    </div>
  );
}
