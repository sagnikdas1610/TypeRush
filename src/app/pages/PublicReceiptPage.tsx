import { useEffect, useRef, useState } from 'react';
import type {
  GetReceiptResponse,
  ReceiptVisibility,
  UpdateReceiptVisibilityResponse,
} from '@shared/index';
import { ArrowLeft, Download, FileText, Globe, Lock, MessageCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useToast } from '@/app/providers/useToast';
import { Button, Card, SkeletonCard } from '@/components/common';
import { ReceiptCard } from '@/components/receipts';
import { fetchReceiptById, updateReceiptVisibility } from '@/services/api/receiptsApi';
import {
  buildReceiptShareUrl,
  buildWhatsAppShareUrl,
  exportReceiptAsPdf,
  exportReceiptAsPng,
} from '@/services/receipts/receiptExport';

export interface PublicReceiptPageProps {
  loadReceipt?: (receiptId: string) => Promise<GetReceiptResponse>;
  setVisibility?: (
    receiptId: string,
    visibility: ReceiptVisibility,
    consentConfirmed?: boolean,
  ) => Promise<UpdateReceiptVisibilityResponse>;
}

export function PublicReceiptPage({
  loadReceipt = fetchReceiptById,
  setVisibility = updateReceiptVisibility,
}: PublicReceiptPageProps) {
  const { receiptId = '' } = useParams<{ receiptId: string }>();
  const { showToast } = useToast();
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<GetReceiptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [exportingKind, setExportingKind] = useState<'png' | 'pdf' | null>(null);

  const loadRef = useRef(loadReceipt);
  useEffect(() => {
    loadRef.current = loadReceipt;
  }, [loadReceipt]);

  useEffect(() => {
    let active = true;
    loadRef
      .current(receiptId)
      .then((res) => {
        if (!active) return;
        setData(res);
        setNotFound(false);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
        setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [receiptId]);

  const handleTogglePrivate = async () => {
    if (!data?.isOwner) return;
    try {
      const next = await setVisibility(data.receipt.receiptId, 'private');
      setData({ receipt: next.receipt, isOwner: true });
      showToast({ title: 'Receipt Set to Private', variant: 'info' });
    } catch (err) {
      showToast({
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update visibility.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] px-4 py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Open TypeRush 2.0
          </Link>
        </div>

        {loading ? (
          <SkeletonCard />
        ) : notFound || !data ? (
          <Card padding="lg" className="text-center space-y-3">
            <Lock className="w-8 h-8 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
            <h1 className="text-lg font-bold text-[var(--text-primary)]">
              Receipt Unavailable or Private
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              This verified Performance Receipt does not exist or has not been published publicly by
              its owner.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            <ReceiptCard ref={cardRef} receipt={data.receipt} />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={exportingKind === 'png'}
                  onClick={async () => {
                    if (!cardRef.current) return;
                    setExportingKind('png');
                    try {
                      await exportReceiptAsPng(cardRef.current, data.receipt.receiptId);
                    } finally {
                      setExportingKind(null);
                    }
                  }}
                  leftIcon={<Download className="w-4 h-4" />}
                >
                  Download PNG
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={exportingKind === 'pdf'}
                  onClick={async () => {
                    if (!cardRef.current) return;
                    setExportingKind('pdf');
                    try {
                      await exportReceiptAsPdf(cardRef.current, data.receipt);
                    } finally {
                      setExportingKind(null);
                    }
                  }}
                  leftIcon={<FileText className="w-4 h-4" />}
                >
                  Download PDF
                </Button>
                {data.receipt.visibility === 'public' ? (
                  <a
                    href={buildWhatsAppShareUrl(
                      data.receipt,
                      buildReceiptShareUrl(data.receipt.receiptId),
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-8 px-3 text-xs gap-1.5 font-medium rounded-[var(--radius-sm)] bg-[#25D366] text-slate-950 hover:opacity-90 transition-opacity"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Share on WhatsApp
                  </a>
                ) : null}
              </div>

              {data.isOwner && data.receipt.visibility === 'public' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleTogglePrivate()}
                  leftIcon={<Globe className="w-3.5 h-3.5" />}
                >
                  Make Private
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
