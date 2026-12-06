import React, { useMemo, useState } from 'react';
import { FileCheck2, Archive, Search, Download } from 'lucide-react';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters.ts';
import { computeTransactionVat, normalizeVatRate } from '../utils/vatEngine.ts';
import type {
  HistoricalTransactionRecord,
  TransactionType,
  VatReturnRecord
} from '../types/vat.ts';

interface VatReturnHistoryProps {
  vatReturns: VatReturnRecord[];
  historicalTransactions: HistoricalTransactionRecord[];
}

export default function VatReturnHistory({
  vatReturns,
  historicalTransactions
}: VatReturnHistoryProps) {
  const [descFilter, setDescFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All');

  const uniquePeriods = useMemo(() => {
    const set = new Set(historicalTransactions.map((t) => t.vat_period).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [historicalTransactions]);

  const filteredArchive = useMemo(() => {
    return historicalTransactions.filter((tx) => {
      const matchDesc =
        !descFilter.trim() ||
        tx.details.toLowerCase().includes(descFilter.toLowerCase()) ||
        tx.booking_date.includes(descFilter);
      const matchPeriod = periodFilter === 'All' || tx.vat_period === periodFilter;
      const matchType = typeFilter === 'All' || tx.transaction_type === typeFilter;
      return matchDesc && matchPeriod && matchType;
    });
  }, [historicalTransactions, descFilter, periodFilter, typeFilter]);

  function exportReturnsCsv() {
    if (vatReturns.length === 0) return;
    const headers = [
      'VAT Period',
      'VAT Rate (%)',
      'Recoverable VAT Input',
      'Collected VAT Output',
      'Net VAT Liability',
      'Filed Date'
    ];
    const rows = vatReturns.map((r) => [
      r.vat_period,
      r.vat_rate,
      Number(r.input_vat).toFixed(2),
      Number(r.output_vat).toFixed(2),
      Number(r.vat_payable).toFixed(2),
      r.confirmed_at
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VATFlow_VAT_Return_History.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      {/* VAT Return History Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#1976d2]/10 text-[#1976d2]">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">VAT Return History</h2>
              <p className="text-xs text-slate-500">
                Submitted periodic VAT filings · {vatReturns.length} return(s) recorded
              </p>
            </div>
          </div>
          {vatReturns.length > 0 && (
            <button
              type="button"
              onClick={exportReturnsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-5">VAT Period</th>
                <th className="py-3.5 px-5">VAT Rate</th>
                <th className="py-3.5 px-5 text-right">Recoverable VAT Input</th>
                <th className="py-3.5 px-5 text-right">Collected VAT Output</th>
                <th className="py-3.5 px-5 text-right">Net VAT Liability</th>
                <th className="py-3.5 px-5">Filed Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {vatReturns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No VAT returns have been filed yet. Submit a return from the VAT Processing Centre.
                  </td>
                </tr>
              ) : (
                vatReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-slate-900 font-mono tabular-nums">
                      {ret.vat_period}
                    </td>
                    <td className="py-3.5 px-5 text-slate-600 font-mono tabular-nums">
                      {Number(ret.vat_rate).toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-5 text-right font-semibold text-[#2e7d32] tabular-nums font-mono">
                      {formatCurrency(ret.input_vat)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-semibold text-[#1976d2] tabular-nums font-mono">
                      {formatCurrency(ret.output_vat)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-bold tabular-nums font-mono">
                      <span
                        className={
                          Number(ret.vat_payable) >= 0 ? 'text-[#ed6c02]' : 'text-[#2e7d32]'
                        }
                      >
                        {formatCurrency(ret.vat_payable)}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-500 text-xs tabular-nums font-mono">
                      {formatDateTime(ret.confirmed_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Archived Records */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Archived Records</h2>
              <p className="text-xs text-slate-500">
                Historical transactions locked after VAT return submission · {filteredArchive.length} shown
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={descFilter}
                onChange={(e) => setDescFilter(e.target.value)}
                placeholder="Filter by description..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
              />
            </div>

            <select
              aria-label="Filter archive by VAT period"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="All">All VAT Periods</option>
              {uniquePeriods.map((p) => (
                <option key={p} value={p}>
                  Period {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter archive by transaction type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | TransactionType)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="All">All Types (Debit & Credit)</option>
              <option value="Debit">Debit</option>
              <option value="Credit">Credit</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4 text-center whitespace-nowrap">Seq #</th>
                <th className="py-3 px-5">Booking Date</th>
                <th className="py-3 px-5">Description</th>
                <th className="py-3 px-5">Type</th>
                <th className="py-3 px-5 text-right">Amount</th>
                <th className="py-3 px-5 text-right">VAT Rate</th>
                <th className="py-3 px-5 text-right">VAT (€)</th>
                <th className="py-3 px-5">VAT Decision</th>
                <th className="py-3 px-5">VAT Period</th>
                <th className="py-3 px-5">Archived At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredArchive.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    No archived records match your current filters.
                  </td>
                </tr>
              ) : (
                filteredArchive.map((tx, idx) => {
                  const txRate = normalizeVatRate(tx.vat_rate, 25.5);
                  const txVat = computeTransactionVat(tx, txRate);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-center text-xs font-semibold text-slate-500 tabular-nums font-mono">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-5 text-xs text-slate-600 tabular-nums font-mono">
                        {formatDate(tx.booking_date)}
                      </td>
                      <td className="py-3 px-5 font-medium text-slate-900">{tx.details}</td>
                      <td className="py-3 px-5 text-xs font-semibold">
                        <span
                          className={
                            tx.transaction_type === 'Credit' ? 'text-[#1976d2]' : 'text-slate-700'
                          }
                        >
                          {tx.transaction_type}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-slate-900 tabular-nums font-mono">
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-600 tabular-nums font-mono">
                        {txRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-5 text-right text-xs font-semibold text-slate-700 tabular-nums font-mono">
                        {formatCurrency(txVat)}
                      </td>
                      <td className="py-3 px-5 text-xs font-semibold">
                        <span
                          className={
                            tx.user_decision === 'Yes' ? 'text-[#2e7d32]' : 'text-slate-600'
                          }
                        >
                          {tx.user_decision}
                        </span>
                      </td>
                      <td className="py-3 px-5 font-semibold text-slate-700 font-mono tabular-nums">
                        {tx.vat_period}
                      </td>
                      <td className="py-3 px-5 text-xs text-slate-500 tabular-nums font-mono">
                        {formatDateTime(tx.archived_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
