import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Search,
  CheckCircle2,
  AlertCircle,
  Plus,
  Sparkles,
  Send,
  ShieldCheck,
  Trash2,
  Download,
  ExternalLink,
  X,
  Check,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { api } from '../services/api.ts';
import {
  computeTransactionVat,
  computeVatSummary,
  extractSuggestedKeyword,
  normalizeVatRate
} from '../utils/vatEngine.ts';
import { formatCurrency, formatDate } from '../utils/formatters.ts';
import {
  DEMO_FINNISH_TRANSACTIONS,
  downloadSampleExcel,
  parseExcelFile
} from '../utils/sampleExcel.ts';
import type {
  TransactionRecord,
  TransactionType,
  VatApplicableFlag,
  VatDecision,
  VatRule
} from '../types/vat.ts';

interface VatProcessingCentreProps {
  transactions: TransactionRecord[];
  vatRate: number;
  onReloadAll: () => Promise<void>;
  onRuleCreated?: (rule: VatRule) => void;
  onOpenRulesSettings?: () => void;
}

export default function VatProcessingCentre({
  transactions,
  vatRate,
  onReloadAll,
  onRuleCreated,
  onOpenRulesSettings
}: VatProcessingCentreProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomScrollRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef<'bottom' | 'table' | null>(null);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);

  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
    veroLink?: boolean;
    rulesLink?: boolean;
  } | null>(null);
  const [submissionConfirmation, setSubmissionConfirmation] = useState<{
    period: string;
    count: number;
    inputVat: number;
    outputVat: number;
    vatPayable: number;
  } | null>(null);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All');
  const [decisionFilter, setDecisionFilter] = useState<'All' | VatDecision>('All');

  const [vatPeriod, setVatPeriod] = useState(() => new Date().toISOString().slice(0, 7));

  const [ruleModalTx, setRuleModalTx] = useState<TransactionRecord | null>(null);
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleType, setRuleType] = useState<TransactionType>('Debit');
  const [ruleVat, setRuleVat] = useState<VatApplicableFlag>('Yes');
  const [ruleVatRate, setRuleVatRate] = useState<string>('25.5');
  const [savingRule, setSavingRule] = useState(false);
  const [ruleModalError, setRuleModalError] = useState<string | null>(null);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState<{
    booking_date: string;
    details: string;
    transaction_type: TransactionType;
    amount: string;
    vat_rate: string;
  }>({
    booking_date: new Date().toISOString().slice(0, 10),
    details: '',
    transaction_type: 'Debit',
    amount: '',
    vat_rate: String(vatRate || 25.5)
  });

  const numericVatRate = normalizeVatRate(vatRate, 25.5);

  const summary = useMemo(
    () => computeVatSummary(transactions, numericVatRate),
    [transactions, numericVatRate]
  );

  const activeRateBreakdown = useMemo(() => {
    const counts = new Map<number, number>();
    for (const tx of transactions) {
      if (tx.user_decision === 'Yes') {
        const rate = normalizeVatRate(tx.vat_rate, numericVatRate);
        counts.set(rate, (counts.get(rate) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[0] - a[0]);
  }, [transactions, numericVatRate]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchesSearch =
        !searchQuery.trim() ||
        tx.details.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.booking_date.includes(searchQuery);
      const matchesType = typeFilter === 'All' || tx.transaction_type === typeFilter;
      const matchesDecision = decisionFilter === 'All' || tx.user_decision === decisionFilter;
      return matchesSearch && matchesType && matchesDecision;
    });
  }, [transactions, searchQuery, typeFilter, decisionFilter]);

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;

    const measure = () => {
      const bottomEl = bottomScrollRef.current;
      const overflowDelta = Math.max(0, el.scrollWidth - el.clientWidth);
      const bottomBaseWidth = bottomEl ? bottomEl.clientWidth : el.clientWidth;
      setTableScrollWidth(bottomBaseWidth + overflowDelta);
      setHasHorizontalOverflow(overflowDelta > 2);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (bottomScrollRef.current) observer.observe(bottomScrollRef.current);
    const tableEl = el.querySelector('table');
    if (tableEl) observer.observe(tableEl);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [filteredTransactions.length]);

  function handleBottomScroll() {
    if (syncingScrollRef.current === 'table') {
      syncingScrollRef.current = null;
      return;
    }
    if (bottomScrollRef.current && tableScrollRef.current) {
      syncingScrollRef.current = 'bottom';
      tableScrollRef.current.scrollLeft = bottomScrollRef.current.scrollLeft;
    }
  }

  function handleTableScroll() {
    if (syncingScrollRef.current === 'bottom') {
      syncingScrollRef.current = null;
      return;
    }
    if (bottomScrollRef.current && tableScrollRef.current) {
      syncingScrollRef.current = 'table';
      bottomScrollRef.current.scrollLeft = tableScrollRef.current.scrollLeft;
    }
  }

  function scrollTableHorizontal(delta: number) {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }

  function handleTableWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (Math.abs(e.deltaX) > 0 && bottomScrollRef.current && tableScrollRef.current) {
      bottomScrollRef.current.scrollLeft += e.deltaX;
      tableScrollRef.current.scrollLeft = bottomScrollRef.current.scrollLeft;
    }
  }

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setImporting(true);
    setStatusBanner(null);
    setValidationResult(null);
    try {
      const parsed = await parseExcelFile(file);
      if (parsed.length === 0) {
        setStatusBanner({
          type: 'error',
          message:
            'No valid rows detected. Ensure columns include Booking Date, Details, Debit/Credit, and Amount.'
        });
        return;
      }
      await api.createTransactions(parsed);
      await onReloadAll();
      setStatusBanner({
        type: 'success',
        message: `Imported and classified ${parsed.length} transactions from "${file.name}".`
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message: (err as Error).message || 'Excel import failed.'
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleLoadDemoBatch() {
    setImporting(true);
    setStatusBanner(null);
    setValidationResult(null);
    try {
      const payload = DEMO_FINNISH_TRANSACTIONS.map((row) => ({
        booking_date: row['Booking Date'],
        details: row.Details,
        transaction_type: row['Debit/Credit'] as TransactionType,
        amount: row.Amount
      }));
      await api.createTransactions(payload);
      await onReloadAll();
      setStatusBanner({
        type: 'success',
        message: `Loaded ${payload.length} sample Finnish business transactions for review.`
      });
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    } finally {
      setImporting(false);
    }
  }

  async function handleDecisionChange(tx: TransactionRecord, nextDecision: VatDecision) {
    try {
      await api.updateTransaction({ id: tx.id, user_decision: nextDecision });
      await onReloadAll();
      setValidationResult(null);
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleTxVatRateChange(tx: TransactionRecord, nextRate: number) {
    try {
      await api.updateTransaction({ id: tx.id, vat_rate: nextRate });
      await onReloadAll();
      setValidationResult(null);
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    }
  }

  function openRuleModal(tx: TransactionRecord) {
    setRuleModalTx(tx);
    setRuleModalError(null);
    setRuleKeyword(extractSuggestedKeyword(tx.details));
    setRuleType(tx.transaction_type);
    const nextVat: VatApplicableFlag = tx.user_decision === 'No' ? 'No' : 'Yes';
    setRuleVat(nextVat);
    setRuleVatRate(
      nextVat === 'No'
        ? '0.0'
        : String(normalizeVatRate(tx.vat_rate, numericVatRate))
    );
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleKeyword.trim()) return;
    setSavingRule(true);
    setRuleModalError(null);
    try {
      const parsedRate = normalizeVatRate(ruleVatRate, ruleVat === 'No' ? 0 : 25.5);
      const createdRule = await api.createRule({
        keyword: ruleKeyword.trim(),
        transactionType: ruleType,
        vatApplicable: ruleVat,
        vatRate: parsedRate,
        sourceTransactionId: ruleModalTx?.id
      });
      onRuleCreated?.(createdRule);
      await api.reclassifyTransactions();
      await onReloadAll();
      setRuleModalTx(null);
      setStatusBanner({
        type: 'success',
        rulesLink: true,
        message: `Rule "${ruleKeyword.trim()}" (${ruleType} · VAT ${ruleVat} · ${parsedRate.toFixed(1)}%) saved to Classification Rules Master Table and applied.`
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = (err as Error).message || 'Failed to save classification rule.';
      setRuleModalError(msg);
      setStatusBanner({ type: 'error', message: msg });
    } finally {
      setSavingRule(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(manualForm.amount);
    if (!manualForm.details.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    const parsedRate = normalizeVatRate(manualForm.vat_rate, 25.5);
    try {
      await api.createTransactions({
        booking_date: manualForm.booking_date,
        details: manualForm.details.trim(),
        transaction_type: manualForm.transaction_type,
        amount: numericAmount,
        vat_rate: parsedRate
      });
      await onReloadAll();
      setManualOpen(false);
      setManualForm({
        booking_date: new Date().toISOString().slice(0, 10),
        details: '',
        transaction_type: 'Debit',
        amount: '',
        vat_rate: String(vatRate || 25.5)
      });
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    }
  }

  function handleValidateTransactions() {
    if (transactions.length === 0) {
      setValidationResult({
        valid: false,
        message: 'No transactions imported yet. Upload an Excel file before validating.'
      });
      return;
    }
    if (summary.pendingReviewCount > 0) {
      setValidationResult({
        valid: false,
        message: `${summary.pendingReviewCount} transaction(s) still require manual review. Approve or override all "Review Required" items before submitting.`
      });
      return;
    }
    setValidationResult({
      valid: true,
      message: `All ${transactions.length} transactions validated. Net VAT Liability for ${vatPeriod} is ${formatCurrency(summary.vatPayable)}.`
    });
  }

  async function handleSubmitVatReturn() {
    if (transactions.length === 0) {
      setStatusBanner({ type: 'error', message: 'Cannot submit an empty VAT return.' });
      return;
    }
    if (summary.pendingReviewCount > 0) {
      setValidationResult({
        valid: false,
        message: `Resolve ${summary.pendingReviewCount} "Review Required" transaction(s) before filing your VAT return.`
      });
      return;
    }

    const archivedCount = transactions.length;
    const submittedInputVat = Number(summary.inputVat.toFixed(2));
    const submittedOutputVat = Number(summary.outputVat.toFixed(2));
    const submittedVatPayable = Number(summary.vatPayable.toFixed(2));

    setSubmitting(true);
    setStatusBanner(null);
    try {
      await api.saveVatReturn({
        vat_period: vatPeriod,
        vat_rate: numericVatRate,
        input_vat: submittedInputVat,
        output_vat: submittedOutputVat,
        vat_payable: submittedVatPayable,
        confirmed_at: new Date().toISOString()
      });

      await api.archiveTransactions(vatPeriod);
      await onReloadAll();
      setValidationResult(null);

      setSubmissionConfirmation({
        period: vatPeriod,
        count: archivedCount,
        inputVat: submittedInputVat,
        outputVat: submittedOutputVat,
        vatPayable: submittedVatPayable
      });

      setStatusBanner({
        type: 'success',
        veroLink: true,
        message: `Transactions successfully submitted: VAT Return for ${vatPeriod} (${archivedCount} transactions) archived. Click Open Vero MyTax when ready to file.`
      });
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClearImported() {
    try {
      await api.deleteAllTransactions();
      await onReloadAll();
      setValidationResult(null);
      setStatusBanner({ type: 'success', message: 'Cleared all active imported transactions.' });
    } catch (err) {
      setStatusBanner({ type: 'error', message: (err as Error).message });
    }
  }

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div
          className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            statusBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-[#2e7d32]'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-medium">
            {statusBanner.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {statusBanner.rulesLink && onOpenRulesSettings && (
              <button
                type="button"
                onClick={onOpenRulesSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100/60 text-[#2e7d32] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <span>View Rules Master Table</span>
              </button>
            )}
            {statusBanner.veroLink && (
              <a
                href="https://www.vero.fi/en/e-file/mytax/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2e7d32] hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <span>Open Vero MyTax</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 1: Transaction Import */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#1976d2]">01. Transaction Import</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Upload Bank Statement or Ledger (.XLS / .XLSX)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={downloadSampleExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sample .XLSX</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={handleLoadDemoBatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1976d2]/30 bg-[#1976d2]/5 hover:bg-[#1976d2]/10 text-xs font-semibold text-[#1976d2] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load Demo Batch</span>
            </button>
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Entry</span>
            </button>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? 'border-[#1976d2] bg-blue-50/60'
              : 'border-slate-300 hover:border-[#1976d2] hover:bg-slate-50/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="mx-auto w-11 h-11 rounded-lg bg-[#1976d2]/10 text-[#1976d2] flex items-center justify-center mb-3">
            <UploadCloud className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {importing
              ? 'Parsing Excel file and running VAT classification engine...'
              : 'Drag and drop your Excel file here, or click to browse'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Accepts .XLS and .XLSX · Expected columns: Booking Date · Details · Debit/Credit · Amount
          </p>
        </div>
      </section>

      {/* Step 2 & Step 3/4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_272px] xl:grid-cols-[minmax(0,1fr)_284px] gap-4 items-start">
        <section className="min-w-0 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-4 sm:p-5 border-b border-slate-200 rounded-t-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1976d2]">02. Review & Classification</p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                  Imported Transactions ({filteredTransactions.length})
                </h2>
              </div>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearImported}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Queue</span>
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description or date..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
                />
              </div>

              <select
                aria-label="Filter by transaction type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'All' | TransactionType)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
              >
                <option value="All">All Types (Debit & Credit)</option>
                <option value="Debit">Debit (Expenses / Input VAT)</option>
                <option value="Credit">Credit (Revenue / Output VAT)</option>
              </select>

              <select
                aria-label="Filter by VAT decision"
                value={decisionFilter}
                onChange={(e) => setDecisionFilter(e.target.value as 'All' | VatDecision)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
              >
                <option value="All">All Decisions</option>
                <option value="Yes">VAT Applicable = Yes</option>
                <option value="No">VAT Applicable = No</option>
                <option value="Review Required">Review Required</option>
              </select>
            </div>
          </div>

          <div
            ref={tableScrollRef}
            onScroll={handleTableScroll}
            onWheel={handleTableWheel}
            className="overflow-x-hidden"
          >
            <table className="w-full min-w-[1020px] text-left border-collapse">
              <thead className="bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
                <tr className="text-xs font-semibold text-slate-500">
                  <th className="py-3 px-3 whitespace-nowrap text-center">Seq #</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Booking Date</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Description</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Debit/Credit</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">Amount</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">VAT Rate</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">VAT (€)</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">System Suggestion</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">User Decision</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-14 text-center text-slate-500">
                      <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700">No transactions in current view</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Upload an Excel sheet or load the sample batch above.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx, idx) => {
                    const isReview = tx.user_decision === 'Review Required';
                    const txRate = normalizeVatRate(tx.vat_rate, 25.5);
                    const txVatAmount = computeTransactionVat(tx, 25.5);
                    const presetRates = [25.5, 14.0, 10.0, 0.0];
                    const rateOptions = presetRates.includes(txRate)
                      ? presetRates
                      : [txRate, ...presetRates];
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 whitespace-nowrap text-center text-slate-500 tabular-nums font-mono text-xs font-semibold">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums font-mono text-xs">
                          {formatDate(tx.booking_date)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 min-w-[180px]">
                          {tx.details}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                          <span
                            className={
                              tx.transaction_type === 'Credit'
                                ? 'text-[#1976d2]'
                                : 'text-slate-700'
                            }
                          >
                            {tx.transaction_type}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right font-semibold text-slate-900 tabular-nums font-mono">
                          {formatCurrency(tx.amount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <select
                            aria-label={`VAT rate for ${tx.details}`}
                            value={txRate}
                            onChange={(e) => handleTxVatRateChange(tx, Number(e.target.value))}
                            className="text-xs font-semibold px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
                          >
                            {rateOptions.map((r) => (
                              <option key={r} value={r}>
                                {r.toFixed(1)}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right text-xs font-semibold tabular-nums font-mono">
                          <span
                            className={
                              tx.user_decision === 'Yes'
                                ? tx.transaction_type === 'Credit'
                                  ? 'text-[#1976d2]'
                                  : 'text-[#2e7d32]'
                                : 'text-slate-400'
                            }
                          >
                            {formatCurrency(txVatAmount)}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <SuggestionText value={tx.system_suggestion} />
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <select
                            aria-label={`VAT decision for ${tx.details}`}
                            value={tx.user_decision}
                            onChange={(e) =>
                              handleDecisionChange(tx, e.target.value as VatDecision)
                            }
                            className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border focus:outline-none ${
                              tx.user_decision === 'Yes'
                                ? 'bg-emerald-50 text-[#2e7d32] border-emerald-200'
                                : tx.user_decision === 'No'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : 'bg-orange-50 text-[#ed6c02] border-orange-200'
                            }`}
                          >
                            <option value="Yes">Yes (VAT)</option>
                            <option value="No">No (Exempt)</option>
                            <option value="Review Required">Review Required</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isReview ? (
                              <>
                                <button
                                  type="button"
                                  title="Approve as VAT Eligible (Yes)"
                                  onClick={() => handleDecisionChange(tx, 'Yes')}
                                  className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[#2e7d32] text-xs font-semibold transition-colors"
                                >
                                  Approve Yes
                                </button>
                                <button
                                  type="button"
                                  title="Mark Non-VAT (No)"
                                  onClick={() => handleDecisionChange(tx, 'No')}
                                  className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                                >
                                  No
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  title="Approve System Suggestion"
                                  onClick={() =>
                                    handleDecisionChange(
                                      tx,
                                      tx.system_suggestion === 'Review Required'
                                        ? tx.user_decision
                                        : tx.system_suggestion
                                    )
                                  }
                                  className="p-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[#2e7d32] transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Override VAT Decision"
                                  onClick={() =>
                                    handleDecisionChange(
                                      tx,
                                      tx.user_decision === 'Yes' ? 'No' : 'Yes'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                                >
                                  Override
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              title="Create Rule From Transaction"
                              onClick={() => openRuleModal(tx)}
                              className="px-2.5 py-1 rounded-md bg-[#1976d2]/10 hover:bg-[#1976d2]/20 text-[#1976d2] text-xs font-semibold transition-colors"
                            >
                              + Rule
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Single Sticky Bottom Horizontal Scrollbar */}
          <div className="sticky bottom-0 z-20 flex items-center gap-2 px-3 py-1.5 bg-slate-50 border-t border-slate-200 rounded-b-xl">
            <button
              type="button"
              onClick={() => scrollTableHorizontal(-260)}
              disabled={!hasHorizontalOverflow}
              aria-label="Scroll transactions left"
              className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div
              ref={bottomScrollRef}
              onScroll={handleBottomScroll}
              aria-label="Horizontal scroll bar for imported transactions"
              className="flex-1 overflow-x-auto table-scrollbar"
            >
              <div style={{ width: `${Math.max(tableScrollWidth, 1)}px`, height: '1px' }} />
            </div>
            <button
              type="button"
              onClick={() => scrollTableHorizontal(260)}
              disabled={!hasHorizontalOverflow}
              aria-label="Scroll transactions right"
              className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Step 3 & 4: Compact VAT Filing Summary */}
        <aside className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sticky top-20">
          <p className="text-[11px] font-semibold text-[#1976d2]">03. VAT Filing Summary</p>
          <h2 className="text-base font-bold text-slate-900 mt-0.5">Vero VAT Return Preview</h2>

          <div className="mt-3">
            <label
              htmlFor="vat-period-input"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              VAT Period (YYYY-MM)
            </label>
            <input
              id="vat-period-input"
              type="month"
              value={vatPeriod}
              onChange={(e) => setVatPeriod(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
            />
          </div>

          {activeRateBreakdown.length > 0 && (
            <p className="mt-2 text-[11px] text-slate-500 leading-snug">
              Per-row rates:{' '}
              {activeRateBreakdown
                .map(([rate, count]) => `${rate.toFixed(1)}% (${count})`)
                .join(' · ')}
            </p>
          )}

          <div className="mt-3.5 space-y-2 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Recoverable VAT Input</span>
              <span className="font-bold text-[#2e7d32] tabular-nums font-mono">
                {formatCurrency(summary.inputVat)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Collected VAT Output</span>
              <span className="font-bold text-[#1976d2] tabular-nums font-mono">
                {formatCurrency(summary.outputVat)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-600">Net VAT Liability</div>
                <div className="text-[11px] text-slate-400">
                  {summary.vatPayable >= 0 ? 'Payable to Vero' : 'VAT Refund'}
                </div>
              </div>
              <div
                className={`text-lg font-bold tabular-nums font-mono ${
                  summary.vatPayable >= 0 ? 'text-[#ed6c02]' : 'text-[#2e7d32]'
                }`}
              >
                {formatCurrency(summary.vatPayable)}
              </div>
            </div>
          </div>

          {validationResult && (
            <div
              className={`mt-3 p-2.5 rounded-lg text-[11px] font-medium border flex items-start gap-2 ${
                validationResult.valid
                  ? 'bg-emerald-50 border-emerald-200 text-[#2e7d32]'
                  : 'bg-orange-50 border-orange-200 text-[#ed6c02]'
              }`}
            >
              {validationResult.valid ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span>{validationResult.message}</span>
            </div>
          )}

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={handleValidateTransactions}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1976d2]" />
              <span>Validate Transactions</span>
            </button>
            <button
              type="button"
              disabled={submitting || transactions.length === 0}
              onClick={handleSubmitVatReturn}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-xs font-semibold text-white transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting & Archiving...' : 'Submit VAT Return'}</span>
            </button>
            <p className="text-[11px] text-center text-slate-400 leading-tight">
              Archives rows &amp; unlocks Vero MyTax link.
            </p>
          </div>
        </aside>
      </div>

      {/* Create Rule From Transaction Modal */}
      {ruleModalTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveRule}
            className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create VAT Classification Rule</h3>
              <button
                type="button"
                onClick={() => setRuleModalTx(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Source: <span className="font-semibold text-slate-700">{ruleModalTx.details}</span>
            </p>

            {ruleModalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{ruleModalError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Keyword Match
              </label>
              <input
                type="text"
                required
                value={ruleKeyword}
                onChange={(e) => setRuleKeyword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Type
                </label>
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as TransactionType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="Debit">Debit</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  VAT Applicable
                </label>
                <select
                  value={ruleVat}
                  onChange={(e) => {
                    const nextVat = e.target.value as VatApplicableFlag;
                    setRuleVat(nextVat);
                    if (nextVat === 'No') setRuleVatRate('0.0');
                    else if (ruleVatRate === '0.0') setRuleVatRate('25.5');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  VAT Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={ruleVatRate}
                  onChange={(e) => setRuleVatRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[25.5, 14.0, 10.0, 0.0].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRuleVatRate(preset.toFixed(1))}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold border ${
                    Number(ruleVatRate) === preset
                      ? 'bg-[#1976d2]/10 border-[#1976d2] text-[#1976d2]'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset.toFixed(1)}%
                </button>
              ))}
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRuleModalTx(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRule}
                className="px-4 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-xs font-semibold text-white"
              >
                {savingRule ? 'Saving...' : 'Save & Apply Rule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Transaction Entry Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleManualSubmit}
            className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add Transaction Manually</h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Booking Date
              </label>
              <input
                type="date"
                required
                value={manualForm.booking_date}
                onChange={(e) => setManualForm({ ...manualForm, booking_date: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Description / Details
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Neste Fuel Station Tampere"
                value={manualForm.details}
                onChange={(e) => setManualForm({ ...manualForm, details: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Debit / Credit
                </label>
                <select
                  value={manualForm.transaction_type}
                  onChange={(e) =>
                    setManualForm({
                      ...manualForm,
                      transaction_type: e.target.value as TransactionType
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="Debit">Debit</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Amount (EUR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="125.50"
                  value={manualForm.amount}
                  onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  VAT Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  required
                  value={manualForm.vat_rate}
                  onChange={(e) => setManualForm({ ...manualForm, vat_rate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-xs font-semibold text-white"
              >
                Create & Classify
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VAT Submission Success Modal + Vero Portal Launch */}
      {submissionConfirmation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vat-submitted-title"
        >
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#2e7d32] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="vat-submitted-title" className="text-base font-bold text-slate-900">
                    Transactions Successfully Submitted
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    VAT Period {submissionConfirmation.period} · {submissionConfirmation.count}{' '}
                    transaction(s) archived
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmissionConfirmation(null)}
                aria-label="Close confirmation"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              Your VAT return and all {submissionConfirmation.count} classified transactions for{' '}
              <span className="font-semibold text-slate-900">{submissionConfirmation.period}</span>{' '}
              have been successfully submitted and archived to VAT Return History.
            </p>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Recoverable VAT Input</span>
                <span className="font-semibold text-[#2e7d32] font-mono tabular-nums">
                  {formatCurrency(submissionConfirmation.inputVat)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Collected VAT Output</span>
                <span className="font-semibold text-[#1976d2] font-mono tabular-nums">
                  {formatCurrency(submissionConfirmation.outputVat)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="font-semibold text-slate-800">Net VAT Liability</span>
                <span
                  className={`text-sm font-bold font-mono tabular-nums ${
                    submissionConfirmation.vatPayable >= 0 ? 'text-[#ed6c02]' : 'text-[#2e7d32]'
                  }`}
                >
                  {formatCurrency(submissionConfirmation.vatPayable)}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Click <span className="font-semibold text-slate-700">Open Vero MyTax Portal</span>{' '}
              below whenever you are ready to complete official Finnish e-filing.
            </p>

            <div className="pt-1 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSubmissionConfirmation(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
              <a
                href="https://www.vero.fi/en/e-file/mytax/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#2e7d32] hover:bg-emerald-800 text-xs font-semibold text-white transition-colors"
              >
                <span>Open Vero MyTax Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SuggestionText({ value }: { value: VatDecision }) {
  if (value === 'Yes') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2e7d32]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Yes</span>
      </span>
    );
  }
  if (value === 'No') {
    return <span className="text-xs font-semibold text-slate-600">No</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#ed6c02]">
      <AlertCircle className="w-3.5 h-3.5" />
      <span>Review Required</span>
    </span>
  );
}
