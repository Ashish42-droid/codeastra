'use client';

import { TBC_TEXT, type ClarifySignOff, type ScopeRevisionDiff } from '@/lib/api/brief-contract';
import { BriefReadyLogo } from '@/components/ui/brand-logo';
import { computeScopeReceiptHashSync, type EditableBriefState } from '@/lib/export/brief-export';

interface PrintBriefSheetProps {
  state: EditableBriefState;
  clarifySignOff?: ClarifySignOff | null | undefined;
  revisionDiff?: ScopeRevisionDiff | null | undefined;
  shareToken?: string | null | undefined;
}

export function PrintBriefSheet({
  state,
  clarifySignOff = null,
  revisionDiff = null,
  shareToken = null,
}: PrintBriefSheetProps) {
  const hashResult = computeScopeReceiptHashSync(state, clarifySignOff);
  const confirmedSections = state.sections.filter(
    (s) => s.status === 'confirmed' && s.value.trim() !== TBC_TEXT,
  );
  const openCount = state.sections.length - confirmedSections.length;

  return (
    <article
      aria-label="Printable mutual kickoff scope receipt"
      className="hidden space-y-3 text-slate-900 print:block"
    >
      <header className="border-b-2 border-slate-900 pb-2.5 break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BriefReadyLogo size={24} variant="print" />
            <p className="font-mono text-xs font-bold tracking-wider text-slate-700 uppercase">
              BriefReady · 1-Page Mutual Kickoff Scope Receipt
            </p>
          </div>
          <span className="font-mono text-[11px] font-semibold text-slate-700">
            Clarity: {state.clarity.confirmed}/{state.clarity.total} ({state.clarity.label})
          </span>
        </div>
        <h1 className="mt-1 text-xl font-bold">{state.title}</h1>
        <div className="mt-2 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px]">
          <span className="font-bold">SHA-256 Integrity Fingerprint:</span> {hashResult.shortHash}{' '}
          <span className="text-slate-600">({hashResult.fullHash})</span>
          {shareToken ? (
            <span className="ml-3 text-slate-600">· Portal: /c/{shareToken}</span>
          ) : null}
        </div>
      </header>

      <section className="space-y-2 break-inside-avoid">
        <h2 className="text-sm font-bold uppercase tracking-wide">
          Confirmed Scope &amp; Verbatim Client Quotes
        </h2>
        {confirmedSections.length === 0 ? (
          <p className="rounded border border-slate-300 px-3 py-2 text-xs text-slate-700">
            No confirmed deliverables locked yet ({openCount} sections preserved as To be
            confirmed).
          </p>
        ) : (
          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            {confirmedSections.map((section) => (
              <div
                key={section.key}
                className="rounded border border-slate-300 px-3 py-2 break-inside-avoid"
              >
                <dt className="font-bold text-slate-900">{section.label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-slate-800">{section.value}</dd>
                {section.quotes.length > 0 && (
                  <dd className="mt-1 font-mono text-[10px] text-slate-600">
                    Quotes: {section.quotes.map((q) => `"${q}"`).join(', ')}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
        {openCount > 0 && confirmedSections.length > 0 && (
          <p className="text-[11px] text-slate-600">
            Open unresolved fields preserved as To be confirmed: {openCount} of{' '}
            {state.sections.length}.
          </p>
        )}
      </section>

      <section className="space-y-1.5 break-inside-avoid">
        <h2 className="text-sm font-bold uppercase tracking-wide">
          Explicitly Out of Scope (Protected v1 Boundaries)
        </h2>
        {(state.outOfScope ?? []).length > 0 ? (
          <ul className="list-disc space-y-0.5 pl-5 text-xs">
            {(state.outOfScope ?? []).map((boundary, idx) => (
              <li key={idx}>{boundary}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-600">No explicit v1 exclusions recorded yet.</p>
        )}
      </section>

      {revisionDiff && (
        <section className="space-y-1 rounded border border-slate-300 px-3 py-2 text-xs break-inside-avoid">
          <h2 className="font-bold uppercase tracking-wide">
            Scope Revision Diff (v{revisionDiff.fromVersion} → v{revisionDiff.toVersion})
          </h2>
          <p>
            Clarity: {revisionDiff.previousConfirmed}/10 → {revisionDiff.nextConfirmed}/10 (
            {revisionDiff.clarityDelta >= 0
              ? `+${revisionDiff.clarityDelta}`
              : revisionDiff.clarityDelta}
            ) · Resolved open questions: {revisionDiff.resolvedQuestions}
          </p>
          {revisionDiff.transitions.length > 0 && (
            <ul className="list-disc pl-4 text-[11px] text-slate-700">
              {revisionDiff.transitions.slice(0, 5).map((t) => (
                <li key={t.decisionKey}>
                  <strong>{t.label}:</strong> {t.fromStatus} → {t.toStatus} ({t.reason})
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="rounded border border-slate-400 px-3 py-2 text-xs break-inside-avoid">
        <h2 className="font-bold uppercase tracking-wide">Client Sign-Off Receipt</h2>
        {clarifySignOff ? (
          <div className="mt-1 space-y-0.5">
            <p>
              <strong>Signed by:</strong> {clarifySignOff.signedBy} · <strong>Timestamp:</strong>{' '}
              {clarifySignOff.signedAt}
            </p>
            {clarifySignOff.note && (
              <p>
                <strong>Note:</strong> {clarifySignOff.note}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-1 text-slate-700">Pending Client Sign-Off</p>
        )}
      </section>

      <footer className="border-t border-slate-300 pt-2 text-[11px] text-slate-600 break-inside-avoid">
        {state.footerNote}
      </footer>
    </article>
  );
}
