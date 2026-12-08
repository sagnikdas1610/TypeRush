import { APP_NAME, APP_TAGLINE } from '@shared/index';
import { CheckCircle2, Keyboard, Laptop, Monitor, ShieldAlert, Smartphone, Tablet, XCircle } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/common';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import type { DeviceEligibilityResult } from './detectDevice';

interface DesktopRequiredScreenProps {
  result: DeviceEligibilityResult;
}

const SUPPORTED_DEVICES = [
  'Windows desktop computers',
  'Windows laptops (including touchscreen laptops)',
  'macOS desktop computers (iMac, Mac mini, Mac Studio)',
  'Apple MacBooks',
] as const;

const UNSUPPORTED_DEVICES = [
  'Android smartphones',
  'iPhones',
  'Android tablets (including landscape mode)',
  'iPads (including desktop browser mode)',
  'Other mobile or tablet devices',
] as const;

export function DesktopRequiredScreen({ result }: DesktopRequiredScreenProps) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="h-16 px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white">
            <Keyboard className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">{APP_NAME}</p>
            <p className="text-[11px] font-medium text-[var(--accent-primary)]">{APP_TAGLINE}</p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-3xl w-full space-y-6">
          <Card>
            <CardHeader>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="danger" icon={<ShieldAlert className="w-3.5 h-3.5" />}>
                    Desktop Required
                  </Badge>
                  <Badge variant="neutral">Detected: {result.platformLabel}</Badge>
                </div>
                <CardTitle className="text-2xl font-bold tracking-tight">
                  Desktop or Laptop Required
                </CardTitle>
                <CardDescription className="text-base">{result.explanation}</CardDescription>
              </div>
              <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Monitor className="w-6 h-6" aria-hidden="true" />
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)] leading-relaxed">
                <span className="font-semibold text-[var(--text-primary)]">
                  Why access is restricted:
                </span>{' '}
                TypeRush 2.0 uses real-time physical keyboard telemetry, strict WPM/accuracy
                progression, and timed Boss Challenges designed for desktop and laptop keyboards.
                Mobile and tablet views—including tablet landscape mode—are intentionally disabled.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[var(--radius-md)] border border-emerald-500/25 bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semantic-success)]">
                    <Laptop className="w-4 h-4" aria-hidden="true" />
                    <span>Supported Computers</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                    {SUPPORTED_DEVICES.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0 text-[var(--semantic-success)]"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-[var(--radius-md)] border border-rose-500/25 bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--semantic-danger)]">
                    <div className="flex items-center gap-1" aria-hidden="true">
                      <Smartphone className="w-4 h-4" />
                      <Tablet className="w-4 h-4" />
                    </div>
                    <span>Unsupported Devices</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                    {UNSUPPORTED_DEVICES.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <XCircle
                          className="w-3.5 h-3.5 shrink-0 text-[var(--semantic-danger)]"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-xs text-[var(--text-muted)]">
                Using a Windows or macOS computer? Resizing your browser window is fully supported.
                Make sure your browser is not emulating a mobile or tablet user agent.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
