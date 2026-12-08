'use client';

import { AlertTriangle, Cpu, Info } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/frontend/lib/cn';
import type { ClaritySummary } from '@/backend/schemas/brief';

interface AnalysisBannersProps {
  clarity: ClaritySummary;
  mode: 'ai' | 'rules-only';
  warnings: readonly string[];
  downgradeCount: number;
  redactionCounts: { emails: number; phones: number } | null;
}

export function AnalysisBanners({
  clarity,
  mode,
  warnings,
  downgradeCount,
  redactionCounts,
}: AnalysisBannersProps) {
  const barWidthPct = Math.round((clarity.confirmed / clarity.total) * 100);
  const remaining = clarity.total - clarity.confirmed;

  return (
    <div className="space-y-3 print:hidden">
      <section
        aria-label="Request clarity score"
        className="rounded-2xl border border-[#E5EAF1] bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#101829]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#526077] uppercase dark:text-slate-400">
              Clarity Score
            </p>
            <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#101D35] dark:text-white">
              {clarity.label}
            </h2>
            <p className="mt-1 text-xs text-[#526077] dark:text-slate-300">
              {clarity.confirmed} confirmed, {remaining} remaining open across the 10 key scope
              decisions. Only verbatim confirmed quotes count.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {redactionCounts && (redactionCounts.emails > 0 || redactionCounts.phones > 0) && (
              <span className="inline-flex items-center rounded-full border border-[#E5EAF1] bg-[#F7F9FC] px-2.5 py-1 text-xs font-semibold text-[#17243A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Redacted locally: {redactionCounts.emails} email
                {redactionCounts.emails === 1 ? '' : 's'}, {redactionCounts.phones} phone
                {redactionCounts.phones === 1 ? '' : 's'}
              </span>
            )}
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
                mode === 'ai'
                  ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#17243A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100',
              )}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              {mode === 'ai' ? 'AI + Quote Verified' : 'Deterministic Rules-Only'}
            </span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Confirmed key decisions progress"
          aria-valuemin={0}
          aria-valuemax={clarity.total}
          aria-valuenow={clarity.confirmed}
          className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-800"
        >
          <motion.div
            className="h-full rounded-full bg-[#101D35] dark:bg-indigo-500"
            initial={{ width: 0 }}
            animate={{ width: `${barWidthPct}%` }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#182B49] select-none hover:text-[#2856BD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:text-indigo-300">
            Show 10 key decisions breakdown ({clarity.confirmed} confirmed, {remaining} open)
          </summary>

          <ul
            aria-label="10 key decisions status"
            className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
          >
            {clarity.decisions.map((decision) => {
              const chipStyle =
                decision.status === 'confirmed'
                  ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                  : decision.status === 'unclear'
                    ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                    : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#526077] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

              const statusWord =
                decision.status === 'confirmed'
                  ? 'Confirmed'
                  : decision.status === 'unclear'
                    ? 'Unclear'
                    : 'Missing';

              return (
                <li
                  key={decision.key}
                  className={cn(
                    'flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs',
                    chipStyle,
                  )}
                >
                  <span className="truncate font-medium" title={decision.label}>
                    {decision.label}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold">{statusWord}</span>
                </li>
              );
            })}
          </ul>
        </details>
      </section>

      {(warnings.length > 0 || downgradeCount > 0) && (
        <aside
          aria-label="Analysis notices"
          className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7] px-4 py-3 text-sm text-[#85580A] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            {downgradeCount > 0 ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#C58A25] dark:text-amber-300"
                aria-hidden="true"
              />
            ) : (
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-[#C58A25] dark:text-amber-300"
                aria-hidden="true"
              />
            )}
            <ul className="space-y-1">
              {warnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          </div>
        </aside>
      )}
    </div>
  );
}
