import * as XLSX from 'xlsx';
import type { TransactionType } from '../types/vat.ts';

export interface ParsedExcelTransaction {
  booking_date: string;
  details: string;
  transaction_type: TransactionType;
  amount: number;
  vat_rate?: number;
}

export const DEMO_FINNISH_TRANSACTIONS = [
  { 'Booking Date': '2026-11-02', Details: 'Neste Fuel Station Helsinki', 'Debit/Credit': 'Debit', Amount: 148.5 },
  { 'Booking Date': '2026-11-03', Details: 'Elisa Corporate Fiber & Mobile', 'Debit/Credit': 'Debit', Amount: 215.0 },
  { 'Booking Date': '2026-11-05', Details: 'Konecranes Oyj Consulting Invoice #1042', 'Debit/Credit': 'Credit', Amount: 6275.0 },
  { 'Booking Date': '2026-11-07', Details: 'Microsoft Azure Cloud Services', 'Debit/Credit': 'Debit', Amount: 540.2 },
  { 'Booking Date': '2026-11-09', Details: 'Staples Office Supplies Kamppi', 'Debit/Credit': 'Debit', Amount: 312.8 },
  { 'Booking Date': '2026-11-11', Details: 'Nordea Bank Fee Monthly Maintenance', 'Debit/Credit': 'Debit', Amount: 24.5 },
  { 'Booking Date': '2026-11-14', Details: 'Supercell SaaS Subscription Invoice #1043', 'Debit/Credit': 'Credit', Amount: 3890.0 },
  { 'Booking Date': '2026-11-15', Details: 'November Salary Run - Engineering', 'Debit/Credit': 'Debit', Amount: 8400.0 },
  { 'Booking Date': '2026-11-18', Details: 'Wärtsilä Advisory Retainer Credit', 'Debit/Credit': 'Credit', Amount: 4500.0 },
  { 'Booking Date': '2026-11-20', Details: 'Finnair Business Travel Helsinki-Stockholm', 'Debit/Credit': 'Debit', Amount: 465.0 },
  { 'Booking Date': '2026-11-21', Details: 'Vero Tax Prepayment Settlement', 'Debit/Credit': 'Debit', Amount: 1200.0 },
  { 'Booking Date': '2026-11-22', Details: 'Verkkokauppa.com MacBook Dock', 'Debit/Credit': 'Debit', Amount: 289.9 }
];

export function downloadSampleExcel(): void {
  const worksheet = XLSX.utils.json_to_sheet(DEMO_FINNISH_TRANSACTIONS);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');
  XLSX.writeFile(workbook, 'VATFlow_Sample_Finnish_Transactions.xlsx');
}

function excelSerialToISO(serial: number): string {
  const utcDays = Math.floor(serial - 25569);
  const date = new Date(utcDays * 86400 * 1000);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

function normalizeExcelDate(raw: unknown): string {
  if (typeof raw === 'number' && raw > 20000) {
    return excelSerialToISO(raw);
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  const fiMatch = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (fiMatch) {
    const [, dd, mm, yyyy] = fiMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizeAmount(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  const cleaned = String(raw ?? '0')
    .replace(/€/g, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export async function parseExcelFile(file: File): Promise<ParsedExcelTransaction[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const parsed: ParsedExcelTransaction[] = [];
  for (const row of rows) {
    const map: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      map[k.trim().toLowerCase().replace(/[\s_/-]+/g, '')] = v;
    }

    const rawDate = map.bookingdate ?? map.date ?? map.kirjauspaiva ?? map.valuutapaiva ?? '';
    const details = String(
      map.details ?? map.description ?? map.selite ?? map.saajamaksaja ?? ''
    ).trim();
    const rawAmount = normalizeAmount(map.amount ?? map.summa ?? map.maara ?? 0);
    const rawType = String(
      map.debitcredit ?? map.type ?? map.transactiontype ?? map.tyyppi ?? ''
    )
      .trim()
      .toLowerCase();

    if (!details || rawAmount === 0) continue;

    let transactionType: TransactionType = 'Debit';
    if (['credit', 'c', 'cr', 'pano', 'income'].includes(rawType)) {
      transactionType = 'Credit';
    } else if (['debit', 'd', 'dr', 'otto', 'expense'].includes(rawType)) {
      transactionType = 'Debit';
    } else if (rawAmount > 0 && !rawType) {
      transactionType = 'Credit';
    }

    const rawRate = map.vatrate ?? map.alv ?? map.taxrate ?? map.vat;
    let parsedRate: number | undefined;
    if (rawRate !== undefined && rawRate !== null && String(rawRate).trim() !== '') {
      const cleanedRate = String(rawRate).replace('%', '').replace(',', '.').trim();
      const numRate = Number(cleanedRate);
      if (Number.isFinite(numRate) && numRate >= 0 && numRate <= 100) {
        parsedRate = Number(numRate.toFixed(2));
      }
    }

    parsed.push({
      booking_date: normalizeExcelDate(rawDate),
      details,
      transaction_type: transactionType,
      amount: Math.abs(rawAmount),
      ...(parsedRate !== undefined ? { vat_rate: parsedRate } : {})
    });
  }

  return parsed;
}
