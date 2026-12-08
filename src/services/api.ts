import { localStore } from './localStore.ts';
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

let persistentBackendPromise: Promise<boolean> | null = null;

async function hasPersistentBackend(): Promise<boolean> {
  if (!persistentBackendPromise) {
    persistentBackendPromise = (async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return false;
        const data = (await res.json()) as { storage?: string };
        return data?.storage === 'sqlite' || data?.storage === 'cloudflare-d1';
      } catch {
        return false;
      }
    })();
  }
  return persistentBackendPromise;
}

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
  getRules: async () =>
    (await hasPersistentBackend()) ? request<VatRule[]>('/api/rules') : localStore.getRules(),

  createRule: async (payload: {
    keyword: string;
    transactionType: TransactionType;
    vatApplicable: VatApplicableFlag;
    vatRate?: number;
    sourceTransactionId?: number;
  }) =>
    (await hasPersistentBackend())
      ? request<VatRule>('/api/rules', {
          method: 'POST',
          body: JSON.stringify(payload)
        })
      : localStore.createRule(payload),

  updateRule: async (payload: {
    id: number;
    keyword?: string;
    transactionType?: TransactionType;
    vatApplicable?: VatApplicableFlag;
    vatRate?: number;
  }) =>
    (await hasPersistentBackend())
      ? request<VatRule>('/api/rules', {
          method: 'PATCH',
          body: JSON.stringify(payload)
        })
      : localStore.updateRule(payload),

  deleteRule: async (id: number) =>
    (await hasPersistentBackend())
      ? request<{ success: boolean }>(`/api/rules?id=${encodeURIComponent(id)}`, {
          method: 'DELETE'
        })
      : localStore.deleteRule(id),

  getTransactions: async () =>
    (await hasPersistentBackend())
      ? request<TransactionRecord[]>('/api/transactions')
      : localStore.getTransactions(),

  createTransactions: async (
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
    (await hasPersistentBackend())
      ? request<{ inserted: number; transactions: TransactionRecord[] }>('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload)
        })
      : localStore.createTransactions(payload),

  updateTransaction: async (payload: {
    id: number;
    user_decision?: VatDecision;
    vat_rate?: number;
  }) =>
    (await hasPersistentBackend())
      ? request<TransactionRecord>('/api/transactions', {
          method: 'PATCH',
          body: JSON.stringify(payload)
        })
      : localStore.updateTransaction(payload),

  updateTransactionDecision: async (id: number, userDecision: VatDecision) =>
    (await hasPersistentBackend())
      ? request<TransactionRecord>('/api/transactions', {
          method: 'PATCH',
          body: JSON.stringify({ id, user_decision: userDecision })
        })
      : localStore.updateTransaction({ id, user_decision: userDecision }),

  reclassifyTransactions: async () =>
    (await hasPersistentBackend())
      ? request<{ success: boolean; reclassified: number }>('/api/transactions', {
          method: 'PATCH',
          body: JSON.stringify({ reclassifyAll: true })
        })
      : localStore.reclassifyTransactions(),

  deleteAllTransactions: async () =>
    (await hasPersistentBackend())
      ? request<{ success: boolean }>('/api/transactions', {
          method: 'DELETE'
        })
      : localStore.deleteAllTransactions(),

  getVatReturns: async () =>
    (await hasPersistentBackend())
      ? request<VatReturnRecord[]>('/api/vatreturns')
      : localStore.getVatReturns(),

  saveVatReturn: async (payload: {
    vat_period: string;
    vat_rate: number;
    input_vat: number;
    output_vat: number;
    vat_payable: number;
    confirmed_at: string;
  }) =>
    (await hasPersistentBackend())
      ? request<VatReturnRecord>('/api/vatreturns', {
          method: 'POST',
          body: JSON.stringify(payload)
        })
      : localStore.saveVatReturn(payload),

  deleteVatReturns: async () =>
    (await hasPersistentBackend())
      ? request<{ success: boolean }>('/api/vatreturns', {
          method: 'DELETE'
        })
      : localStore.deleteVatReturns(),

  getHistoricalTransactions: async () =>
    (await hasPersistentBackend())
      ? request<HistoricalTransactionRecord[]>('/api/historical_transactions')
      : localStore.getHistoricalTransactions(),

  deleteHistoricalTransactions: async () =>
    (await hasPersistentBackend())
      ? request<{ success: boolean }>('/api/historical_transactions', {
          method: 'DELETE'
        })
      : localStore.deleteHistoricalTransactions(),

  archiveTransactions: async (vatPeriod: string) =>
    (await hasPersistentBackend())
      ? request<{ success: boolean; archived: number; vat_period: string }>(
          '/api/archive-transactions',
          {
            method: 'POST',
            body: JSON.stringify({ vat_period: vatPeriod })
          }
        )
      : localStore.archiveTransactions(vatPeriod),

  getSettings: async () =>
    (await hasPersistentBackend())
      ? request<CompanySettings>('/api/settings')
      : localStore.getSettings(),

  saveSettings: async (payload: CompanySettings) =>
    (await hasPersistentBackend())
      ? request<CompanySettings>('/api/settings', {
          method: 'PUT',
          body: JSON.stringify(payload)
        })
      : localStore.saveSettings(payload),

  runMaintenance: async (action: 'reset_rules' | 'reset_everything' | 'seed_demo') =>
    (await hasPersistentBackend())
      ? request<{ success: boolean; action: string }>('/api/maintenance', {
          method: 'POST',
          body: JSON.stringify({ action })
        })
      : localStore.runMaintenance(action)
};
