# Product Requirements Document (PRD) — VATFlow AI v1.0

## 1. Product Overview

**VATFlow AI** is a full-stack Finnish VAT compliance, automated bookkeeping classification, and VAT return management web application. It streamlines Excel transaction imports, classifies VAT eligibility via a keyword rule engine, calculates recoverable input VAT and collected output VAT, tracks filed returns and archived ledgers, visualizes financial analytics, and provides an AI-powered **VAT Intelligence Assistant**.

---

## 2. Target Users & Objectives

- **Finnish SME Finance Teams & Founders**: Prepare periodic Finnish VAT returns accurately with automated tax calculations and Vero MyTax handoff.
- **Bookkeepers & Accountants**: Standardize recurring vendor/customer classification rules, override edge cases, and maintain an immutable period archive.
- **Executive Management**: Track net VAT liability, auto-match efficiency, and cashflow exposure through a read-only management dashboard and BI charts.

---

## 3. Functional Requirements

### 3.1 Intelligent VAT Classification Engine (`src/utils/vatEngine.ts`)
Each imported or manually entered transaction evaluates VAT applicability against the `RULES` table:
- **Match Rule**: `details.toLowerCase().includes(rule.keyword.toLowerCase())` **AND** `transaction_type === rule.transaction_type` (`Debit` or `Credit`).
- **System Suggestion & Initial Decision**:
  - `Yes` — VAT applies
  - `No` — Non-VAT / Exempt (salaries, Vero tax prepayments, bank fees, insurance)
  - `Review Required` — No rule matched; requires manual approval or override
- Creating a new rule automatically re-evaluates existing transactions marked `Review Required`.

### 3.2 VAT Calculation Logic (`src/utils/vatEngine.ts`)
- **VAT Rate**: Configurable per company and per filing preview (default: **25.5%**).
- **Recoverable Input VAT**: Sum of VAT on `Debit` transactions where `user_decision = 'Yes'`:
  $$\text{Input VAT} = \frac{\text{amount} \times \text{VAT Rate}}{100 + \text{VAT Rate}}$$
- **Collected Output VAT**: Sum of VAT on `Credit` transactions where `user_decision = 'Yes'`:
  $$\text{Output VAT} = \frac{\text{amount} \times \text{VAT Rate}}{100 + \text{VAT Rate}}$$
- **Net VAT Liability (VAT Payable)**:
  $$\text{VAT Payable} = \text{Output VAT} - \text{Input VAT}$$

### 3.3 Four-Step VAT Processing Workflow
1. **Transaction Import**: Drag-and-drop `.xls` / `.xlsx` upload via SheetJS (`src/utils/sampleExcel.ts`) supporting columns `Booking Date`, `Details`, `Debit/Credit`, and `Amount` (including Finnish `DD.MM.YYYY` dates and `EUR` formatting), plus sample `.xlsx` download, demo batch loading, and manual entry.
2. **Review & Classification**: Search by description/date, filter by Debit/Credit or decision, approve or override decisions (`Yes` / `No` / `Review Required`), and **Create Rule From Transaction**.
3. **Validation**: Verify zero `Review Required` items remain in the active queue and preview Recoverable VAT Input, Collected VAT Output, and Net VAT Liability.
4. **Submission & Archiving**: Save return to `VATRETURNS`, atomically move active rows from `TRANSACTIONS` to `HISTORICAL_TRANSACTIONS`, refresh dashboard metrics, and provide direct access to **Vero MyTax** (`https://www.vero.fi/en/e-file/mytax/`).

---

## 4. Application Navigation & Pages (`src/pages/`)

| # | Page | File | Core Capabilities |
|---|---|---|---|
| 1 | **Executive Dashboard** | `ExecutiveDashboard.tsx` | Read-only management view with 18 KPIs across Operational, VAT, Business, and System categories (including Vero 12th-of-second-month due date). |
| 2 | **VAT Processing Centre** | `VatProcessingCentre.tsx` | Excel import, review & classification table, rule creation modal, manual entry modal, validation, and VAT return submission. |
| 3 | **VAT Return History** | `VatReturnHistory.tsx` | Submitted VAT returns table with CSV export, plus Archived Records ledger filtered by description, VAT period, and type. |
| 4 | **Business Intelligence** | `BusinessIntelligence.tsx` | Summary KPI strip plus 3 Recharts visualizations: Monthly VAT Trend (Line), Debit vs Credit (Bar), and Supplier Distribution (Pie). |
| 5 | **VAT Intelligence Assistant** | `VatIntelligenceAssistant.tsx` | Copilot chat interface backed by `POST /api/assistant` (`gemini-4-hydrogen`) with quick-ask prompts grounded in live database data. |
| 6 | **Settings** | `Settings.tsx` | Company info (`Y-tunnus`, `ALV-numero`), VAT rate presets (`25.5%`, `14.0%`, `10.0%`, `0.0%`), Rules Master Table CRUD, system statistics, and database maintenance actions. |

---

## 5. Data Model & REST API (`server.ts`)

### SQLite Tables (`vatflow.db` via `node:sqlite`)
- `RULES` (`id`, `keyword`, `transaction_type`, `vat_applicable`)
- `TRANSACTIONS` (`id`, `booking_date`, `details`, `transaction_type`, `amount`, `system_suggestion`, `user_decision`)
- `VATRETURNS` (`id`, `vat_period`, `vat_rate`, `input_vat`, `output_vat`, `vat_payable`, `confirmed_at`)
- `HISTORICAL_TRANSACTIONS` (`id`, `booking_date`, `details`, `transaction_type`, `amount`, `user_decision`, `vat_period`, `archived_at`)
- `COMPANY_SETTINGS` (`id`, `company_name`, `business_id`, `vat_number`, `address`, `email`, `phone`, `vat_rate`)

### API Endpoints
- `GET /api/rules`, `POST /api/rules` (`{ keyword, transactionType, vatApplicable }`), `DELETE /api/rules?id=`
- `GET /api/transactions`, `POST /api/transactions`, `PATCH /api/transactions`, `DELETE /api/transactions`
- `GET /api/vatreturns`, `POST /api/vatreturns`, `DELETE /api/vatreturns`
- `GET /api/historical_transactions`, `DELETE /api/historical_transactions`
- `POST /api/archive-transactions` (`{ vat_period }`)
- `GET /api/settings`, `PUT /api/settings`
- `POST /api/maintenance` (`{ action: 'reset_rules' | 'reset_everything' | 'seed_demo' }`)
- `POST /api/assistant` (`{ question }`)

---

## 6. Technical & Security Requirements
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide React, SheetJS (`xlsx`).
- **Backend**: Express 4 on port `3000` with Vite middleware in development and static `dist/` serving in production.
- **Security**: `GEMINI_API_KEY` is accessed strictly server-side in `server.ts` and never exposed to client bundles.
- **Design**: Primary Blue `#1976d2`, Success Green `#2e7d32`, Warning Orange `#ed6c02`, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`).
