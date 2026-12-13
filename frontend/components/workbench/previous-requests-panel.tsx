'use client';

import { History, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { SavedRequestEntry } from '@/lib/scoping/history';

interface PreviousRequestsPanelProps {
  entries: readonly SavedRequestEntry[];
  onLoadFull: (entry: SavedRequestEntry) => void;
  onReanalyzeEntry?: (entry: SavedRequestEntry) => void;
  onLoadOriginalOnly: (entry: SavedRequestEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

function formatSavedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function PreviousRequestsPanel({
  entries,
  onLoadFull,
  onReanalyzeEntry,
  onLoadOriginalOnly,
  onDeleteEntry,
  onClearAll,
}: PreviousRequestsPanelProps) {
  return (
    <section
      aria-label="Previous client requests"
      className="rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F] print:hidden"
    >
      <div className="flex flex-col gap-3 border-b border-[#E2E5EB] pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1F2937]">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0F172A] dark:text-[#5EEAD4]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Previous Client Requests ({entries.length})
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-300">
            Saved only in this browser&apos;s local storage — never uploaded to a server database.
            Original requests stay separate from follow-up answers.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#F1C4C7] bg-[#FDF0F1] px-3 py-1.5 text-xs font-semibold text-[#9B232B] hover:bg-[#fae2e4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 dark:hover:bg-rose-900"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear all history
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
          No previous client requests saved yet. Analyse a request below and it will be preserved
          here.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              data-saved-request-id={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {entry.title}
                  </h3>
                  <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-900 dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC]">
                    {entry.clarityLabel}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      entry.mode === 'ai'
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                        : 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
                    )}
                  >
                    {entry.mode === 'ai' ? 'AI Verified' : 'Rules-Only'}
                  </span>
                  {entry.followUps.length > 0 && (
                    <span className="rounded-full border border-[#99D5D9] bg-[#E6F4F4] px-2 py-0.5 text-[11px] font-semibold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#5EEAD4]">
                      {entry.followUps.length} follow-up answer
                      {entry.followUps.length === 1 ? '' : 's'}
                    </span>
                  )}
                  {entry.cachedAnalysis && entry.cachedEditableState && (
                    <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                      Saved brief ready offline
                    </span>
                  )}
                </div>

                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {formatSavedTime(entry.updatedAt)}
                </span>
              </div>

              <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-[#1F2937] dark:bg-[#0A0D12]">
                <p className="text-[11px] font-bold tracking-wide text-slate-600 uppercase dark:text-slate-400">
                  Original Client Wording (Saved Unchanged)
                </p>
                <p className="mt-1 line-clamp-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-900 dark:text-slate-100">
                  {entry.originalRequest}
                </p>
              </div>

              {entry.followUps.length > 0 && (
                <div className="mt-2 rounded-lg border border-[#99D5D9] bg-[#E6F4F4]/60 p-2.5 text-xs text-slate-800 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-slate-200">
                  <p className="font-semibold text-[#0D5C63] dark:text-[#5EEAD4]">
                    Recorded Follow-up Answers:
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {entry.followUps.map((f, idx) => (
                      <li key={idx}>
                        <strong>{f.label}:</strong> {f.answer}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLoadFull(entry)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {entry.followUps.length > 0 ? 'Re-open with follow-ups' : 'Re-open request'}
                </button>
                {entry.cachedAnalysis && entry.cachedEditableState && onReanalyzeEntry && (
                  <button
                    type="button"
                    onClick={() => onReanalyzeEntry(entry)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:hover:bg-[#11161F]"
                  >
                    Re-run fresh
                  </button>
                )}
                {entry.followUps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onLoadOriginalOnly(entry)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:hover:bg-[#11161F]"
                  >
                    Load original only
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Delete saved request ${entry.title}`}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#CBD5E1] dark:hover:bg-rose-950 dark:hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
