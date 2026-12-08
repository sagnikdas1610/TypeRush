import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from '@/components/common';
import { EmailVerificationScreen } from './EmailVerificationScreen';
import { LoginScreen } from './LoginScreen';
import { useAuth } from './useAuth';

export function AuthGuard({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <Card className="max-w-sm w-full text-center space-y-3">
          <Loader2
            className="w-7 h-7 animate-spin text-[var(--accent-primary)] mx-auto"
            aria-hidden="true"
          />
          <h1 className="text-base font-semibold text-[var(--text-primary)]">
            Restoring Player Session
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Verifying your credentials and loading saved progress...
          </p>
        </Card>
      </div>
    );
  }

  if (status === 'email_unverified') {
    return <EmailVerificationScreen />;
  }

  if (status !== 'authenticated') {
    return <LoginScreen />;
  }

  return <>{children}</>;
}
