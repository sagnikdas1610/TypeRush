import type {
  CreateReceiptResponse,
  GetReceiptResponse,
  ListReceiptsResponse,
  ReceiptVisibility,
  StatisticsResponse,
  StatsModeFilter,
  StatsRange,
  UpdateReceiptVisibilityResponse,
} from '@shared/index';
import { apiRequest } from './client';

export async function fetchStatistics(
  range: StatsRange = '30d',
  mode: StatsModeFilter = 'all',
): Promise<StatisticsResponse> {
  const params = new URLSearchParams({ range, mode });
  return apiRequest<StatisticsResponse>(`/api/statistics?${params.toString()}`, {
    method: 'GET',
  });
}

export async function createPerformanceReceipt(
  sessionId: string,
): Promise<CreateReceiptResponse> {
  return apiRequest<CreateReceiptResponse>('/api/receipts', {
    method: 'POST',
    body: { sessionId },
  });
}

export async function listMyReceipts(): Promise<ListReceiptsResponse> {
  return apiRequest<ListReceiptsResponse>('/api/receipts', {
    method: 'GET',
  });
}

export async function fetchReceiptById(receiptId: string): Promise<GetReceiptResponse> {
  return apiRequest<GetReceiptResponse>(`/api/receipts/${encodeURIComponent(receiptId)}`, {
    method: 'GET',
    requiresAuth: false,
    optionalAuth: true,
  });
}

export async function updateReceiptVisibility(
  receiptId: string,
  visibility: ReceiptVisibility,
  consentConfirmed?: boolean,
): Promise<UpdateReceiptVisibilityResponse> {
  return apiRequest<UpdateReceiptVisibilityResponse>(
    `/api/receipts/${encodeURIComponent(receiptId)}`,
    {
      method: 'PATCH',
      body: {
        visibility,
        ...(consentConfirmed !== undefined ? { consentConfirmed } : {}),
      },
    },
  );
}
