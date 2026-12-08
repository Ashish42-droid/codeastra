'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { cn } from '@/frontend/lib/cn';
import type { BriefSectionKey, EditableBriefState } from '@/frontend/lib/export';
import { TBC_TEXT } from '@/backend/pipeline/constants';

interface BriefEditorPanelProps {
  state: EditableBriefState;
  onTitleChange: (title: string) => void;
  onSectionChange: (key: BriefSectionKey, value: string) => void;
}

export function BriefEditorPanel({ state, onTitleChange, onSectionChange }: BriefEditorPanelProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] px-4 py-3 text-xs leading-relaxed text-[#526077] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
        Draft fields only include{' '}
        <strong className="text-[#17243A] dark:text-white">Confirmed</strong> facts from verified
        quotes. Unresolved decisions stay clearly marked as{' '}
        <strong className="text-[#85580A] dark:text-amber-300">{TBC_TEXT}</strong> until confirmed
        by your client.
      </div>

      <div>
        <label
          htmlFor="brief-title-input"
          className="block text-xs font-semibold tracking-wider text-[#526077] uppercase dark:text-slate-300"
        >
          Brief Title
        </label>
        <input
          id="brief-title-input"
          type="text"
          value={state.title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-[#E5EAF1] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#17243A] transition-colors focus-visible:border-[#4778E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-indigo-400"
        />
      </div>

      <div className="space-y-3">
        {state.sections.map((section) => {
          const isUnresolved = section.status === 'to_be_confirmed';
          const isStillTbc = section.value.trim() === TBC_TEXT;
          const inputId = `brief-section-${section.key}`;

          return (
            <div
              key={section.key}
              data-brief-field={section.key}
              data-field-status={section.status}
              className={cn(
                'rounded-xl border p-4 transition-colors',
                isUnresolved
                  ? 'border-dashed border-[#F2D59B] bg-[#FEF7E7]/50 dark:border-amber-700 dark:bg-amber-950/30'
                  : 'border-[#B7DFCE] bg-white dark:border-emerald-700 dark:bg-slate-900',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-sm font-semibold text-[#17243A] dark:text-slate-100"
                >
                  {section.label}
                </label>

                <div className="flex items-center gap-2">
                  {isUnresolved && !isStillTbc && (
                    <button
                      type="button"
                      onClick={() => onSectionChange(section.key, TBC_TEXT)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 py-1 text-xs font-medium text-[#17243A] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset to TBC
                    </button>
                  )}

                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                      isUnresolved
                        ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                        : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
                    )}
                  >
                    {isUnresolved ? 'To be confirmed' : 'Confirmed fact'}
                  </span>
                </div>
              </div>

              <textarea
                id={inputId}
                rows={2}
                value={section.value}
                onChange={(e) => onSectionChange(section.key, e.target.value)}
                className={cn(
                  'mt-2.5 w-full resize-y rounded-lg border px-3 py-2 text-sm leading-relaxed text-[#17243A] transition-colors focus-visible:border-[#4778E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-indigo-400',
                  isUnresolved
                    ? 'border-[#F2D59B] bg-white font-medium text-[#85580A] dark:border-amber-700 dark:text-amber-200'
                    : 'border-[#E5EAF1] bg-white dark:border-slate-700',
                )}
              />

              {section.quotes.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {section.quotes.map((quote, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-[#B7DFCE] bg-[#E7F5EF] px-2 py-0.5 text-xs font-medium text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      Cites: &ldquo;{quote}&rdquo;
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {state.needsClarification.length > 0 && (
        <section
          aria-labelledby="needs-clarification-heading"
          className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7] p-4 dark:border-amber-700 dark:bg-amber-950/50"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-[#C58A25] dark:text-amber-300"
              aria-hidden="true"
            />
            <h3
              id="needs-clarification-heading"
              className="text-sm font-semibold text-[#85580A] dark:text-amber-200"
            >
              Needs Clarification (Not Confirmed)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#85580A] dark:text-amber-100">
            Vague client phrases are kept here separately and are never promoted into confirmed
            scope above.
          </p>
          <ul className="mt-2.5 space-y-2 text-xs text-[#17243A] dark:text-slate-100">
            {state.needsClarification.map((note) => (
              <li
                key={note.id}
                className="rounded-lg border border-[#F2D59B] bg-white p-2.5 dark:border-amber-800 dark:bg-slate-900"
              >
                <p className="font-semibold text-[#17243A] dark:text-slate-100">
                  &ldquo;{note.quote}&rdquo;
                </p>
                <p className="mt-0.5 text-[#526077] dark:text-slate-300">{note.why_vague}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="border-t border-[#E5EAF1] pt-3 text-xs font-medium text-[#526077] dark:border-slate-800 dark:text-slate-300">
        {state.footerNote}
      </p>
    </div>
  );
}
