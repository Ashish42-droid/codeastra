'use client';

import { Eye, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AnalyzeResponse } from '@/lib/api/brief-contract';
import { buildExpectationAudit } from '@/lib/scoping/expectation-audit';

interface ExpectationMirrorProps {
  analysis: AnalyzeResponse;
}

const DECOY_REASON_LABELS: Record<string, string> = {
  fenced_code_block: 'Fenced code block',
  inline_code: 'Inline code span',
  html_tag: 'HTML/XML tag',
  script_or_xml_block: 'Script/XML tag injection',
  source_code_block: 'JS/TS declaration block',
  prompt_injection_quote: 'Fake-quote injection',
};

export function ExpectationMirror({ analysis }: ExpectationMirrorProps) {
  const audit = buildExpectationAudit(analysis);

  return (
    <section
      aria-label="Client Illusion versus Builder Reality Mirror"
      className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-4 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F] print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EB] pb-2.5 dark:border-[#1F2937]">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Client Illusion vs. Builder Reality Matrix
          </h3>
        </div>
        <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#85580A] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          {audit.exposurePct}% Unscoped Assumption Exposure
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Left: What the Client Thinks They Ordered */}
        <div className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7]/65 p-3.5 dark:border-amber-800 dark:bg-amber-950/25">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#85580A] uppercase dark:text-amber-300">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              What the Client Thinks They Ordered
            </p>
            <span className="rounded-full border border-[#F2D59B] bg-white px-2 py-0.5 text-[11px] font-bold text-[#85580A] dark:border-amber-700 dark:bg-[#11161F] dark:text-amber-200">
              {audit.vagueSignals.length} vague signal{audit.vagueSignals.length === 1 ? '' : 's'}
            </span>
          </div>

          <p className="mt-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {audit.deliverableSummary}
          </p>

          {audit.vagueSignals.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {audit.vagueSignals.slice(0, 6).map((q) => (
                <span
                  key={q}
                  className="rounded-md border border-[#F2D59B] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#85580A] dark:border-amber-700 dark:bg-[#11161F] dark:text-amber-200"
                >
                  &ldquo;{q}&rdquo;
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right: What Engineering Can Prove Today */}
        <div className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/55 p-3.5 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              What Engineering Can Prove Today
            </p>
            <span className="rounded-full border border-[#B7DFCE] bg-[#E7F5EF] px-2 py-0.5 text-[11px] font-bold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              Zero guesses allowed
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-[#E2E5EB] bg-white px-2 py-2 dark:border-[#1F2937] dark:bg-[#11161F]">
              <p className="text-base font-extrabold text-[#0E5E41] dark:text-emerald-300">
                {audit.confirmedCount}/{audit.totalDecisions}
              </p>
              <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Confirmed
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E5EB] bg-white px-2 py-2 dark:border-[#1F2937] dark:bg-[#11161F]">
              <p className="text-base font-extrabold text-[#85580A] dark:text-amber-300">
                {audit.sealedSlotsCount}
              </p>
              <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Sealed TBC
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E5EB] bg-white px-2 py-2 dark:border-[#1F2937] dark:bg-[#11161F]">
              <p className="text-base font-extrabold text-[#9B232B] dark:text-rose-300">
                {audit.decoyTelemetry.maskedCount + analysis.feasibilityWarnings.length}
              </p>
              <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Decoys/Clashes
              </p>
            </div>
          </div>

          {audit.decoyTelemetry.maskedCount > 0 && (
            <div
              data-decoy-telemetry="true"
              className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#F1C4C7] bg-[#FDF0F1] px-2.5 py-1.5 text-[11px] font-medium text-[#9B232B] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Quarantined {audit.decoyTelemetry.maskedCount} decoy span(s):</strong>{' '}
                {audit.decoyTelemetry.reasons.map((r) => DECOY_REASON_LABELS[r] ?? r).join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Slot-by-Slot Divergence Pairs */}
      {audit.divergencePairs.length > 0 && (
        <ul aria-label="Slot-level expectation divergence pairs" className="space-y-1.5 text-xs">
          {audit.divergencePairs.map((pair) => (
            <li
              key={pair.id}
              className="grid grid-cols-1 gap-1.5 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 md:grid-cols-12 dark:border-[#1F2937] dark:bg-[#0A0D12]"
            >
              <span className="font-bold text-[#0F172A] md:col-span-3 dark:text-[#F8FAFC]">
                {pair.slotLabel}
              </span>
              <span className="text-[#85580A] md:col-span-5 dark:text-amber-200">
                {pair.clientAssumes}
              </span>
              <span className="font-medium text-[#0D5C63] md:col-span-4 dark:text-[#2DD4BF]">
                {pair.engineeringProof}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
