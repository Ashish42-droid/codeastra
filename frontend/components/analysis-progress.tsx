'use client';

import { Check, Loader2 } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { cn } from '@/frontend/lib/cn';
import type { VagueTermHit } from '@/backend/schemas/brief';

export type LoadingStageKey = 'guard' | 'rules' | 'llm' | 'verify' | 'gaps' | 'brief';

interface AnalysisProgressProps {
  currentStage: LoadingStageKey;
  statusMessage: string;
  earlyVagueTerms: readonly VagueTermHit[];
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
}: AnalysisProgressProps) {
  const currentIdx = resolveStepIndex(currentStage);
  const progressPct = Math.round(((currentIdx + 1) / PIPELINE_STEPS.length) * 100);

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Analysis progress"
        className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#101829] print:hidden"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div role="status" aria-live="polite" className="flex items-center gap-2.5">
            <Loader2
              className="h-4 w-4 animate-spin text-[#4778E8] dark:text-indigo-300"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-[#101D35] dark:text-slate-100">
              {statusMessage}
            </span>
          </div>

          {earlyVagueTerms.length > 0 && (
            <span className="inline-flex items-center rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-0.5 text-xs font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
              Detected {earlyVagueTerms.length} vague term{earlyVagueTerms.length === 1 ? '' : 's'}{' '}
              so far
            </span>
          )}
        </div>

        {/* Real stage-driven progress hairline */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-800">
          <motion.div
            className="h-full rounded-full bg-[#4778E8] dark:bg-indigo-400"
            initial={{ width: '12%' }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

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
                    'border-[#4778E8] bg-[#EEF3FD]/60 text-[#101D35] dark:border-indigo-500 dark:bg-slate-800 dark:text-indigo-200',
                  !isComplete &&
                    !isCurrent &&
                    'border-[#E5EAF1] bg-[#F7F9FC] text-[#526077] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400',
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
                        ? 'animate-pulse bg-[#4778E8] dark:bg-indigo-400'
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
          <div className="space-y-3 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="h-4 w-40 animate-pulse rounded bg-[#E5EAF1] dark:bg-slate-700" />
            <div className="h-24 w-full animate-pulse rounded-lg bg-[#E5EAF1] dark:bg-slate-700" />
          </div>
          <div className="space-y-3 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="h-9 w-full animate-pulse rounded-lg bg-[#E5EAF1] dark:bg-slate-700" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-[#E5EAF1] dark:bg-slate-700" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-[#E5EAF1] dark:bg-slate-700" />
          </div>
        </div>
      </motion.section>
    </MotionConfig>
  );
}
