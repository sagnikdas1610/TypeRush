import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { APP_NAME, APP_TAGLINE } from '@shared/index';

describe('Phase 04 Baseline Smoke Test', () => {
  it('exports application identity from @shared', () => {
    expect(APP_NAME).toBe('TypeRush 2.0');
    expect(APP_TAGLINE).toBe('Type Your Limit.');
  });

  it('renders the desktop login gate when unauthenticated', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('TypeRush 2.0')).toBeInTheDocument();
    });
    expect(screen.getByText('Type Your Limit.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign In to Play' })).toBeInTheDocument();
  });
});
