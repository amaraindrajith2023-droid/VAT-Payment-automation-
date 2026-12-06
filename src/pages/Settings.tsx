import React, { useEffect, useState } from 'react';
import {
  Building2,
  Percent,
  BookOpenCheck,
  BarChart,
  Database,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal.tsx';
import { api } from '../services/api.ts';
import type {
  CompanySettings,
  HistoricalTransactionRecord,
  TransactionRecord,
  TransactionType,
  VatApplicableFlag,
  VatReturnRecord,
  VatRule
} from '../types/vat.ts';

const FINNISH_VAT_PRESETS = [
  { label: '25.5% Standard', value: 25.5 },
  { label: '14.0% Food / Restaurant', value: 14.0 },
  { label: '10.0% Books / Transport', value: 10.0 },
  { label: '0.0% Exempt / Export', value: 0.0 }
];

interface SettingsProps {
  settings: CompanySettings;
  rules: VatRule[];
  transactions: TransactionRecord[];
  historicalTransactions: HistoricalTransactionRecord[];
  vatReturns: VatReturnRecord[];
  onReloadAll: () => Promise<void>;
}

export default function Settings({
  settings,
  rules,
  transactions,
  historicalTransactions,
  vatReturns,
  onReloadAll
}: SettingsProps) {
  const [form, setForm] = useState<CompanySettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [newRule, setNewRule] = useState<{
    keyword: string;
    transactionType: TransactionType;
    vatApplicable: VatApplicableFlag;
    vatRate: string;
  }>({
    keyword: '',
    transactionType: 'Debit',
    vatApplicable: 'Yes',
    vatRate: '25.5'
  });
  const [addingRule, setAddingRule] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'clear_transactions' | 'clear_archive' | 'reset_rules' | 'reset_everything';
    title: string;
    description: string;
    tone?: 'danger' | 'warning' | 'primary';
  } | null>(null);
  const [runningMaintenance, setRunningMaintenance] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  async function handleSaveCompanyAndVat(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setBanner(null);
    try {
      await api.saveSettings(form);
      await onReloadAll();
      setBanner({ type: 'success', message: 'Company profile and VAT configuration saved.' });
    } catch (err) {
      setBanner({ type: 'error', message: (err as Error).message });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newRule.keyword.trim()) return;
    setAddingRule(true);
    setBanner(null);
    try {
      const parsedRate = Number(newRule.vatRate);
      await api.createRule({
        keyword: newRule.keyword.trim(),
        transactionType: newRule.transactionType,
        vatApplicable: newRule.vatApplicable,
        vatRate: Number.isFinite(parsedRate) ? parsedRate : 25.5
      });
      await api.reclassifyTransactions();
      await onReloadAll();
      setNewRule({
        keyword: '',
        transactionType: 'Debit',
        vatApplicable: 'Yes',
        vatRate: '25.5'
      });
      setBanner({
        type: 'success',
        message: 'Classification rule added and pending transactions updated.'
      });
    } catch (err) {
      setBanner({ type: 'error', message: (err as Error).message });
    } finally {
      setAddingRule(false);
    }
  }

  async function handleRuleRateChange(rule: VatRule, nextRate: number) {
    try {
      await api.updateRule({ id: rule.id, vatRate: nextRate });
      await api.reclassifyTransactions();
      await onReloadAll();
      setBanner({
        type: 'success',
        message: `Updated VAT rate for rule "${rule.keyword}" to ${nextRate.toFixed(1)}%.`
      });
    } catch (err) {
      setBanner({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleDeleteRule(id: number) {
    try {
      await api.deleteRule(id);
      await onReloadAll();
    } catch (err) {
      setBanner({ type: 'error', message: (err as Error).message });
    }
  }

  async function executeMaintenance() {
    if (!confirmAction) return;
    setRunningMaintenance(true);
    setBanner(null);
    try {
      if (confirmAction.type === 'clear_transactions') {
        await api.deleteAllTransactions();
      } else if (confirmAction.type === 'clear_archive') {
        await api.deleteHistoricalTransactions();
      } else if (confirmAction.type === 'reset_rules') {
        await api.runMaintenance('reset_rules');
      } else if (confirmAction.type === 'reset_everything') {
        await api.runMaintenance('reset_everything');
      }
      await onReloadAll();
      setBanner({ type: 'success', message: `${confirmAction.title} completed.` });
      setConfirmAction(null);
    } catch (err) {
      setBanner({ type: 'error', message: (err as Error).message });
    } finally {
      setRunningMaintenance(false);
    }
  }

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`rounded-xl p-4 border flex items-center gap-2.5 text-sm font-medium ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-[#2e7d32]'
          }`}
        >
          {banner.type === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <span>{banner.message}</span>
        </div>
      )}

      {/* Company Information & VAT Configuration */}
      <form onSubmit={handleSaveCompanyAndVat} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#1976d2]/10 text-[#1976d2]">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Company Information</h2>
              <p className="text-xs text-slate-500">
                Finnish legal entity and Vero identification details
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Company Name
              </label>
              <input
                type="text"
                value={form.company_name || ''}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Business ID (Y-tunnus)
              </label>
              <input
                type="text"
                value={form.business_id || ''}
                onChange={(e) => setForm({ ...form, business_id: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                VAT Number (ALV-numero)
              </label>
              <input
                type="text"
                value={form.vat_number || ''}
                onChange={(e) => setForm({ ...form, vat_number: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[#2e7d32]/10 text-[#2e7d32]">
                <Percent className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">VAT Configuration</h2>
                <p className="text-xs text-slate-500">Default Finnish VAT rate</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default VAT Rate (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={form.vat_rate ?? 25.5}
                onChange={(e) => setForm({ ...form, vat_rate: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-base font-bold text-slate-900 tabular-nums font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {FINNISH_VAT_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setForm({ ...form, vat_rate: preset.value })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors text-left ${
                    Number(form.vat_rate) === preset.value
                      ? 'bg-[#1976d2]/10 border-[#1976d2] text-[#1976d2]'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </section>
      </form>

      {/* Classification Rules Master Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#1976d2]/10 text-[#1976d2]">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Classification Rules Master Table
              </h2>
              <p className="text-xs text-slate-500">
                Automated keyword rules evaluated during import · {rules.length} active rules
              </p>
            </div>
          </div>

          <form onSubmit={handleAddRule} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              required
              placeholder="Keyword (e.g. fuel)"
              value={newRule.keyword}
              onChange={(e) => setNewRule({ ...newRule, keyword: e.target.value })}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm w-44"
            />
            <select
              aria-label="New rule transaction type"
              value={newRule.transactionType}
              onChange={(e) =>
                setNewRule({ ...newRule, transactionType: e.target.value as TransactionType })
              }
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="Debit">Debit</option>
              <option value="Credit">Credit</option>
            </select>
            <select
              aria-label="New rule VAT applicability"
              value={newRule.vatApplicable}
              onChange={(e) => {
                const nextVat = e.target.value as VatApplicableFlag;
                setNewRule({
                  ...newRule,
                  vatApplicable: nextVat,
                  vatRate: nextVat === 'No' ? '0.0' : newRule.vatRate === '0.0' ? '25.5' : newRule.vatRate
                });
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="Yes">VAT = Yes</option>
              <option value="No">VAT = No</option>
            </select>
            <div className="relative">
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                aria-label="New rule VAT rate percentage"
                value={newRule.vatRate}
                onChange={(e) => setNewRule({ ...newRule, vatRate: e.target.value })}
                className="w-24 pl-3 pr-7 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums bg-white"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                %
              </span>
            </div>
            <button
              type="submit"
              disabled={addingRule}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-sm font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Rule</span>
            </button>
          </form>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
              <tr>
                <th className="py-3 px-5">Rule ID</th>
                <th className="py-3 px-5">Keyword</th>
                <th className="py-3 px-5">Transaction Type</th>
                <th className="py-3 px-5">VAT Applicable</th>
                <th className="py-3 px-5">VAT Rate</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rules.map((rule) => {
                const rateVal = Number(rule.vat_rate ?? (rule.vat_applicable === 'No' ? 0 : 25.5));
                const presetRates = [25.5, 14.0, 10.0, 0.0];
                const rateOptions = presetRates.includes(rateVal)
                  ? presetRates
                  : [rateVal, ...presetRates];
                return (
                  <tr key={rule.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 text-xs text-slate-400 tabular-nums font-mono">
                      #{rule.id}
                    </td>
                    <td className="py-3 px-5 font-semibold text-slate-900">{rule.keyword}</td>
                    <td className="py-3 px-5 text-xs font-semibold">
                      <span
                        className={
                          rule.transaction_type === 'Credit' ? 'text-[#1976d2]' : 'text-slate-700'
                        }
                      >
                        {rule.transaction_type}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-xs font-semibold">
                      <span
                        className={
                          rule.vat_applicable === 'Yes' ? 'text-[#2e7d32]' : 'text-slate-600'
                        }
                      >
                        {rule.vat_applicable}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      <select
                        aria-label={`VAT rate for rule ${rule.keyword}`}
                        value={rateVal}
                        onChange={(e) => handleRuleRateChange(rule, Number(e.target.value))}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 font-mono tabular-nums"
                      >
                        {rateOptions.map((r) => (
                          <option key={r} value={r}>
                            {r.toFixed(1)}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* System Statistics & Database Maintenance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
              <BarChart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">System Statistics</h2>
              <p className="text-xs text-slate-500">Live database counts &amp; version</p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-sm">
            <StatRow label="Transactions Processed (Active Queue)" value={transactions.length} />
            <StatRow label="Archived Records" value={historicalTransactions.length} />
            <StatRow label="Filed VAT Returns" value={vatReturns.length} />
            <StatRow label="Classification Rules" value={rules.length} />
            <StatRow label="Version" value="VATFlow AI v1.0" />
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2 rounded-lg bg-[#ed6c02]/10 text-[#ed6c02]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Database Maintenance</h2>
              <p className="text-xs text-slate-500">Administrative database cleanup operations</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  type: 'clear_transactions',
                  title: 'Clear Imported Transactions',
                  description:
                    'This will permanently delete all unarchived transactions in the active processing queue.',
                  tone: 'warning'
                })
              }
              className="p-3.5 rounded-lg border border-slate-200 hover:border-[#ed6c02] hover:bg-orange-50/40 text-left transition-colors"
            >
              <div className="text-sm font-bold text-slate-900">Clear Imported Transactions</div>
              <div className="text-xs text-slate-500 mt-0.5">Empties TRANSACTIONS table</div>
            </button>

            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  type: 'clear_archive',
                  title: 'Clear Archive',
                  description:
                    'This will permanently remove all archived records from HISTORICAL_TRANSACTIONS.',
                  tone: 'warning'
                })
              }
              className="p-3.5 rounded-lg border border-slate-200 hover:border-[#ed6c02] hover:bg-orange-50/40 text-left transition-colors"
            >
              <div className="text-sm font-bold text-slate-900">Clear Archive</div>
              <div className="text-xs text-slate-500 mt-0.5">Empties HISTORICAL_TRANSACTIONS</div>
            </button>

            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  type: 'reset_rules',
                  title: 'Reset Rules',
                  description:
                    'Restores the RULES table back to the default Finnish VAT starter rule set.',
                  tone: 'primary'
                })
              }
              className="p-3.5 rounded-lg border border-slate-200 hover:border-[#1976d2] hover:bg-blue-50/40 text-left transition-colors"
            >
              <div className="text-sm font-bold text-slate-900">Reset Rules</div>
              <div className="text-xs text-slate-500 mt-0.5">Restores default VAT rules</div>
            </button>

            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  type: 'reset_everything',
                  title: 'Reset Everything',
                  description:
                    'Clears all transactions, archived records, and VAT returns, and restores default rules.',
                  tone: 'danger'
                })
              }
              className="p-3.5 rounded-lg border border-red-200 bg-red-50/40 hover:bg-red-50 text-left transition-colors"
            >
              <div className="text-sm font-bold text-red-700">Reset Everything</div>
              <div className="text-xs text-red-500 mt-0.5">Full workspace database reset</div>
            </button>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        description={confirmAction?.description}
        tone={confirmAction?.tone}
        confirmLabel="Execute"
        loading={runningMaintenance}
        onConfirm={executeMaintenance}
        onClose={() => setConfirmAction(null)}
      />
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <span className="text-slate-600">{label}</span>
      <span className="font-bold text-slate-900 tabular-nums font-mono">{value}</span>
    </div>
  );
}
