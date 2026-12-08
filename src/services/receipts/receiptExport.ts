import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { PerformanceReceipt } from '@shared/index';

export function buildReceiptShareUrl(receiptId: string, origin?: string): string {
  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://typerush.app');
  return `${baseOrigin.replace(/\/+$/, '')}/receipt/${encodeURIComponent(receiptId)}`;
}

export function buildWhatsAppShareUrl(receipt: PerformanceReceipt, shareUrl: string): string {
  const modeLabel =
    receipt.levelNumber !== null ? `Level ${receipt.levelNumber}` : receipt.mode.replace(/_/g, ' ');
  const text = [
    `I verified ${receipt.netWpm} WPM at ${receipt.accuracy}% accuracy on TypeRush 2.0 (${modeLabel})!`,
    `Verify receipt: ${shareUrl}`,
  ].join(' ');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportReceiptAsPng(
  element: HTMLElement,
  receiptId: string,
): Promise<string> {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: '#FFFEFA',
  });
  triggerDownload(dataUrl, `typerush-receipt-${receiptId}.png`);
  return dataUrl;
}

export async function exportReceiptAsPdf(
  element: HTMLElement,
  receipt: PerformanceReceipt,
): Promise<void> {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: '#FFFEFA',
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  pdf.setFontSize(14);
  pdf.text('TypeRush 2.0 — Verified Performance Receipt', 14, 18);
  pdf.setFontSize(10);
  pdf.text(`Receipt ID: ${receipt.receiptId} • Player: ${receipt.playerDisplayName}`, 14, 25);

  const imgWidth = 182;
  const rect = element.getBoundingClientRect();
  const ratio = rect.width > 0 ? rect.height / rect.width : 0.72;
  const imgHeight = Math.min(220, Math.max(80, Math.round(imgWidth * ratio)));

  pdf.addImage(dataUrl, 'PNG', 14, 32, imgWidth, imgHeight);
  pdf.save(`typerush-receipt-${receipt.receiptId}.pdf`);
}
