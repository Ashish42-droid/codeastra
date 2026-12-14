'use client';

import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileCheck2,
  GitCompareArrows,
  History,
  Info,
  MessageSquareMore,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { IronTriangleMeter } from '@/components/ui/iron-triangle-meter';
import { ExpectationMirror } from '@/components/workbench/expectation-mirror';
import { evaluateAnalysisIronTriangle } from '@/lib/scoping/iron-triangle';
import { cn } from '@/lib/utils/cn';
import type {
  AnalyzeResponse,
  ChronologicalOverride,
  ClaritySummary,
  FeasibilityWarning,
  KeyDecisionStatus,
  ScopeRevisionDiff,
} from '@/lib/api/brief-contract';

export interface ClarityDeltaInfo {
  previousConfirmed: number;
  nextConfirmed: number;
  newlyConfirmedLabels: string[];
  appliedAnswersCount: number;
}

interface AnalysisBannersProps {
  analysis?: AnalyzeResponse;
  clarity: ClaritySummary;
  mode: 'ai' | 'rules-only';
  warnings: readonly string[];
  downgradeCount: number;
  redactionCounts: { emails: number; phones: number } | null;
  clarityDelta?: ClarityDeltaInfo | null;
  revisionDiff?: ScopeRevisionDiff | null;
  overrides?: readonly ChronologicalOverride[];
  feasibilityWarnings?: readonly FeasibilityWarning[];
  onSelectDecision?: (decision: KeyDecisionStatus) => void;
  onJumpToQuestions?: () => void;
  onJumpToBrief?: () => void;
}

const STATUS_BADGE_MAP: Record<'confirmed' | 'unclear' | 'missing', string> = {
  confirmed:
    'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  unclear:
    'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
  missing:
    'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]',
};

