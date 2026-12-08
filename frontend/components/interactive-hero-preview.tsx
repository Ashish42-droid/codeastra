'use client';

import { AlertTriangle, ArrowUpRight, CheckCircle2, HelpCircle } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/frontend/lib/cn';

interface InteractiveHeroPreviewProps {
  onLoadSample: () => void;
}

type PreviewId = 'website' | 'modern' | 'quickly' | 'missing';

export function InteractiveHeroPreview({ onLoadSample }: InteractiveHeroPreviewProps) {
  const [selectedId, setSelectedId] = useState<PreviewId>('modern');

  return (
    <div
      aria-label="Interactive product preview"
      className="briefready-fade-up rounded-2xl border border-[#E5EAF1] bg-white p-4 shadow-[0_12px_36px_-16px_rgba(16,29,53,0.12)] sm:p-5 dark:border-slate-800 dark:bg-[#101829]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D65B62]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#C58A25]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#16865D]" aria-hidden="true" />
          <span className="ml-1 text-xs font-semibold text-[#526077] dark:text-slate-300">
            Live Evidence Review Preview
          </span>
        </div>

        <span className="rounded-full border border-[#E5EAF1] bg-[#F7F9FC] px-2.5 py-0.5 text-[11px] font-semibold text-[#101D35] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          0 of 10 decisions confirmed
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-3.5 sm:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[11px] font-bold tracking-wider text-[#526077] uppercase dark:text-slate-400">
            Client Request
          </p>

          <p className="mt-3 text-sm leading-7 font-medium text-[#17243A] dark:text-slate-100">
            Build a{' '}
            <button
              type="button"
              onClick={() => setSelectedId('modern')}
              className={cn(
                'inline rounded-xs border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] px-1 text-[#85580A] transition-shadow focus-visible:outline-2 focus-visible:outline-[#4778E8] dark:bg-amber-950 dark:text-amber-200',
                selectedId === 'modern' && 'ring-2 ring-[#4778E8] ring-offset-1',
              )}
            >
              modern
            </button>{' '}
            <button
              type="button"
              onClick={() => setSelectedId('website')}
              className={cn(
                'inline rounded-xs border-b-2 border-[#16865D] bg-[#E7F5EF] px-1 text-[#0E5E41] transition-shadow focus-visible:outline-2 focus-visible:outline-[#4778E8] dark:bg-emerald-950 dark:text-emerald-200',
                selectedId === 'website' && 'ring-2 ring-[#4778E8] ring-offset-1',
              )}
            >
              website
            </button>{' '}
            <button
              type="button"
              onClick={() => setSelectedId('quickly')}
              className={cn(
                'inline rounded-xs border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] px-1 text-[#85580A] transition-shadow focus-visible:outline-2 focus-visible:outline-[#4778E8] dark:bg-amber-950 dark:text-amber-200',
                selectedId === 'quickly' && 'ring-2 ring-[#4778E8] ring-offset-1',
              )}
            >
              quickly
            </button>
            .
          </p>

          <div className="mt-4 rounded-lg border border-[#E5EAF1] bg-white p-2.5 text-xs text-[#526077] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <span className="font-semibold text-[#17243A] dark:text-slate-100">Brief rule:</span>{' '}
            Unsettled fields stay{' '}
            <strong className="text-[#85580A] dark:text-amber-300">To be confirmed</strong>.
          </div>
        </div>

        <ul className="space-y-2 sm:col-span-7">
          <li
            style={{ animationDelay: '70ms' }}
            onClick={() => setSelectedId('website')}
            className={cn(
              'briefready-fade-up cursor-pointer rounded-xl border p-2.5 transition-colors',
              selectedId === 'website'
                ? 'border-[#4778E8] bg-[#EEF3FD]/40 dark:bg-indigo-950/30'
                : 'border-[#E5EAF1] bg-white hover:border-[#4778E8]/40 dark:border-slate-800 dark:bg-slate-900',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E5E41] dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16865D]" aria-hidden="true" />
                Confirmed
              </span>
              <span className="rounded bg-[#E7F5EF] px-1.5 py-0.5 text-[11px] font-medium text-[#0E5E41] dark:bg-emerald-950 dark:text-emerald-200">
                Cites &ldquo;website&rdquo;
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#17243A] dark:text-slate-100">
              Website &mdash; Deliverable type.
            </p>
          </li>

          <li
            style={{ animationDelay: '150ms' }}
            onClick={() => setSelectedId('modern')}
            className={cn(
              'briefready-fade-up cursor-pointer rounded-xl border p-2.5 transition-colors',
              selectedId === 'modern'
                ? 'border-[#4778E8] bg-[#EEF3FD]/40 dark:bg-indigo-950/30'
                : 'border-[#E5EAF1] bg-white hover:border-[#4778E8]/40 dark:border-slate-800 dark:bg-slate-900',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#85580A] dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 text-[#C58A25]" aria-hidden="true" />
                Unclear
              </span>
              <span className="rounded bg-[#FEF7E7] px-1.5 py-0.5 text-[11px] font-medium text-[#85580A] dark:bg-amber-950 dark:text-amber-200">
                Needs clarification
              </span>
            </div>
            <ul className="mt-1 space-y-0.5 text-xs text-[#17243A] dark:text-slate-100">
              <li>Modern &mdash; Vague design requirement.</li>
              <li>Quickly &mdash; Undefined timeline.</li>
            </ul>
          </li>

          <li
            style={{ animationDelay: '230ms' }}
            onClick={() => setSelectedId('missing')}
            className={cn(
              'briefready-fade-up cursor-pointer rounded-xl border p-2.5 transition-colors',
              selectedId === 'missing'
                ? 'border-[#4778E8] bg-[#EEF3FD]/40 dark:bg-indigo-950/30'
                : 'border-[#E5EAF1] bg-white hover:border-[#4778E8]/40 dark:border-slate-800 dark:bg-slate-900',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9B232B] dark:text-rose-300">
                <HelpCircle className="h-3.5 w-3.5 text-[#D65B62]" aria-hidden="true" />
                Missing
              </span>
              <span className="rounded bg-[#FDF0F1] px-1.5 py-0.5 text-[11px] font-medium text-[#9B232B] dark:bg-rose-950 dark:text-rose-200">
                Marked To be confirmed
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#526077] dark:text-slate-300">
              Number of pages, Required features, Budget, Target audience, Deadline
            </p>
          </li>
        </ul>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
        <span className="text-[11px] text-[#526077] dark:text-slate-400">
          Click highlighted words to inspect linked evidence
        </span>
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#101D35] hover:text-[#2856BD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:text-indigo-300"
        >
          Try this sample live
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
