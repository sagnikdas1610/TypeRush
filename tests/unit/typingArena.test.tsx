import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TypingArena } from '@/components/game';

describe('TypingArena Component', () => {
  it('validates real-time keystrokes, supports Backspace, and fires onComplete once', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    render(
      <TypingArena
        title="Level 1: Warmup"
        passage="hi!"
        minWpm={10}
        minAccuracy={80}
        onComplete={onComplete}
      />,
    );

    const arena = screen.getByRole('textbox', { name: 'Typing arena' });
    await user.click(arena);

    // Type wrong char first, inspect incorrect marker, fix with Backspace, then finish
    await user.keyboard('hx');
    const spansDuringError = arena.querySelectorAll('[data-char-state]');
    expect(spansDuringError[0]).toHaveAttribute('data-char-state', 'correct');
    expect(spansDuringError[1]).toHaveAttribute('data-char-state', 'incorrect');

    await user.keyboard('{Backspace}i!');

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    const [payload, metrics] = onComplete.mock.calls[0]!;
    expect(payload.typedText).toBe('hi!');
    expect(payload.correctedErrors).toBe(1);
    expect(payload.timedOut).toBe(false);
    expect(metrics.correctChars).toBe(3);
    expect(metrics.totalErrors).toBe(1);

    // Further typing must not double-trigger onComplete
    await user.keyboard('extra');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('blocks paste events without modifying typed progress', async () => {
    const user = userEvent.setup();
    render(<TypingArena title="Paste Guard" passage="abc" />);

    const arena = screen.getByRole('textbox', { name: 'Typing arena' });
    await user.click(arena);

    const pasteEvent = createEvent.paste(arena, {
      clipboardData: { getData: () => 'abc' },
    });
    fireEvent(arena, pasteEvent);

    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(screen.getByText('0% complete')).toBeInTheDocument();
  });

  it('displays focus-loss banner on window blur and clears on refocus, and resets on Restart', async () => {
    const user = userEvent.setup();
    const onRestart = vi.fn();
    render(<TypingArena title="Focus Test" passage="hello world" onRestart={onRestart} />);

    const arena = screen.getByRole('textbox', { name: 'Typing arena' });
    await user.click(arena);
    await user.keyboard('he');

    fireEvent(window, new Event('blur'));
    expect(
      await screen.findByText(/Focus lost — click the typing box to continue typing/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Blurs: 1')).toBeInTheDocument();

    await user.click(arena);
    expect(
      screen.queryByText(/Focus lost — click the typing box to continue typing/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restart' }));
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(screen.getByText('0% complete')).toBeInTheDocument();
  });
});
