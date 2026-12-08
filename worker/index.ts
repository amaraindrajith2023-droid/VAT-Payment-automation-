import { GoogleGenAI } from '@google/genai';
import { computeVatSummary, extractCounterparty } from '../src/utils/vatEngine.ts';
import type { CompanySettings } from '../src/types/vat.ts';
import { getVatStore } from './store.ts';
import type { WorkerEnv } from './types.ts';

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      ...extraHeaders
    }
  });
}

function methodNotAllowed(allowed: string[]): Response {
  return jsonResponse(
    { error: `Method not allowed. Expected: ${allowed.join(', ')}` },
    405,
    { Allow: allowed.join(', ') }
  );
}

async function readJsonBody(request: Request): Promise<unknown> {
  const raw = await request.text();
  if (!raw.trim()) return {};
  return JSON.parse(raw) as unknown;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const store = getVatStore(env.DB);
    const method = request.method.toUpperCase();

    try {
      // ============================================================
      // HEALTH CHECK
      // ============================================================
      if (pathname === '/api/health') {
        if (method !== 'GET') return methodNotAllowed(['GET']);
        return jsonResponse({
          status: 'ok',
          runtime: 'cloudflare-worker',
          storage: store.backend
        });
      }

      // ============================================================
      // RULES API
      // ============================================================
      if (pathname === '/api/rules') {
        if (method === 'GET') {
          const rules = await store.getRules();
          return jsonResponse(rules);
        }

        if (method === 'POST') {
          let body: Record<string, unknown>;
          try {
            body = (await readJsonBody(request)) as Record<string, unknown>;
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }

          const keyword = String(body?.keyword ?? '').trim();
          if (!keyword) {
            return jsonResponse({ error: 'Keyword is required.' }, 400);
          }

          const created = await store.createRule(body);
          return jsonResponse(created, 201);
        }

        if (method === 'PATCH') {
          let body: Record<string, unknown>;
          try {
            body = (await readJsonBody(request)) as Record<string, unknown>;
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }

          const id = Number(body?.id);
          if (!Number.isInteger(id) || id <= 0) {
            return jsonResponse({ error: 'Valid rule id is required.' }, 400);
          }

          const updated = await store.updateRule(body);
          if (!updated) {
            return jsonResponse({ error: 'Rule not found.' }, 404);
          }
          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const id = Number(url.searchParams.get('id'));
          if (!Number.isInteger(id) || id <= 0) {
            return jsonResponse(
              { error: 'Valid rule id query parameter (?id=) is required.' },
              400
            );
          }
          await store.deleteRule(id);
          return jsonResponse({ success: true, deletedId: id });
        }

        return methodNotAllowed(['GET', 'POST', 'PATCH', 'DELETE']);
      }

      // ============================================================
      // TRANSACTIONS API
      // ============================================================
      if (pathname === '/api/transactions') {
        if (method === 'GET') {
          const rows = await store.getTransactions();
          return jsonResponse(rows);
        }

        if (method === 'POST') {
          let body: unknown;
          try {
            body = await readJsonBody(request);
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }

          const obj = (body ?? {}) as Record<string, unknown>;
          const items = Array.isArray(body)
            ? (body as Record<string, unknown>[])
            : Array.isArray(obj.transactions)
              ? (obj.transactions as Record<string, unknown>[])
              : [obj];

          if (items.length === 0) {
            return jsonResponse({ error: 'No transactions provided.' }, 400);
          }
          if (items.length > 5000) {
            return jsonResponse(
              { error: 'Batch exceeds maximum limit of 5000 transactions per upload.' },
              400
            );
          }

          const result = await store.createTransactions(items);
          if (result.inserted === 0) {
            return jsonResponse({ error: 'No valid transaction records found in payload.' }, 400);
          }
          return jsonResponse(result, 201);
        }

        if (method === 'PATCH') {
          let body: Record<string, unknown>;
          try {
            body = (await readJsonBody(request)) as Record<string, unknown>;
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }

          if (body?.reclassifyAll) {
            const reclassified = await store.reclassifyAllTransactions();
            return jsonResponse({ success: true, reclassified });
          }

          const id = Number(body?.id);
          if (!Number.isInteger(id) || id <= 0) {
            return jsonResponse({ error: 'Valid transaction id is required.' }, 400);
          }

          const updated = await store.updateTransaction(body);
          if (!updated) {
            return jsonResponse({ error: 'Transaction not found.' }, 404);
          }
          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          await store.deleteAllTransactions();
          return jsonResponse({ success: true });
        }

        return methodNotAllowed(['GET', 'POST', 'PATCH', 'DELETE']);
      }

      // ============================================================
      // VAT RETURNS API
      // ============================================================
      if (pathname === '/api/vatreturns') {
        if (method === 'GET') {
          const rows = await store.getVatReturns();
          return jsonResponse(rows);
        }

        if (method === 'POST') {
          let body: Record<string, unknown>;
          try {
            body = (await readJsonBody(request)) as Record<string, unknown>;
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }

          const vatPeriod = String(body?.vat_period ?? body?.vatPeriod ?? '').trim();
          if (!vatPeriod) {
            return jsonResponse({ error: 'VAT period is required.' }, 400);
          }

          const created = await store.createVatReturn(body);
          return jsonResponse(created, 201);
        }

        if (method === 'DELETE') {
          await store.deleteVatReturns();
          return jsonResponse({ success: true });
        }

        return methodNotAllowed(['GET', 'POST', 'DELETE']);
      }

      // ============================================================
      // HISTORICAL TRANSACTIONS & ARCHIVE API
      // ============================================================
      if (pathname === '/api/historical_transactions') {
        if (method === 'GET') {
          const rows = await store.getHistoricalTransactions();
          return jsonResponse(rows);
        }

        if (method === 'DELETE') {
          await store.deleteHistoricalTransactions();
          return jsonResponse({ success: true });
        }

        return methodNotAllowed(['GET', 'DELETE']);
      }

      if (pathname === '/api/archive-transactions') {
        if (method !== 'POST') return methodNotAllowed(['POST']);

        let body: Record<string, unknown>;
        try {
          body = (await readJsonBody(request)) as Record<string, unknown>;
        } catch {
          return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
        }

        const vatPeriod =
          String(body?.vat_period ?? body?.vatPeriod ?? '').trim() ||
          new Date().toISOString().slice(0, 7);

        const result = await store.archiveTransactions(vatPeriod);
        return jsonResponse({
          success: true,
          archived: result.archived,
          vat_period: vatPeriod,
          archived_at: result.archivedAt
        });
      }

      // ============================================================
      // SETTINGS & MAINTENANCE API
      // ============================================================
      if (pathname === '/api/settings') {
        if (method === 'GET') {
          const settings = await store.getSettings();
          return jsonResponse(settings);
        }

        if (method === 'PUT') {
          let body: Partial<CompanySettings>;
          try {
            body = (await readJsonBody(request)) as Partial<CompanySettings>;
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
          }
          const updated = await store.saveSettings(body ?? {});
          return jsonResponse(updated);
        }

        return methodNotAllowed(['GET', 'PUT']);
      }

      if (pathname === '/api/maintenance') {
        if (method !== 'POST') return methodNotAllowed(['POST']);

        let body: { action?: string };
        try {
          body = (await readJsonBody(request)) as { action?: string };
        } catch {
          return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
        }

        const action = String(body?.action ?? '');
        if (
          action !== 'reset_rules' &&
          action !== 'reset_everything' &&
          action !== 'seed_demo'
        ) {
          return jsonResponse({ error: 'Unknown maintenance action.' }, 400);
        }

        await store.runMaintenance(action);
        return jsonResponse({ success: true, action });
      }

      // ============================================================
      // VAT INTELLIGENCE ASSISTANT API (SERVER-SIDE GEMINI)
      // ============================================================
      if (pathname === '/api/assistant') {
        if (method !== 'POST') return methodNotAllowed(['POST']);

        let body: { question?: string };
        try {
          body = (await readJsonBody(request)) as { question?: string };
        } catch {
          return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
        }

        const question = String(body?.question ?? '').trim();
        if (!question) {
          return jsonResponse({ error: 'Please provide a question for the assistant.' }, 400);
        }

        const primaryKey = env.GEMINI_API_KEY?.trim();
        const fallbackKey = env.VATFLOW_GEMINI_API_KEY?.trim();
        const apiKey =
          primaryKey && primaryKey !== 'MY_GEMINI_API_KEY' ? primaryKey : fallbackKey;
        if (!apiKey) {
          return jsonResponse(
            {
              error:
                'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY or VATFLOW_GEMINI_API_KEY in Cloudflare Worker Variables & Secrets.'
            },
            400
          );
        }

        const [settings, rules, transactions, vatReturns, historical] = await Promise.all([
          store.getSettings(),
          store.getRules(),
          store.getTransactions(),
          store.getVatReturns(),
          store.getHistoricalTransactions()
        ]);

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
          return jsonResponse({ error: 'Assistant returned an empty response.' }, 502);
        }

        return jsonResponse({ answer: answerText, model: 'gemini-4-hydrogen' });
      }

      return jsonResponse({ error: `API endpoint not found: ${pathname}` }, 404);
    } catch (err) {
      const message = (err as Error).message || 'Internal Worker error.';
      return jsonResponse({ error: message }, 500);
    }
  }
};
