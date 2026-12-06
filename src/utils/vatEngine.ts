import type {
  TransactionRecord,
  TransactionType,
  VatDecision,
  VatRule,
  VatSummaryMetrics
} from '../types/vat.ts';

export function normalizeTransactionType(value: unknown): TransactionType {
  const str = String(value ?? '').trim().toLowerCase();
  if (str === 'credit' || str === 'c' || str === 'cr' || str === 'pano' || str === 'income') {
    return 'Credit';
  }
  return 'Debit';
}

export function normalizeVatDecision(value: unknown): VatDecision {
  const str = String(value ?? '').trim().toLowerCase();
  if (str === 'yes' || str === 'true' || str === '1') return 'Yes';
  if (str === 'no' || str === 'false' || str === '0') return 'No';
  return 'Review Required';
}

export function normalizeVatRate(value: unknown, fallback = 25.5): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 100) return fallback;
  return Number(num.toFixed(2));
}

export function classifyTransactionDetailed(
  details: string,
  transactionType: TransactionType,
  rules: VatRule[],
  defaultVatRate = 25.5
): { decision: VatDecision; vatRate: number } {
  const normalizedDetails = String(details || '').toLowerCase();
  const normalizedType = transactionType.toLowerCase();
  const safeDefaultRate = normalizeVatRate(defaultVatRate, 25.5);

  for (const rule of rules) {
    const keyword = String(rule.keyword || '').trim().toLowerCase();
    if (!keyword) continue;

    if (
      normalizedDetails.includes(keyword) &&
      String(rule.transaction_type || '').toLowerCase() === normalizedType
    ) {
      const decision: VatDecision = rule.vat_applicable === 'Yes' ? 'Yes' : 'No';
      const vatRate =
        decision === 'Yes'
          ? normalizeVatRate(rule.vat_rate, safeDefaultRate)
          : safeDefaultRate;
      return { decision, vatRate };
    }
  }

  return { decision: 'Review Required', vatRate: safeDefaultRate };
}

export function classifyTransaction(
  details: string,
  transactionType: TransactionType,
  rules: VatRule[]
): VatDecision {
  return classifyTransactionDetailed(details, transactionType, rules).decision;
}

export function calculateVatAmount(grossAmount: number, vatRate = 25.5): number {
  const amount = Math.abs(Number(grossAmount || 0));
  const rate = Number(vatRate ?? 25.5);
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate <= 0) return 0;
  return (amount * rate) / (100 + rate);
}

export function computeTransactionVat(
  tx: Pick<TransactionRecord, 'amount' | 'user_decision'> & { vat_rate?: number },
  fallbackVatRate = 25.5
): number {
  if (tx.user_decision !== 'Yes') return 0;
  const rate = normalizeVatRate(tx.vat_rate, fallbackVatRate);
  return calculateVatAmount(tx.amount, rate);
}

export function computeVatSummary(
  transactions: Array<
    Pick<TransactionRecord, 'amount' | 'transaction_type' | 'system_suggestion' | 'user_decision'> & {
      vat_rate?: number;
    }
  > = [],
  defaultVatRate = 25.5
): VatSummaryMetrics {
  let inputVat = 0;
  let outputVat = 0;
  let eligibleCount = 0;
  let nonVatCount = 0;
  let pendingReviewCount = 0;
  let autoClassifiedCount = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  for (const tx of transactions) {
    const amount = Math.abs(Number(tx.amount || 0));
    if (tx.transaction_type === 'Debit') totalDebit += amount;
    if (tx.transaction_type === 'Credit') totalCredit += amount;

    if (tx.system_suggestion === 'Yes' || tx.system_suggestion === 'No') {
      autoClassifiedCount += 1;
    }

    if (tx.user_decision === 'Review Required' || !tx.user_decision) {
      pendingReviewCount += 1;
      continue;
    }

    if (tx.user_decision === 'No') {
      nonVatCount += 1;
      continue;
    }

    if (tx.user_decision === 'Yes') {
      eligibleCount += 1;
      const vat = computeTransactionVat(tx, defaultVatRate);
      if (tx.transaction_type === 'Debit') {
        inputVat += vat;
      } else if (tx.transaction_type === 'Credit') {
        outputVat += vat;
      }
    }
  }

  const vatPayable = outputVat - inputVat;
  const total = transactions.length;
  const autoMatchRate = total > 0 ? (autoClassifiedCount / total) * 100 : 0;
  const vatRecoveryRatio = outputVat > 0 ? (inputVat / outputVat) * 100 : inputVat > 0 ? 100 : 0;

  return {
    total,
    autoClassifiedCount,
    pendingReviewCount,
    eligibleCount,
    nonVatCount,
    totalDebit,
    totalCredit,
    inputVat,
    outputVat,
    vatPayable,
    autoMatchRate,
    vatRecoveryRatio
  };
}

export function extractSuggestedKeyword(details: string): string {
  const stopWords = new Set([
    'oy',
    'ab',
    'oyj',
    'ltd',
    'inc',
    'payment',
    'invoice',
    'lasku',
    'the',
    'and',
    'for'
  ]);
  const tokens = String(details || '')
    .toLowerCase()
    .replace(/[^a-zäöå0-9\s-]/gi, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t) && !/^\d+$/.test(t));

  return tokens[0] || String(details || '').split(/\s+/)[0] || '';
}

export function extractCounterparty(details: string): string {
  return (
    String(details || '')
      .split(/[-#,(]/)[0]
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join(' ') || 'Unknown'
  );
}
