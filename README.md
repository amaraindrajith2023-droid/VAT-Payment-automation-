# VATFlow AI v1.0

**VATFlow AI** is a Finnish VAT compliance and VAT return management web application built with **React**, **TypeScript**, **Tailwind CSS**, **Recharts**, **SheetJS (`xlsx`)**, **Express**, **SQLite (`node:sqlite`)**, and **Gemini AI (`@google/genai`)**.

---

## Project Structure

```text
.
├── PRD.md                    # Product Requirements Document
├── diagram.png               # Visual system architecture & VAT workflow diagram
├── data-flow-diagram.png     # Visual VAT data flow & confirmation flowchart
├── mindmap.png               # Visual project mind map
├── MINDMAP.md                # Mermaid text mind map
├── workflow-decision-tree.png # Visual activity workflow & decision tree
├── WORKFLOW_DECISION_TREE.md # Mermaid workflow & decision rules table
├── VATFlow_AI_Presentation.pptx # 11-slide executive project presentation
├── TASKS.md                  # Development checklist
├── README.md                 # Setup and usage instructions
├── AGENTS.md                 # AI coding conventions & domain invariants
├── server.ts                 # Local/Node Express API server, SQLite & Gemini endpoint
├── wrangler.jsonc            # Cloudflare Workers + Static Assets configuration
├── CLOUDFLARE.md             # Cloudflare Workers & D1 deployment guide
├── cloudflare/
│   └── d1-schema.sql         # Cloudflare D1 SQLite schema
├── worker/
│   ├── index.ts              # Cloudflare Worker /api/* router & Gemini assistant
│   ├── store.ts              # Cloudflare D1 & fallback storage layer
│   └── types.ts              # Cloudflare Worker & D1 binding types
├── index.html                # HTML entry point & Google Fonts
├── metadata.json             # AI Studio applet metadata
├── package.json              # Dependencies and npm scripts
├── .env.example              # Environment variable template
└── src/
    ├── App.tsx               # Root application state & 6-page navigation
    ├── main.tsx              # React DOM mount
    ├── index.css             # Tailwind CSS v4 & typography variables
    ├── components/
    │   ├── ConfirmModal.tsx  # Confirmation dialog for database maintenance
    │   ├── KpiCard.tsx       # Metric cards with tabular numerals
    │   └── Layout.tsx        # Responsive sidebar, mobile drawer & top bar
    ├── pages/
    │   ├── ExecutiveDashboard.tsx
    │   ├── VatProcessingCentre.tsx
    │   ├── VatReturnHistory.tsx
    │   ├── BusinessIntelligence.tsx
    │   ├── VatIntelligenceAssistant.tsx
    │   └── Settings.tsx
    ├── services/
    │   └── api.ts            # Typed frontend REST API client
    ├── types/
    │   └── vat.ts            # Shared TypeScript interfaces
    └── utils/
        ├── formatters.ts     # EUR currency, dates & Vero filing due-date helper
        ├── sampleExcel.ts    # Excel (.xls/.xlsx) parser & sample generator
        └── vatEngine.ts      # Rule classification & VAT calculation formulas
```

---

## Prerequisites

- **Node.js v22+** (required for built-in `node:sqlite` support)
- **npm**
- **Gemini API Key** (required for the **VAT Intelligence Assistant** page)

---

## Running the Application

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure `GEMINI_API_KEY`
- **In Google AI Studio**: Open **Settings > Secrets** in the workspace toolbar, add `GEMINI_API_KEY`, paste your key, and save.
- **Locally**: Copy `.env.example` to `.env` and set `GEMINI_API_KEY="your_api_key_here"`.

### 3. Start in Development Mode
```bash
npm run dev
```
This launches `tsx server.ts` on `http://localhost:3000` with Vite middleware attached. On first run, `server.ts` automatically creates `vatflow.db` and seeds default Finnish VAT rules (`25.5%`) and sample records.

### 4. Type-Check & Build for Production
```bash
npm run lint
npm run build
```

### 5. Run Production Build
```bash
NODE_ENV=production npm start
```

---

## Using VATFlow AI

1. **Executive Dashboard**: View read-only Operational, VAT, Business, and System KPIs (including Recoverable VAT Input, Collected VAT Output, Net VAT Liability, Auto Match Rate, and next Vero filing due date).
2. **VAT Processing Centre**:
   - Drag and drop an `.xls`/`.xlsx` file with columns `Booking Date`, `Details`, `Debit/Credit`, and `Amount` (or download **Sample .XLSX**, click **Load Demo Batch**, or click **Add Entry**).
   - Search, filter, approve/override VAT decisions, or click **+ Rule** to save a new classification rule from any transaction.
   - Click **Validate Transactions**, verify zero `Review Required` rows remain, and click **Submit VAT Return** to save the return, archive transactions, and open **Vero MyTax**.
3. **VAT Return History**: Review submitted VAT returns, export history to CSV, and filter locked **Archived Records**.
4. **Business Intelligence**: Inspect **Monthly VAT Trend** (Line Chart), **Debit vs Credit** (Bar Chart), and **Supplier Distribution** (Pie Chart).
5. **VAT Intelligence Assistant**: Use quick prompts or ask custom questions about returns, suppliers, customers, auto-match rate, and recovery ratio.
6. **Settings**: Edit Finnish company information, select VAT rate presets (`25.5%`, `14.0%`, `10.0%`, `0.0%`), manage classification rules, and use **Database Maintenance** (e.g., **Reset Everything** to start with an empty workspace).

---

## Deploying to Cloudflare Workers & D1

See [`CLOUDFLARE.md`](./CLOUDFLARE.md) for full GitHub-to-Cloudflare deployment instructions, **D1 database binding (`DB`)**, and **`GEMINI_API_KEY` secret** configuration.

