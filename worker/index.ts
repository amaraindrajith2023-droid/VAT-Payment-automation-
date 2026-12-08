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

      return jsonResponse({ error: `API endpoint not found: ${pathname}` }, 404);
    } catch (err) {
      const message = (err as Error).message || 'Internal Worker error.';
      return jsonResponse({ error: message }, 500);
    }
  }
};
