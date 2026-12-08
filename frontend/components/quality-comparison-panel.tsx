'use client';

export interface QualityComparisonItem {
  id: 'vague' | 'partial' | 'detailed';
  label: string;
  text: string;
  confirmed: number;
  total: number;
  vagueCount: number;
  questionCount: number;
  confirmedQuotes: string[];
}

interface QualityComparisonPanelProps {
  comparisons: readonly QualityComparisonItem[];
  onLoadExample: (text: string) => void;
}

export function QualityComparisonPanel({
  comparisons,
  onLoadExample,
}: QualityComparisonPanelProps) {
  return (
    <section
      aria-label="Sample request quality comparison"
      className="rounded-2xl border border-[#E5EAF1] bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:hidden"
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[#17243A] dark:text-slate-100">
          Request Quality Comparison (Deterministic Rules Baseline)
        </h2>
        <p className="mt-0.5 text-xs text-[#526077] dark:text-slate-300">
          See why vague requests keep fields marked &ldquo;To be confirmed&rdquo; while specific
          requests confirm scope cleanly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {comparisons.map(
          ({ id, label, text, confirmed, total, vagueCount, questionCount, confirmedQuotes }) => {
            const pct = Math.round((confirmed / total) * 100);

            return (
              <div
                key={id}
                data-comparison-card={id}
                className="flex flex-col justify-between rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-4 dark:border-slate-700 dark:bg-slate-800/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#17243A] dark:text-slate-100">
                      {label}
                    </h3>
                    <span className="rounded-full border border-[#E5EAF1] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#101D35] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                      {confirmed} / {total} confirmed
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-[#101D35] dark:bg-indigo-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    &ldquo;{text}&rdquo;
                  </p>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                      <dt className="text-slate-600 dark:text-slate-400">Vague flags</dt>
                      <dd className="font-bold text-slate-900 dark:text-slate-100">{vagueCount}</dd>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                      <dt className="text-slate-600 dark:text-slate-400">Client questions</dt>
                      <dd className="font-bold text-slate-900 dark:text-slate-100">
                        {questionCount}
                      </dd>
                    </div>
                  </dl>

                  {confirmedQuotes.length > 0 && (
                    <p className="mt-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-slate-100">Confirmed:</strong>{' '}
                      {confirmedQuotes.slice(0, 5).join(', ')}
                      {confirmedQuotes.length > 5 ? ` (+${confirmedQuotes.length - 5} more)` : ''}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onLoadExample(text)}
                  className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2559] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:outline-indigo-400"
                >
                  Load into editor
                </button>
              </div>
            );
          },
        )}
      </div>
    </section>
  );
}
