'use client';

import { AlertTriangle, CheckCircle2, Flame, Scale, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { KeyDecisionId } from '@/lib/api/brief-contract';
import {
  formatBudgetAmount,
  simulateIronTriangleMode,
  type IronTriangleAssessment,
  type ScopeModePresetPatch,
  type ScopeWhatIfMode,
  type TriangleAxisState,
} from '@/lib/scoping/iron-triangle';
import { cn } from '@/lib/utils/cn';

interface IronTriangleMeterProps {
  assessment: IronTriangleAssessment;
  compact?: boolean;
  heading?: string;
  onApplyLeverPreset?: ((decisionKey: KeyDecisionId, templateText: string) => void) | undefined;
  onApplyModePresets?:
    | ((
        patches: ScopeModePresetPatch[],
        outOfScopeSuggestions: string[],
        mode: ScopeWhatIfMode,
      ) => void)
    | undefined;
}

const WHAT_IF_MODES: ReadonlyArray<{ id: ScopeWhatIfMode; label: string }> = [
  { id: 'lean', label: 'Lean v1 MVP' },
  { id: 'balanced', label: 'Balanced Build' },
  { id: 'phased', label: 'Phased Roadmap' },
];

const AXIS_PILL_STYLE: Record<TriangleAxisState, string> = {
  stable:
    'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  stretched:
    'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
  overloaded:
    'border-[#F1C4C7] bg-[#FDF0F1] text-[#9B232B] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
};

const AXIS_BAR_FILL: Record<TriangleAxisState, string> = {
  stable: 'bg-[#16865D] dark:bg-emerald-400',
  stretched: 'bg-[#C58A25] dark:bg-amber-400',
  overloaded: 'bg-[#D65B62] dark:bg-rose-400',
};

const AXIS_LABEL: Record<TriangleAxisState, string> = {
  stable: 'Balanced',
  stretched: 'Stretched',
  overloaded: 'Overloaded',
};

export function IronTriangleMeter({
  assessment,
  compact = false,
  heading = 'Iron Triangle · Scope ↔ Time ↔ Budget',
  onApplyLeverPreset,
  onApplyModePresets,
}: IronTriangleMeterProps) {
  const [whatIfMode, setWhatIfMode] = useState<ScopeWhatIfMode>('balanced');
  const simulated = simulateIronTriangleMode(assessment, whatIfMode);
  const isImpossible = simulated.health === 'impossible';
  const isTight = simulated.health === 'tight';
  const triangleStroke = isImpossible ? '#D65B62' : isTight ? '#C58A25' : '#0D5C63';

  return (
    <section
      aria-label="Iron Triangle scope timeline budget balance"
      data-iron-triangle-health={simulated.health}
      data-iron-triangle-mode={whatIfMode}
      className={cn(
        'rounded-2xl border transition-colors',
        compact ? 'p-3.5' : 'p-4 sm:p-5',
        isImpossible
          ? 'border-[#F1C4C7] bg-[#FDF0F1]/75 dark:border-rose-800 dark:bg-rose-950/30'
          : isTight
            ? 'border-[#F2D59B] bg-[#FEF7E7]/75 dark:border-amber-800 dark:bg-amber-950/25'
            : 'border-[#E2E5EB] bg-white dark:border-[#1F2937] dark:bg-[#11161F]',
      )}
    >
      <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
        {/* Lightweight CSS-3D-tilted SVG Triangle Gauge */}
        <div className="flex flex-col items-center justify-center gap-2 md:col-span-4">
          <div
            className="flex w-full flex-col items-center justify-center rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2.5 dark:border-[#1F2937] dark:bg-[#0A0D12]"
            style={{ perspective: '900px' }}
          >
            <div
              className="transition-transform duration-300 motion-reduce:transform-none!"
              style={{
                transform: `rotateZ(${simulated.tiltDeg}deg) rotateX(6deg)`,
              }}
            >
              <svg
                width="136"
                height="92"
                viewBox="0 0 136 92"
                fill="none"
                aria-hidden="true"
                className="overflow-visible"
              >
                <polygon
                  points="68,14 18,78 118,78"
                  stroke={triangleStroke}
                  strokeWidth="2.5"
                  fill="none"
                  strokeLinejoin="round"
                />
                <circle cx="68" cy="14" r="5" fill={triangleStroke} />
                <circle cx="18" cy="78" r="5" fill={triangleStroke} />
                <circle cx="118" cy="78" r="5" fill={triangleStroke} />
                <text
                  x="68"
                  y="6"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="currentColor"
                  className="text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  SCOPE
                </text>
                <text
                  x="18"
                  y="90"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="currentColor"
                  className="text-[#475569] dark:text-[#CBD5E1]"
                >
                  BUDGET
                </text>
                <text
                  x="118"
                  y="90"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="currentColor"
                  className="text-[#475569] dark:text-[#CBD5E1]"
                >
                  TIME
                </text>
              </svg>
            </div>
            <span className="mt-1 font-mono text-[10px] font-bold tracking-wide text-[#475569] uppercase dark:text-[#CBD5E1]">
              {simulated.metrics.scopePoints} pts
              {simulated.metrics.estimatedWeeks !== null
                ? ` · ${simulated.metrics.estimatedWeeks}w`
                : ''}
              {simulated.metrics.budgetLocalMin !== undefined &&
              simulated.metrics.budgetLocalMin !== null &&
              simulated.metrics.currency
                ? ` · ${formatBudgetAmount(simulated.metrics.budgetLocalMin, simulated.metrics.currency)}`
                : simulated.metrics.budgetUsdMin !== null
                  ? ` · $${simulated.metrics.budgetUsdMin.toLocaleString('en-US')}`
                  : ''}
            </span>
          </div>

          <div
            role="group"
            aria-label="What-If scope simulator mode"
            className="grid w-full grid-cols-3 gap-1 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-1 dark:border-[#1F2937] dark:bg-[#0A0D12]"
          >
            {WHAT_IF_MODES.map((m) => {
              const active = whatIfMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWhatIfMode(m.id)}
                  className={cn(
                    'rounded-lg px-1.5 py-1 text-[10px] font-bold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0D5C63]',
                    active
                      ? 'bg-[#0F172A] text-white shadow-2xs dark:bg-[#0D5C63]'
                      : 'text-[#475569] hover:bg-white hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#161C28]',
                  )}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Continuous Load Meters & Clickable Lever Fixes */}
        <div className="space-y-2.5 md:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                {heading}
              </p>
              <h3 className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {simulated.headline}
              </h3>
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                isImpossible
                  ? 'border-[#F1C4C7] bg-[#FDF0F1] text-[#9B232B] dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200'
                  : isTight
                    ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                    : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
              )}
            >
              {isImpossible ? (
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              ) : isTight ? (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isImpossible ? 'Impossible Triangle' : isTight ? 'Tight Trade-off' : 'Balanced'}
            </span>
          </div>

          <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">{simulated.summary}</p>

          {/* 3-Axis Quantitative Load Bars */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              {
                label: 'Scope Load',
                val: simulated.metrics.scopeLoad,
                state: simulated.axes.scope,
              },
              {
                label: 'Time Pressure',
                val: simulated.metrics.timePressure,
                state: simulated.axes.timeline,
              },
              {
                label: 'Budget Pressure',
                val: simulated.metrics.budgetPressure,
                state: simulated.axes.budget,
              },
            ].map((axis) => (
              <div
                key={axis.label}
                className="rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1.5 dark:border-[#1F2937] dark:bg-[#0A0D12]"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[#475569] dark:text-[#CBD5E1]">{axis.label}</span>
                  <span className={cn('rounded border px-1.5 py-0.2', AXIS_PILL_STYLE[axis.state])}>
                    {AXIS_LABEL[axis.state]} ({axis.val})
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E5EB] dark:bg-[#1F2937]">
                  <div
                    className={cn('h-full rounded-full transition-all', AXIS_BAR_FILL[axis.state])}
                    style={{ width: `${axis.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {whatIfMode !== 'balanced' && (
            <div
              data-what-if-preview="true"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#99D5D9] bg-[#E6F4F4]/60 px-3 py-2 text-xs dark:border-[#0D5C63] dark:bg-[#0D5C63]/20"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {simulated.modeTitle}: {simulated.modeSummary}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                  {simulated.recommendedActions.join(' · ')}
                </p>
              </div>
              {onApplyModePresets && simulated.presetPatches.length > 0 && (
                <button
                  type="button"
                  data-apply-mode-presets="true"
                  onClick={() =>
                    onApplyModePresets(
                      simulated.presetPatches,
                      simulated.outOfScopeSuggestions,
                      whatIfMode,
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#0D5C63] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0D5C63] hover:bg-[#FAF9F5] dark:bg-[#0A0D12] dark:text-[#2DD4BF]"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Apply Mode Presets
                </button>
              )}
            </div>
          )}

          {/* Interactive Recommended Levers */}
          <ul className="space-y-1.5 text-xs text-[#0F172A] dark:text-[#CBD5E1]">
            {simulated.levers.map((lever) => (
              <li
                key={lever.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1.5 dark:border-[#1F2937] dark:bg-[#0A0D12]"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    → {lever.label}
                  </span>{' '}
                  <span className="text-[#475569] dark:text-[#CBD5E1]">— {lever.detail}</span>
                </div>
                {onApplyLeverPreset && lever.decisionKey && lever.templateText && (
                  <button
                    type="button"
                    onClick={() => onApplyLeverPreset(lever.decisionKey!, lever.templateText!)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#99D5D9] bg-[#E6F4F4] px-2 py-1 text-[11px] font-bold text-[#0D5C63] hover:bg-[#D5ECEC] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Apply Lever
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
