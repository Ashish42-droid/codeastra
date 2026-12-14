'use client';

import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  FileCheck2,
  GitCompareArrows,
  List,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { GuidedScopingAssistant } from '@/components/workspace-tabs/guided-scoping-assistant';
import { OptionChartSelector } from '@/components/workspace-tabs/option-chart-selector';
import { IronTriangleMeter } from '@/components/ui/iron-triangle-meter';
import { PriorityBadge } from '@/components/ui/status-badge';
import { BriefReadyLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { describeFetchFailure, getClarifyEndpoint } from '@/lib/api/client';
import { KEY_DECISION_LABELS, type ClarifySessionPublic } from '@/lib/api/brief-contract';
import { evaluateDraftIronTriangle } from '@/lib/scoping/iron-triangle';
import { cn } from '@/lib/utils/cn';
import { EXCLUSIONS_DRAFT_KEY } from '@/lib/scoping/scoping-templates';

interface ClarifyPortalClientProps {
  token: string;
}

export function ClarifyPortalClient({ token }: ClarifyPortalClientProps) {
  const [session, setSession] = useState<ClarifySessionPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [clientName, setClientName] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [signOffChecked, setSignOffChecked] = useState(false);
  const [signOffNote, setSignOffNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [portalMode, setPortalMode] = useState<'list' | 'chatbot'>('list');
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    const endpoint = getClarifyEndpoint(`/${encodeURIComponent(token)}`);

    async function loadSession() {
      try {
        const res = await fetch(endpoint, { cache: 'no-store' });
        const data = (await res.json().catch(() => null)) as
          (ClarifySessionPublic & { error?: string }) | null;
        if (!active) {
          return;
        }
        if (res.status === 404 || res.status === 410 || !res.ok || !data) {
          throw new Error(
            data?.error ?? 'This clarification link is invalid, expired, or revoked.',
          );
        }
        setSession(data);
        setError(null);
      } catch (err) {
        if (active) {
          setError(describeFetchFailure(err, endpoint));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadSession();
    return () => {
      active = false;
    };
  }, [token]);

  const submitWithDrafts = async (activeDrafts: Readonly<Record<string, string>>) => {
    if (!session || submitting || submittingRef.current) {
      return;
    }

    const answers = session.openQuestions
      .map((q) => {
        const answer = (activeDrafts[q.id] ?? '').trim();
        if (!answer) {
          return null;
        }
        return {
          questionId: q.id,
          label: q.decisionKey ? KEY_DECISION_LABELS[q.decisionKey] : 'Clarification',
          question: q.question,
          answer,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const exclusionAnswer = (activeDrafts[EXCLUSIONS_DRAFT_KEY] ?? '').trim();
    const submittedOutOfScope = exclusionAnswer
      ? exclusionAnswer
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    if (exclusionAnswer) {
      answers.push({
        questionId: 'custom-v1-exclusions',
        label: 'v1 Scope Exclusions',
        question: 'What is explicitly out of scope or restricted in v1?',
        answer: exclusionAnswer,
      });
    }

    if (answers.length === 0 && !signOffChecked) {
      setSubmitError('Please answer at least one open question or check sign-off confirmation.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitMessage(null);

    const endpoint = getClarifyEndpoint(`/${encodeURIComponent(token)}/submit`);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(clientName.trim() ? { clientName: clientName.trim() } : {}),
          answers,
          ...(submittedOutOfScope.length > 0 ? { outOfScope: submittedOutOfScope } : {}),
          signOff: signOffChecked,
          ...(signOffNote.trim() ? { signOffNote: signOffNote.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as
        (ClarifySessionPublic & { error?: string }) | null;
      if (res.status === 404 || res.status === 410) {
        setSession(null);
        setError(data?.error ?? 'This clarification link has expired or been revoked.');
        return;
      }
      if (!res.ok || !data) {
        throw new Error(data?.error ?? 'Unable to submit your answers.');
      }
      setSession(data);
      setDrafts({});
      setSubmitMessage(
        `Saved revision v${data.version}! Brief readiness is now ${data.clarity.label}.`,
      );
    } catch (err) {
      setSubmitError(describeFetchFailure(err, endpoint));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitWithDrafts(drafts);
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center px-4">
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E5EB] bg-white px-6 py-4 text-sm font-medium text-[#0F172A] shadow-xs dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]">
          <Loader2
            className="h-4 w-4 animate-spin text-[#0D5C63] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          Loading clarification portal...
        </div>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div
          role="alert"
          className="rounded-2xl border border-[#F1C4C7] bg-[#FDF0F1] p-6 text-[#9B232B] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-bold">Clarification Link Unavailable</h1>
              <p className="mt-1 text-sm">
                {error ?? 'This share link has expired, been revoked, or does not exist.'}
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex items-center rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F172A]"
              >
                Open BriefReady Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const confirmedFields = session.confirmedContext.filter((f) => f.status === 'confirmed');
  const pendingCount = session.openQuestions.filter(
    (q) => (drafts[q.id] ?? '').trim().length > 0,
  ).length;
  const barPct = Math.round((session.clarity.confirmed / session.clarity.total) * 100);

  const signOffFields = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="portal-client-name"
            className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
          >
            Your name (optional)
          </label>
          <input
            id="portal-client-name"
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="e.g., Jordan Lee"
            className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC]"
          />
        </div>

        <div>
          <label
            htmlFor="portal-signoff-note"
            className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
          >
            Sign-off note (optional)
          </label>
          <input
            id="portal-signoff-note"
            type="text"
            value={signOffNote}
            onChange={(e) => setSignOffNote(e.target.value)}
            placeholder="e.g., Approved for Phase 1 sprint kickoff"
            className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC]"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-[#0F172A] dark:text-[#CBD5E1]">
        <input
          type="checkbox"
          checked={signOffChecked}
          onChange={(e) => setSignOffChecked(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-400 accent-[#0F172A] dark:accent-[#2DD4BF]"
        />
        <span>
          <strong>Scope Sign-Off:</strong> I confirm these statements and answers reflect our
          project requirements.
        </span>
      </label>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-[#F1C4C7] bg-[#FDF0F1] px-4 py-2.5 text-xs font-medium text-[#9B232B] dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200"
        >
          {submitError}
        </div>
      )}

      {submitMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#B7DFCE] bg-[#E7F5EF] px-4 py-2.5 text-xs font-semibold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {submitMessage}
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="rounded-2xl border border-[#E2E5EB] bg-white p-6 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <BriefReadyLogo size={28} />
              <span className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                BriefReady
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#99D5D9] bg-[#E6F4F4] px-2.5 py-0.5 text-xs font-semibold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Client Portal · v{session.version}
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {session.briefTitle}
            </h1>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
              Pick an Option Chart card or customize below. Only submitted wording updates the
              brief.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 text-right text-xs text-[#475569] dark:text-[#CBD5E1]">
            <ThemeToggle />
            <p className="inline-flex items-center gap-1 font-medium">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Expires {new Date(session.expiresAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            <span>Brief Readiness</span>
            <span>{session.clarity.label}</span>
          </div>
          <div
            role="progressbar"
            aria-label="Brief readiness progress"
            aria-valuemin={0}
            aria-valuemax={session.clarity.total}
            aria-valuenow={session.clarity.confirmed}
            className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E5EB] dark:bg-[#1F2937]"
          >
            <div
              className="h-full rounded-full bg-[#0F172A] transition-all duration-300 dark:bg-[#2DD4BF]"
              style={{ width: `${barPct}%` }}
            />
          </div>
        </div>

        {session.signOff && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#B7DFCE] bg-[#E7F5EF] px-4 py-2.5 text-xs font-semibold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Signed off by {session.signOff.signedBy} on{' '}
              {new Date(session.signOff.signedAt).toLocaleString()}
              {session.signOff.note ? ` — "${session.signOff.note}"` : ''}
            </span>
          </div>
        )}

        {session.revisionDiff && (
          <div className="mt-3 rounded-xl border border-[#99D5D9] bg-[#E6F4F4] px-4 py-3 text-xs text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-[#2DD4BF]">
            <p className="inline-flex items-center gap-1.5 font-semibold">
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Latest Revision v{session.revisionDiff.fromVersion} → v
              {session.revisionDiff.toVersion}: {session.revisionDiff.previousConfirmed}/10 →{' '}
              {session.revisionDiff.nextConfirmed}/10
            </p>
          </div>
        )}
      </header>

      <section
        aria-labelledby="confirmed-context-heading"
        className="rounded-2xl border border-[#E2E5EB] bg-white p-6 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        <h2
          id="confirmed-context-heading"
          className="inline-flex items-center gap-2 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]"
        >
          <FileCheck2 className="h-4 w-4 text-[#16865D]" aria-hidden="true" />
          Confirmed Scope So Far ({confirmedFields.length})
        </h2>
        {confirmedFields.length === 0 ? (
          <p className="mt-2 text-sm text-[#475569] dark:text-slate-300">
            No scope decisions are confirmed yet. Your answers below will establish the verified
            brief.
          </p>
        ) : (
          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {confirmedFields.map((field) => (
              <div
                key={field.key}
                className="rounded-xl border border-[#B7DFCE] bg-[#E7F5EF]/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30"
              >
                <dt className="text-xs font-bold text-[#0E5E41] dark:text-emerald-300">
                  {field.label}
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-[#0F172A] dark:text-slate-100">
                  {field.value}
                </dd>
                {field.quotes.length > 0 && (
                  <dd className="mt-1 text-[11px] text-[#475569] dark:text-slate-400">
                    Cites: {field.quotes.map((q) => `"${q}"`).join(', ')}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}

        {(session.outOfScope ?? []).length > 0 && (
          <div
            aria-label="Protected Out of Scope Boundaries"
            className="mt-4 rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/55 p-3.5 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20"
          >
            <h3 className="text-xs font-bold tracking-wide text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
              Protected Out of Scope (Excluded from v1 · {(session.outOfScope ?? []).length})
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
              {(session.outOfScope ?? []).map((item, idx) => (
                <li key={`${item}-${idx}`}>• {item}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <form onSubmit={handleSubmit} className="space-y-4">
        <section
          aria-labelledby="open-questions-heading"
          className="rounded-2xl border border-[#E2E5EB] bg-white p-6 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="open-questions-heading"
                className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Open Questions ({session.openQuestions.length})
              </h2>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                Click a preset option or switch to the step-by-step chatbot.
              </p>
            </div>

            {session.openQuestions.length > 0 && (
              <div
                role="group"
                aria-label="Client question mode"
                className="inline-flex rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] p-1 dark:border-[#1F2937] dark:bg-[#161C28]"
              >
                <button
                  type="button"
                  aria-pressed={portalMode === 'list'}
                  onClick={() => setPortalMode('list')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    portalMode === 'list'
                      ? 'bg-[#0F172A] text-white dark:bg-[#0D5C63]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1]',
                  )}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  List View
                </button>
                <button
                  type="button"
                  aria-pressed={portalMode === 'chatbot'}
                  onClick={() => setPortalMode('chatbot')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    portalMode === 'chatbot'
                      ? 'bg-[#0F172A] text-white dark:bg-[#0D5C63]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1]',
                  )}
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  Step-by-Step Chatbot
                </button>
              </div>
            )}
          </div>

          {session.openQuestions.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[#B7DFCE] bg-[#E7F5EF] p-4 text-sm font-medium text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              All prioritized questions have been resolved! You can sign off below.
            </div>
          ) : portalMode === 'chatbot' ? (
            <div className="mt-4">
              <GuidedScopingAssistant
                questions={session.openQuestions}
                drafts={drafts}
                confirmedContext={session.confirmedContext}
                alreadyConfirmedKeys={session.clarity.decisions
                  .filter((decision) => decision.status === 'confirmed')
                  .map((decision) => decision.key)}
                onDraftChange={(questionId, answer) =>
                  setDrafts((prev) => ({ ...prev, [questionId]: answer }))
                }
                onReplaceDrafts={setDrafts}
                onFinishAndSubmit={(finalDrafts) => void submitWithDrafts(finalDrafts)}
                isSubmitting={submitting}
                confirmedSoFarCount={session.clarity.confirmed}
                totalDecisions={session.clarity.total}
                submitLabel="Submit Confirmed Answers"
                footerExtra={
                  <div className="rounded-xl border border-[#E2E5EB] bg-white p-4 dark:border-[#1F2937] dark:bg-[#11161F]">
                    {signOffFields}
                  </div>
                }
              />
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <IronTriangleMeter
                compact
                heading="Live Choice Impact · Scope ↔ Time ↔ Budget"
                assessment={evaluateDraftIronTriangle(
                  session.openQuestions,
                  drafts,
                  session.confirmedContext,
                )}
                onApplyLeverPreset={(decisionKey, templateText) => {
                  const targetQuestion = session.openQuestions.find(
                    (question) => question.decisionKey === decisionKey,
                  );
                  if (!targetQuestion) return;
                  setDrafts((prev) => ({
                    ...prev,
                    [targetQuestion.id]: templateText,
                  }));
                }}
                onApplyModePresets={(patches, outOfScopeSuggestions) => {
                  setDrafts((prev) => {
                    const next = { ...prev };
                    for (const patch of patches) {
                      const targetQ = session.openQuestions.find(
                        (question) => question.decisionKey === patch.decisionKey,
                      );
                      if (targetQ) {
                        next[targetQ.id] = patch.templateText;
                      }
                    }
                    if (outOfScopeSuggestions.length > 0) {
                      const existingExclusions = (next[EXCLUSIONS_DRAFT_KEY] ?? '')
                        .split(/[;\n]+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      next[EXCLUSIONS_DRAFT_KEY] = Array.from(
                        new Set([...existingExclusions, ...outOfScopeSuggestions]),
                      ).join('; ');
                    }
                    return next;
                  });
                }}
              />
              <ol className="space-y-4">
                {session.openQuestions.map((q, idx) => (
                  <li
                    key={q.id}
                    className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 dark:border-[#1F2937] dark:bg-[#161C28]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-white px-1.5 text-xs font-bold text-[#0F172A] dark:bg-slate-900 dark:text-slate-200">
                        #{idx + 1}
                      </span>
                      <PriorityBadge priority={q.priority} />
                      {q.quote && (
                        <span className="rounded-md border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-xs font-medium text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                          &ldquo;{q.quote}&rdquo;
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                      {q.question}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-slate-300">
                      <strong>Why it matters:</strong> {q.riskIfUnanswered}
                    </p>

                    <OptionChartSelector
                      question={q}
                      currentValue={drafts[q.id] ?? ''}
                      disabled={submitting}
                      onSelectTemplate={(text) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [q.id]: text,
                        }))
                      }
                    />

                    <div className="mt-3">
                      <label
                        htmlFor={`portal-answer-${q.id}`}
                        className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200"
                      >
                        Your confirmed answer for #{idx + 1}
                      </label>
                      <input
                        id={`portal-answer-${q.id}`}
                        type="text"
                        value={drafts[q.id] ?? ''}
                        disabled={submitting}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder="Select an option above or type your specific requirement..."
                        className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
                      />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {(session.openQuestions.length === 0 || portalMode === 'list') && (
          <section
            aria-label="Client sign-off and submission"
            className="rounded-2xl border border-[#E2E5EB] bg-white p-6 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
          >
            {signOffFields}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#475569] dark:text-slate-400">
                {pendingCount > 0
                  ? `${pendingCount} question${pendingCount === 1 ? '' : 's'} ready to verify & merge.`
                  : 'Select options or enter answers above to update brief readiness.'}
              </p>
              <button
                type="submit"
                disabled={submitting || (pendingCount === 0 && !signOffChecked)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[#0D5C63] dark:hover:bg-[#0F766E] dark:focus-visible:outline-[#2DD4BF]',
                )}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                {submitting ? 'Verifying & Updating...' : 'Submit Confirmed Answers'}
              </button>
            </div>
          </section>
        )}
      </form>
    </div>
  );
}
