'use client';

import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileCheck2,
  Info,
  MessageSquareMore,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { ClaritySummary, KeyDecisionStatus } from '@/lib/brief-contract';

export interface ClarityDeltaInfo {
  previousConfirmed: number;
  nextConfirmed: number;
  newlyConfirmedLabels: string[];
  appliedAnswersCount: number;
}

interface AnalysisBannersProps {
  clarity: ClaritySummary;
  mode: 'ai' | 'rules-only';
  warnings: readonly string[];
  downgradeCount: number;
  redactionCounts: { emails: number; phones: number } | null;
  clarityDelta?: ClarityDeltaInfo | null;
  onSelectDecision?: (decision: KeyDecisionStatus) => void;
  onJumpToQuestions?: () => void;
  onJumpToBrief?: () => void;
}

export function AnalysisBanners({
  clarity,
  mode,
  warnings,
  downgradeCount,
  redactionCounts,
  clarityDelta,
  onSelectDecision,
  onJumpToQuestions,
  onJumpToBrief,
}: AnalysisBannersProps) {
  const [decisionsExpanded, setDecisionsExpanded] = useState(true);
  const barWidthPct = Math.round((clarity.confirmed / clarity.total) * 100);
  const remaining = clarity.total - clarity.confirmed;
  const deltaDiff = clarityDelta ? clarityDelta.nextConfirmed - clarityDelta.previousConfirmed : 0;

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
              decisions. Click any pill below to jump directly to its brief slot or client question.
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

        <div className="mt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDecisionsExpanded((prev) => !prev)}
              aria-expanded={decisionsExpanded}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#182B49] hover:text-[#2856BD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:text-indigo-300"
            >
              {decisionsExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              10 key decisions breakdown ({clarity.confirmed} confirmed, {remaining} open)
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {remaining > 0 && onJumpToQuestions && (
                <button
                  type="button"
                  onClick={onJumpToQuestions}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#101D35] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#182B49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-indigo-700 dark:hover:bg-indigo-600"
                >
                  <MessageSquareMore className="h-3.5 w-3.5" aria-hidden="true" />
                  Answer {remaining} open decision{remaining === 1 ? '' : 's'}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {onJumpToBrief && (
                <button
                  type="button"
                  onClick={onJumpToBrief}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 py-1 text-xs font-semibold text-[#17243A] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <FileCheck2 className="h-3.5 w-3.5 text-[#2856BD] dark:text-indigo-300" />
                  Review Draft Brief
                </button>
              )}
            </div>
          </div>

          {decisionsExpanded && (
            <ul
              aria-label="10 key decisions status"
              className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
            >
              {clarity.decisions.map((decision) => {
                const chipStyle =
                  decision.status === 'confirmed'
                    ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] hover:bg-[#D5EDE3] dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-900'
                    : decision.status === 'unclear'
                      ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] hover:bg-[#FCECC8] dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900'
                      : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#526077] hover:bg-[#EEF2F8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';

                const statusWord =
                  decision.status === 'confirmed'
                    ? 'Confirmed'
                    : decision.status === 'unclear'
                      ? 'Unclear'
                      : 'Missing';

                return (
                  <li key={decision.key}>
                    <button
                      type="button"
                      onClick={() => onSelectDecision?.(decision)}
                      title={`${decision.label}: ${statusWord}. Click to jump to ${decision.status === 'confirmed' ? 'Project Brief' : 'Client Questions'}.`}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8]',
                        chipStyle,
                      )}
                    >
                      <span className="truncate font-medium">{decision.label}</span>
                      <span className="sr-only">: </span>
                      <span className="shrink-0 text-[11px] font-semibold">{statusWord}</span>
                      <span className="sr-only">
                        . Jump to{' '}
                        {decision.status === 'confirmed' ? 'Project Brief' : 'Client Questions'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {clarityDelta && (
        <div
          role="status"
          aria-label="Follow-up clarity progress"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm',
            deltaDiff > 0
              ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'border-[#CBD5E1] bg-[#EEF2F8] text-[#17243A] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200',
          )}
        >
          <div className="flex items-start gap-2.5">
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              {deltaDiff > 0 ? (
                <span>
                  <strong>
                    Clarity improved: {clarityDelta.previousConfirmed}/10 →{' '}
                    {clarityDelta.nextConfirmed}/10 (+{deltaDiff} confirmed)
                  </strong>
                  {clarityDelta.newlyConfirmedLabels.length > 0 && (
                    <> — Locked in: {clarityDelta.newlyConfirmedLabels.join(', ')}.</>
                  )}
                </span>
              ) : (
                <span>
                  <strong>
                    {clarityDelta.appliedAnswersCount} follow-up answer
                    {clarityDelta.appliedAnswersCount === 1 ? '' : 's'} appended
                  </strong>{' '}
                  — clarity remains {clarityDelta.nextConfirmed}/10. Use concrete numbers, dates, or
                  named tools to lock remaining fields.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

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
