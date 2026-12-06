# Cloudflare Workers & D1 Deployment Guide

VATFlow AI supports full-stack deployment on **Cloudflare Workers** with **Static Assets** and **Cloudflare D1** (serverless SQLite) directly from GitHub.

## Architecture on Cloudflare

- **`wrangler.jsonc`**: Configures Cloudflare Workers (`name: "vat-payment-automation"`, `main: "worker/index.ts"`) to serve the React SPA from `./dist` via `ASSETS` while routing all `/api/*` requests first to the Worker (`"run_worker_first": ["/api/*"]`).
- **`worker/index.ts`**: Edge API router handling `/api/rules`, `/api/transactions`, `/api/vatreturns`, `/api/historical_transactions`, `/api/archive-transactions`, `/api/settings`, `/api/maintenance`, `/api/assistant`, and `/api/health`.
- **`worker/store.ts`**: Uses **Cloudflare D1** (`env.DB`) with parameterized SQL queries and batched transactions (`db.batch`) when bound, and automatically creates tables + default Finnish VAT rules on first request.
- **`cloudflare/d1-schema.sql`**: Reference SQL schema for Cloudflare D1.

---

## Deployment Steps (GitHub → Cloudflare Workers)

### 1. Cloudflare Worker Build Settings
When connecting this GitHub repository in **Cloudflare Dashboard → Compute (Workers & Pages) → Create → Import a repository**:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- Cloudflare reads `wrangler.jsonc` automatically and deploys both the Worker (`worker/index.ts`) and static frontend (`./dist`).

### 2. Bind Cloudflare D1 Database (`DB`) for Persistent Storage
1. In the Cloudflare Dashboard, go to **Storage & Databases → D1 SQL Database → Create Database** (e.g. `vatflow-db`).
2. Open your Worker (**`vat-payment-automation`**) → **Settings → Bindings → Add Binding**:
   - **Type**: `D1 database`
   - **Variable name**: `DB`
   - **D1 database**: select `vatflow-db`
3. *(Optional)* To also bind it in `wrangler.jsonc`, copy your Database ID and uncomment the `d1_databases` section in `wrangler.jsonc`.
4. The tables (`RULES`, `TRANSACTIONS`, `VATRETURNS`, `HISTORICAL_TRANSACTIONS`, `COMPANY_SETTINGS`) and default Finnish VAT rules are initialized automatically on first API call, or you can apply the schema manually:
   ```bash
   npx wrangler d1 execute vatflow-db --remote --file=cloudflare/d1-schema.sql
   ```

### 3. Add Gemini API Key Secret (for VAT Intelligence Assistant)
In **Workers & Pages → `vat-payment-automation` → Settings → Variables and Secrets → Add**:
- **Type**: `Secret`
- **Variable name**: `GEMINI_API_KEY`
- **Value**: your Google Gemini API key

*(Or via CLI: `npx wrangler secret put GEMINI_API_KEY`)*

### 4. Verify Deployment
Open `/api/health` on your Worker URL (for example `https://vat-payment-automation.<your-subdomain>.workers.dev/api/health`):
- Returns `{"status":"ok","runtime":"cloudflare-worker","storage":"cloudflare-d1"}` once `DB` is bound.
