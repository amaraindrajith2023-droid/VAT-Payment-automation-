-- Cloudflare D1 Schema for VATFlow AI v1.0
-- Apply manually if desired via:
--   npx wrangler d1 execute vatflow-db --remote --file=cloudflare/d1-schema.sql
-- Note: The Worker also initializes tables & default seed data automatically on first request.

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
