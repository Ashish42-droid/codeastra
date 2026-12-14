'use client';

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { IronTriangleMeter } from '@/components/ui/iron-triangle-meter';
import { OptionChartSelector } from '@/components/workspace-tabs/option-chart-selector';
import { PriorityBadge } from '@/components/ui/status-badge';
import {
  KEY_DECISION_LABELS,
  type BriefField,
  type ClientQuestion,
  type KeyDecisionId,
} from '@/lib/api/brief-contract';
import { evaluateDraftIronTriangle } from '@/lib/scoping/iron-triangle';
import { cn } from '@/lib/utils/cn';
import {
  applyBlueprintToQuestions,
  computeDependencyAdjustments,
  EXCLUSIONS_DRAFT_KEY,
  evaluateChatbotConflicts,
  STARTER_BLUEPRINTS,
  type StarterBlueprint,
} from '@/lib/scoping/scoping-templates';

interface GuidedScopingAssistantProps {
  questions: readonly ClientQuestion[];
  drafts: Readonly<Record<string, string>>;
  confirmedContext?: readonly BriefField[];
  alreadyConfirmedKeys?: readonly KeyDecisionId[];
  focusDecisionKey?: KeyDecisionId | null;
  focusNonce?: number;
  onDraftChange: (questionId: string, answer: string) => void;
  onReplaceDrafts: (nextDrafts: Record<string, string>) => void;
  onMergeOutOfScope?: ((restrictions: readonly string[]) => void) | undefined;
  onFinishAndSubmit: (finalDrafts: Record<string, string>) => void;
  isSubmitting: boolean;
  confirmedSoFarCount: number;
  totalDecisions?: number;
  submitLabel?: string;
  onClose?: () => void;
  footerExtra?: ReactNode;
}

