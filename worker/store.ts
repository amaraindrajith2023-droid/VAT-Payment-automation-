import {
  classifyTransactionDetailed,
  normalizeTransactionType,
  normalizeVatDecision,
  normalizeVatRate
} from '../src/utils/vatEngine.ts';
import type {
  CompanySettings,
  HistoricalTransactionRecord,
  TransactionRecord,
  TransactionType,
  VatApplicableFlag,
  VatDecision,
  VatReturnRecord,
  VatRule
} from '../src/types/vat.ts';
import type { D1Database, D1PreparedStatement } from './types.ts';

export const DEFAULT_RULES: Array<[string, TransactionType, VatApplicableFlag, number]> = [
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

export interface VatStore {
  readonly backend: 'cloudflare-d1' | 'worker-memory';
  getRules(): Promise<VatRule[]>;
  createRule(body: Record<string, unknown>): Promise<VatRule>;
  updateRule(body: Record<string, unknown>): Promise<VatRule | null>;
  deleteRule(id: number): Promise<void>;

  getTransactions(): Promise<TransactionRecord[]>;
  createTransactions(
    items: Record<string, unknown>[]
  ): Promise<{ inserted: number; transactions: TransactionRecord[] }>;
  reclassifyAllTransactions(): Promise<number>;
  updateTransaction(body: Record<string, unknown>): Promise<TransactionRecord | null>;
  deleteAllTransactions(): Promise<void>;

  getVatReturns(): Promise<VatReturnRecord[]>;
  createVatReturn(body: Record<string, unknown>): Promise<VatReturnRecord>;
  deleteVatReturns(): Promise<void>;

  getHistoricalTransactions(): Promise<HistoricalTransactionRecord[]>;
  deleteHistoricalTransactions(): Promise<void>;
  archiveTransactions(vatPeriod: string): Promise<{ archived: number; archivedAt: string }>;

  getSettings(): Promise<CompanySettings>;
  saveSettings(body: Partial<CompanySettings>): Promise<CompanySettings>;

  runMaintenance(action: 'reset_rules' | 'reset_everything' | 'seed_demo'): Promise<void>;
}

const d1InitPromises = new WeakMap<D1Database, Promise<void>>();

export class D1VatStore implements VatStore {
  readonly backend = 'cloudflare-d1' as const;
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  private async ensureReady(): Promise<void> {
    let promise = d1InitPromises.get(this.db);
    if (!promise) {
      promise = this.initializeSchemaAndSeed().catch((err) => {
        d1InitPromises.delete(this.db);
        throw err;
      });
      d1InitPromises.set(this.db, promise);
    }
    await promise;
  }

  private async initializeSchemaAndSeed(): Promise<void> {
    await this.db.batch([
      this.db.prepare(`
        CREATE TABLE IF NOT EXISTS RULES (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          keyword TEXT NOT NULL,
          transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Debit', 'Credit')),
          vat_applicable TEXT NOT NULL CHECK (vat_applicable IN ('Yes', 'No')),
          vat_rate REAL NOT NULL DEFAULT 25.5
        )
      `),
      this.db.prepare(`
        CREATE TABLE IF NOT EXISTS TRANSACTIONS (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          booking_date TEXT NOT NULL,
          details TEXT NOT NULL,
          transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Debit', 'Credit')),
          amount REAL NOT NULL,
          vat_rate REAL NOT NULL DEFAULT 25.5,
          system_suggestion TEXT NOT NULL CHECK (system_suggestion IN ('Yes', 'No', 'Review Required')),
          user_decision TEXT NOT NULL CHECK (user_decision IN ('Yes', 'No', 'Review Required'))
        )
      `),
      this.db.prepare(`
        CREATE TABLE IF NOT EXISTS VATRETURNS (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          vat_period TEXT NOT NULL,
          vat_rate REAL NOT NULL,
          input_vat REAL NOT NULL,
          output_vat REAL NOT NULL,
          vat_payable REAL NOT NULL,
          confirmed_at TEXT NOT NULL
        )
      `),
      this.db.prepare(`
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
        )
      `),
      this.db.prepare(`
        CREATE TABLE IF NOT EXISTS COMPANY_SETTINGS (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          company_name TEXT NOT NULL DEFAULT 'Nordic Tech Solutions Oy',
          business_id TEXT NOT NULL DEFAULT '3141592-6',
          vat_number TEXT NOT NULL DEFAULT 'FI31415926',
          address TEXT NOT NULL DEFAULT 'Mannerheimintie 12 B, 00100 Helsinki, Finland',
          email TEXT NOT NULL DEFAULT 'finance@nordictech.fi',
          phone TEXT NOT NULL DEFAULT '+358 9 4245 0100',
          vat_rate REAL NOT NULL DEFAULT 25.5
        )
      `),
      this.db.prepare('INSERT OR IGNORE INTO COMPANY_SETTINGS (id) VALUES (1)')
    ]);

    const addedRulesVatRate = await this.ensureVatRateColumn('RULES');
    if (addedRulesVatRate) {
      await this.db.prepare("UPDATE RULES SET vat_rate = 0.0 WHERE vat_applicable = 'No'").run();
    }
    await this.ensureVatRateColumn('TRANSACTIONS');
    await this.ensureVatRateColumn('HISTORICAL_TRANSACTIONS');

    const counts = await this.db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM RULES) AS r,
          (SELECT COUNT(*) FROM TRANSACTIONS) AS t,
          (SELECT COUNT(*) FROM VATRETURNS) AS v,
          (SELECT COUNT(*) FROM HISTORICAL_TRANSACTIONS) AS h`
      )
      .first<{ r: number; t: number; v: number; h: number }>();

    if (
      counts &&
      Number(counts.r) === 0 &&
      Number(counts.t) === 0 &&
      Number(counts.v) === 0 &&
      Number(counts.h) === 0
    ) {
      await this.seedDefaultRules();
      await this.seedDemoWorkspace();
    }
  }

  private async ensureVatRateColumn(
    tableName: 'RULES' | 'TRANSACTIONS' | 'HISTORICAL_TRANSACTIONS'
  ): Promise<boolean> {
    const info = await this.db.prepare(`PRAGMA table_info(${tableName})`).all<{ name: string }>();
    const hasColumn = (info.results ?? []).some((col) => col.name === 'vat_rate');
    if (!hasColumn) {
      await this.db
        .prepare(`ALTER TABLE ${tableName} ADD COLUMN vat_rate REAL NOT NULL DEFAULT 25.5`)
        .run();
      return true;
    }
    return false;
  }

  private async runBatched(statements: D1PreparedStatement[]): Promise<void> {
    const CHUNK_SIZE = 80;
    for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
      const slice = statements.slice(i, i + CHUNK_SIZE);
      if (slice.length > 0) {
        await this.db.batch(slice);
      }
    }
  }

  private async seedDefaultRules(): Promise<void> {
    const stmt = this.db.prepare(
      'INSERT INTO RULES (keyword, transaction_type, vat_applicable, vat_rate) VALUES (?, ?, ?, ?)'
    );
    await this.runBatched(
      DEFAULT_RULES.map(([keyword, type, vat, rate]) => stmt.bind(keyword, type, vat, rate))
    );
  }

  private async seedDemoWorkspace(): Promise<void> {
    const returnStmt = this.db.prepare(
      'INSERT INTO VATRETURNS (vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const histStmt = this.db.prepare(
      'INSERT INTO HISTORICAL_TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    await this.runBatched([
      ...RETURNS_SEED.map((row) => returnStmt.bind(...row)),
      ...ARCHIVED_SEED.map((row) => histStmt.bind(...row))
    ]);

    const rulesRes = await this.db
      .prepare(
        'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES ORDER BY id DESC'
      )
      .all<VatRule>();
    const rules = rulesRes.results ?? [];

    const txStmt = this.db.prepare(
      'INSERT INTO TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const txStmts = ACTIVE_SEED.map(([date, details, type, amount]) => {
      const classified = classifyTransactionDetailed(details, type, rules, 25.5);
      return txStmt.bind(
        date,
        details,
        type,
        amount,
        classified.vatRate,
        classified.decision,
        classified.decision
      );
    });
    await this.runBatched(txStmts);
  }

  async getRules(): Promise<VatRule[]> {
    await this.ensureReady();
    const res = await this.db
      .prepare(
        'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES ORDER BY id DESC'
      )
      .all<VatRule>();
    return res.results ?? [];
  }

  async createRule(body: Record<string, unknown>): Promise<VatRule> {
    await this.ensureReady();
    const keyword = String(body.keyword ?? '').trim();
    const transactionType = normalizeTransactionType(body.transactionType ?? body.transaction_type);
    const vatRaw = String(body.vatApplicable ?? body.vat_applicable ?? '')
      .trim()
      .toLowerCase();
    const vatApplicable: VatApplicableFlag = vatRaw === 'no' ? 'No' : 'Yes';
    const settings = await this.getSettings();
    const defaultSettingsRate = normalizeVatRate(settings.vat_rate, 25.5);
    const rawRate = body.vatRate ?? body.vat_rate;
    const vatRate =
      rawRate !== undefined && rawRate !== null && rawRate !== ''
        ? normalizeVatRate(rawRate, vatApplicable === 'No' ? 0 : defaultSettingsRate)
        : vatApplicable === 'No'
          ? 0
          : defaultSettingsRate;

    const sourceTransactionId = Number(
      body.sourceTransactionId ?? body.source_transaction_id ?? 0
    );

    await this.db
      .prepare('DELETE FROM RULES WHERE LOWER(keyword) = LOWER(?) AND transaction_type = ?')
      .bind(keyword, transactionType)
      .run();

    const insertRes = await this.db
      .prepare(
        'INSERT INTO RULES (keyword, transaction_type, vat_applicable, vat_rate) VALUES (?, ?, ?, ?)'
      )
      .bind(keyword, transactionType, vatApplicable, vatRate)
      .run();

    const pendingRes = await this.db
      .prepare(
        'SELECT id, details, transaction_type, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS'
      )
      .all<{
        id: number;
        details: string;
        transaction_type: TransactionType;
        vat_rate: number;
        system_suggestion: string;
        user_decision: string;
      }>();

    const updateStmt = this.db.prepare(
      'UPDATE TRANSACTIONS SET system_suggestion = ?, user_decision = ?, vat_rate = ? WHERE id = ?'
    );
    const updates: D1PreparedStatement[] = [];
    for (const tx of pendingRes.results ?? []) {
      const isSource =
        Number.isInteger(sourceTransactionId) &&
        sourceTransactionId > 0 &&
        tx.id === sourceTransactionId;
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
        updates.push(updateStmt.bind(vatApplicable, nextDecision, nextVatRate, tx.id));
      }
    }
    await this.runBatched(updates);

    const createdId = Number(insertRes.meta?.last_row_id ?? 0);
    let created =
      createdId > 0
        ? await this.db
            .prepare(
              'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?'
            )
            .bind(createdId)
            .first<VatRule>()
        : null;

    if (!created) {
      created = await this.db
        .prepare(
          'SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE LOWER(keyword) = LOWER(?) AND transaction_type = ? ORDER BY id DESC LIMIT 1'
        )
        .bind(keyword, transactionType)
        .first<VatRule>();
    }

    if (!created) {
      throw new Error('Created rule could not be read back.');
    }
    return created;
  }

  async updateRule(body: Record<string, unknown>): Promise<VatRule | null> {
    await this.ensureReady();
    const id = Number(body.id);
    const existing = await this.db
      .prepare('SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?')
      .bind(id)
      .first<VatRule>();

    if (!existing) return null;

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

    await this.db
      .prepare(
        'UPDATE RULES SET keyword = ?, transaction_type = ?, vat_applicable = ?, vat_rate = ? WHERE id = ?'
      )
      .bind(keyword, transactionType, vatApplicable, vatRate, id)
      .run();

    return await this.db
      .prepare('SELECT id, keyword, transaction_type, vat_applicable, vat_rate FROM RULES WHERE id = ?')
      .bind(id)
      .first<VatRule>();
  }

  async deleteRule(id: number): Promise<void> {
    await this.ensureReady();
    await this.db.prepare('DELETE FROM RULES WHERE id = ?').bind(id).run();
  }

  async getTransactions(): Promise<TransactionRecord[]> {
    await this.ensureReady();
    const res = await this.db
      .prepare(
        'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS ORDER BY booking_date DESC, id DESC'
      )
      .all<TransactionRecord>();
    return res.results ?? [];
  }

  async createTransactions(
    items: Record<string, unknown>[]
  ): Promise<{ inserted: number; transactions: TransactionRecord[] }> {
    await this.ensureReady();
    const activeRules = await this.getRules();
    const settings = await this.getSettings();
    const defaultTxVatRate = normalizeVatRate(settings.vat_rate, 25.5);

    const insertStmt = this.db.prepare(
      'INSERT INTO TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    const stmts: D1PreparedStatement[] = [];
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

      stmts.push(
        insertStmt.bind(
          bookingDate,
          details,
          transactionType,
          amount,
          txVatRate,
          classified.decision,
          userDecision
        )
      );
    }

    if (stmts.length === 0) {
      return { inserted: 0, transactions: [] };
    }

    await this.runBatched(stmts);
    const transactions = await this.getTransactions();
    return { inserted: stmts.length, transactions };
  }

  async reclassifyAllTransactions(): Promise<number> {
    await this.ensureReady();
    const rules = await this.getRules();
    const settings = await this.getSettings();
    const defaultTxVatRate = normalizeVatRate(settings.vat_rate, 25.5);

    const txsRes = await this.db
      .prepare('SELECT id, details, transaction_type, vat_rate, user_decision FROM TRANSACTIONS')
      .all<TransactionRecord>();
    const txs = txsRes.results ?? [];

    const updateStmt = this.db.prepare(
      'UPDATE TRANSACTIONS SET system_suggestion = ?, user_decision = ?, vat_rate = ? WHERE id = ?'
    );
    const stmts = txs.map((tx) => {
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
      return updateStmt.bind(classified.decision, nextDecision, nextVatRate, tx.id);
    });

    await this.runBatched(stmts);
    return txs.length;
  }

  async updateTransaction(body: Record<string, unknown>): Promise<TransactionRecord | null> {
    await this.ensureReady();
    const id = Number(body.id);
    const existing = await this.db
      .prepare(
        'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS WHERE id = ?'
      )
      .bind(id)
      .first<TransactionRecord>();

    if (!existing) return null;

    const hasDecision = body.user_decision !== undefined || body.userDecision !== undefined;
    const hasVatRate = body.vat_rate !== undefined || body.vatRate !== undefined;

    const nextDecision = hasDecision
      ? normalizeVatDecision(body.user_decision ?? body.userDecision)
      : existing.user_decision;
    const nextVatRate = hasVatRate
      ? normalizeVatRate(body.vat_rate ?? body.vatRate, existing.vat_rate ?? 25.5)
      : existing.vat_rate ?? 25.5;

    await this.db
      .prepare('UPDATE TRANSACTIONS SET user_decision = ?, vat_rate = ? WHERE id = ?')
      .bind(nextDecision, nextVatRate, id)
      .run();

    return await this.db
      .prepare(
        'SELECT id, booking_date, details, transaction_type, amount, vat_rate, system_suggestion, user_decision FROM TRANSACTIONS WHERE id = ?'
      )
      .bind(id)
      .first<TransactionRecord>();
  }

  async deleteAllTransactions(): Promise<void> {
    await this.ensureReady();
    await this.db.prepare('DELETE FROM TRANSACTIONS').run();
  }

  async getVatReturns(): Promise<VatReturnRecord[]> {
    await this.ensureReady();
    const res = await this.db
      .prepare(
        'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS ORDER BY vat_period DESC, id DESC'
      )
      .all<VatReturnRecord>();
    return res.results ?? [];
  }

  async createVatReturn(body: Record<string, unknown>): Promise<VatReturnRecord> {
    await this.ensureReady();
    const vatPeriod = String(body.vat_period ?? body.vatPeriod ?? '').trim();
    const vatRate = Number(body.vat_rate ?? body.vatRate ?? 25.5);
    const inputVat = Number(body.input_vat ?? body.inputVat ?? 0);
    const outputVat = Number(body.output_vat ?? body.outputVat ?? 0);
    const vatPayable = Number(body.vat_payable ?? body.vatPayable ?? outputVat - inputVat);
    const confirmedAt = String(body.confirmed_at ?? body.confirmedAt ?? new Date().toISOString());

    const insertRes = await this.db
      .prepare(
        'INSERT INTO VATRETURNS (vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(vatPeriod, vatRate, inputVat, outputVat, vatPayable, confirmedAt)
      .run();

    const createdId = Number(insertRes.meta?.last_row_id ?? 0);
    let created =
      createdId > 0
        ? await this.db
            .prepare(
              'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS WHERE id = ?'
            )
            .bind(createdId)
            .first<VatReturnRecord>()
        : null;

    if (!created) {
      created = await this.db
        .prepare(
          'SELECT id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at FROM VATRETURNS ORDER BY id DESC LIMIT 1'
        )
        .first<VatReturnRecord>();
    }

    if (!created) {
      throw new Error('Created VAT return could not be read back.');
    }
    return created;
  }

  async deleteVatReturns(): Promise<void> {
    await this.ensureReady();
    await this.db.prepare('DELETE FROM VATRETURNS').run();
  }

  async getHistoricalTransactions(): Promise<HistoricalTransactionRecord[]> {
    await this.ensureReady();
    const res = await this.db
      .prepare(
        'SELECT id, booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at FROM HISTORICAL_TRANSACTIONS ORDER BY archived_at DESC, booking_date DESC, id DESC'
      )
      .all<HistoricalTransactionRecord>();
    return res.results ?? [];
  }

  async deleteHistoricalTransactions(): Promise<void> {
    await this.ensureReady();
    await this.db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS').run();
  }

  async archiveTransactions(
    vatPeriod: string
  ): Promise<{ archived: number; archivedAt: string }> {
    await this.ensureReady();
    const archivedAt = new Date().toISOString();
    const countRow = await this.db
      .prepare('SELECT COUNT(*) as total FROM TRANSACTIONS')
      .first<{ total: number }>();
    const totalToArchive = Number(countRow?.total ?? 0);

    if (totalToArchive === 0) {
      return { archived: 0, archivedAt };
    }

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO HISTORICAL_TRANSACTIONS (booking_date, details, transaction_type, amount, vat_rate, user_decision, vat_period, archived_at)
           SELECT booking_date, details, transaction_type, amount, vat_rate, user_decision, ?, ? FROM TRANSACTIONS`
        )
        .bind(vatPeriod, archivedAt),
      this.db.prepare('DELETE FROM TRANSACTIONS')
    ]);

    return { archived: totalToArchive, archivedAt };
  }

  async getSettings(): Promise<CompanySettings> {
    await this.ensureReady();
    const row = await this.db
      .prepare(
        'SELECT id, company_name, business_id, vat_number, address, email, phone, vat_rate FROM COMPANY_SETTINGS WHERE id = 1'
      )
      .first<CompanySettings>();

    return row ?? { ...DEFAULT_SETTINGS };
  }

  async saveSettings(body: Partial<CompanySettings>): Promise<CompanySettings> {
    await this.ensureReady();
    const companyName = String(body.company_name ?? 'Nordic Tech Solutions Oy').trim();
    const businessId = String(body.business_id ?? '').trim();
    const vatNumber = String(body.vat_number ?? '').trim();
    const address = String(body.address ?? '').trim();
    const email = String(body.email ?? '').trim();
    const phone = String(body.phone ?? '').trim();
    const vatRate = Number(body.vat_rate ?? 25.5);

    await this.db
      .prepare(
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
      )
      .bind(companyName, businessId, vatNumber, address, email, phone, vatRate)
      .run();

    return await this.getSettings();
  }

  async runMaintenance(action: 'reset_rules' | 'reset_everything' | 'seed_demo'): Promise<void> {
    await this.ensureReady();
    if (action === 'reset_rules') {
      await this.db.prepare('DELETE FROM RULES').run();
      await this.seedDefaultRules();
      return;
    }

    if (action === 'reset_everything') {
      await this.db.batch([
        this.db.prepare('DELETE FROM TRANSACTIONS'),
        this.db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS'),
        this.db.prepare('DELETE FROM VATRETURNS'),
        this.db.prepare('DELETE FROM RULES')
      ]);
      await this.seedDefaultRules();
      return;
    }

    await this.db.batch([
      this.db.prepare('DELETE FROM TRANSACTIONS'),
      this.db.prepare('DELETE FROM HISTORICAL_TRANSACTIONS'),
      this.db.prepare('DELETE FROM VATRETURNS'),
      this.db.prepare('DELETE FROM RULES')
    ]);
    await this.seedDefaultRules();
    await this.seedDemoWorkspace();
  }
}

