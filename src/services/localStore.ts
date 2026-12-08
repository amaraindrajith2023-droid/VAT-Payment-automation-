import {
  classifyTransactionDetailed,
  normalizeTransactionType,
  normalizeVatDecision,
  normalizeVatRate
} from '../utils/vatEngine.ts';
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

const STORAGE_KEY = 'vatflow_local_db_v1';

const DEFAULT_RULES: Array<[string, TransactionType, VatApplicableFlag, number]> = [
  ['fuel', 'Debit', 'Yes', 25.5],
  ['neste', 'Debit', 'Yes', 25.5],
  ['elisa', 'Debit', 'Yes', 25.5],
  ['office', 'Debit', 'Yes', 25.5],
  ['microsoft', 'Debit', 'Yes', 25.5],
  ['aws', 'Debit', 'Yes', 25.5],
  ['consulting', 'Credit', 'Yes', 25.5],
  ['invoice', 'Credit', 'Yes', 25.5],
  ['saas', 'Credit', 'Yes', 25.5],
  ['salary', 'Debit', 'No', 0.0],
  ['vero', 'Debit', 'No', 0.0],
  ['bank fee', 'Debit', 'No', 0.0],
  ['insurance', 'Debit', 'No', 0.0]
];

const DEFAULT_SETTINGS: CompanySettings = {
  id: 1,
  company_name: 'Nordic Tech Solutions Oy',
  business_id: '3141592-6',
  vat_number: 'FI31415926',
  address: 'Mannerheimintie 12 B, 00100 Helsinki, Finland',
  email: 'finance@nordictech.fi',
  phone: '+358 9 4245 0100',
  vat_rate: 25.5
};

const RETURNS_SEED: Array<[string, number, number, number, number, string]> = [
  ['2026-08', 24.0, 512.4, 2419.35, 1906.95, '2026-09-10T10:15:00.000Z'],
  ['2026-09', 25.5, 684.12, 2941.83, 2257.71, '2026-10-11T09:30:00.000Z'],
  ['2026-10', 25.5, 742.55, 3412.6, 2670.05, '2026-11-11T14:20:00.000Z']
];

const ARCHIVED_SEED: Array<
  [string, string, TransactionType, number, number, VatDecision, string, string]
> = [
  ['2026-08-05', 'Konecranes Oyj Consulting Invoice #1018', 'Credit', 7500.0, 24.0, 'Yes', '2026-08', '2026-09-10T10:15:00.000Z'],
  ['2026-08-12', 'Supercell SaaS Subscription Invoice #1019', 'Credit', 5000.0, 24.0, 'Yes', '2026-08', '2026-09-10T10:15:00.000Z'],
  ['2026-08-14', 'Microsoft Azure Cloud Services', 'Debit', 1420.0, 24.0, 'Yes', '2026-08', '2026-09-10T10:15:00.000Z'],
  ['2026-08-18', 'Neste Fuel Station Espoo', 'Debit', 385.0, 24.0, 'Yes', '2026-08', '2026-09-10T10:15:00.000Z'],
  ['2026-08-22', 'Elisa Corporate Fiber & Mobile', 'Debit', 842.0, 24.0, 'Yes', '2026-08', '2026-09-10T10:15:00.000Z'],
  ['2026-09-04', 'Konecranes Oyj Consulting Invoice #1025', 'Credit', 8900.0, 25.5, 'Yes', '2026-09', '2026-10-11T09:30:00.000Z'],
  ['2026-09-11', 'Wärtsilä SaaS Analytics Invoice #1026', 'Credit', 5578.0, 25.5, 'Yes', '2026-09', '2026-10-11T09:30:00.000Z'],
  ['2026-09-14', 'AWS Europe Cloud Infrastructure', 'Debit', 1950.0, 25.5, 'Yes', '2026-09', '2026-10-11T09:30:00.000Z'],
  ['2026-09-19', 'Staples Office Supplies Helsinki', 'Debit', 612.0, 25.5, 'Yes', '2026-09', '2026-10-11T09:30:00.000Z'],
  ['2026-09-25', 'September Salary Run - Engineering', 'Debit', 8200.0, 25.5, 'No', '2026-09', '2026-10-11T09:30:00.000Z'],
  ['2026-10-03', 'Konecranes Oyj Consulting Invoice #1034', 'Credit', 10200.0, 25.5, 'Yes', '2026-10', '2026-11-11T14:20:00.000Z'],
  ['2026-10-09', 'Supercell SaaS Subscription Invoice #1035', 'Credit', 6595.0, 25.5, 'Yes', '2026-10', '2026-11-11T14:20:00.000Z'],
  ['2026-10-12', 'Microsoft Azure Cloud Services', 'Debit', 2240.0, 25.5, 'Yes', '2026-10', '2026-11-11T14:20:00.000Z'],
  ['2026-10-17', 'Neste Fuel Station Kamppi', 'Debit', 495.0, 25.5, 'Yes', '2026-10', '2026-11-11T14:20:00.000Z'],
  ['2026-10-21', 'Elisa Corporate Fiber & Mobile', 'Debit', 920.0, 25.5, 'Yes', '2026-10', '2026-11-11T14:20:00.000Z']
];

