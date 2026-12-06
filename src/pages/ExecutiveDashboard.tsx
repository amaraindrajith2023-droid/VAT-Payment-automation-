import React, { useMemo } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Receipt,
  Ban,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Cpu,
  Percent,
  Archive,
  FileCheck2,
  TrendingUp,
  Award,
  CalendarClock,
  HeartPulse,
  CalendarCheck,
  BookOpenCheck,
  ArrowRight
} from 'lucide-react';
import KpiCard from '../components/KpiCard.tsx';
import { computeVatSummary } from '../utils/vatEngine.ts';
import {
  formatCurrency,
  formatPercent,
  getNextFinnishVatDueDate
} from '../utils/formatters.ts';
import type {
  HistoricalTransactionRecord,
  PageId,
  TransactionRecord,
  VatReturnRecord,
  VatRule
} from '../types/vat.ts';

interface ExecutiveDashboardProps {
  transactions: TransactionRecord[];
  historicalTransactions: HistoricalTransactionRecord[];
  vatReturns: VatReturnRecord[];
  rules: VatRule[];
  vatRate: number;
  onNavigate: (page: PageId) => void;
}

export default function ExecutiveDashboard({
  transactions,
  historicalTransactions,
  vatReturns,
  rules,
  vatRate,
  onNavigate
}: ExecutiveDashboardProps) {
  const stats = useMemo(() => {
    const activeSummary = computeVatSummary(transactions, vatRate);
    const filedCount = vatReturns.length;
    const totalFiledVat = vatReturns.reduce((sum, r) => sum + Number(r.vat_payable || 0), 0);
    const averageMonthlyVat = filedCount > 0 ? totalFiledVat / filedCount : 0;

    let highestReturn: VatReturnRecord | null = null;
    for (const r of vatReturns) {
      if (!highestReturn || Number(r.vat_payable) > Number(highestReturn.vat_payable)) {
        highestReturn = r;
      }
    }

    const latestReturn = vatReturns[0] || null;
    const nextDue = getNextFinnishVatDueDate(latestReturn?.vat_period);

    return {
      activeSummary,
      filedCount,
      averageMonthlyVat,
      highestReturn,
      latestReturn,
      nextDue
    };
  }, [transactions, vatReturns, vatRate]);

  const { activeSummary } = stats;

  return (
    <div className="space-y-8">
      {/* Executive Overview Header */}
      <section className="bg-slate-900 text-white rounded-xl border border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-300">
              Executive Overview · Finnish Vero Compliance · Standard Rate {Number(vatRate || 25.5).toFixed(1)}%
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              VAT Position & Compliance Telemetry
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Management summary across active processing queues, recoverable input VAT, collected output VAT, and statutory filing deadlines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('processing')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Processing Centre</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Ask VAT Assistant</span>
            </button>
          </div>
        </div>
      </section>

      {/* Operational KPIs */}
      <section aria-labelledby="kpi-operational">
        <div className="mb-4">
          <h3 id="kpi-operational" className="text-base font-bold text-slate-900">
            Operational KPIs
          </h3>
          <p className="text-xs text-slate-500">
            Active ledger classification throughput and pending approvals
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard
            title="Transactions Processed"
            value={activeSummary.total}
            subtitle="Active queue records"
            icon={Activity}
            tone="blue"
          />
          <KpiCard
            title="Automatically Classified"
            value={activeSummary.autoClassifiedCount}
            subtitle="Matched by rules engine"
            icon={CheckCircle2}
            tone="green"
            statusText={formatPercent(activeSummary.autoMatchRate)}
          />
          <KpiCard
            title="Pending Review"
            value={activeSummary.pendingReviewCount}
            subtitle="Awaiting confirmation"
            icon={Clock}
            tone={activeSummary.pendingReviewCount > 0 ? 'orange' : 'green'}
            statusText={activeSummary.pendingReviewCount > 0 ? 'Review needed' : 'All clear'}
          />
          <KpiCard
            title="VAT Eligible"
            value={activeSummary.eligibleCount}
            subtitle="Approved VAT = Yes"
            icon={Receipt}
            tone="blue"
          />
          <KpiCard
            title="Non-VAT Transactions"
            value={activeSummary.nonVatCount}
            subtitle="Approved VAT = No"
            icon={Ban}
            tone="slate"
          />
        </div>
      </section>

      {/* VAT KPIs */}
      <section aria-labelledby="kpi-vat">
        <div className="mb-4">
          <h3 id="kpi-vat" className="text-base font-bold text-slate-900">
            VAT KPIs
          </h3>
          <p className="text-xs text-slate-500">
            Calculated per transaction using rule &amp; row VAT rates (default {Number(vatRate || 25.5).toFixed(1)}%)
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard
            title="Recoverable VAT Input"
            value={formatCurrency(activeSummary.inputVat)}
            subtitle="Deductible Debit VAT"
            icon={ArrowDownLeft}
            tone="green"
          />
          <KpiCard
            title="Collected VAT Output"
            value={formatCurrency(activeSummary.outputVat)}
            subtitle="Payable Credit VAT"
            icon={ArrowUpRight}
            tone="blue"
          />
          <KpiCard
            title="Net VAT Liability"
            value={formatCurrency(activeSummary.vatPayable)}
            subtitle={activeSummary.vatPayable >= 0 ? 'Payable to Vero' : 'Refundable from Vero'}
            icon={Landmark}
            tone={activeSummary.vatPayable >= 0 ? 'orange' : 'green'}
          />
          <KpiCard
            title="Auto Match Rate"
            value={formatPercent(activeSummary.autoMatchRate)}
            subtitle="Rule engine automation"
            icon={Cpu}
            tone="blue"
          />
          <KpiCard
            title="VAT Recovery Ratio"
            value={formatPercent(activeSummary.vatRecoveryRatio)}
            subtitle="Input VAT / Output VAT"
            icon={Percent}
            tone="green"
          />
        </div>
      </section>

      {/* Business KPIs */}
      <section aria-labelledby="kpi-business">
        <div className="mb-4">
          <h3 id="kpi-business" className="text-base font-bold text-slate-900">
            Business KPIs
          </h3>
          <p className="text-xs text-slate-500">
            Archived ledger volume and filed VAT return benchmarks
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Archived Records"
            value={historicalTransactions.length}
            subtitle="Locked audit history"
            icon={Archive}
            tone="slate"
          />
          <KpiCard
            title="Filed VAT Returns"
            value={stats.filedCount}
            subtitle="Submitted returns"
            icon={FileCheck2}
            tone="green"
          />
          <KpiCard
            title="Average Monthly VAT"
            value={formatCurrency(stats.averageMonthlyVat)}
            subtitle="Mean net VAT liability"
            icon={TrendingUp}
            tone="blue"
          />
          <KpiCard
            title="Highest VAT Return"
            value={stats.highestReturn ? formatCurrency(stats.highestReturn.vat_payable) : '€0.00'}
            subtitle={
              stats.highestReturn ? `Period ${stats.highestReturn.vat_period}` : 'No returns filed yet'
            }
            icon={Award}
            tone="orange"
          />
        </div>
      </section>

      {/* System KPIs */}
      <section aria-labelledby="kpi-system">
        <div className="mb-4">
          <h3 id="kpi-system" className="text-base font-bold text-slate-900">
            System KPIs
          </h3>
          <p className="text-xs text-slate-500">
            Statutory Finnish filing schedule and rules governance
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Next VAT Filing Due"
            value={stats.nextDue.dueDateFormatted}
            subtitle={`Tax period ${stats.nextDue.periodLabel}`}
            icon={CalendarClock}
            tone="orange"
          />
          <KpiCard
            title="Platform Health"
            value="Operational"
            subtitle="SQLite persistence active"
            icon={HeartPulse}
            tone="green"
            statusText="Ready"
          />
          <KpiCard
            title="Last Filed Period"
            value={stats.latestReturn ? stats.latestReturn.vat_period : 'None Yet'}
            subtitle={
              stats.latestReturn
                ? `Net VAT ${formatCurrency(stats.latestReturn.vat_payable)}`
                : 'Ready for first filing'
            }
            icon={CalendarCheck}
            tone="blue"
          />
          <KpiCard
            title="Classification Rules"
            value={rules.length}
            subtitle="Active VAT keyword rules"
            icon={BookOpenCheck}
            tone="slate"
          />
        </div>
      </section>
    </div>
  );
}
