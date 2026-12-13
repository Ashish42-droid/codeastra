'use client';

import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { OptionChartSelector } from '@/components/workspace-tabs/option-chart-selector';
import { PriorityBadge } from '@/components/ui/status-badge';
import type { ClarifySessionPublic, ClientQuestion } from '@/lib/api/brief-contract';

interface QuestionsPanelProps {
  questions: readonly ClientQuestion[];
  answerDrafts: Readonly<Record<string, string>>;
  appliedFollowUpCount: number;
  isApplyingAnswers: boolean;
  onAnswerDraftChange: (questionId: string, answer: string) => void;
  onApplyAnswers: () => void;
  onEditQuestion: (id: string, nextText: string) => void;
  onMoveQuestion: (index: number, direction: -1 | 1) => void;
  onDeleteQuestion: (id: string) => void;
  onCopySingle: (question: ClientQuestion) => void;
  onCopyAll: () => void;
  onAddCustom: () => void;
  shareSession?: ClarifySessionPublic | null;
  isCreatingShare?: boolean;
  isCheckingShare?: boolean;
  isRevokingShare?: boolean;
  onCreateShareLink?: () => void;
  onCopyShareLink?: () => void;
  onCheckShareReply?: () => void;
  onRevokeShareLink?: () => void;
}

