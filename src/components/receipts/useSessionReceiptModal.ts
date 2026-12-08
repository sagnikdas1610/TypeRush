import { useCallback, useState } from 'react';
import type { PerformanceReceipt, ReceiptVisibility } from '@shared/index';
import { useToast } from '@/app/providers/useToast';
import { useAudio } from '@/features/audio/useAudio';
import {
  createPerformanceReceipt,
  updateReceiptVisibility,
} from '@/services/api/receiptsApi';

export function useSessionReceiptModal() {
  const { showToast } = useToast();
  const { playSfx } = useAudio();
  const [receipt, setReceipt] = useState<PerformanceReceipt | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  const openReceiptForSession = useCallback(
    async (sessionId: string) => {
      setLoadingReceipt(true);
      try {
        const res = await createPerformanceReceipt(sessionId);
        setReceipt(res.receipt);
        if (res.unlockedAchievements.length > 0) {
          void playSfx('achievement');
          showToast({
            title: 'Achievement Unlocked!',
            description: res.unlockedAchievements.map((a) => a.title).join(', '),
            variant: 'success',
          });
        }
      } catch (err) {
        showToast({
          title: 'Receipt Generation Failed',
          description: err instanceof Error ? err.message : 'Unable to generate E-Receipt.',
          variant: 'error',
        });
      } finally {
        setLoadingReceipt(false);
      }
    },
    [playSfx, showToast],
  );

  const handleUpdateVisibility = useCallback(
    async (
      receiptId: string,
      visibility: ReceiptVisibility,
      consentConfirmed?: boolean,
    ) => {
      const updated = await updateReceiptVisibility(receiptId, visibility, consentConfirmed);
      setReceipt(updated.receipt);
    },
    [],
  );

  const closeReceipt = useCallback(() => {
    setReceipt(null);
  }, []);

  return {
    receipt,
    loadingReceipt,
    openReceiptForSession,
    handleUpdateVisibility,
    closeReceipt,
  };
}