const ACTIVE_SEED: Array<[string, string, TransactionType, number]> = [
  ['2026-11-02', 'Neste Fuel Station Helsinki', 'Debit', 148.5],
  ['2026-11-03', 'Elisa Corporate Fiber & Mobile', 'Debit', 215.0],
  ['2026-11-05', 'Konecranes Oyj Consulting Invoice #1042', 'Credit', 6275.0],
  ['2026-11-07', 'Microsoft Azure Cloud Services', 'Debit', 540.2],
  ['2026-11-09', 'Staples Office Supplies Kamppi', 'Debit', 312.8],
  ['2026-11-11', 'Nordea Bank Fee Monthly Maintenance', 'Debit', 24.5],
  ['2026-11-14', 'Supercell SaaS Subscription Invoice #1043', 'Credit', 3890.0],
  ['2026-11-15', 'November Salary Run - Engineering', 'Debit', 8400.0],
  ['2026-11-18', 'Finnair Business Travel Helsinki-Stockholm', 'Debit', 465.0],
  ['2026-11-22', 'Verkkokauppa.com MacBook Dock', 'Debit', 289.9]
];

interface LocalDbState {
  rules: VatRule[];
  transactions: TransactionRecord[];
  vatReturns: VatReturnRecord[];
  historical: HistoricalTransactionRecord[];
  settings: CompanySettings;
  nextRuleId: number;
  nextTxId: number;
  nextReturnId: number;
  nextHistId: number;
}

let memoryFallback: LocalDbState | null = null;

function buildSeedState(includeDemo = true): LocalDbState {
  let nextRuleId = 1;
  const rules: VatRule[] = DEFAULT_RULES.map(([keyword, transaction_type, vat_applicable, vat_rate]) => ({
    id: nextRuleId++,
    keyword,
    transaction_type,
    vat_applicable,
    vat_rate
  }));

  if (!includeDemo) {
    return {
      rules,
      transactions: [],
      vatReturns: [],
      historical: [],
      settings: { ...DEFAULT_SETTINGS },
      nextRuleId,
      nextTxId: 1,
      nextReturnId: 1,
      nextHistId: 1
    };
  }

  let nextReturnId = 1;
  const vatReturns: VatReturnRecord[] = RETURNS_SEED.map(
    ([vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at]) => ({
      id: nextReturnId++,
      vat_period,
      vat_rate,
      input_vat,
      output_vat,
      vat_payable,
      confirmed_at
    })
  );

  let nextHistId = 1;
  const historical: HistoricalTransactionRecord[] = ARCHIVED_SEED.map(
    ([
      booking_date,
      details,
      transaction_type,
      amount,
      vat_rate,
      user_decision,
      vat_period,
      archived_at
    ]) => ({
      id: nextHistId++,
      booking_date,
      details,
      transaction_type,
      amount,
      vat_rate,
      user_decision,
      vat_period,
      archived_at
    })
  );

  const orderedRules = [...rules].sort((a, b) => b.id - a.id);
  let nextTxId = 1;
  const transactions: TransactionRecord[] = ACTIVE_SEED.map(
    ([booking_date, details, transaction_type, amount]) => {
      const classified = classifyTransactionDetailed(details, transaction_type, orderedRules, 25.5);
      return {
        id: nextTxId++,
        booking_date,
        details,
        transaction_type,
        amount,
        vat_rate: classified.vatRate,
        system_suggestion: classified.decision,
        user_decision: classified.decision
      };
    }
  );

  return {
    rules,
    transactions,
    vatReturns,
    historical,
    settings: { ...DEFAULT_SETTINGS },
    nextRuleId,
    nextTxId,
    nextReturnId,
    nextHistId
  };
}