export function GuidedScopingAssistant({
  questions,
  drafts,
  confirmedContext = [],
  alreadyConfirmedKeys = [],
  focusDecisionKey = null,
  focusNonce = 0,
  onDraftChange,
  onReplaceDrafts,
  onMergeOutOfScope,
  onFinishAndSubmit,
  isSubmitting,
  confirmedSoFarCount,
  totalDecisions = 10,
  submitLabel = 'Finish & Verify Brief',
  onClose,
  footerExtra,
}: GuidedScopingAssistantProps) {
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [completedChat, setCompletedChat] = useState(false);
  const [prevFocusNonce, setPrevFocusNonce] = useState(focusNonce);

  if (focusNonce !== prevFocusNonce) {
    setPrevFocusNonce(focusNonce);
    if (focusDecisionKey) {
      const targetIdx = questions.findIndex((q) => q.decisionKey === focusDecisionKey);
      if (targetIdx !== -1) {
        setStepIndex(targetIdx);
        setCompletedChat(false);
      }
    }
  }

  const confirmedKeySet = new Set<KeyDecisionId>(alreadyConfirmedKeys);
  const safeIndex = Math.min(stepIndex, Math.max(0, questions.length - 1));
  const currentQuestion = questions[safeIndex];
  const answeredCount = questions.filter((q) => (drafts[q.id] ?? '').trim().length > 0).length;
  const answeredDecisionCount = new Set(
    questions
      .filter(
        (q) =>
          q.decisionKey &&
          !confirmedKeySet.has(q.decisionKey) &&
          (drafts[q.id] ?? '').trim().length > 0,
      )
      .map((q) => q.decisionKey!),
  ).size;
  const projectedConfirmed = Math.min(totalDecisions, confirmedSoFarCount + answeredDecisionCount);
  const predictedDelta = projectedConfirmed - confirmedSoFarCount;
  const conflicts = evaluateChatbotConflicts(questions, drafts);
  const dependencyAdjustments = computeDependencyAdjustments(questions, drafts, confirmedContext);
  const activeStepAdjustments = currentQuestion?.decisionKey
    ? dependencyAdjustments.filter((adj) => adj.decisionKey === currentQuestion.decisionKey)
    : [];
  const visibleStepAdjustments =
    activeStepAdjustments.length > 0
      ? activeStepAdjustments
      : dependencyAdjustments.filter((adj) => adj.severity === 'high');

  const previewLines = questions
    .map((q) => {
      const value = (drafts[q.id] ?? '').trim();
      if (!value) {
        return null;
      }
      const label = q.decisionKey ? KEY_DECISION_LABELS[q.decisionKey] : 'Clarification';
      return `- ${label}: ${value}`;
    })
    .filter((line): line is string => line !== null);
  const exclusionDraft = (drafts[EXCLUSIONS_DRAFT_KEY] ?? '').trim();
  if (exclusionDraft) {
    previewLines.push(`- v1 Scope Exclusions: ${exclusionDraft}`);
  }

  const handleLoadBlueprint = (bp: StarterBlueprint) => {
    const nextDrafts = applyBlueprintToQuestions(bp, questions, drafts, true, confirmedKeySet);
    setSelectedBlueprintId(bp.id);
    setStepIndex(0);
    setCompletedChat(false);
    onReplaceDrafts(nextDrafts);
    onMergeOutOfScope?.(bp.restrictions);
  };

  const handleSkipBlueprint = () => {
    setSelectedBlueprintId('blank');
    setStepIndex(0);
    setCompletedChat(false);
  };

  const handleSkipStep = () => {
    if (!currentQuestion) {
      return;
    }
    onDraftChange(currentQuestion.id, '');
    if (safeIndex >= questions.length - 1) {
      setCompletedChat(true);
    } else {
      setStepIndex(safeIndex + 1);
    }
  };

  const handleConfirmAndNext = () => {
    if (safeIndex >= questions.length - 1) {
      setCompletedChat(true);
    } else {
      setStepIndex(safeIndex + 1);
    }
  };

  if (questions.length === 0) {
    return (
      <section
        aria-label="Guided Scoping Chatbot"
        className="rounded-2xl border border-[#B7DFCE] bg-[#E7F5EF]/60 p-5 text-sm text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
      >
        All scoping decisions are already covered! Review or export your brief below.
      </section>
    );
  }

  return (
    <section
      aria-label="Guided Scoping Blueprints and Step-by-Step Chatbot"
      className="space-y-4 rounded-2xl border border-[#99D5D9] bg-white p-4 shadow-sm sm:p-5 dark:border-[#0D5C63] dark:bg-[#11161F]"
    >
      {/* Header + Progress Meter */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E5EB] pb-3.5 dark:border-[#1F2937]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#99D5D9] bg-[#E6F4F4] px-2.5 py-0.5 text-xs font-bold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]">
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              Guided Scoping Chatbot
            </span>
            <span className="rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-0.5 text-xs font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]">
              {completedChat
                ? `Review (${answeredCount}/${questions.length} drafted)`
                : `Step ${safeIndex + 1} of ${questions.length}`}
            </span>
            <span className="rounded-full border border-[#B7DFCE] bg-[#E7F5EF] px-2.5 py-0.5 text-xs font-semibold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              Projected clarity: {projectedConfirmed}/{totalDecisions}
              {predictedDelta > 0
                ? ` (${confirmedSoFarCount}/${totalDecisions} → ${projectedConfirmed}/${totalDecisions}, +${predictedDelta})`
                : ''}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
            Pick an optional Starter Blueprint or answer one question at a time. Nothing locks until
            verified on submit.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide Guided Chatbot"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-[#FAF9F5] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Hide
          </button>
        )}
      </div>

      {/* Starter Blueprints Selector */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#0F172A] uppercase dark:text-[#F8FAFC]">
            <Layers className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
            Starter Blueprints &amp; v1 Restrictions (Optional Pre-fill)
          </p>
          <button
            type="button"
            onClick={handleSkipBlueprint}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1 text-xs font-semibold text-[#475569] hover:border-[#0D5C63]/50 hover:text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Skip Blueprint (Start Blank)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {STARTER_BLUEPRINTS.map((bp) => {
            const active = selectedBlueprintId === bp.id;
            return (
              <div
                key={bp.id}
                data-blueprint-id={bp.id}
                className={cn(
                  'flex flex-col justify-between rounded-xl border p-3 transition-all',
                  active
                    ? 'border-[#0D5C63] bg-[#E6F4F4]/60 shadow-2xs dark:border-[#2DD4BF] dark:bg-[#0D5C63]/20'
                    : 'border-[#E2E5EB] bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#161C28]',
                )}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {bp.name}
                    </p>
                    <span className="font-mono text-[11px] font-semibold text-[#0D5C63] dark:text-[#2DD4BF]">
                      {bp.typicalPages} · {bp.typicalTimeline}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                    {bp.tagline} Typical floor: <strong>{bp.budgetFloor}</strong>.
                  </p>
                  <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                    {bp.restrictions.map((rule) => (
                      <li key={rule} className="flex items-start gap-1">
                        <span aria-hidden="true" className="text-[#85580A] dark:text-amber-300">
                          •
                        </span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleLoadBlueprint(bp)}
                  className={cn(
                    'mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                      : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]',
                  )}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {active ? 'Blueprint Loaded into Chatbot' : 'Load Blueprint into Chatbot'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Iron Triangle Gravity Gauge + Conflict Tips */}
      <IronTriangleMeter
        compact
        heading="Live Draft Iron Triangle"
        assessment={evaluateDraftIronTriangle(questions, drafts, confirmedContext)}
        onApplyLeverPreset={(decisionKey, templateText) => {
          const targetQ = questions.find((q) => q.decisionKey === decisionKey);
          if (targetQ) {
            onDraftChange(targetQ.id, templateText);
          }
        }}
        onApplyModePresets={(patches, outOfScopeSuggestions) => {
          const nextDrafts = { ...drafts };
          for (const patch of patches) {
            if (confirmedKeySet.has(patch.decisionKey)) {
              continue;
            }
            const targetQ = questions.find((q) => q.decisionKey === patch.decisionKey);
            if (targetQ) {
              nextDrafts[targetQ.id] = patch.templateText;
            }
          }
          if (outOfScopeSuggestions.length > 0) {
            const existingExclusions = (nextDrafts[EXCLUSIONS_DRAFT_KEY] ?? '')
              .split(/[;\n]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            nextDrafts[EXCLUSIONS_DRAFT_KEY] = Array.from(
              new Set([...existingExclusions, ...outOfScopeSuggestions]),
            ).join('; ');
            onMergeOutOfScope?.(outOfScopeSuggestions);
          }
          onReplaceDrafts(nextDrafts);
        }}
      />

      {conflicts.length > 0 && (
        <div
          role="status"
          aria-label="Live chatbot conflict tips"
          className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7] p-3 text-xs text-[#85580A] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <p className="inline-flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Live Restriction &amp; Conflict Check ({conflicts.length})
          </p>
          <ul className="mt-1 space-y-1">
            {conflicts.map((tip) => (
              <li key={tip.id}>
                <strong>{tip.title}:</strong> {tip.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Conversational Thread: Prior Answered Pills + Active Step */}
      <div className="space-y-2">
        {questions.slice(0, completedChat ? questions.length : safeIndex).map((prevQ, idx) => {
          const val = (drafts[prevQ.id] ?? '').trim();
          return (
            <div
              key={prevQ.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-xs dark:border-[#1F2937] dark:bg-[#161C28]"
            >
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  Step {idx + 1}: {prevQ.question}
                </span>
                <p className="mt-0.5 truncate font-semibold text-[#0E5E41] dark:text-emerald-300">
                  {val ? `“${val}”` : 'Skipped (Keep To be confirmed)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStepIndex(idx);
                  setCompletedChat(false);
                }}
                className="shrink-0 rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
              >
                Edit
              </button>
            </div>
          );
        })}
      </div>

      {/* Active Bot Turn Card */}
      {!completedChat && currentQuestion && (
        <div
          data-chatbot-step={safeIndex + 1}
          className="rounded-xl border border-[#0D5C63]/40 bg-[#FAF9F5] p-4 dark:border-[#0D5C63] dark:bg-[#161C28]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center gap-1 rounded-md bg-[#0F172A] px-2 text-xs font-bold text-white dark:bg-[#0D5C63]">
              <Bot className="h-3 w-3" aria-hidden="true" />
              Step {safeIndex + 1} of {questions.length}
            </span>
            <PriorityBadge priority={currentQuestion.priority} />
            {currentQuestion.quote && (
              <span className="rounded-md border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-xs font-medium text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                Quote: &ldquo;{currentQuestion.quote}&rdquo;
              </span>
            )}
          </div>

          <p className="mt-2.5 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {currentQuestion.question}
          </p>
          <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
            <strong>Why teams need this:</strong> {currentQuestion.riskIfUnanswered}
          </p>

          {visibleStepAdjustments.length > 0 && (
            <div
              role="note"
              aria-label="Cross-slot dependency hints"
              className="mt-2.5 space-y-1.5 rounded-lg border border-[#99D5D9] bg-[#E6F4F4]/70 p-2.5 text-xs text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-[#99F6E4]"
            >
              {visibleStepAdjustments.map((adj) => {
                const targetQ = questions.find((q) => q.decisionKey === adj.decisionKey);
                return (
                  <div key={adj.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 flex-1">
                      <strong>{adj.title}:</strong> {adj.detail}
                    </p>
                    {adj.suggestedTemplate && targetQ && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onDraftChange(targetQ.id, adj.suggestedTemplate!)}
                        className="shrink-0 rounded-md border border-[#0D5C63] bg-white px-2 py-1 text-[11px] font-semibold text-[#0D5C63] hover:bg-[#FAF9F5] dark:bg-[#0A0D12] dark:text-[#2DD4BF]"
                      >
                        Apply Suggested Fit
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <OptionChartSelector
            question={currentQuestion}
            currentValue={drafts[currentQuestion.id] ?? ''}
            disabled={isSubmitting}
            onSelectTemplate={(text) => onDraftChange(currentQuestion.id, text)}
          />

          <div className="mt-3">
            <label
              htmlFor={`chatbot-reply-${currentQuestion.id}`}
              className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Chatbot answer for step {safeIndex + 1}
            </label>
            <input
              id={`chatbot-reply-${currentQuestion.id}`}
              type="text"
              value={drafts[currentQuestion.id] ?? ''}
              disabled={isSubmitting}
              onChange={(e) => onDraftChange(currentQuestion.id, e.target.value)}
              placeholder="Pick an Option Chart card above or type exact figures..."
              className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
            />
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={safeIndex === 0 || isSubmitting}
                onClick={() => setStepIndex(Math.max(0, safeIndex - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#FAF9F5] disabled:opacity-45 dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSkipStep}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#CBD5E1]"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Skip (Keep To Be Confirmed)
              </button>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmAndNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#1E293B] active:scale-[0.98] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
            >
              {safeIndex >= questions.length - 1 ? 'Review Final Summary' : 'Confirm & Next'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Editable v1 Scope Exclusions / Restrictions (verified via quote on submit) */}
      <div className="rounded-xl border border-[#E2E5EB] bg-white p-3.5 dark:border-[#1F2937] dark:bg-[#0A0D12]">
        <label
          htmlFor="chatbot-v1-exclusions"
          className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
        >
          v1 Scope Restrictions &amp; Exclusions (Included in Brief Constraints)
        </label>
        <input
          id="chatbot-v1-exclusions"
          type="text"
          value={drafts[EXCLUSIONS_DRAFT_KEY] ?? ''}
          disabled={isSubmitting}
          onChange={(e) => onDraftChange(EXCLUSIONS_DRAFT_KEY, e.target.value)}
          placeholder="Optional: e.g., No native mobile apps or user login accounts in v1"
          className="mt-1.5 w-full rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
        />
      </div>

      {footerExtra}

      {previewLines.length > 0 && (
        <details className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3.5 py-2.5 text-xs dark:border-[#1F2937] dark:bg-[#161C28]">
          <summary className="cursor-pointer font-semibold text-[#0F172A] select-none dark:text-[#F8FAFC]">
            Pre-Submit Quote Verification Preview ({previewLines.length} lines ·{' '}
            {confirmedSoFarCount}/{totalDecisions} → {projectedConfirmed}/{totalDecisions})
          </summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg border border-[#E2E5EB] bg-white p-2.5 font-mono text-[11px] text-[#0F172A] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#CBD5E1]">
            {`[Follow-up Answers]\n${previewLines.join('\n')}`}
          </pre>
        </details>
      )}

      {/* Final Submit Bar (always available once >= 1 answer drafted or steps completed) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/70 px-4 py-3 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          <UserCheck className="h-4 w-4 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
          <span>
            {answeredCount > 0 || (drafts[EXCLUSIONS_DRAFT_KEY] ?? '').trim().length > 0
              ? `${answeredCount} of ${questions.length} answers ready for quote verification.`
              : 'Select a blueprint or answer at least one step to verify.'}
          </span>
        </div>

        <button
          type="button"
          disabled={
            isSubmitting || (answeredCount === 0 && !(drafts[EXCLUSIONS_DRAFT_KEY] ?? '').trim())
          }
          onClick={() => onFinishAndSubmit({ ...drafts })}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
        >
          {isSubmitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {isSubmitting ? 'Verifying Quotes...' : submitLabel}
        </button>
      </div>
    </section>
  );
}