/**
 * Isolate-level fallback store used automatically if Cloudflare D1 (env.DB)
 * has not yet been bound in Cloudflare Dashboard.
 */
class MemoryVatStore implements VatStore {
  readonly backend = 'worker-memory' as const;
  private rules: VatRule[] = [];
  private transactions: TransactionRecord[] = [];
  private vatReturns: VatReturnRecord[] = [];
  private historical: HistoricalTransactionRecord[] = [];
  private settings: CompanySettings = { ...DEFAULT_SETTINGS };
  private nextRuleId = 1;
  private nextTxId = 1;
  private nextReturnId = 1;
  private nextHistId = 1;

  constructor() {
    this.seedRulesSync();
    this.seedDemoSync();
  }

  private seedRulesSync(): void {
    this.rules = [];
    for (const [keyword, transaction_type, vat_applicable, vat_rate] of DEFAULT_RULES) {
      this.rules.push({
        id: this.nextRuleId++,
        keyword,
        transaction_type,
        vat_applicable,
        vat_rate
      });
    }
  }

  private seedDemoSync(): void {
    this.vatReturns = RETURNS_SEED.map(
      ([vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at]) => ({
        id: this.nextReturnId++,
        vat_period,
        vat_rate,
        input_vat,
        output_vat,
        vat_payable,
        confirmed_at
      })
    );

    this.historical = ARCHIVED_SEED.map(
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
        id: this.nextHistId++,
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

    const orderedRules = [...this.rules].sort((a, b) => b.id - a.id);
    this.transactions = ACTIVE_SEED.map(([booking_date, details, transaction_type, amount]) => {
      const classified = classifyTransactionDetailed(details, transaction_type, orderedRules, 25.5);
      return {
        id: this.nextTxId++,
        booking_date,
        details,
        transaction_type,
        amount,
        vat_rate: classified.vatRate,
        system_suggestion: classified.decision,
        user_decision: classified.decision
      };
    });
  }

  async getRules(): Promise<VatRule[]> {
    return [...this.rules].sort((a, b) => b.id - a.id);
  }

  async createRule(body: Record<string, unknown>): Promise<VatRule> {
    const keyword = String(body.keyword ?? '').trim();
    const transactionType = normalizeTransactionType(body.transactionType ?? body.transaction_type);
    const vatRaw = String(body.vatApplicable ?? body.vat_applicable ?? '')
      .trim()
      .toLowerCase();
    const vatApplicable: VatApplicableFlag = vatRaw === 'no' ? 'No' : 'Yes';
    const defaultSettingsRate = normalizeVatRate(this.settings.vat_rate, 25.5);
    const rawRate = body.vatRate ?? body.vat_rate;
    const vatRate =
      rawRate !== undefined && rawRate !== null && rawRate !== ''
        ? normalizeVatRate(rawRate, vatApplicable === 'No' ? 0 : defaultSettingsRate)
        : vatApplicable === 'No'
          ? 0
          : defaultSettingsRate;

    const sourceTransactionId = Number(
      body.sourceTransactionId ?? body.source_transaction_id ?? 0
    );

    this.rules = this.rules.filter(
      (r) =>
        !(
          r.keyword.toLowerCase() === keyword.toLowerCase() &&
          r.transaction_type === transactionType
        )
    );

    const created: VatRule = {
      id: this.nextRuleId++,
      keyword,
      transaction_type: transactionType,
      vat_applicable: vatApplicable,
      vat_rate: vatRate
    };
    this.rules.push(created);

    for (const tx of this.transactions) {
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

    return created;
  }

  async updateRule(body: Record<string, unknown>): Promise<VatRule | null> {
    const id = Number(body.id);
    const existing = this.rules.find((r) => r.id === id);
    if (!existing) return null;

    existing.keyword =
      body.keyword !== undefined ? String(body.keyword).trim() || existing.keyword : existing.keyword;
    if (body.transactionType !== undefined || body.transaction_type !== undefined) {
      existing.transaction_type = normalizeTransactionType(
        body.transactionType ?? body.transaction_type
      );
    }
    const vatApplicableRaw = body.vatApplicable ?? body.vat_applicable;
    if (vatApplicableRaw !== undefined) {
      existing.vat_applicable =
        String(vatApplicableRaw).trim().toLowerCase() === 'no' ? 'No' : 'Yes';
    }
    const rawRate = body.vatRate ?? body.vat_rate;
    if (rawRate !== undefined && rawRate !== null && rawRate !== '') {
      existing.vat_rate = normalizeVatRate(rawRate, existing.vat_rate);
    }

    return { ...existing };
  }

  async deleteRule(id: number): Promise<void> {
    this.rules = this.rules.filter((r) => r.id !== id);
  }

  async getTransactions(): Promise<TransactionRecord[]> {
    return [...this.transactions].sort(
      (a, b) => b.booking_date.localeCompare(a.booking_date) || b.id - a.id
    );
  }

  async createTransactions(
    items: Record<string, unknown>[]
  ): Promise<{ inserted: number; transactions: TransactionRecord[] }> {
    const activeRules = await this.getRules();
    const defaultTxVatRate = normalizeVatRate(this.settings.vat_rate, 25.5);
    let inserted = 0;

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

      this.transactions.push({
        id: this.nextTxId++,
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
      return { inserted: 0, transactions: [] };
    }
    return { inserted, transactions: await this.getTransactions() };
  }

  async reclassifyAllTransactions(): Promise<number> {
    const rules = await this.getRules();
    const defaultTxVatRate = normalizeVatRate(this.settings.vat_rate, 25.5);

    for (const tx of this.transactions) {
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

    return this.transactions.length;
  }

  async updateTransaction(body: Record<string, unknown>): Promise<TransactionRecord | null> {
    const id = Number(body.id);
    const existing = this.transactions.find((t) => t.id === id);
    if (!existing) return null;

    if (body.user_decision !== undefined || body.userDecision !== undefined) {
      existing.user_decision = normalizeVatDecision(body.user_decision ?? body.userDecision);
    }
    if (body.vat_rate !== undefined || body.vatRate !== undefined) {
      existing.vat_rate = normalizeVatRate(
        body.vat_rate ?? body.vatRate,
        existing.vat_rate ?? 25.5
      );
    }
    return { ...existing };
  }

  async deleteAllTransactions(): Promise<void> {
    this.transactions = [];
  }

  async getVatReturns(): Promise<VatReturnRecord[]> {
    return [...this.vatReturns].sort(
      (a, b) => b.vat_period.localeCompare(a.vat_period) || b.id - a.id
    );
  }

  async createVatReturn(body: Record<string, unknown>): Promise<VatReturnRecord> {
    const vatPeriod = String(body.vat_period ?? body.vatPeriod ?? '').trim();
    const vatRate = Number(body.vat_rate ?? body.vatRate ?? 25.5);
    const inputVat = Number(body.input_vat ?? body.inputVat ?? 0);
    const outputVat = Number(body.output_vat ?? body.outputVat ?? 0);
    const vatPayable = Number(body.vat_payable ?? body.vatPayable ?? outputVat - inputVat);
    const confirmedAt = String(body.confirmed_at ?? body.confirmedAt ?? new Date().toISOString());

    const created: VatReturnRecord = {
      id: this.nextReturnId++,
      vat_period: vatPeriod,
      vat_rate: vatRate,
      input_vat: inputVat,
      output_vat: outputVat,
      vat_payable: vatPayable,
      confirmed_at: confirmedAt
    };
    this.vatReturns.push(created);
    return created;
  }

  async deleteVatReturns(): Promise<void> {
    this.vatReturns = [];
  }

  async getHistoricalTransactions(): Promise<HistoricalTransactionRecord[]> {
    return [...this.historical].sort(
      (a, b) =>
        b.archived_at.localeCompare(a.archived_at) ||
        b.booking_date.localeCompare(a.booking_date) ||
        b.id - a.id
    );
  }

  async deleteHistoricalTransactions(): Promise<void> {
    this.historical = [];
  }

  async archiveTransactions(
    vatPeriod: string
  ): Promise<{ archived: number; archivedAt: string }> {
    const archivedAt = new Date().toISOString();
    const count = this.transactions.length;
    if (count === 0) return { archived: 0, archivedAt };

    for (const tx of this.transactions) {
      this.historical.push({
        id: this.nextHistId++,
        booking_date: tx.booking_date,
        details: tx.details,
        transaction_type: tx.transaction_type,
        amount: tx.amount,
        vat_rate: tx.vat_rate,
        user_decision: tx.user_decision,
        vat_period: vatPeriod,
        archived_at: archivedAt
      });
    }
    this.transactions = [];
    return { archived: count, archivedAt };
  }

  async getSettings(): Promise<CompanySettings> {
    return { ...this.settings };
  }

  async saveSettings(body: Partial<CompanySettings>): Promise<CompanySettings> {
    this.settings = {
      id: 1,
      company_name: String(body.company_name ?? 'Nordic Tech Solutions Oy').trim(),
      business_id: String(body.business_id ?? '').trim(),
      vat_number: String(body.vat_number ?? '').trim(),
      address: String(body.address ?? '').trim(),
      email: String(body.email ?? '').trim(),
      phone: String(body.phone ?? '').trim(),
      vat_rate: Number(body.vat_rate ?? 25.5)
    };
    return { ...this.settings };
  }

  async runMaintenance(action: 'reset_rules' | 'reset_everything' | 'seed_demo'): Promise<void> {
    if (action === 'reset_rules') {
      this.seedRulesSync();
      return;
    }
    this.transactions = [];
    this.historical = [];
    this.vatReturns = [];
    this.seedRulesSync();
    if (action === 'seed_demo') {
      this.seedDemoSync();
    }
  }
}

let sharedMemoryStore: MemoryVatStore | null = null;

export function getVatStore(db?: D1Database): VatStore {
  if (db) {
    return new D1VatStore(db);
  }
  if (!sharedMemoryStore) {
    sharedMemoryStore = new MemoryVatStore();
  }
  return sharedMemoryStore;
}
