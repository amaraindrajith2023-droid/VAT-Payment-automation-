import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  classifyTransactionDetailed,
  computeVatSummary,
  extractCounterparty,
  normalizeTransactionType,
  normalizeVatDecision,
  normalizeVatRate
} from './src/utils/vatEngine.ts';
import type {
  CompanySettings,
  HistoricalTransactionRecord,
  TransactionRecord,
  TransactionType,
  VatApplicableFlag,
  VatReturnRecord,
  VatRule
} from './src/types/vat.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.resolve(__dirname, 'vatflow.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS RULES (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Debit', 'Credit')),
    vat_applicable TEXT NOT NULL CHECK (vat_applicable IN ('Yes', 'No')),
    vat_rate REAL NOT NULL DEFAULT 25.5
  );

  CREATE TABLE IF NOT EXISTS TRANSACTIONS (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_date TEXT NOT NULL,
    details TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Debit', 'Credit')),
    amount REAL NOT NULL,
    vat_rate REAL NOT NULL DEFAULT 25.5,
    system_suggestion TEXT NOT NULL CHECK (system_suggestion IN ('Yes', 'No', 'Review Required')),
    user_decision TEXT NOT NULL CHECK (user_decision IN ('Yes', 'No', 'Review Required'))
  );

  CREATE TABLE IF NOT EXISTS VATRETURNS (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vat_period TEXT NOT NULL,
    vat_rate REAL NOT NULL,
    input_vat REAL NOT NULL,
    output_vat REAL NOT NULL,
    vat_payable REAL NOT NULL,
    confirmed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS HISTORICAL_TRANSACTIONS (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_date TEXT NOT NULL,
    details TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Debit', 'Credit')),
    amount REAL NOT NULL,
    vat_rate REAL NOT NULL DEFAULT 25.5,
    user_decision TEXT NOT NULL CHECK (user_decision IN ('Yes', 'No', 'Review Required')),
    vat_period TEXT NOT NULL,
    archived_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS COMPANY_SETTINGS (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    company_name TEXT NOT NULL DEFAULT 'Nordic Tech Solutions Oy',
    business_id TEXT NOT NULL DEFAULT '3141592-6',
    vat_number TEXT NOT NULL DEFAULT 'FI31415926',
    address TEXT NOT NULL DEFAULT 'Mannerheimintie 12 B, 00100 Helsinki, Finland',
    email TEXT NOT NULL DEFAULT 'finance@nordictech.fi',
    phone TEXT NOT NULL DEFAULT '+358 9 4245 0100',
    vat_rate REAL NOT NULL DEFAULT 25.5
  );

  INSERT OR IGNORE INTO COMPANY_SETTINGS (id) VALUES (1);
`);

function ensureColumn(tableName: string, columnName: string, columnDef: string): boolean {
  const columns = db
    .prepare(`PRAGMA table_info(${tableName})`)
    .all() as Array<{ name: string }>;
  if (!columns.some((col) => col.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
    return true;
  }
  return false;
}

if (ensureColumn('RULES', 'vat_rate', 'REAL NOT NULL DEFAULT 25.5')) {
  db.exec("UPDATE RULES SET vat_rate = 0.0 WHERE vat_applicable = 'No'");
}
ensureColumn('TRANSACTIONS', 'vat_rate', 'REAL NOT NULL DEFAULT 25.5');
ensureColumn('HISTORICAL_TRANSACTIONS', 'vat_rate', 'REAL NOT NULL DEFAULT 25.5');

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

function seedDefaultRules(): void {
  const insertRule = db.prepare(
    'INSERT INTO RULES (keyword, transaction_type, vat_applicable, vat_rate) VALUES (?, ?, ?, ?)'
  );
  for (const [keyword, type, vat, rate] of DEFAULT_RULES) {
    insertRule.run(keyword, type, vat, rate);
  }
}

function seedDemoWorkspace(): void {
  const insertReturn = db.prepare(
    'INSERT INTO VATRETURNS (vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertHist = db.prepare(
    'INSERT INTO HISTORICAL_TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertTx = db.prepare(
    'INSERT INTO TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );

  const returnsSeed: Array<[string, number, number, number, number, string]> = [
    ['2026-08', 24.0, 512.4, 2419.35, 1906.95, '2026-09-10T10:15:00.000Z'],
    ['2026-09', 25.5, 684.12, 2941.83, 2257.71, '2026-10-11T09:30:00.000Z'],
    ['2026-10', 25.5, 742.55, 3412.6, 2670.05, '2026-11-11T14:20:00.000Z']
  ];
  for (const row of returnsSeed) {
    insertReturn.run(...row);
  }

  const archivedSeed: Array<[string, string, TransactionType, number, number, string, string, string]> = [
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
  for (const row of archivedSeed) {
    insertHist.run(...row);
  }

  const rules = db
    .prepare('SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES ORDER BY id DESC')
    .all() as unknown as VatRule[];

  const activeSeed: Array<[string, string, TransactionType, number]> = [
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

  for (const [date, details, type, amount] of activeSeed) {
    const classified = classifyTransactionDetailed(details, type, rules, 25.5);
    insertTx.run(
      date,
      details,
      type,
      amount,
      classified.vatRate,
      classified.decision,
      classified.decision
    );
  }
}

// Initial database bootstrap when empty
const ruleCount = (db.prepare('SELECT COUNT(*) as c FROM RULES').get() as { c: number }).c;
const txCount = (db.prepare('SELECT COUNT(*) as c FROM TRANSACTIONS').get() as { c: number }).c;
const retCount = (db.prepare('SELECT COUNT(*) as c FROM VATRETURNS').get() as { c: number }).c;
const histCount = (db.prepare('SELECT COUNT(*) as c FROM HISTORICAL_TRANSACTIONS').get() as { c: number }).c;

if (ruleCount === 0 && txCount === 0 && retCount === 0 && histCount === 0) {
  seedDefaultRules();
  seedDemoWorkspace();
}

function getAllRules(): VatRule[] {
  return db
    .prepare(
      'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES ORDER BY id DESC'
    )
    .all() as unknown as VatRule[];
}

function getSettingsRow(): CompanySettings {
  const row = db
    .prepare(
      'SELECT id, company_name, business_id, vat_number, address, email, phone, vat_rate FROM COMPANY_SETTINGS WHERE id = 1'
    )
    .get() as unknown as CompanySettings | undefined;

  return (
    row ?? {
      id: 1,
      company_name: 'Nordic Tech Solutions Oy',
      business_id: '3141592-6',
      vat_number: 'FI31415926',
      address: 'Mannerheimintie 12 B, 00100 Helsinki, Finland',
      email: 'finance@nordictech.fi',
      phone: '+358 9 4245 0100',
      vat_rate: 25.5
    }
  );
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', runtime: 'node-express', storage: 'sqlite' });
  });

  // ============================================================
  // RULES API
  // ============================================================
  app.get('/api/rules', (_req, res) => {
    try {
      res.json(getAllRules());
    } catch (err) {
      res.status(500).json({ error: `Failed to load rules: ${(err as Error).message}` });
    }
  });

  app.post('/api/rules', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const keyword = String(body.keyword ?? '').trim();
      const transactionType = normalizeTransactionType(body.transactionType ?? body.transaction_type);
      const vatRaw = String(body.vatApplicable ?? body.vat_applicable ?? '').trim().toLowerCase();
      const vatApplicable: VatApplicableFlag = vatRaw === 'no' ? 'No' : 'Yes';
      const defaultSettingsRate = normalizeVatRate(getSettingsRow().vat_rate, 25.5);
      const rawRate = body.vatRate ?? body.vat_rate;
      const vatRate =
        rawRate !== undefined && rawRate !== null && rawRate !== ''
          ? normalizeVatRate(rawRate, vatApplicable === 'No' ? 0 : defaultSettingsRate)
          : vatApplicable === 'No'
            ? 0
            : defaultSettingsRate;

      const sourceTransactionId = Number(body.sourceTransactionId ?? body.source_transaction_id ?? 0);

      if (!keyword) {
        return res.status(400).json({ error: 'Keyword is required.' });
      }

      db.prepare('DELETE FROM RULES WHERE LOWER(keyword) = LOWER(?) AND transaction_type = ?').run(
        keyword,
        transactionType
      );

      const info = db
        .prepare(
          'INSERT INTO RULES (keyword, transaction_type, vat_applicable, vat_rate) VALUES (?, ?, ?, ?)'
        )
        .run(keyword, transactionType, vatApplicable, vatRate);

      const pendingTx = db
        .prepare(
          'SELECT id, details, transaction_type, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS'
        )
        .all() as Array<{
        id: number;
        details: string;
        transaction_type: TransactionType;
        vat_rate: number;
        system_suggestion: string;
        user_decision: string;
      }>;

      const updateTx = db.prepare(
        'UPDATE TRANSACTIONS SET system_suggestion = ?, user_decision = ?, vat_rate = ? WHERE id = ?'
      );

      for (const tx of pendingTx) {
        const isSource = Number.isInteger(sourceTransactionId) && sourceTransactionId > 0 && tx.id === sourceTransactionId;
        const matchesKeyword =
          tx.details.toLowerCase().includes(keyword.toLowerCase()) &&
          tx.transaction_type === transactionType;

        if ((matchesKeyword && tx.system_suggestion === 'Review Required') || isSource) {
          const nextDecision =
            isSource || tx.user_decision === 'Review Required' ? vatApplicable : tx.user_decision;
          const nextVatRate =
            vatApplicable === 'Yes'
              ? vatRate
              : normalizeVatRate(tx.vat_rate, defaultSettingsRate);
          updateTx.run(vatApplicable, nextDecision, nextVatRate, tx.id);
        }
      }

      const created = db
        .prepare(
          'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?'
        )
        .get(Number(info.lastInsertRowid)) as unknown as VatRule;

      return res.status(201).json(created);
    } catch (err) {
      return res.status(500).json({ error: `Failed to create rule: ${(err as Error).message}` });
    }
  });

  app.patch('/api/rules', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Valid rule id is required.' });
      }

      const existing = db
        .prepare(
          'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?'
        )
        .get(id) as unknown as VatRule | undefined;

      if (!existing) {
        return res.status(404).json({ error: 'Rule not found.' });
      }

      const keyword =
        body.keyword !== undefined ? String(body.keyword).trim() || existing.keyword : existing.keyword;
      const transactionType =
        body.transactionType !== undefined || body.transaction_type !== undefined
          ? normalizeTransactionType(body.transactionType ?? body.transaction_type)
          : existing.transaction_type;
      const vatApplicableRaw = body.vatApplicable ?? body.vat_applicable;
      const vatApplicable: VatApplicableFlag =
        vatApplicableRaw !== undefined
          ? String(vatApplicableRaw).trim().toLowerCase() === 'no'
            ? 'No'
            : 'Yes'
          : existing.vat_applicable;
      const rawRate = body.vatRate ?? body.vat_rate;
      const vatRate =
        rawRate !== undefined && rawRate !== null && rawRate !== ''
          ? normalizeVatRate(rawRate, existing.vat_rate)
          : existing.vat_rate;

      db.prepare(
        'UPDATE RULES SET keyword = ?, transaction_type = ?, vat_applicable = ?, vat_rate = ? WHERE id = ?'
      ).run(keyword, transactionType, vatApplicable, vatRate, id);

      const updated = db
        .prepare(
          'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?'
        )
        .get(id) as unknown as VatRule;

      return res.json(updated);
    } catch (err) {
      return res.status(500).json({ error: `Failed to update rule: ${(err as Error).message}` });
    }
  });

  app.delete('/api/rules', (req, res) => {
    try {
      const id = Number(req.query.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Valid rule id query parameter (?id=) is required.' });
      }
      db.prepare('DELETE FROM RULES WHERE id = ?').run(id);
      return res.json({ success: true, deletedId: id });
    } catch (err) {
      return res.status(500).json({ error: `Failed to delete rule: ${(err as Error).message}` });
    }
  });

  // ============================================================
  // TRANSACTIONS API
  // ============================================================
  app.get('/api/transactions', (_req, res) => {
    try {
      const rows = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS ORDER BY booking_date DESC, id DESC'
        )
        .all() as unknown as TransactionRecord[];
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: `Failed to load transactions: ${(err as Error).message}` });
    }
  });

  app.post('/api/transactions', (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | Record<string, unknown>[];
      const items = Array.isArray(body)
        ? body
        : Array.isArray((body as { transactions?: unknown }).transactions)
          ? (body as { transactions: Record<string, unknown>[] }).transactions
          : [body as Record<string, unknown>];

      if (items.length === 0) {
        return res.status(400).json({ error: 'No transactions provided.' });
      }

      const activeRules = getAllRules();
      const defaultTxVatRate = normalizeVatRate(getSettingsRow().vat_rate, 25.5);
      const insertStmt = db.prepare(
        'INSERT INTO TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );

      let inserted = 0;
      db.exec('BEGIN');
      try {
        for (const item of items) {
          const bookingDate =
            String(item.booking_date ?? item.bookingDate ?? '').trim() ||
            new Date().toISOString().slice(0, 10);
          const details = String(item.details ?? item.description ?? '').trim();
          if (!details) continue;

          const transactionType = normalizeTransactionType(
            item.transaction_type ?? item.transactionType
          );
          const amount = Math.abs(Number(item.amount ?? 0));
          if (!Number.isFinite(amount) || amount <= 0) continue;

          const classified = classifyTransactionDetailed(
            details,
            transactionType,
            activeRules,
            defaultTxVatRate
          );
          const explicitRate = item.vat_rate ?? item.vatRate;
          const txVatRate =
            explicitRate !== undefined && explicitRate !== null && explicitRate !== ''
              ? normalizeVatRate(explicitRate, defaultTxVatRate)
              : classified.vatRate;

          const explicitDecision = item.user_decision ?? item.userDecision;
          const userDecision = explicitDecision
            ? normalizeVatDecision(explicitDecision)
            : classified.decision;

          insertStmt.run(
            bookingDate,
            details,
            transactionType,
            amount,
            txVatRate,
            classified.decision,
            userDecision
          );
          inserted += 1;
        }
        db.exec('COMMIT');
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }

      if (inserted === 0) {
        return res.status(400).json({ error: 'No valid transaction records found in payload.' });
      }

      const updated = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS ORDER BY booking_date DESC, id DESC'
        )
        .all() as unknown as TransactionRecord[];

      return res.status(201).json({ inserted, transactions: updated });
    } catch (err) {
      return res.status(500).json({ error: `Failed to create transaction(s): ${(err as Error).message}` });
    }
  });

  app.patch('/api/transactions', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (body.reclassifyAll) {
        const rules = getAllRules();
        const defaultTxVatRate = normalizeVatRate(getSettingsRow().vat_rate, 25.5);
        const txs = db
          .prepare('SELECT id, details, transaction_type, vat_rate, user_decision FROM TRANSACTIONS')
          .all() as unknown as TransactionRecord[];

        const updateStmt = db.prepare(
          'UPDATE TRANSACTIONS SET system_suggestion = ?, user_decision = ?, vat_rate = ? WHERE id = ?'
        );

        db.exec('BEGIN');
        try {
          for (const tx of txs) {
            const classified = classifyTransactionDetailed(
              tx.details,
              tx.transaction_type,
              rules,
              defaultTxVatRate
            );
            const nextDecision =
              tx.user_decision === 'Review Required' ? classified.decision : tx.user_decision;
            const nextVatRate =
              classified.decision === 'Yes'
                ? classified.vatRate
                : normalizeVatRate(tx.vat_rate, defaultTxVatRate);
            updateStmt.run(classified.decision, nextDecision, nextVatRate, tx.id);
          }
          db.exec('COMMIT');
        } catch (innerErr) {
          db.exec('ROLLBACK');
          throw innerErr;
        }

        return res.json({ success: true, reclassified: txs.length });
      }

      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Valid transaction id is required.' });
      }

      const existing = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS WHERE id = ?'
        )
        .get(id) as unknown as TransactionRecord | undefined;

      if (!existing) {
        return res.status(404).json({ error: 'Transaction not found.' });
      }

      const hasDecision = body.user_decision !== undefined || body.userDecision !== undefined;
      const hasVatRate = body.vat_rate !== undefined || body.vatRate !== undefined;

      const nextDecision = hasDecision
        ? normalizeVatDecision(body.user_decision ?? body.userDecision)
        : existing.user_decision;
      const nextVatRate = hasVatRate
        ? normalizeVatRate(body.vat_rate ?? body.vatRate, existing.vat_rate ?? 25.5)
        : existing.vat_rate ?? 25.5;

      db.prepare('UPDATE TRANSACTIONS SET user_decision = ?, vat_rate = ? WHERE id = ?').run(
        nextDecision,
        nextVatRate,
        id
      );

      const updated = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS WHERE id = ?'
        )
        .get(id) as unknown as TransactionRecord;

      return res.json(updated);
    } catch (err) {
      return res.status(500).json({ error: `Failed to update transaction: ${(err as Error).message}` });
    }
  });

  app.delete('/api/transactions', (_req, res) => {
    try {
      db.prepare('DELETE FROM TRANSACTIONS').run();
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: `Failed to delete transactions: ${(err as Error).message}` });
    }
  });

  // ============================================================
  // VAT RETURNS API
  // ============================================================
  app.get('/api/vatreturns', (_req, res) => {
    try {
      const rows = db
        .prepare(
          'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS ORDER BY vat_period DESC, id DESC'
        )
        .all() as unknown as VatReturnRecord[];
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: `Failed to load VAT returns: ${(err as Error).message}` });
    }
  });

  app.post('/api/vatreturns', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const vatPeriod = String(body.vat_period ?? body.vatPeriod ?? '').trim();
      const vatRate = Number(body.vat_rate ?? body.vatRate ?? 25.5);
      const inputVat = Number(body.input_vat ?? body.inputVat ?? 0);
      const outputVat = Number(body.output_vat ?? body.outputVat ?? 0);
      const vatPayable = Number(body.vat_payable ?? body.vatPayable ?? outputVat - inputVat);
      const confirmedAt = String(
        body.confirmed_at ?? body.confirmedAt ?? new Date().toISOString()
      );

      if (!vatPeriod) {
        return res.status(400).json({ error: 'VAT period is required.' });
      }

      const info = db
        .prepare(
          'INSERT INTO VATRETURNS (vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(vatPeriod, vatRate, inputVat, outputVat, vatPayable, confirmedAt);

      const created = db
        .prepare(
          'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS WHERE id = ?'
        )
        .get(Number(info.lastInsertRowid)) as unknown as VatReturnRecord;

      return res.status(201).json(created);
    } catch (err) {
      return res.status(500).json({ error: `Failed to save VAT return: ${(err as Error).message}` });
    }
  });

  app.delete('/api/vatreturns', (_req, res) => {
    try {
      db.prepare('DELETE FROM VATRETURNS').run();
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: `Failed to delete VAT returns: ${(err as Error).message}` });
    }
  });

  // ============================================================
  // HISTORICAL TRANSACTIONS & ARCHIVE API
  // ============================================================
  app.get('/api/historical_transactions', (_req, res) => {
    try {
      const rows = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at FROM HISTORICAL_TRANSACTIONS ORDER BY archived_at DESC, booking_date DESC, id DESC'
        )
        .all() as unknown as HistoricalTransactionRecord[];
      res.json(rows);
    } catch (err) {
      res
        .status(500)
        .json({ error: `Failed to load archived transactions: ${(err as Error).message}` });
    }
  });

  app.delete('/api/historical_transactions', (_req, res) => {
    try {
      db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS').run();
      res.json({ success: true });
    } catch (err) {
      res
        .status(500)
        .json({ error: `Failed to delete archived transactions: ${(err as Error).message}` });
    }
  });

  app.post('/api/archive-transactions', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const vatPeriod =
        String(body.vat_period ?? body.vatPeriod ?? '').trim() ||
        new Date().toISOString().slice(0, 7);
      const archivedAt = new Date().toISOString();

      const totalToArchive = (
        db.prepare('SELECT COUNT(*) as total FROM TRANSACTIONS').get() as { total: number }
      ).total;

      if (totalToArchive === 0) {
        return res.json({ success: true, archived: 0, vat_period: vatPeriod });
      }

      db.exec('BEGIN');
      try {
        db.prepare(
          `INSERT INTO HISTORICAL_TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at)
           SELECT booking_date, details, transaction_type, amount, vat_rate, user_decision, ?, ? FROM TRANSACTIONS`
        ).run(vatPeriod, archivedAt);
        db.prepare('DELETE FROM TRANSACTIONS').run();
        db.exec('COMMIT');
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }

      return res.json({
        success: true,
        archived: totalToArchive,
        vat_period: vatPeriod,
        archived_at: archivedAt
      });
    } catch (err) {
      return res
        .status(500)
        .json({ error: `Failed to archive transactions: ${(err as Error).message}` });
    }
  });

  // ============================================================
  // SETTINGS & MAINTENANCE API
  // ============================================================
  app.get('/api/settings', (_req, res) => {
    try {
      res.json(getSettingsRow());
    } catch (err) {
      res.status(500).json({ error: `Failed to load settings: ${(err as Error).message}` });
    }
  });

  app.put('/api/settings', (req, res) => {
    try {
      const body = (req.body ?? {}) as Partial<CompanySettings>;
      const companyName = String(body.company_name ?? 'Nordic Tech Solutions Oy').trim();
      const businessId = String(body.business_id ?? '').trim();
      const vatNumber = String(body.vat_number ?? '').trim();
      const address = String(body.address ?? '').trim();
      const email = String(body.email ?? '').trim();
      const phone = String(body.phone ?? '').trim();
      const vatRate = Number(body.vat_rate ?? 25.5);

      db.prepare(
        `INSERT INTO COMPANY_SETTINGS (id, company_name, business_id, vat_number, address, email, phone, vat_rate)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           company_name = excluded.company_name,
           business_id = excluded.business_id,
           vat_number = excluded.vat_number,
           address = excluded.address,
           email = excluded.email,
           phone = excluded.phone,
           vat_rate = excluded.vat_rate`
      ).run(companyName, businessId, vatNumber, address, email, phone, vatRate);

      res.json(getSettingsRow());
    } catch (err) {
      res.status(500).json({ error: `Failed to save settings: ${(err as Error).message}` });
    }
  });

  app.post('/api/maintenance', (req, res) => {
    try {
      const action = String((req.body as { action?: string })?.action ?? '');

      if (action === 'reset_rules') {
        db.exec('BEGIN');
        try {
          db.prepare('DELETE FROM RULES').run();
          seedDefaultRules();
          db.exec('COMMIT');
        } catch (innerErr) {
          db.exec('ROLLBACK');
          throw innerErr;
        }
        return res.json({ success: true, action });
      }

      if (action === 'reset_everything') {
        db.exec('BEGIN');
        try {
          db.prepare('DELETE FROM TRANSACTIONS').run();
          db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS').run();
          db.prepare('DELETE FROM VATRETURNS').run();
          db.prepare('DELETE FROM RULES').run();
          seedDefaultRules();
          db.exec('COMMIT');
        } catch (innerErr) {
          db.exec('ROLLBACK');
          throw innerErr;
        }
        return res.json({ success: true, action });
      }

      if (action === 'seed_demo') {
        db.exec('BEGIN');
        try {
          db.prepare('DELETE FROM TRANSACTIONS').run();
          db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS').run();
          db.prepare('DELETE FROM VATRETURNS').run();
          db.prepare('DELETE FROM RULES').run();
          seedDefaultRules();
          seedDemoWorkspace();
          db.exec('COMMIT');
        } catch (innerErr) {
          db.exec('ROLLBACK');
          throw innerErr;
        }
        return res.json({ success: true, action });
      }

      return res.status(400).json({ error: 'Unknown maintenance action.' });
    } catch (err) {
      return res
        .status(500)
        .json({ error: `Maintenance operation failed: ${(err as Error).message}` });
    }
  });

  // ============================================================
  // VAT INTELLIGENCE ASSISTANT API (SERVER-SIDE GEMINI)
  // ============================================================
  app.post('/api/assistant', async (req, res) => {
    try {
      const question = String((req.body as { question?: string })?.question ?? '').trim();
      if (!question) {
        return res.status(400).json({ error: 'Please provide a question for the assistant.' });
      }

      const primaryKey = process.env.GEMINI_API_KEY?.trim();
      const fallbackKey = process.env.VATFLOW_GEMINI_API_KEY?.trim();
      const apiKey =
        primaryKey && primaryKey !== 'MY_GEMINI_API_KEY' ? primaryKey : fallbackKey;
      if (!apiKey) {
        return res.status(400).json({
          error:
            'GEMINI_API_KEY is not configured. Select a key in GEMINI_API_KEY or add VATFLOW_GEMINI_API_KEY in Settings > Secrets.'
        });
      }

      const settings = getSettingsRow();
      const rules = getAllRules();
      const transactions = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS ORDER BY booking_date DESC'
        )
        .all() as unknown as TransactionRecord[];
      const vatReturns = db
        .prepare(
          'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS ORDER BY vat_period DESC'
        )
        .all() as unknown as VatReturnRecord[];
      const historical = db
        .prepare(
          'SELECT id, booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at FROM HISTORICAL_TRANSACTIONS ORDER BY booking_date DESC'
        )
        .all() as unknown as HistoricalTransactionRecord[];

      const activeSummary = computeVatSummary(transactions, settings.vat_rate);
      const combined = [...transactions, ...historical];

      const supplierTotals = new Map<string, number>();
      const customerTotals = new Map<string, number>();
      for (const tx of combined) {
        const amt = Math.abs(Number(tx.amount || 0));
        const party = extractCounterparty(tx.details);
        if (tx.transaction_type === 'Debit') {
          supplierTotals.set(party, (supplierTotals.get(party) || 0) + amt);
        } else {
          customerTotals.set(party, (customerTotals.get(party) || 0) + amt);
        }
      }

      const topSuppliers = Array.from(supplierTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, total]) => ({ name, totalEur: Number(total.toFixed(2)) }));

      const topCustomers = Array.from(customerTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, total]) => ({ name, totalEur: Number(total.toFixed(2)) }));

      const highestVatReturn =
        vatReturns.length > 0
          ? [...vatReturns].sort((a, b) => Number(b.vat_payable) - Number(a.vat_payable))[0]
          : null;

      const contextPayload = {
        company: settings,
        activeQueueSummary: {
          transactionsProcessed: activeSummary.total,
          automaticallyClassified: activeSummary.autoClassifiedCount,
          pendingReview: activeSummary.pendingReviewCount,
          vatEligible: activeSummary.eligibleCount,
          nonVatTransactions: activeSummary.nonVatCount,
          recoverableVatInputEur: Number(activeSummary.inputVat.toFixed(2)),
          collectedVatOutputEur: Number(activeSummary.outputVat.toFixed(2)),
          netVatLiabilityEur: Number(activeSummary.vatPayable.toFixed(2)),
          autoMatchRatePercent: Number(activeSummary.autoMatchRate.toFixed(1)),
          vatRecoveryRatioPercent: Number(activeSummary.vatRecoveryRatio.toFixed(1))
        },
        filedVatReturnsCount: vatReturns.length,
        latestVatReturn: vatReturns[0] ?? null,
        highestVatReturn,
        vatReturns,
        archivedRecordsCount: historical.length,
        classificationRulesCount: rules.length,
        topSuppliers,
        topCustomers,
        recentActiveTransactions: transactions.slice(0, 25)
      };

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Live VATFlow Database Snapshot (JSON):\n${JSON.stringify(contextPayload, null, 2)}\n\nUser Question: ${question}`,
        config: {
          systemInstruction:
            'You are the VATFlow AI Intelligence Assistant for Finnish VAT compliance and Vero reporting. Answer concisely, accurately, and strictly using the provided Live VATFlow Database Snapshot. Format currency in EUR (e.g. €1,234.56) and percentages to 1 decimal place. If data is empty for a requested metric, state that clearly and suggest the next step inside VATFlow AI. Never invent figures not present in the snapshot.'
        }
      });

      const answerText = response.text?.trim();
      if (!answerText) {
        return res.status(502).json({ error: 'Assistant returned an empty response.' });
      }

      return res.json({ answer: answerText, model: 'gemini-4-hydrogen' });
    } catch (err) {
      const message = (err as Error).message || 'Assistant request failed.';
      return res.status(500).json({ error: message });
    }
  });

  // ============================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
  // ============================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`VATFlow AI v1.0 server listening on http://0.0.0.0:${port}`);
  });
}

createApp();