function formatStatusLabel(status: 'confirmed' | 'unclear' | 'missing'): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function AnalysisBanners({
  analysis,
  clarity,
  mode,
  warnings,
  downgradeCount,
  redactionCounts,
  clarityDelta,
  revisionDiff,
  overrides = [],
  feasibilityWarnings = [],
  onSelectDecision,
  onJumpToQuestions,
  onJumpToBrief,
}: AnalysisBannersProps) {
  const [decisionsExpanded, setDecisionsExpanded] = useState(true);
  const barWidthPct = Math.round((clarity.confirmed / clarity.total) * 100);
  const remaining = clarity.total - clarity.confirmed;
  const deltaDiff = revisionDiff
    ? revisionDiff.clarityDelta
    : clarityDelta
      ? clarityDelta.nextConfirmed - clarityDelta.previousConfirmed
      : 0;

  return (
    <div className="space-y-3 print:hidden">
      <section
        aria-label="Request clarity score"
        className="rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
              Clarity Score
            </p>
            <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {clarity.label}
            </h2>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
              {clarity.confirmed} confirmed, {remaining} open. Click any pill below to inspect or
              resolve.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {redactionCounts && (redactionCounts.emails > 0 || redactionCounts.phones > 0) && (
              <span className="inline-flex items-center rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]">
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
                  : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]',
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
          className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E5EB] dark:bg-[#1F2937]"
        >
          <motion.div
            className="h-full rounded-full bg-[#0F172A] dark:bg-[#2DD4BF]"
            initial={{ width: 0 }}
            animate={{ width: `${barWidthPct}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        <div className="mt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDecisionsExpanded((prev) => !prev)}
              aria-expanded={decisionsExpanded}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] hover:text-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:text-[#CBD5E1] dark:hover:text-[#2DD4BF]"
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
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-semibold text-white transition-transform hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC] dark:hover:bg-[#1F2937]"
                >
                  <FileCheck2 className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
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
                      : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] hover:bg-[#F1F5F9] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1] dark:hover:bg-[#1F2937]';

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
                        'flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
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

      {analysis && (
        <>
          <ExpectationMirror analysis={analysis} />
          <IronTriangleMeter assessment={evaluateAnalysisIronTriangle(analysis)} />
        </>
      )}

      {(revisionDiff || clarityDelta) && (
        <section
          role="status"
          aria-label="Follow-up clarity progress"
          className={cn(
            'rounded-xl border px-4 py-3.5 text-sm',
            deltaDiff > 0
              ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'border-[#CBD5E1] bg-[#EEF2F8] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              {revisionDiff ? (
                <GitCompareArrows className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <div>
                {revisionDiff ? (
                  <span>
                    <strong>
                      Scope Revision v{revisionDiff.fromVersion} → v{revisionDiff.toVersion}:{' '}
                      {revisionDiff.previousConfirmed}/10 → {revisionDiff.nextConfirmed}/10 (
                      {revisionDiff.clarityDelta >= 0
                        ? `+${revisionDiff.clarityDelta}`
                        : revisionDiff.clarityDelta}{' '}
                      Clarity Score)
                    </strong>
                    {revisionDiff.resolvedQuestions > 0 && (
                      <> · {revisionDiff.resolvedQuestions} open question(s) resolved</>
                    )}
                  </span>
                ) : clarityDelta && deltaDiff > 0 ? (
                  <span>
                    <strong>
                      Clarity improved: {clarityDelta.previousConfirmed}/10 →{' '}
                      {clarityDelta.nextConfirmed}/10 (+{deltaDiff} confirmed)
                    </strong>
                    {clarityDelta.newlyConfirmedLabels.length > 0 && (
                      <> — Locked in: {clarityDelta.newlyConfirmedLabels.join(', ')}.</>
                    )}
                  </span>
                ) : clarityDelta ? (
                  <span>
                    <strong>
                      {clarityDelta.appliedAnswersCount} follow-up answer
                      {clarityDelta.appliedAnswersCount === 1 ? '' : 's'} appended
                    </strong>{' '}
                    — clarity remains {clarityDelta.nextConfirmed}/10. Use concrete numbers, dates,
                    or named tools to lock remaining fields.
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {revisionDiff && revisionDiff.transitions.length > 0 && (
            <ul
              aria-label="Scope revision decision transitions"
              className="mt-2.5 space-y-1.5 border-t border-current/15 pt-2.5 text-xs"
            >
              {revisionDiff.transitions.map((t) => (
                <li
                  key={t.decisionKey}
                  className="flex flex-wrap items-center gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[#0F172A] dark:bg-slate-900/70 dark:text-slate-100"
                >
                  <span className="font-semibold">{t.label}:</span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      STATUS_BADGE_MAP[t.fromStatus],
                    )}
                  >
                    {formatStatusLabel(t.fromStatus)}
                  </span>
                  <span aria-hidden="true">→</span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      STATUS_BADGE_MAP[t.toStatus],
                    )}
                  >
                    {formatStatusLabel(t.toStatus)}
                  </span>
                  <span className="text-[#475569] dark:text-slate-300">{t.reason}</span>
                  {t.evidenceQuote && (
                    <span className="font-medium text-[#0E5E41] dark:text-emerald-300">
                      &ldquo;{t.evidenceQuote}&rdquo;
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {overrides.length > 0 && (
        <aside
          aria-label="Chronological override ledger"
          className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4] px-4 py-3 text-xs text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-[#2DD4BF]"
        >
          <div className="flex items-start gap-2.5">
            <History className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63] dark:text-[#2DD4BF]" />
            <div className="space-y-1">
              <p className="font-semibold">
                Chronological Override Ledger ({overrides.length} update
                {overrides.length === 1 ? '' : 's'} resolved without contradiction penalty)
              </p>
              <ul className="space-y-1">
                {overrides.map((ov) => (
                  <li key={ov.id}>
                    <span className="line-through opacity-75">
                      &ldquo;{ov.previousQuote}&rdquo;
                    </span>{' '}
                    → <strong>&ldquo;{ov.replacementQuote}&rdquo;</strong> — {ov.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      )}

      {feasibilityWarnings.length > 0 &&
        (() => {
          const hasHighRisk = feasibilityWarnings.some((fw) => fw.severity === 'high');
          return (
            <aside
              aria-label="Cross-slot feasibility checks"
              data-feasibility-severity={hasHighRisk ? 'high' : 'medium'}
              className={
                hasHighRisk
                  ? 'rounded-xl border border-[#F1C4C7] bg-[#FDF0F1] px-4 py-3 text-xs text-[#9B232B] dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100'
                  : 'rounded-xl border border-[#F2D59B] bg-[#FEF7E7] px-4 py-3 text-xs text-[#85580A] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100'
              }
            >
              <div className="flex items-start gap-2.5">
                {hasHighRisk ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C58A25] dark:text-amber-300"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    Scope × Budget × Timeline Feasibility Checks ({feasibilityWarnings.length})
                  </p>
                  <ul className="space-y-1">
                    {feasibilityWarnings.map((fw) => (
                      <li key={fw.id}>
                        <span
                          className={
                            fw.severity === 'high'
                              ? 'mr-1.5 rounded border border-[#F1C4C7] bg-white/60 px-1.5 py-0.5 text-[10px] font-bold text-[#9B232B] uppercase dark:border-rose-700 dark:bg-rose-900/50 dark:text-rose-100'
                              : 'mr-1.5 rounded border border-[#F2D59B] bg-white/60 px-1.5 py-0.5 text-[10px] font-bold text-[#85580A] uppercase dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100'
                          }
                        >
                          {fw.severity}
                        </span>
                        <strong>{fw.title}:</strong> {fw.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </aside>
          );
        })()}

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
