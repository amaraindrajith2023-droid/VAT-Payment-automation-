export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatPercent(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return `${(Number.isFinite(num) ? num : 0).toFixed(1)}%`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit'
  });
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * In Finland, monthly VAT returns are due on the 12th day of the second month
 * following the end of the tax period.
 */
export function getNextFinnishVatDueDate(latestFiledPeriod?: string | null): {
  dueDateFormatted: string;
  periodLabel: string;
} {
  const now = new Date();
  let targetPeriodDate: Date;

  if (latestFiledPeriod && /^\d{4}-\d{2}$/.test(latestFiledPeriod)) {
    const [y, m] = latestFiledPeriod.split('-').map(Number);
    targetPeriodDate = new Date(y, m, 1);
  } else {
    targetPeriodDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  const dueDate = new Date(
    targetPeriodDate.getFullYear(),
    targetPeriodDate.getMonth() + 2,
    12
  );
  return {
    dueDateFormatted: dueDate.toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }),
    periodLabel: `${targetPeriodDate.getFullYear()}-${String(
      targetPeriodDate.getMonth() + 1
    ).padStart(2, '0')}`
  };
}
