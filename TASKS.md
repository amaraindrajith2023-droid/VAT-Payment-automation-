# Development Checklist — VATFlow AI v1.0

## 1. Architecture & Project Planning
- [x] Define product scope, Finnish VAT formulas (`25.5%` default), and 6-page layout (`PRD.md`)
- [x] Create system architecture and end-to-end 4-step VAT workflow diagram (`diagram.png`)
- [x] Define shared TypeScript interfaces (`src/types/vat.ts`)
- [x] Document AI development conventions and domain invariants (`AGENTS.md`)

## 2. Backend Server, SQLite Database & Gemini Integration (`server.ts`)
- [x] Configure Express server on port `3000` with Vite dev middleware and production `dist/` static fallback
- [x] Initialize `vatflow.db` using `node:sqlite` (`DatabaseSync`) with WAL mode and 5 relational tables (`RULES`, `TRANSACTIONS`, `VATRETURNS`, `HISTORICAL_TRANSACTIONS`, `COMPANY_SETTINGS`)
- [x] Seed default Finnish VAT classification rules and demo historical/active transactions on initial empty startup
- [x] Implement `/api/rules` (`GET`, `POST`, `DELETE`) with automatic reclassification of `Review Required` rows on rule creation
- [x] Implement `/api/transactions` (`GET`, `POST`, `PATCH`, `DELETE`) supporting single/batch inserts, decision overrides, and bulk reclassification
- [x] Implement `/api/vatreturns` (`GET`, `POST`, `DELETE`) and `/api/historical_transactions` (`GET`, `DELETE`)
- [x] Implement transactional `/api/archive-transactions` (`POST`) to move active rows to `HISTORICAL_TRANSACTIONS`
- [x] Implement `/api/settings` (`GET`, `PUT`) and `/api/maintenance` (`POST`)
- [x] Implement server-side `/api/assistant` (`POST`) using `@google/genai` (`gemini-4-hydrogen`) grounded in live SQLite telemetry

## 3. Shared Utilities & API Client (`src/utils/`, `src/services/`)
- [x] Implement VAT rule matching, Input/Output/Net Payable math, and keyword extraction (`src/utils/vatEngine.ts`)
- [x] Implement SheetJS `.xls`/`.xlsx` parser (including Finnish `DD.MM.YYYY` date normalization) and sample `.xlsx` download (`src/utils/sampleExcel.ts`)
- [x] Implement EUR currency, percentage, date, and Vero 12th-day filing due-date formatters (`src/utils/formatters.ts`)
- [x] Implement typed REST client for all `/api/*` endpoints (`src/services/api.ts`)

## 4. Frontend Components & Pages (`src/components/`, `src/pages/`)
- [x] Build responsive application shell with sidebar, mobile drawer, and sync header (`src/components/Layout.tsx`)
- [x] Build tabular-numeral KPI metric card (`src/components/KpiCard.tsx`) and maintenance confirmation modal (`src/components/ConfirmModal.tsx`)
- [x] Build **Executive Dashboard** (`src/pages/ExecutiveDashboard.tsx`) with 18 Operational, VAT, Business, and System KPIs
- [x] Build **VAT Processing Centre** (`src/pages/VatProcessingCentre.tsx`) with Excel drag-and-drop import, filtering, overrides, rule modal, manual entry modal, validation, and Vero MyTax submission
- [x] Build **VAT Return History** (`src/pages/VatReturnHistory.tsx`) with periodic return history, CSV export, and filtered archived records
- [x] Build **Business Intelligence** (`src/pages/BusinessIntelligence.tsx`) with summary cards and Line, Bar, and Pie charts (`recharts`)
- [x] Build **VAT Intelligence Assistant** (`src/pages/VatIntelligenceAssistant.tsx`) with prompt library and live Copilot chat
- [x] Build **Settings** (`src/pages/Settings.tsx`) with company profile, VAT rate presets, rules master table, system stats, and database maintenance controls

## 5. Verification & Documentation
- [x] Complete `README.md` with setup, environment configuration, and usage guide
- [x] Verify `npm run lint` (`tsc --noEmit`) passes with zero errors
- [x] Verify `npm run build` (`vite build`) succeeds cleanly
- [x] Verify live Express API routes and frontend HTTP `200` response on port `3000`
