import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { TrendingUp, ArrowLeftRight, PieChart as PieIcon, Wallet } from 'lucide-react';
import KpiCard from '../components/KpiCard.tsx';
import { formatCurrency } from '../utils/formatters.ts';
import { computeVatSummary, extractCounterparty } from '../utils/vatEngine.ts';
import type {
  HistoricalTransactionRecord,
  TransactionRecord,
  VatReturnRecord
} from '../types/vat.ts';

const PIE_COLORS = ['#1976d2', '#2e7d32', '#ed6c02', '#0288d1', '#546e7a', '#78909c'];

interface BusinessIntelligenceProps {
  transactions: TransactionRecord[];
  historicalTransactions: HistoricalTransactionRecord[];
  vatReturns: VatReturnRecord[];
  vatRate: number;
}

export default function BusinessIntelligence({
  transactions,
  historicalTransactions,
  vatReturns,
  vatRate
}: BusinessIntelligenceProps) {
  const analytics = useMemo(() => {
    const combined = [...transactions, ...historicalTransactions];

    const periodMap = new Map<
      string,
      { period: string; inputVat: number; outputVat: number; netVat: number }
    >();
    for (const ret of [...vatReturns].reverse()) {
      periodMap.set(ret.vat_period, {
        period: ret.vat_period,
        inputVat: Number(ret.input_vat || 0),
        outputVat: Number(ret.output_vat || 0),
        netVat: Number(ret.vat_payable || 0)
      });
    }

    const monthlyVolumeMap = new Map<
      string,
      { period: string; debit: number; credit: number; txs: TransactionRecord[] }
    >();
    for (const tx of combined) {
      const month = String(tx.booking_date || '').slice(0, 7) || 'Current';
      const entry = monthlyVolumeMap.get(month) || {
        period: month,
        debit: 0,
        credit: 0,
        txs: []
      };
      const amt = Math.abs(Number(tx.amount || 0));
      if (tx.transaction_type === 'Debit') entry.debit += amt;
      else entry.credit += amt;
      entry.txs.push({
        id: tx.id,
        booking_date: tx.booking_date,
        details: tx.details,
        transaction_type: tx.transaction_type,
        amount: tx.amount,
        vat_rate: tx.vat_rate,
        system_suggestion: 'system_suggestion' in tx ? tx.system_suggestion : tx.user_decision,
        user_decision: tx.user_decision
      });
      monthlyVolumeMap.set(month, entry);
    }

    const rate = Number(vatRate || 25.5);
    // Include active monthly estimates alongside filed returns if not already filed
    for (const [month, vol] of monthlyVolumeMap.entries()) {
      if (!periodMap.has(month)) {
        const monthVat = computeVatSummary(vol.txs, rate);
        periodMap.set(month, {
          period: month,
          inputVat: Number(monthVat.inputVat.toFixed(2)),
          outputVat: Number(monthVat.outputVat.toFixed(2)),
          netVat: Number(monthVat.vatPayable.toFixed(2))
        });
      }
    }

    const monthlyTrendData = Array.from(periodMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );
    const debitVsCreditData = Array.from(monthlyVolumeMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );

    const supplierTotals = new Map<string, number>();
    let totalSpend = 0;
    let totalRevenue = 0;

    for (const tx of combined) {
      const amt = Math.abs(Number(tx.amount || 0));
      if (tx.transaction_type === 'Debit') {
        totalSpend += amt;
        const label = extractCounterparty(tx.details);
        supplierTotals.set(label, (supplierTotals.get(label) || 0) + amt);
      } else {
        totalRevenue += amt;
      }
    }

    const sortedSuppliers = Array.from(supplierTotals.entries())
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);

    const top5 = sortedSuppliers.slice(0, 5);
    const otherValue = sortedSuppliers.slice(5).reduce((sum, s) => sum + s.value, 0);
    if (otherValue > 0) {
      top5.push({ name: 'Other Suppliers', value: Number(otherValue.toFixed(2)) });
    }

    return {
      monthlyTrendData,
      debitVsCreditData,
      supplierData: top5,
      totalSpend,
      totalRevenue,
      netCashflow: totalRevenue - totalSpend,
      supplierCount: supplierTotals.size
    };
  }, [transactions, historicalTransactions, vatReturns, vatRate]);

  return (
    <div className="space-y-6">
      {/* BI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Revenue (Credit)"
          value={formatCurrency(analytics.totalRevenue)}
          subtitle="Active + archived inflows"
          icon={TrendingUp}
          tone="blue"
        />
        <KpiCard
          title="Total Spend (Debit)"
          value={formatCurrency(analytics.totalSpend)}
          subtitle="Active + archived outflows"
          icon={Wallet}
          tone="orange"
        />
        <KpiCard
          title="Net Operating Volume"
          value={formatCurrency(analytics.netCashflow)}
          subtitle="Credit minus Debit gross"
          icon={ArrowLeftRight}
          tone={analytics.netCashflow >= 0 ? 'green' : 'orange'}
        />
        <KpiCard
          title="Distinct Suppliers"
          value={analytics.supplierCount}
          subtitle="Tracked expense payees"
          icon={PieIcon}
          tone="slate"
        />
      </div>

      {/* Chart 1: Monthly VAT Trend */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Monthly VAT Trend</h2>
            <p className="text-xs text-slate-500">
              Recoverable Input VAT · Collected Output VAT · Net VAT Liability (EUR)
            </p>
          </div>
        </div>

        <div className="h-80 w-full">
          {analytics.monthlyTrendData.length === 0 ? (
            <EmptyChartState message="Import transactions or file VAT returns to visualize monthly VAT trends." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={analytics.monthlyTrendData}
                margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  tickFormatter={(v: number) => `€${v}`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="outputVat"
                  name="Collected Output VAT"
                  stroke="#1976d2"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="inputVat"
                  name="Recoverable Input VAT"
                  stroke="#2e7d32"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="netVat"
                  name="Net VAT Liability"
                  stroke="#ed6c02"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Chart 2 & Chart 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900">Debit vs Credit</h2>
            <p className="text-xs text-slate-500">
              Gross monthly expense outflows vs revenue inflows
            </p>
          </div>
          <div className="h-80 w-full">
            {analytics.debitVsCreditData.length === 0 ? (
              <EmptyChartState message="No transaction volume data available yet." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.debitVsCreditData}
                  margin={{ top: 10, right: 10, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickFormatter={(v: number) => `€${v}`}
                  />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value))}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                  />
                  <Legend />
                  <Bar
                    dataKey="credit"
                    name="Credit (Revenue)"
                    fill="#1976d2"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="debit"
                    name="Debit (Expenses)"
                    fill="#ed6c02"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900">Supplier Distribution</h2>
            <p className="text-xs text-slate-500">
              Concentration of Debit spend across top payees
            </p>
          </div>
          <div className="h-80 w-full">
            {analytics.supplierData.length === 0 ? (
              <EmptyChartState message="No supplier spend data available yet." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.supplierData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={105}
                    paddingAngle={2}
                  >
                    {analytics.supplierData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value))}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="h-full flex items-center justify-center rounded-lg bg-slate-50 border border-dashed border-slate-200 text-sm text-slate-500 px-6 text-center">
      {message}
    </div>
  );
}
