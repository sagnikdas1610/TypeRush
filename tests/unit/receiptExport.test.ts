import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PerformanceReceipt } from '@shared/index';

const toPngMock = vi.fn(async () => 'data:image/png;base64,MOCKPNG');
const pdfTextMock = vi.fn();
const pdfAddImageMock = vi.fn();
const pdfSaveMock = vi.fn();
const pdfSetFontSizeMock = vi.fn();

vi.mock('html-to-image', () => ({
  toPng: toPngMock,
}));

vi.mock('jspdf', () => ({
  jsPDF: class MockJsPdf {
    setFontSize = pdfSetFontSizeMock;
    text = pdfTextMock;
    addImage = pdfAddImageMock;
    save = pdfSaveMock;
  },
}));

describe('receiptExport service', () => {
  const receiptFixture: PerformanceReceipt = {
    receiptId: 'tr_abc123',
    sessionId: 'sess_1',
    playerDisplayName: 'Alex Typist',
    visibility: 'public',
    publicConsentAt: '2026-12-07T12:00:00.000Z',
    mode: 'campaign',
    levelNumber: 5,
    stageName: 'Beginner',
    netWpm: 74,
    rawWpm: 76,
    accuracy: 98.2,
    totalErrors: 2,
    totalChars: 240,
    correctChars: 236,
    incorrectChars: 4,
    durationMs: 38000,
    passed: true,
    xpEarned: 350,
    completedAt: '2026-12-07T11:55:00.000Z',
    createdAt: '2026-12-07T11:58:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds share URL and WhatsApp intent URL cleanly', async () => {
    const { buildReceiptShareUrl, buildWhatsAppShareUrl } = await import(
      '@/services/receipts/receiptExport'
    );

    const shareUrl = buildReceiptShareUrl('tr_abc123', 'https://typerush.vercel.app/');
    expect(shareUrl).toBe('https://typerush.vercel.app/receipt/tr_abc123');

    const waUrl = buildWhatsAppShareUrl(receiptFixture, shareUrl);
    expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(waUrl)).toContain('74 WPM');
    expect(decodeURIComponent(waUrl)).toContain('98.2% accuracy');
    expect(decodeURIComponent(waUrl)).toContain(shareUrl);
  });

  it('exports receipt element as PNG and PDF', async () => {
    const { exportReceiptAsPng, exportReceiptAsPdf } = await import(
      '@/services/receipts/receiptExport'
    );

    const el = document.createElement('div');
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      width: 600,
      height: 420,
      top: 0,
      left: 0,
      bottom: 420,
      right: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const dataUrl = await exportReceiptAsPng(el, 'tr_abc123');
    expect(dataUrl).toBe('data:image/png;base64,MOCKPNG');
    expect(toPngMock).toHaveBeenCalledTimes(1);

    await exportReceiptAsPdf(el, receiptFixture);
    expect(toPngMock).toHaveBeenCalledTimes(2);
    expect(pdfAddImageMock).toHaveBeenCalledTimes(1);
    expect(pdfSaveMock).toHaveBeenCalledWith('typerush-receipt-tr_abc123.pdf');
  });
});