function readState(): LocalDbState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDbState>;
      if (
        parsed &&
        Array.isArray(parsed.rules) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.vatReturns) &&
        Array.isArray(parsed.historical)
      ) {
        return {
          rules: parsed.rules,
          transactions: parsed.transactions,
          vatReturns: parsed.vatReturns,
          historical: parsed.historical,
          settings: parsed.settings || { ...DEFAULT_SETTINGS },
          nextRuleId: Number(parsed.nextRuleId || parsed.rules.length + 1),
          nextTxId: Number(parsed.nextTxId || parsed.transactions.length + 1),
          nextReturnId: Number(parsed.nextReturnId || parsed.vatReturns.length + 1),
          nextHistId: Number(parsed.nextHistId || parsed.historical.length + 1)
        };
      }
    }
  } catch {
    // Fall through to memory/seed
  }

  if (memoryFallback) return memoryFallback;
  const initial = buildSeedState(true);
  writeState(initial);
  return initial;
}

function writeState(state: LocalDbState): void {
  memoryFallback = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep memoryFallback if storage quota/private mode blocks localStorage
  }
}

export const localStore = {
  getRules(): VatRule[] {
    const state = readState();
    return [...state.rules].sort((a, b) => b.id - a.id);
  },

  createRule(payload: {
    keyword: string;
    transactionType: TransactionType;
    vatApplicable: VatApplicableFlag;
    vatRate?: number;
    sourceTransactionId?: number;
  }): VatRule {
    const state = readState();
    const keyword = String(payload.keyword ?? '').trim();
    if (!keyword) {
      throw new Error('Keyword is required.');
    }
    const transactionType = normalizeTransactionType(payload.transactionType);
    const vatApplicable: VatApplicableFlag =
      String(payload.vatApplicable ?? '').trim().toLowerCase() === 'no' ? 'No' : 'Yes';
    const defaultSettingsRate = normalizeVatRate(state.settings.vat_rate, 25.5);
    const vatRate =
      payload.vatRate !== undefined && payload.vatRate !== null
        ? normalizeVatRate(payload.vatRate, vatApplicable === 'No' ? 0 : defaultSettingsRate)
        : vatApplicable === 'No'
          ? 0
          : defaultSettingsRate;

    state.rules = state.rules.filter(
      (r) =>
        !(
          r.keyword.toLowerCase() === keyword.toLowerCase() &&
          r.transaction_type === transactionType
        )
    );

    const created: VatRule = {
      id: state.nextRuleId++,
      keyword,
      transaction_type: transactionType,
      vat_applicable: vatApplicable,
      vat_rate: vatRate
    };
    state.rules.push(created);

    const sourceTransactionId = Number(payload.sourceTransactionId ?? 0);
    for (const tx of state.transactions) {
      const isSource =
        Number.isInteger(sourceTransactionId) &&
        sourceTransactionId > 0 &&
        tx.id === sourceTransactionId;
      const matchesKeyword =
        tx.details.toLowerCase().includes(keyword.toLowerCase()) &&
        tx.transaction_type === transactionType;

      if ((matchesKeyword && tx.system_suggestion === 'Review Required') || isSource) {
        tx.system_suggestion = vatApplicable;
        if (isSource || tx.user_decision === 'Review Required') {
          tx.user_decision = vatApplicable;
        }
        tx.vat_rate =
          vatApplicable === 'Yes'
            ? vatRate
            : normalizeVatRate(tx.vat_rate, defaultSettingsRate);
      }
    }

    writeState(state);
    return created;
  },

  updateRule(payload: {
    id: number;
    keyword?: string;
    transactionType?: TransactionType;
    vatApplicable?: VatApplicableFlag;
    vatRate?: number;
  }): VatRule {
    const state = readState();
    const existing = state.rules.find((r) => r.id === Number(payload.id));
    if (!existing) {
      throw new Error('Rule not found.');
    }

    if (payload.keyword !== undefined) {
      existing.keyword = String(payload.keyword).trim() || existing.keyword;
    }
    if (payload.transactionType !== undefined) {
      existing.transaction_type = normalizeTransactionType(payload.transactionType);
    }
    if (payload.vatApplicable !== undefined) {
      existing.vat_applicable =
        String(payload.vatApplicable).trim().toLowerCase() === 'no' ? 'No' : 'Yes';
    }
    if (payload.vatRate !== undefined) {
      existing.vat_rate = normalizeVatRate(payload.vatRate, existing.vat_rate);
    }

    writeState(state);
    return { ...existing };
  },

  deleteRule(id: number): { success: boolean } {
    const state = readState();
    state.rules = state.rules.filter((r) => r.id !== Number(id));
    writeState(state);
    return { success: true };
  },

  getTransactions(): TransactionRecord[] {
    const state = readState();
    return [...state.transactions].sort(
      (a, b) => b.booking_date.localeCompare(a.booking_date) || b.id - a.id
    );
  },

  createTransactions(
    payload:
      | {
          booking_date: string;
          details: string;
          transaction_type: TransactionType;
          amount: number;
          vat_rate?: number;
          user_decision?: VatDecision;
        }
      | Array<{
          booking_date: string;
          details: string;
          transaction_type: TransactionType;
          amount: number;
          vat_rate?: number;
          user_decision?: VatDecision;
        }>
  ): { inserted: number; transactions: TransactionRecord[] } {
    const state = readState();
    const items = Array.isArray(payload) ? payload : [payload];
    const activeRules = [...state.rules].sort((a, b) => b.id - a.id);
    const defaultTxVatRate = normalizeVatRate(state.settings.vat_rate, 25.5);
    let inserted = 0;

    for (const item of items) {
      const bookingDate =
        String(item.booking_date ?? '').trim() || new Date().toISOString().slice(0, 10);
      const details = String(item.details ?? '').trim();
      if (!details) continue;

      const transactionType = normalizeTransactionType(item.transaction_type);
      const amount = Math.abs(Number(item.amount ?? 0));
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const classified = classifyTransactionDetailed(
        details,
        transactionType,
        activeRules,
        defaultTxVatRate
      );
      const txVatRate =
        item.vat_rate !== undefined && item.vat_rate !== null
          ? normalizeVatRate(item.vat_rate, defaultTxVatRate)
          : classified.vatRate;
      const userDecision = item.user_decision
        ? normalizeVatDecision(item.user_decision)
        : classified.decision;

      state.transactions.push({
        id: state.nextTxId++,
        booking_date: bookingDate,
        details,
        transaction_type: transactionType,
        amount,
        vat_rate: txVatRate,
        system_suggestion: classified.decision,
        user_decision: userDecision
      });
      inserted += 1;
    }

    if (inserted === 0) {
      throw new Error('No valid transaction records found in payload.');
    }

    writeState(state);
    return {
      inserted,
      transactions: [...state.transactions].sort(
        (a, b) => b.booking_date.localeCompare(a.booking_date) || b.id - a.id
      )
    };
  },

  updateTransaction(payload: {
    id: number;
    user_decision?: VatDecision;
    vat_rate?: number;
  }): TransactionRecord {
    const state = readState();
    const existing = state.transactions.find((t) => t.id === Number(payload.id));
    if (!existing) {
      throw new Error('Transaction not found.');
    }

    if (payload.user_decision !== undefined) {
      existing.user_decision = normalizeVatDecision(payload.user_decision);
    }
    if (payload.vat_rate !== undefined) {
      existing.vat_rate = normalizeVatRate(payload.vat_rate, existing.vat_rate ?? 25.5);
    }

    writeState(state);
    return { ...existing };
  },

  reclassifyTransactions(): { success: boolean; reclassified: number } {
    const state = readState();
    const rules = [...state.rules].sort((a, b) => b.id - a.id);
    const defaultTxVatRate = normalizeVatRate(state.settings.vat_rate, 25.5);

    for (const tx of state.transactions) {
      const classified = classifyTransactionDetailed(
        tx.details,
        tx.transaction_type,
        rules,
        defaultTxVatRate
      );
      tx.system_suggestion = classified.decision;
      if (tx.user_decision === 'Review Required') {
        tx.user_decision = classified.decision;
      }
      tx.vat_rate =
        classified.decision === 'Yes'
          ? classified.vatRate
          : normalizeVatRate(tx.vat_rate, defaultTxVatRate);
    }

    writeState(state);
    return { success: true, reclassified: state.transactions.length };
  },

  deleteAllTransactions(): { success: boolean } {
    const state = readState();
    state.transactions = [];
    writeState(state);
    return { success: true };
  },

  getVatReturns(): VatReturnRecord[] {
    const state = readState();
    return [...state.vatReturns].sort(
      (a, b) => b.vat_period.localeCompare(a.vat_period) || b.id - a.id
    );
  },

  saveVatReturn(payload: {
    vat_period: string;
    vat_rate: number;
    input_vat: number;
    output_vat: number;
    vat_payable: number;
    confirmed_at: string;
  }): VatReturnRecord {
    const state = readState();
    const vatPeriod = String(payload.vat_period ?? '').trim();
    if (!vatPeriod) {
      throw new Error('VAT period is required.');
    }

    const created: VatReturnRecord = {
      id: state.nextReturnId++,
      vat_period: vatPeriod,
      vat_rate: Number(payload.vat_rate ?? 25.5),
      input_vat: Number(payload.input_vat ?? 0),
      output_vat: Number(payload.output_vat ?? 0),
      vat_payable: Number(payload.vat_payable ?? 0),
      confirmed_at: String(payload.confirmed_at || new Date().toISOString())
    };
    state.vatReturns.push(created);
    writeState(state);
    return created;
  },

  deleteVatReturns(): { success: boolean } {
    const state = readState();
    state.vatReturns = [];
    writeState(state);
    return { success: true };
  },

  getHistoricalTransactions(): HistoricalTransactionRecord[] {
    const state = readState();
    return [...state.historical].sort(
      (a, b) =>
        b.archived_at.localeCompare(a.archived_at) ||
        b.booking_date.localeCompare(a.booking_date) ||
        b.id - a.id
    );
  },

  deleteHistoricalTransactions(): { success: boolean } {
    const state = readState();
    state.historical = [];
    writeState(state);
    return { success: true };
  },

  archiveTransactions(vatPeriod: string): { success: boolean; archived: number; vat_period: string } {
    const state = readState();
    const period = String(vatPeriod || '').trim() || new Date().toISOString().slice(0, 7);
    const archivedAt = new Date().toISOString();
    const count = state.transactions.length;

    if (count === 0) {
      return { success: true, archived: 0, vat_period: period };
    }

    for (const tx of state.transactions) {
      state.historical.push({
        id: state.nextHistId++,
        booking_date: tx.booking_date,
        details: tx.details,
        transaction_type: tx.transaction_type,
        amount: tx.amount,
        vat_rate: tx.vat_rate,
        user_decision: tx.user_decision,
        vat_period: period,
        archived_at: archivedAt
      });
    }
    state.transactions = [];
    writeState(state);
    return { success: true, archived: count, vat_period: period };
  },

  getSettings(): CompanySettings {
    const state = readState();
    return { ...state.settings };
  },

  saveSettings(payload: CompanySettings): CompanySettings {
    const state = readState();
    state.settings = {
      id: 1,
      company_name: String(payload.company_name ?? 'Nordic Tech Solutions Oy').trim(),
      business_id: String(payload.business_id ?? '').trim(),
      vat_number: String(payload.vat_number ?? '').trim(),
      address: String(payload.address ?? '').trim(),
      email: String(payload.email ?? '').trim(),
      phone: String(payload.phone ?? '').trim(),
      vat_rate: Number(payload.vat_rate ?? 25.5)
    };
    writeState(state);
    return { ...state.settings };
  },

  runMaintenance(action: 'reset_rules' | 'reset_everything' | 'seed_demo'): {
    success: boolean;
    action: string;
  } {
    const state = readState();
    if (action === 'reset_rules') {
      const freshRules = buildSeedState(false);
      state.rules = freshRules.rules;
      state.nextRuleId = freshRules.nextRuleId;
      writeState(state);
      return { success: true, action };
    }

    const nextState = buildSeedState(action === 'seed_demo');
    nextState.settings = { ...state.settings };
    writeState(nextState);
    return { success: true, action };
  }
};
