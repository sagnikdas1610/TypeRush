import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import { APP_NAME, APP_TAGLINE } from '@shared/index';

const DESKTOP_SIGNALS: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  platform: 'Win32',
  maxTouchPoints: 0,
  uaDataMobile: false,
  uaDataPlatform: 'Windows',
  hasCoarsePrimaryPointer: false,
  hasFineAnyPointer: true,
  hasHoverCapability: true,
  hasNoHover: false,
};

describe('Phase 04 Baseline Smoke Test', () => {
  it('exports application identity from @shared', () => {
    expect(APP_NAME).toBe('TypeRush 2.0');
    expect(APP_TAGLINE).toBe('Type Your Limit.');
  });

  it('renders the desktop login gate when unauthenticated', async () => {
    render(<App deviceSignals={DESKTOP_SIGNALS} />);
    await waitFor(() => {
      expect(screen.getByText('TypeRush 2.0')).toBeInTheDocument();
    });
    expect(screen.getByText('Type Your Limit.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign In to Play' })).toBeInTheDocument();
  });
});
