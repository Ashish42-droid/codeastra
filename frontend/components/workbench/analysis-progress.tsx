'use client';

import { Check, Loader2, X, Zap } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import type { VagueTermHit } from '@/lib/api/brief-contract';

export type LoadingStageKey = 'guard' | 'rules' | 'llm' | 'verify' | 'gaps' | 'brief';

interface AnalysisProgressProps {
  currentStage: LoadingStageKey;
  statusMessage: string;
  earlyVagueTerms: readonly VagueTermHit[];
  onCancel: () => void;
  onSwitchToInstantRules?: () => void;
}

const PIPELINE_STEPS: { key: LoadingStageKey; label: string }[] = [
  { key: 'rules', label: 'Scanning wording' },
  { key: 'llm', label: 'Extracting requirements' },
  { key: 'verify', label: 'Checking evidence quotes' },
  { key: 'gaps', label: 'Identifying missing decisions' },
  { key: 'brief', label: 'Building project brief' },
];

function resolveStepIndex(stage: LoadingStageKey): number {
  if (stage === 'guard') {
    return 0;
  }
  const idx = PIPELINE_STEPS.findIndex((step) => step.key === stage);
  return idx === -1 ? 0 : idx;
}

export function AnalysisProgress({
  currentStage,
  statusMessage,
  earlyVagueTerms,
  onCancel,
  onSwitchToInstantRules,
}: AnalysisProgressProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentIdx = resolveStepIndex(currentStage);
  const progressPct = Math.round(((currentIdx + 1) / PIPELINE_STEPS.length) * 100);
  const showInstantOption =
    Boolean(onSwitchToInstantRules) && (currentStage === 'llm' || elapsedSeconds >= 2);

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Analysis progress"
        className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1F2937] dark:bg-[#11161F] print:hidden"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div role="status" aria-live="polite" className="flex items-center gap-2.5">
            <Loader2
              className="h-4 w-4 animate-spin text-[#0D5C63] dark:text-[#5EEAD4]"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              {statusMessage}
            </span>
            {elapsedSeconds >= 2 && (
              <span className="text-xs font-medium text-[#475569] tabular-nums dark:text-slate-400">
                ({elapsedSeconds}s)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {earlyVagueTerms.length > 0 && (
              <span className="inline-flex items-center rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-0.5 text-xs font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                Detected {earlyVagueTerms.length} vague term
                {earlyVagueTerms.length === 1 ? '' : 's'} so far
              </span>
            )}

            {showInstantOption && onSwitchToInstantRules && (
              <button
                type="button"
                onClick={onSwitchToInstantRules}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0D5C63]/40 bg-[#E6F4F4] px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-[#D5ECEC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#5EEAD4] dark:hover:bg-[#0D5C63]/50"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Use instant rules-only now
              </button>
            )}

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-[#FAF9F5] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E5EB] dark:bg-slate-800">
          <motion.div
            className="h-full rounded-full bg-[#0D5C63] dark:bg-[#2DD4BF]"
            initial={{ width: '12%' }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        {earlyVagueTerms.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[#475569] dark:text-slate-300">
              Early vague wording spotted:
            </span>
            {earlyVagueTerms.slice(0, 6).map((hit) => (
              <span
                key={hit.id}
                className="rounded-md border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 font-medium text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
              >
                &ldquo;{hit.quote}&rdquo;
              </span>
            ))}
          </div>
        )}

        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          {PIPELINE_STEPS.map((stage, idx) => {
            const isComplete = idx < currentIdx;
            const isCurrent = idx === currentIdx;
            return (
              <li
                key={stage.key}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
                  isComplete &&
                    'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
                  isCurrent &&
                    'border-[#0D5C63] bg-[#E6F4F4]/60 text-[#0F172A] dark:border-[#0D5C63] dark:bg-slate-800 dark:text-[#5EEAD4]',
                  !isComplete &&
                    !isCurrent &&
                    'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#94A3B8]',
                )}
              >
                {isComplete ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-[#16865D] dark:text-emerald-300"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      isCurrent
                        ? 'animate-pulse bg-[#0D5C63] dark:bg-[#2DD4BF]'
                        : 'bg-slate-300 dark:bg-slate-600',
                    )}
                  />
                )}
                <span>{stage.label}</span>
              </li>
            );
          })}
        </ol>

        <div className="grid grid-cols-1 gap-4 pt-1 lg:grid-cols-12" aria-hidden="true">
          <div className="space-y-3 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 lg:col-span-5 dark:border-[#1F2937] dark:bg-[#0A0D12]">
            <div className="h-4 w-40 animate-pulse rounded bg-[#E2E5EB] dark:bg-slate-700" />
            <div className="h-24 w-full animate-pulse rounded-lg bg-[#E2E5EB] dark:bg-slate-700" />
          </div>
          <div className="space-y-3 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 lg:col-span-7 dark:border-[#1F2937] dark:bg-[#0A0D12]">
            <div className="h-9 w-full animate-pulse rounded-lg bg-[#E2E5EB] dark:bg-slate-700" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-[#E2E5EB] dark:bg-slate-700" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-[#E2E5EB] dark:bg-slate-700" />
          </div>
        </div>
      </motion.section>
    </MotionConfig>
  );
}
