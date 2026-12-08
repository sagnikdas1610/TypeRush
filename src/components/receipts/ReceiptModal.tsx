import { useRef, useState } from 'react';
import type { PerformanceReceipt, ReceiptVisibility } from '@shared/index';
import {
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Lock,
  MessageCircle,
} from 'lucide-react';
import { useToast } from '@/app/providers/useToast';
import { Button, Modal } from '@/components/common';
import {
  buildReceiptShareUrl,
  buildWhatsAppShareUrl,
  exportReceiptAsPdf,
  exportReceiptAsPng,
} from '@/services/receipts/receiptExport';
import { ReceiptCard } from './ReceiptCard';

export interface ReceiptModalProps {
  open: boolean;
  receipt: PerformanceReceipt | null;
  onClose: () => void;
  onUpdateVisibility: (
    receiptId: string,
    visibility: ReceiptVisibility,
    consentConfirmed?: boolean,
  ) => Promise<void>;
}

export function ReceiptModal({
  open,
  receipt,
  onClose,
  onUpdateVisibility,
}: ReceiptModalProps) {
  const { showToast } = useToast();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [updatingVisibility, setUpdatingVisibility] = useState(false);
  const [exportingKind, setExportingKind] = useState<'png' | 'pdf' | null>(null);
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const isPublic = receipt.visibility === 'public';
  const shareUrl = buildReceiptShareUrl(receipt.receiptId);
  const whatsappUrl = buildWhatsAppShareUrl(receipt, shareUrl);

  const handlePublish = async () => {
    if (!consentChecked) return;
    setUpdatingVisibility(true);
    try {
      await onUpdateVisibility(receipt.receiptId, 'public', true);
      showToast({
        title: 'Receipt Made Public',
        description: 'Share link and WhatsApp sharing are now enabled.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Failed to Update Visibility',
        description: err instanceof Error ? err.message : 'Unable to update receipt privacy.',
        variant: 'error',
      });
    } finally {
      setUpdatingVisibility(false);
    }
  };

  const handleMakePrivate = async () => {
    setUpdatingVisibility(true);
    try {
      await onUpdateVisibility(receipt.receiptId, 'private');
      setConsentChecked(false);
      showToast({
        title: 'Receipt Set to Private',
        description: 'Public visitors can no longer view this receipt.',
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Failed to Update Visibility',
        description: err instanceof Error ? err.message : 'Unable to update receipt privacy.',
        variant: 'error',
      });
    } finally {
      setUpdatingVisibility(false);
    }
  };

  const handleExportPng = async () => {
    if (!cardRef.current) return;
    setExportingKind('png');
    try {
      await exportReceiptAsPng(cardRef.current, receipt.receiptId);
      showToast({ title: 'PNG Exported', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'PNG Export Failed',
        description: err instanceof Error ? err.message : 'Unable to render receipt PNG.',
        variant: 'error',
      });
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportPdf = async () => {
    if (!cardRef.current) return;
    setExportingKind('pdf');
    try {
      await exportReceiptAsPdf(cardRef.current, receipt);
      showToast({ title: 'PDF Exported', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'PDF Export Failed',
        description: err instanceof Error ? err.message : 'Unable to render receipt PDF.',
        variant: 'error',
      });
    } finally {
      setExportingKind(null);
    }
  };

  const handleCopyShareUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopied(true);
      showToast({ title: 'Public Link Copied', description: shareUrl, variant: 'success' });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast({
        title: 'Copy Failed',
        description: 'Unable to copy to clipboard.',
        variant: 'error',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Verified Performance Receipt"
      description="Export this immutable typing receipt locally or manage explicit public sharing."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <ReceiptCard ref={cardRef} receipt={receipt} />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exportingKind === 'png'}
            onClick={() => void handleExportPng()}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export PNG
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exportingKind === 'pdf'}
            onClick={() => void handleExportPdf()}
            leftIcon={<FileText className="w-4 h-4" />}
          >
            Export PDF
          </Button>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
          {!isPublic ? (
            <>
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[var(--text-secondary)] mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Private by Default
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Only your signed-in account can view this receipt. Publishing exposes your
                    display name and verified run metrics on the share URL (never email or UID).
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-primary)]"
                />
                <span>
                  I consent to making this verified Performance Receipt publicly viewable via its
                  share link.
                </span>
              </label>

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!consentChecked}
                  loading={updatingVisibility}
                  onClick={() => void handlePublish()}
                  leftIcon={<Globe className="w-4 h-4" />}
                >
                  Publish Public Receipt
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Globe className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Publicly Shared Receipt</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={updatingVisibility}
                  onClick={() => void handleMakePrivate()}
                  leftIcon={<Lock className="w-3.5 h-3.5" />}
                >
                  Revert to Private
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Public receipt link"
                  className="flex-1 min-w-[200px] h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-secondary)]"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyShareUrl()}
                  leftIcon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                >
                  {copied ? 'Copied' : 'Copy Link'}
                </Button>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-8 px-3 text-xs gap-1.5 font-medium rounded-[var(--radius-sm)] bg-[#25D366] text-slate-950 hover:opacity-90 transition-opacity"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Share on WhatsApp
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
