'use client';

import { Check, Sparkles, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { ClientQuestion } from '@/lib/api/brief-contract';
import { getQuestionOptionChart } from '@/lib/scoping/option-charts';

interface OptionChartSelectorProps {
  question: ClientQuestion;
  currentValue: string;
  onSelectTemplate: (text: string) => void;
  disabled?: boolean;
}

/**
 * Shared clickable Option Chart + Answer Template selector rendered in both
 * the builder's Questions tab and the /c/[token] Client Clarification Portal.
 */
export function OptionChartSelector({
  question,
  currentValue,
  onSelectTemplate,
  disabled = false,
}: OptionChartSelectorProps) {
  const chart = getQuestionOptionChart(question);

  return (
    <div
      data-option-chart={chart.chartKey}
      className="mt-2.5 rounded-xl border border-[#E2E5EB] bg-white p-3 dark:border-[#1F2937] dark:bg-[#11161F]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#2DD4BF]">
          <Sparkles className="h-3 w-3 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
          {chart.title}
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelectTemplate(chart.customTemplate)}
          className="inline-flex items-center gap-1 rounded-md border border-[#E2E5EB] bg-[#FAF9F5] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-[#0D5C63]/50 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]"
        >
          <Wand2 className="h-3 w-3 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
          Custom template
        </button>
      </div>

      <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">{chart.helperTip}</p>

      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {chart.presets.map((preset) => {
          const selected = currentValue.trim() === preset.templateText.trim();
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onSelectTemplate(preset.templateText)}
              className={cn(
                'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-all duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50',
                selected
                  ? '-translate-y-0.5 border-[#0F172A] bg-[#0F172A] text-white shadow-xs dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                  : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#0F172A] hover:border-[#0D5C63]/50 hover:bg-white dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/50',
              )}
            >
              <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold">
                <span>{preset.label}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              </span>
              <span
                className={cn(
                  'mt-0.5 text-[11px] leading-snug',
                  selected ? 'text-white/90' : 'text-[#475569] dark:text-[#CBD5E1]',
                )}
              >
                {preset.hint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
