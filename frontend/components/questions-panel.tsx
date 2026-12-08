'use client';

import { ArrowDown, ArrowUp, Check, Copy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PriorityBadge } from '@/frontend/components/status-badge';
import type { ClientQuestion } from '@/backend/schemas/brief';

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
}: QuestionsPanelProps) {
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const pendingCount = questions.filter((q) => (answerDrafts[q.id] ?? '').trim().length > 0).length;

  const highCount = questions.filter((q) => q.priority === 'High').length;
  const mediumCount = questions.filter((q) => q.priority === 'Medium').length;
  const lowCount = questions.filter((q) => q.priority === 'Low').length;

  const toggleEdit = (id: string) => {
    setEditingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/70">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[#17243A] dark:text-slate-100">
              {questions.length} prioritised client question{questions.length === 1 ? '' : 's'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full border border-[#F1C4C7] bg-[#FDF0F1] px-2 py-0.5 text-[#9B232B] dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                High: {highCount}
              </span>
              <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                Medium: {mediumCount}
              </span>
              <span className="rounded-full border border-[#E5EAF1] bg-white px-2 py-0.5 text-[#17243A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                Low: {lowCount}
              </span>
            </div>
          </div>

          {appliedFollowUpCount > 0 && (
            <p className="mt-1 text-xs font-medium text-[#0E5E41] dark:text-emerald-300">
              {appliedFollowUpCount} follow-up answer{appliedFollowUpCount === 1 ? '' : 's'}{' '}
              appended cleanly below the original request.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddCustom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 py-1.5 text-xs font-semibold text-[#17243A] transition-colors hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add question
          </button>
          <button
            type="button"
            onClick={onCopyAll}
            disabled={questions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#101D35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#182B49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:opacity-50 dark:bg-indigo-700 dark:hover:bg-indigo-600"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy All as Message
          </button>
        </div>
      </div>

      {questions.length === 0 ? (
        <div className="rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-4 text-sm text-[#526077] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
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
                  className="rounded-xl border border-[#E5EAF1] bg-white p-4 shadow-2xs transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#F7F9FC] px-1.5 text-xs font-bold text-[#101D35] dark:bg-slate-800 dark:text-slate-200">
                        #{idx + 1}
                      </span>
                      <PriorityBadge priority={q.priority} />
                      <span className="rounded-md bg-[#F7F9FC] px-2 py-0.5 text-xs font-medium text-[#526077] dark:bg-slate-800 dark:text-slate-200">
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
                        className="rounded-lg border border-[#E5EAF1] p-1.5 text-[#526077] hover:bg-[#F7F9FC] hover:text-[#17243A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveQuestion(idx, 1)}
                        disabled={idx === questions.length - 1}
                        aria-label={`Move question ${idx + 1} down`}
                        className="rounded-lg border border-[#E5EAF1] p-1.5 text-[#526077] hover:bg-[#F7F9FC] hover:text-[#17243A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleEdit(q.id)}
                        aria-pressed={isEditing}
                        aria-label={`${isEditing ? 'Finish editing' : 'Edit'} question ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] px-2.5 py-1 text-xs font-medium text-[#17243A] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        {isEditing ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#16865D]" aria-hidden="true" />
                            Done
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3.5 w-3.5 text-[#4778E8]" aria-hidden="true" />
                            Edit
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopySingle(q)}
                        aria-label={`Copy question ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] px-2.5 py-1 text-xs font-medium text-[#17243A] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuestion(q.id)}
                        aria-label={`Delete question ${idx + 1}`}
                        className="rounded-lg border border-[#E5EAF1] p-1.5 text-[#526077] hover:bg-[#FDF0F1] hover:text-[#9B232B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-rose-950 dark:hover:text-rose-300"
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
                        className="w-full resize-y rounded-lg border border-[#4778E8] bg-white px-3 py-2 text-sm text-[#17243A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-indigo-400 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-indigo-400"
                      />
                    </div>
                  ) : (
                    <p
                      data-question-text={q.id}
                      className="mt-2.5 text-sm leading-relaxed font-medium text-[#17243A] dark:text-slate-100"
                    >
                      {q.question}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-[#526077] dark:text-slate-300">
                    <strong className="text-[#17243A] dark:text-slate-100">
                      Risk if unanswered:
                    </strong>{' '}
                    {q.riskIfUnanswered}
                  </p>

                  <div className="mt-3 rounded-lg border border-[#E5EAF1] bg-[#F7F9FC] p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <label
                      htmlFor={`answer-input-${q.id}`}
                      className="block text-xs font-semibold text-[#17243A] dark:text-slate-200"
                    >
                      Client&apos;s answer for question #{idx + 1} (optional)
                    </label>
                    <input
                      id={`answer-input-${q.id}`}
                      type="text"
                      value={answerDrafts[q.id] ?? ''}
                      onChange={(e) => onAnswerDraftChange(q.id, e.target.value)}
                      placeholder="Type client's answer (e.g., 8 pages, July 15, 2026, $4000)..."
                      className="mt-1.5 w-full rounded-lg border border-[#E5EAF1] bg-white px-3 py-1.5 text-sm text-[#17243A] placeholder:text-[#526077] focus-visible:border-[#4778E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:outline-indigo-400"
                    />
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-3 rounded-xl border border-[#4778E8]/30 bg-[#4778E8]/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-800 dark:bg-indigo-950/30">
            <p className="text-xs leading-relaxed text-[#17243A] dark:text-slate-200">
              Answers are appended under <strong>[Follow-up Answers]</strong> while keeping the
              client&apos;s original request intact.
            </p>
            <button
              type="button"
              onClick={onApplyAnswers}
              disabled={pendingCount === 0 || isApplyingAnswers}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#101D35] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#182B49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-700 dark:hover:bg-indigo-600"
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
