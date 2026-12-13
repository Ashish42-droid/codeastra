'use client';

import type { EditableBriefState } from '@/lib/export/brief-export';

interface PrintBriefSheetProps {
  state: EditableBriefState;
}

export function PrintBriefSheet({ state }: PrintBriefSheetProps) {
  return (
    <article
      aria-label="Printable brief summary"
      className="hidden space-y-6 text-slate-900 print:block"
    >
      <header className="border-b border-slate-300 pb-3">
        <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
          BriefReady Draft Brief
        </p>
        <h1 className="mt-1 text-2xl font-bold">{state.title}</h1>
        <p className="mt-1 text-sm text-slate-700">Clarity: {state.clarity.label}</p>
      </header>

      <section className="space-y-2">
        <h2 className="text-base font-bold">Project Brief (Confirmed Facts Only)</h2>
        <dl className="space-y-2 text-sm">
          {state.sections.map((section) => (
            <div
              key={section.key}
              className="rounded border border-slate-300 px-3 py-2 break-inside-avoid"
            >
              <dt className="font-semibold">
                {section.label}{' '}
                <span className="font-normal text-slate-600">
                  ({section.status === 'confirmed' ? 'Confirmed' : 'To be confirmed'})
                </span>
              </dt>
              <dd className="mt-1 whitespace-pre-wrap">{section.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {(state.outOfScope ?? []).length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">Explicitly Out of Scope (Protected v1 Boundaries)</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {(state.outOfScope ?? []).map((boundary, idx) => (
              <li key={idx}>{boundary}</li>
            ))}
          </ul>
        </section>
      )}

      {state.needsClarification.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">Needs Clarification (Not Confirmed)</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {state.needsClarification.map((note) => (
              <li key={note.id}>
                <strong>&ldquo;{note.quote}&rdquo;</strong>: {note.why_vague}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-bold">10 Key Decisions Readiness Checklist</h2>
        <ul className="space-y-1 text-sm">
          {state.checklist.map((item) => (
            <li key={item.id}>
              [{item.checked ? 'x' : ' '}] <strong>{item.title}</strong> ({item.status}):{' '}
              {item.text}
              {item.quote ? ` — Evidence: "${item.quote}"` : ''}
            </li>
          ))}
        </ul>
      </section>

      {state.questions.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">Prioritised Client Questions</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {state.questions.map((q) => (
              <li key={q.id}>
                <strong>[{q.priority}]</strong> {q.question}{' '}
                <span className="text-slate-600">(Risk: {q.riskIfUnanswered})</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <footer className="border-t border-slate-300 pt-3 text-xs text-slate-600">
        {state.footerNote}
      </footer>
    </article>
  );
}