export function QuestionsPanel({
  questions,
  answerDrafts,
  appliedFollowUpCount,
  isApplyingAnswers,
  onAnswerDraftChange,
  onApplyAnswers,
  onEditQuestion,
  onMoveQuestion,
  onDeleteQuestion,
  onCopySingle,
  onCopyAll,
  onAddCustom,
  shareSession,
  isCreatingShare = false,
  isCheckingShare = false,
  isRevokingShare = false,
  onCreateShareLink,
  onCopyShareLink,
  onCheckShareReply,
  onRevokeShareLink,
}: QuestionsPanelProps) {
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const pendingCount = questions.filter((q) => (answerDrafts[q.id] ?? '').trim().length > 0).length;

  const highCount = questions.filter((q) => q.priority === 'High').length;
  const mediumCount = questions.filter((q) => q.priority === 'Medium').length;
  const lowCount = questions.filter((q) => q.priority === 'Low').length;

  const toggleEdit = (id: string) => {
    setEditingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sharePath = shareSession ? `/c/${shareSession.token}` : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#1F2937] dark:bg-[#161C28]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {questions.length} prioritised client question{questions.length === 1 ? '' : 's'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full border border-[#F1C4C7] bg-[#FDF0F1] px-2 py-0.5 text-[#9B232B] dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                High: {highCount}
              </span>
              <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                Medium: {mediumCount}
              </span>
              <span className="rounded-full border border-[#E2E5EB] bg-white px-2 py-0.5 text-[#0F172A] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#CBD5E1]">
                Low: {lowCount}
              </span>
            </div>
          </div>

          {appliedFollowUpCount > 0 && (
            <p className="mt-1 text-xs font-medium text-[#0E5E41] dark:text-emerald-300">
              {appliedFollowUpCount} follow-up answer{appliedFollowUpCount === 1 ? '' : 's'} merged
              below original request.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCreateShareLink && !shareSession && (
            <button
              type="button"
              onClick={onCreateShareLink}
              disabled={isCreatingShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#99D5D9] bg-[#E6F4F4] px-3 py-1.5 text-xs font-semibold text-[#0D5C63] transition-colors hover:bg-[#D5ECEC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]"
            >
              {isCreatingShare ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Share for Client Answers
            </button>
          )}
          <button
            type="button"
            onClick={onAddCustom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC] dark:hover:bg-[#1F2937]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add question
          </button>
          <button
            type="button"
            onClick={onCopyAll}
            disabled={questions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy All as Message
          </button>
        </div>
      </div>

      {shareSession && sharePath && (
        <div
          aria-label="Active client clarification portal link"
          className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/70 p-3.5 text-xs text-[#0F172A] dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-[#F8FAFC]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link2 className="h-4 w-4 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
              <span className="font-semibold">
                Client Portal Active (v{shareSession.version} · expires{' '}
                {new Date(shareSession.expiresAt).toLocaleDateString()})
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#0D5C63] dark:bg-[#11161F] dark:text-[#2DD4BF]">
                Auto-syncing every 4s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onCopyShareLink && (
                <button
                  type="button"
                  onClick={onCopyShareLink}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] hover:bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy Link
                </button>
              )}
              <a
                href={sharePath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0D5C63] hover:bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#2DD4BF]"
              >
                Open Portal
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              {onCheckShareReply && (
                <button
                  type="button"
                  onClick={onCheckShareReply}
                  disabled={isCheckingShare}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 dark:bg-[#0D5C63]"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isCheckingShare ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Check reply
                </button>
              )}
              {onRevokeShareLink && (
                <button
                  type="button"
                  onClick={onRevokeShareLink}
                  disabled={isRevokingShare}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F1C4C7] bg-[#FDF0F1] px-2.5 py-1 font-semibold text-[#9B232B] hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200"
                >
                  {isRevokingShare ? 'Revoking...' : 'Revoke link'}
                </button>
              )}
            </div>
          </div>

          <p className="mt-1.5 font-mono text-[11px] break-all text-[#0D5C63] dark:text-[#2DD4BF]">
            {sharePath}
          </p>

          {shareSession.signOff && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#B7DFCE] bg-[#E7F5EF] px-2.5 py-1 font-semibold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Signed off by {shareSession.signOff.signedBy} on{' '}
              {new Date(shareSession.signOff.signedAt).toLocaleString()}
            </p>
          )}
        </div>
      )}

      {questions.length === 0 ? (
        <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 text-sm text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          No open questions remain. Use &ldquo;Add question&rdquo; to compose a custom follow-up.
        </div>
      ) : (
        <>
          <ol className="space-y-3">
            {questions.map((q, idx) => {
              const isEditing = Boolean(editingIds[q.id]);

              return (
                <li
                  key={q.id}
                  data-question-id={q.id}
                  className="rounded-xl border border-[#E2E5EB] bg-white p-4 shadow-2xs transition-colors dark:border-[#1F2937] dark:bg-[#11161F]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#FAF9F5] px-1.5 text-xs font-bold text-[#0F172A] dark:bg-slate-800 dark:text-slate-200">
                        #{idx + 1}
                      </span>
                      <PriorityBadge priority={q.priority} />
                      <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 text-xs font-medium text-[#475569] dark:bg-slate-800 dark:text-slate-200">
                        {q.sourceLabel === 'Unclear' ? 'Unclear wording' : 'Missing decision'}
                      </span>
                      {q.quote && (
                        <span className="rounded-md border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-xs font-medium text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                          &ldquo;{q.quote}&rdquo;
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onMoveQuestion(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move question ${idx + 1} up`}
                        className="rounded-lg border border-[#E2E5EB] p-1.5 text-[#475569] hover:bg-[#FAF9F5] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveQuestion(idx, 1)}
                        disabled={idx === questions.length - 1}
                        aria-label={`Move question ${idx + 1} down`}
                        className="rounded-lg border border-[#E2E5EB] p-1.5 text-[#475569] hover:bg-[#FAF9F5] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleEdit(q.id)}
                        aria-pressed={isEditing}
                        aria-label={`${isEditing ? 'Finish editing' : 'Edit'} question ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        {isEditing ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#16865D]" aria-hidden="true" />
                            Done
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3.5 w-3.5 text-[#0D5C63]" aria-hidden="true" />
                            Edit
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopySingle(q)}
                        aria-label={`Copy question ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuestion(q.id)}
                        aria-label={`Delete question ${idx + 1}`}
                        className="rounded-lg border border-[#E2E5EB] p-1.5 text-[#475569] hover:bg-[#FDF0F1] hover:text-[#9B232B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-2.5">
                      <label htmlFor={`question-input-${q.id}`} className="sr-only">
                        Edit question {idx + 1}
                      </label>
                      <textarea
                        id={`question-input-${q.id}`}
                        rows={2}
                        value={q.question}
                        onChange={(e) => onEditQuestion(q.id, e.target.value)}
                        className="w-full resize-y rounded-lg border border-[#0D5C63] bg-white px-3 py-2 text-sm text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#0D5C63] dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-[#2DD4BF]"
                      />
                    </div>
                  ) : (
                    <p
                      data-question-text={q.id}
                      className="mt-2.5 text-sm leading-relaxed font-medium text-[#0F172A] dark:text-slate-100"
                    >
                      {q.question}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-[#475569] dark:text-slate-300">
                    <strong className="text-[#0F172A] dark:text-slate-100">
                      Risk if unanswered:
                    </strong>{' '}
                    {q.riskIfUnanswered}
                  </p>

                  <div className="mt-3 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <label
                      htmlFor={`answer-input-${q.id}`}
                      className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200"
                    >
                      Client&apos;s answer for question #{idx + 1} (optional)
                    </label>
                    <input
                      id={`answer-input-${q.id}`}
                      type="text"
                      value={answerDrafts[q.id] ?? ''}
                      onChange={(e) => onAnswerDraftChange(q.id, e.target.value)}
                      placeholder="Click a preset below or type client's answer (e.g., 8 pages, July 15, 2026, $4000)..."
                      className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:outline-[#2DD4BF]"
                    />

                    <OptionChartSelector
                      question={q}
                      currentValue={answerDrafts[q.id] ?? ''}
                      disabled={isApplyingAnswers}
                      onSelectTemplate={(text) => onAnswerDraftChange(q.id, text)}
                    />
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-3 rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#0D5C63] dark:bg-[#0D5C63]/20">
            <p className="text-xs leading-relaxed text-[#0F172A] dark:text-[#F8FAFC]">
              Merged under <strong>[Follow-up Answers]</strong> while keeping the original request
              intact.
            </p>
            <button
              type="button"
              onClick={onApplyAnswers}
              disabled={pendingCount === 0 || isApplyingAnswers}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isApplyingAnswers ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isApplyingAnswers
                ? 'Re-analysing...'
                : pendingCount > 0
                  ? `Apply ${pendingCount} answer${pendingCount === 1 ? '' : 's'} & re-analyse`
                  : 'Apply answers & re-analyse'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
