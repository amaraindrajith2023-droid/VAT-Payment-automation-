import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Layout from './components/Layout.tsx';
import ExecutiveDashboard from './pages/ExecutiveDashboard.tsx';
import VatProcessingCentre from './pages/VatProcessingCentre.tsx';
import VatReturnHistory from './pages/VatReturnHistory.tsx';
import BusinessIntelligence from './pages/BusinessIntelligence.tsx';
import Settings from './pages/Settings.tsx';
import { api } from './services/api.ts';
import type {
  CompanySettings,
  HistoricalTransactionRecord,
  PageId,
  TransactionRecord,
  VatReturnRecord,
  VatRule
} from './types/vat.ts';

const DEFAULT_SETTINGS: CompanySettings = {
  company_name: 'Nordic Tech Solutions Oy',
  business_id: '3141592-6',
  vat_number: 'FI31415926',
  address: 'Mannerheimintie 12 B, 00100 Helsinki, Finland',
  email: 'finance@nordictech.fi',
  phone: '+358 9 4245 0100',
  vat_rate: 25.5
};

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reloadSeqRef = useRef(0);

  const [rules, setRules] = useState<VatRule[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [vatReturns, setVatReturns] = useState<VatReturnRecord[]>([]);
  const [historicalTransactions, setHistoricalTransactions] = useState<
    HistoricalTransactionRecord[]
  >([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);

  const loadAllData = useCallback(async (silent = false) => {
    const requestSeq = ++reloadSeqRef.current;
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [rulesRes, txRes, returnsRes, histRes, settingsRes] = await Promise.all([
        api.getRules(),
        api.getTransactions(),
        api.getVatReturns(),
        api.getHistoricalTransactions(),
        api.getSettings().catch(() => DEFAULT_SETTINGS)
      ]);

      if (requestSeq !== reloadSeqRef.current) return;

      setRules(Array.isArray(rulesRes) ? rulesRes : []);
      setTransactions(Array.isArray(txRes) ? txRes : []);
      setVatReturns(Array.isArray(returnsRes) ? returnsRes : []);
      setHistoricalTransactions(Array.isArray(histRes) ? histRes : []);
      setSettings(settingsRes || DEFAULT_SETTINGS);
    } catch (err) {
      if (requestSeq === reloadSeqRef.current) {
        setError((err as Error).message || 'Unable to connect to VATFlow API.');
      }
    } finally {
      if (!silent && requestSeq === reloadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleNavigate = useCallback(
    (page: PageId) => {
      setActivePage(page);
      void loadAllData(true);
    },
    [loadAllData]
  );

  const handleRuleCreated = useCallback((created: VatRule) => {
    setRules((prev) => [
      created,
      ...prev.filter(
        (r) =>
          r.id !== created.id &&
          !(
            r.keyword.toLowerCase() === created.keyword.toLowerCase() &&
            r.transaction_type === created.transaction_type
          )
      )
    ]);
  }, []);

  const pendingCount = useMemo(
    () => transactions.filter((t) => t.user_decision === 'Review Required').length,
    [transactions]
  );

  const vatRate = Number(settings?.vat_rate ?? 25.5);

  return (
    <Layout
      activePage={activePage}
      onNavigate={handleNavigate}
      companyName={settings?.company_name}
      vatRate={vatRate}
      pendingCount={pendingCount}
      loading={loading}
      onRefresh={() => loadAllData(false)}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800 flex items-center justify-between gap-4">
          <span>
            <strong>API Error:</strong> {error}
          </span>
          <button
            type="button"
            onClick={() => loadAllData(false)}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {activePage === 'dashboard' && (
        <ExecutiveDashboard
          transactions={transactions}
          historicalTransactions={historicalTransactions}
          vatReturns={vatReturns}
          rules={rules}
          vatRate={vatRate}
          onNavigate={handleNavigate}
        />
      )}

      {activePage === 'processing' && (
        <VatProcessingCentre
          transactions={transactions}
          vatRate={vatRate}
          onReloadAll={() => loadAllData(true)}
          onRuleCreated={handleRuleCreated}
          onOpenRulesSettings={() => handleNavigate('settings')}
        />
      )}

      {activePage === 'history' && (
        <VatReturnHistory
          vatReturns={vatReturns}
          historicalTransactions={historicalTransactions}
        />
      )}

      {activePage === 'bi' && (
        <BusinessIntelligence
          transactions={transactions}
          historicalTransactions={historicalTransactions}
          vatReturns={vatReturns}
          vatRate={vatRate}
        />
      )}

      {activePage === 'settings' && (
        <Settings
          settings={settings}
          rules={rules}
          transactions={transactions}
          historicalTransactions={historicalTransactions}
          vatReturns={vatReturns}
          onReloadAll={() => loadAllData(true)}
        />
      )}
    </Layout>
  );
}
