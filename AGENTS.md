# AGENTS.md — AI Coding Guidelines for VATFlow AI

This file preserves architectural decisions, domain rules, and engineering conventions across coding sessions.

## 1. Architecture & Runtime
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 (`src/`).
- **Backend**: Express + TypeScript (`server.ts`) running on port `3000`, serving Vite middleware in development and `dist/` in production.
- **Database**: Node built-in SQLite (`node:sqlite`, `DatabaseSync`) stored in `vatflow.db`.
- **AI Integration**: Server-side `@google/genai` SDK (`gemini-4-hydrogen`) inside `POST /api/assistant`. Never import `@google/genai` or expose `GEMINI_API_KEY` in client-side `src/` code.

## 2. Database Tables (Do Not Rename Columns)
- `RULES (id, keyword, transaction_type, vat_applicable)`
- `TRANSACTIONS (id, booking_date, details, transaction_type, amount, system_suggestion, user_decision)`
- `VATRETURNS (id, vat_period, vat_rate, input_vat, output_vat, vat_payable, confirmed_at)`
- `HISTORICAL_TRANSACTIONS (id, booking_date, details, transaction_type, amount, user_decision, vat_period, archived_at)`
- `COMPANY_SETTINGS (id, company_name, business_id, vat_number, address, email, phone, vat_rate)`

## 3. Domain Rules & Formulas
- **Classification Engine** (`src/utils/vatEngine.ts`):
  - A transaction matches a rule when `details.toLowerCase().includes(rule.keyword.toLowerCase())` AND `transaction_type === rule.transaction_type`.
  - Match returns `'Yes'` or `'No'`; no match returns `'Review Required'`.
- **VAT Formula** (default Finnish rate `25.5%`):
  - `vatAmount = (amount * vatRate) / (100 + vatRate)`
  - Input VAT sums `Debit` transactions with `user_decision === 'Yes'`.
  - Output VAT sums `Credit` transactions with `user_decision === 'Yes'`.
  - `VAT Payable = Output VAT - Input VAT`.
- **Return Submission Flow**:
  - Saving a VAT return (`POST /api/vatreturns`) must be followed by archiving active transactions (`POST /api/archive-transactions`) and refreshing frontend state.

## 4. UI & Code Conventions
- Keep all financial numbers formatted with `tabular-nums` and `EUR` currency formatting (`src/utils/formatters.ts`).
- Keep `PRD.md`, `TASKS.md`, and `README.md` updated when adding pages, database tables, or API endpoints.
- Before finishing any code change, run:
  - `npm run lint` (`tsc --noEmit`)
  - `npm run build` (`vite build`)
