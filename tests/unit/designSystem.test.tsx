import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/app/providers/ToastProvider';
import { useToast } from '@/app/providers/useToast';
import { Button, ErrorState, Input, Modal, ProgressBar } from '@/components/common';

function ToastTester() {
  const { showToast } = useToast();
  return (
    <Button
      onClick={() =>
        showToast({
          title: 'Saved Profile',
          description: 'Settings updated.',
          variant: 'success',
          durationMs: 0,
        })
      }
    >
      Notify
    </Button>
  );
}

function ModalTester({ locked = false }: { locked?: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Confirm Action" locked={locked}>
      <p>Modal Body</p>
    </Modal>
  );
}

describe('Design System Components', () => {
  it('renders Button loading and disabled states cleanly', () => {
    render(
      <Button variant="primary" loading>
        Submitting
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Submitting' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('renders Input label and error state with aria-invalid', () => {
    render(<Input label="Topic" error="Topic is required" />);
    const input = screen.getByLabelText('Topic');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Topic is required')).toBeInTheDocument();
  });

  it('clamps ProgressBar values and shows percentage', () => {
    render(<ProgressBar value={145} max={100} label="XP Progress" showPercentage />);
    const bar = screen.getByRole('progressbar', { name: 'XP Progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('renders ErrorState and triggers retry callback', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<ErrorState title="API Timeout" description="Gemini timed out." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('closes unlocked Modal on Escape and keeps locked Modal open', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ModalTester key="unlocked" locked={false} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    rerender(<ModalTester key="locked" locked />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows and dismisses Toast notifications via ToastProvider', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Notify' }));
    expect(screen.getByText('Saved Profile')).toBeInTheDocument();
    expect(screen.getByText('Settings updated.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss Saved Profile' }));
    await waitFor(() => {
      expect(screen.queryByText('Saved Profile')).not.toBeInTheDocument();
    });
  });
});
