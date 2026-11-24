import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type KpiTone = 'blue' | 'green' | 'orange' | 'slate';

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  tone?: KpiTone;
  statusText?: string;
}

const TONE_MAP: Record<
  KpiTone,
  { iconBox: string; valueColor: string; statusColor: string }
> = {
  blue: {
    iconBox: 'bg-[#1976d2]/10 text-[#1976d2]',
    valueColor: 'text-slate-900',
    statusColor: 'text-[#1976d2]'
  },
  green: {
    iconBox: 'bg-[#2e7d32]/10 text-[#2e7d32]',
    valueColor: 'text-slate-900',
    statusColor: 'text-[#2e7d32]'
  },
  orange: {
    iconBox: 'bg-[#ed6c02]/10 text-[#ed6c02]',
    valueColor: 'text-slate-900',
    statusColor: 'text-[#ed6c02]'
  },
  slate: {
    iconBox: 'bg-slate-100 text-slate-600',
    valueColor: 'text-slate-900',
    statusColor: 'text-slate-600'
  }
};

export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'blue',
  statusText
}: KpiCardProps) {
  const style = TONE_MAP[tone];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow duration-150">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{title}</p>
          <p
            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums font-mono ${style.valueColor}`}
          >
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`p-2 rounded-lg shrink-0 ${style.iconBox}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {(subtitle || statusText) && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 truncate">{subtitle}</span>
          {statusText && (
            <span className={`font-semibold shrink-0 tabular-nums ${style.statusColor}`}>
              {statusText}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
