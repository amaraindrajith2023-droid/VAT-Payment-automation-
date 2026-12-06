import type {
  CompanySettings,
  HistoricalTransactionRecord,
  TransactionRecord,
  TransactionType,
  VatApplicableFlag,
  VatDecision,
  VatReturnRecord,
  VatRule
} from '../types/vat.ts';

const JSON_HEADERS: Record<string, string> = { 'Content-Type': 'application/json' };

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers: {
      ...(options.body ? JSON_HEADERS : {}),
      ...(options.headers || {})
    }
  });

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }

  return data as unknown as T;
}

export const api = {
  getRules: () => request<VatRule[]>('/api/rules'),
  createRule: (payload: {
    keyword: string;
    transactionType: TransactionType;
    vatApplicable: VatApplicableFlag;
    vatRate?: number;
    sourceTransactionId?: number;
  }) =>
    request<VatRule>('/api/rules', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateRule: (payload: {
    id: number;
    keyword?: string;
    transactionType?: TransactionType;
    vatApplicable?: VatApplicableFlag;
    vatRate?: number;
  }) =>
    request<VatRule>('/api/rules', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  deleteRule: (id: number) =>
    request<{ success: boolean }>(`/api/rules?id=${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  getTransactions: () => request<TransactionRecord[]>('/api/transactions'),
  createTransactions: (
    payload:
      | {
          booking_date: string;
          details: string;
          transaction_type: TransactionType;
          amount: number;
          vat_rate?: number;
        }
      | Array<{
          booking_date: string;
          details: string;
          transaction_type: TransactionType;
          amount: number;
          vat_rate?: number;
        }>
  ) =>
    request<{ inserted: number; transactions: TransactionRecord[] }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateTransaction: (payload: {
    id: number;
    user_decision?: VatDecision;
    vat_rate?: number;
  }) =>
    request<TransactionRecord>('/api/transactions', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  updateTransactionDecision: (id: number, userDecision: VatDecision) =>
    request<TransactionRecord>('/api/transactions', {
      method: 'PATCH',
      body: JSON.stringify({ id, user_decision: userDecision })
    }),
  reclassifyTransactions: () =>
    request<{ success: boolean; reclassified: number }>('/api/transactions', {
      method: 'PATCH',
      body: JSON.stringify({ reclassifyAll: true })
    }),
  deleteAllTransactions: () =>
    request<{ success: boolean }>('/api/transactions', {
      method: 'DELETE'
    }),

  getVatReturns: () => request<VatReturnRecord[]>('/api/vatreturns'),
  saveVatReturn: (payload: {
    vat_period: string;
    vat_rate: number;
    input_vat: number;
    output_vat: number;
    vat_payable: number;
    confirmed_at: string;
  }) =>
    request<VatReturnRecord>('/api/vatreturns', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  deleteVatReturns: () =>
    request<{ success: boolean }>('/api/vatreturns', {
      method: 'DELETE'
    }),

  getHistoricalTransactions: () =>
    request<HistoricalTransactionRecord[]>('/api/historical_transactions'),
  deleteHistoricalTransactions: () =>
    request<{ success: boolean }>('/api/historical_transactions', {
      method: 'DELETE'
    }),

  archiveTransactions: (vatPeriod: string) =>
    request<{ success: boolean; archived: number; vat_period: string }>(
      '/api/archive-transactions',
      {
        method: 'POST',
        body: JSON.stringify({ vat_period: vatPeriod })
      }
    ),

  getSettings: () => request<CompanySettings>('/api/settings'),
  saveSettings: (payload: CompanySettings) =>
    request<CompanySettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  runMaintenance: (action: 'reset_rules' | 'reset_everything' | 'seed_demo') =>
    request<{ success: boolean; action: string }>('/api/maintenance', {
      method: 'POST',
      body: JSON.stringify({ action })
    }),

  askAssistant: (question: string) =>
    request<{ answer: string; model: string }>('/api/assistant', {
      method: 'POST',
      body: JSON.stringify({ question })
    })
};
