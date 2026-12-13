'use client';

import * as Tabs from '@radix-ui/react-tabs';
import {
  Bot,
  FileCheck2,
  GitBranch,
  ListChecks,
  MessageSquareMore,
  PencilLine,
  SearchCheck,
  Share2,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AnalysisBanners, type ClarityDeltaInfo } from '@/components/workbench/analysis-banners';
import { AnnotatedRequestPane } from '@/components/workbench/annotated-request-pane';
import { BriefEditorPanel } from '@/components/workspace-tabs/brief-editor-panel';
import { ChecklistPanel } from '@/components/workspace-tabs/checklist-panel';
import { ExportToolbar } from '@/components/workspace-tabs/export-toolbar';
import { FindingsPanel, type FindingsFilter } from '@/components/workspace-tabs/findings-panel';
import { GuidedScopingAssistant } from '@/components/workspace-tabs/guided-scoping-assistant';
import { MilestoneExportPanel } from '@/components/workspace-tabs/milestone-export-panel';
import { PrintBriefSheet } from '@/components/workspace-tabs/print-brief-sheet';
import { QuestionsPanel } from '@/components/workspace-tabs/questions-panel';
import { cn } from '@/lib/utils/cn';
import {
  buildDownloadFilename,
  buildEditedMarkdown,
  buildEditedPlainText,
  buildKickoffReceiptMarkdown,
  formatAllQuestionsMessage,
  formatSingleQuestionMessage,
  type BriefSectionKey,
  type EditableBriefState,
  type KickoffReceiptMeta,
} from '@/lib/export/brief-export';
import type {
  AnalyzeResponse,
  ClarifySessionPublic,
  ClientQuestion,
  KeyDecisionId,
  KeyDecisionStatus,
} from '@/lib/api/brief-contract';

export type RightTabKey = 'brief' | 'checklist' | 'questions' | 'findings';

export interface SelectionState {
  itemId: string | null;
  source: 'finding' | 'highlight' | null;
  nonce: number;
}

interface ResultsWorkspaceProps {
  analyzedText: string;
  analysis: AnalyzeResponse;
  editableState: EditableBriefState;
  redactionCounts: { emails: number; phones: number } | null;
  activeTab: RightTabKey;
  autoScrollNonce?: number;
  onActiveTabChange: (tab: RightTabKey) => void;
  findingsFilter: FindingsFilter;
  onFindingsFilterChange: (filter: FindingsFilter) => void;
  selection: SelectionState;
  onSelectFinding: (itemId: string) => void;
  onSelectHighlight: (itemId: string) => void;
  onEditFindingSummary: (itemId: string, nextSummary: string) => void;
  onTitleChange: (title: string) => void;
  onSectionChange: (key: BriefSectionKey, value: string) => void;
  onOutOfScopeChange?: (items: string[]) => void;
  onToggleChecklistItem: (id: string) => void;
  onEditChecklistItem: (id: string, nextText: string) => void;
  onDeleteChecklistItem: (id: string) => void;
  onAddChecklistItem: (text: string) => void;
  answerDrafts: Readonly<Record<string, string>>;
  appliedFollowUpCount: number;
  isApplyingAnswers: boolean;
  onAnswerDraftChange: (questionId: string, answer: string) => void;
  onReplaceAnswerDrafts?: (nextDrafts: Record<string, string>) => void;
  onApplyAnswers: (overrideDrafts?: Readonly<Record<string, string>>) => void;
  onEditQuestion: (id: string, nextText: string) => void;
  onMoveQuestion: (index: number, direction: -1 | 1) => void;
  onDeleteQuestion: (id: string) => void;
  onAddCustomQuestion: () => void;
  onCopyToClipboard: (text: string, successMessage: string) => void;
  onDownload: (content: string, filename: string, mimeType: string) => void;
  clarityDelta?: ClarityDeltaInfo | null;
  onSelectDecision?: (decision: KeyDecisionStatus) => void;
  shareSession?: ClarifySessionPublic | null;
  isCreatingShare?: boolean;
  isCheckingShare?: boolean;
  isRevokingShare?: boolean;
  onCreateShareLink?: () => void;
  onCopyShareLink?: () => void;
  onCheckShareReply?: () => void;
  onRevokeShareLink?: () => void;
}

export function ResultsWorkspace({
  analyzedText,
  analysis,
  editableState,
  redactionCounts,
  activeTab,
  autoScrollNonce = 0,
  onActiveTabChange,
  findingsFilter,
  onFindingsFilterChange,
  selection,
  onSelectFinding,
  onSelectHighlight,
  onEditFindingSummary,
  onTitleChange,
  onSectionChange,
  onOutOfScopeChange,
  onToggleChecklistItem,
  onEditChecklistItem,
  onDeleteChecklistItem,
  onAddChecklistItem,
  answerDrafts,
  appliedFollowUpCount,
  isApplyingAnswers,
  onAnswerDraftChange,
  onReplaceAnswerDrafts,
  onApplyAnswers,
  onEditQuestion,
  onMoveQuestion,
  onDeleteQuestion,
  onAddCustomQuestion,
  onCopyToClipboard,
  onDownload,
  clarityDelta,
  onSelectDecision,
  shareSession,
  isCreatingShare = false,
  isCheckingShare = false,
  isRevokingShare = false,
  onCreateShareLink,
  onCopyShareLink,
  onCheckShareReply,
  onRevokeShareLink,
}: ResultsWorkspaceProps) {
  const workspaceTopRef = useRef<HTMLDivElement>(null);
  const [showMilestones, setShowMilestones] = useState(false);
  const [showGuidedChatbot, setShowGuidedChatbot] = useState(false);
  const [chatbotFocusKey, setChatbotFocusKey] = useState<KeyDecisionId | null>(null);
  const [chatbotFocusNonce, setChatbotFocusNonce] = useState(0);
  const hasOpenDecisions =
    analysis.clarity.confirmed < analysis.clarity.total && editableState.questions.length > 0;

  const handleResolveSlotInChatbot = (decisionKey?: KeyDecisionId) => {
    setChatbotFocusKey(decisionKey ?? null);
    setChatbotFocusNonce((n) => n + 1);
    setShowGuidedChatbot(true);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    workspaceTopRef.current?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  useEffect(() => {
    if (autoScrollNonce <= 0) {
      return;
    }
    const el = workspaceTopRef.current;
    if (!el) {
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [autoScrollNonce]);

  const tabClasses = (tab: RightTabKey) =>
    cn(
      'inline-flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition-all duration-150 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:focus-visible:outline-[#2DD4BF]',
      activeTab === tab
        ? 'border-[#0F172A] text-[#0F172A] dark:border-[#2DD4BF] dark:text-[#2DD4BF]'
        : 'border-transparent text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]',
    );

  const receiptMeta: KickoffReceiptMeta = {
    clarifySignOff: shareSession?.signOff ?? null,
    revisionDiff: analysis.revisionDiff ?? null,
    shareToken: shareSession?.token ?? null,
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        ref={workspaceTopRef}
        id="analysis-results"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="scroll-mt-24 space-y-4"
      >
        <AnalysisBanners
          analysis={analysis}
          clarity={analysis.clarity}
          mode={analysis.mode}
          warnings={analysis.warnings}
          downgradeCount={analysis.downgradeCount}
          redactionCounts={redactionCounts}
          clarityDelta={clarityDelta ?? null}
          revisionDiff={analysis.revisionDiff ?? null}
          overrides={analysis.overrides}
          feasibilityWarnings={analysis.feasibilityWarnings}
          {...(onSelectDecision ? { onSelectDecision } : {})}
          onJumpToQuestions={() => onActiveTabChange('questions')}
          onJumpToBrief={() => onActiveTabChange('brief')}
        />

        {hasOpenDecisions && (
          <section
            aria-label="Next scoping path chooser"
            className="rounded-2xl border border-[#E2E5EB] bg-white p-4 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F] print:hidden"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3.5 dark:border-[#1F2937] dark:bg-[#161C28]">
                <div>
                  <p className="font-mono text-[11px] font-bold tracking-wide text-[#475569] uppercase dark:text-[#CBD5E1]">
                    Option 1 · Direct Scoping
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    I already have specific requirements &amp; restrictions
                  </h3>
                  <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                    Edit brief fields directly, answer open questions, or send a client share link.
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowGuidedChatbot(false);
                      onActiveTabChange('questions');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
                  >
                    <PencilLine className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
                    Edit Questions &amp; Brief
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGuidedChatbot(false);
                      onActiveTabChange('brief');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
                    Review Draft Brief
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMilestones(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
                    View Milestones
                  </button>
                  {onCreateShareLink && !shareSession && (
                    <button
                      type="button"
                      onClick={() => {
                        onActiveTabChange('questions');
                        onCreateShareLink();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#99D5D9] bg-[#E6F4F4] px-3 py-1.5 text-xs font-semibold text-[#0D5C63] hover:bg-[#D5ECEC] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Share /c/[token] Link
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/45 p-3.5 dark:border-[#0D5C63] dark:bg-[#0D5C63]/15">
                <div>
                  <p className="font-mono text-[11px] font-bold tracking-wide text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
                    Option 2 · Guided Flow
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    I&apos;m not sure yet — Guide me with Templates &amp; Step-by-Step Chatbot
                  </h3>
                  <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                    Load a starter blueprint and resolve missing scope one clear question at a time.
                  </p>
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    aria-expanded={showGuidedChatbot}
                    onClick={() => setShowGuidedChatbot((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#1E293B] active:scale-[0.98] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
                  >
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    {showGuidedChatbot ? 'Hide Guided Chatbot' : 'Open Blueprints & Chatbot'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {showGuidedChatbot && (
          <GuidedScopingAssistant
            questions={editableState.questions}
            drafts={answerDrafts}
            confirmedContext={analysis.brief.fields}
            alreadyConfirmedKeys={analysis.clarity.decisions
              .filter((decision) => decision.status === 'confirmed')
              .map((decision) => decision.key)}
            focusDecisionKey={chatbotFocusKey}
            focusNonce={chatbotFocusNonce}
            onDraftChange={onAnswerDraftChange}
            onReplaceDrafts={(nextDrafts) => {
              if (onReplaceAnswerDrafts) {
                onReplaceAnswerDrafts(nextDrafts);
              } else {
                for (const [k, v] of Object.entries(nextDrafts)) {
                  onAnswerDraftChange(k, v);
                }
              }
            }}
            onMergeOutOfScope={
              onOutOfScopeChange
                ? (restrictions) => {
                    const merged = Array.from(
                      new Set(
                        [...editableState.outOfScope, ...restrictions]
                          .map((entry) => entry.trim())
                          .filter(Boolean),
                      ),
                    );
                    onOutOfScopeChange(merged);
                  }
                : undefined
            }
            onFinishAndSubmit={(finalDrafts) => {
              onApplyAnswers(finalDrafts);
              setShowGuidedChatbot(false);
            }}
            isSubmitting={isApplyingAnswers}
            confirmedSoFarCount={analysis.clarity.confirmed}
            totalDecisions={analysis.clarity.total}
            submitLabel="Finish & Verify Brief"
            onClose={() => setShowGuidedChatbot(false)}
          />
        )}

        <ExportToolbar
          onCopyMarkdown={() =>
            onCopyToClipboard(
              buildEditedMarkdown(editableState),
              'Copied brief Markdown to clipboard.',
            )
          }
          onDownloadMarkdown={() =>
            onDownload(
              buildEditedMarkdown(editableState),
              buildDownloadFilename(editableState.title, 'md'),
              'text/markdown;charset=utf-8',
            )
          }
          onDownloadText={() =>
            onDownload(
              buildEditedPlainText(editableState),
              buildDownloadFilename(editableState.title, 'txt'),
              'text/plain;charset=utf-8',
            )
          }
          onCopyReceipt={() =>
            onCopyToClipboard(
              buildKickoffReceiptMarkdown(editableState, receiptMeta),
              'Copied Kickoff Scope Receipt with SHA-256 fingerprint.',
            )
          }
          onDownloadReceipt={() =>
            onDownload(
              buildKickoffReceiptMarkdown(editableState, receiptMeta),
              buildDownloadFilename(`${editableState.title}-scope-receipt`, 'md'),
              'text/markdown;charset=utf-8',
            )
          }
          onPrintPdf={() => window.print()}
          showMilestones={showMilestones}
          onToggleMilestones={() => setShowMilestones((prev) => !prev)}
        />

        {showMilestones && (
          <MilestoneExportPanel
            analysis={analysis}
            editableState={editableState}
            onCopyToClipboard={onCopyToClipboard}
            onDownload={onDownload}
            onClose={() => setShowMilestones(false)}
          />
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 print:hidden">
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <AnnotatedRequestPane
              sourceText={analyzedText}
              items={analysis.items}
              vagueTerms={analysis.vagueTerms}
              chunks={analysis.chunks}
              decoySpans={analysis.decoySpans ?? []}
              selectedItemId={selection.itemId}
              selectionSource={selection.source}
              selectionNonce={selection.nonce}
              onSelectHighlight={onSelectHighlight}
              onJumpToQuestions={() => onActiveTabChange('questions')}
            />
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white shadow-xs lg:col-span-7 dark:border-[#1F2937] dark:bg-[#11161F]">
            <Tabs.Root
              value={activeTab}
              onValueChange={(value) => onActiveTabChange(value as RightTabKey)}
            >
              <Tabs.List
                aria-label="Workspace result views"
                className="flex flex-wrap gap-1 border-b border-[#E2E5EB] px-4 pt-1 sm:px-5 dark:border-[#1F2937]"
              >
                <Tabs.Trigger value="brief" className={tabClasses('brief')}>
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  Project Brief
                </Tabs.Trigger>
                <Tabs.Trigger value="checklist" className={tabClasses('checklist')}>
                  <ListChecks className="h-4 w-4" aria-hidden="true" />
                  Checklist ({editableState.checklist.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="questions" className={tabClasses('questions')}>
                  <MessageSquareMore className="h-4 w-4" aria-hidden="true" />
                  Client Questions ({editableState.questions.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="findings" className={tabClasses('findings')}>
                  <SearchCheck className="h-4 w-4" aria-hidden="true" />
                  Analysis ({analysis.items.length})
                </Tabs.Trigger>
              </Tabs.List>

              <div className="p-4 sm:p-5">
                <Tabs.Content value="brief" className="focus-visible:outline-none">
                  <BriefEditorPanel
                    state={editableState}
                    onTitleChange={onTitleChange}
                    onSectionChange={onSectionChange}
                    {...(onOutOfScopeChange ? { onOutOfScopeChange } : {})}
                    {...(editableState.questions.length > 0
                      ? { onResolveInChatbot: handleResolveSlotInChatbot }
                      : {})}
                    onAskClient={() => onActiveTabChange('questions')}
                  />
                </Tabs.Content>

                <Tabs.Content value="checklist" className="focus-visible:outline-none">
                  <ChecklistPanel
                    items={editableState.checklist}
                    onToggleItem={onToggleChecklistItem}
                    onEditItemText={onEditChecklistItem}
                    onDeleteItem={onDeleteChecklistItem}
                    onAddItem={onAddChecklistItem}
                  />
                </Tabs.Content>

                <Tabs.Content value="questions" className="focus-visible:outline-none">
                  <QuestionsPanel
                    questions={editableState.questions}
                    answerDrafts={answerDrafts}
                    appliedFollowUpCount={appliedFollowUpCount}
                    isApplyingAnswers={isApplyingAnswers}
                    onAnswerDraftChange={onAnswerDraftChange}
                    onApplyAnswers={() => onApplyAnswers()}
                    onEditQuestion={onEditQuestion}
                    onMoveQuestion={onMoveQuestion}
                    onDeleteQuestion={onDeleteQuestion}
                    onCopySingle={(q: ClientQuestion) =>
                      onCopyToClipboard(
                        formatSingleQuestionMessage(q),
                        'Copied question to clipboard.',
                      )
                    }
                    onCopyAll={() =>
                      onCopyToClipboard(
                        formatAllQuestionsMessage(editableState.questions),
                        'Copied all questions as client message.',
                      )
                    }
                    onAddCustom={onAddCustomQuestion}
                    shareSession={shareSession ?? null}
                    isCreatingShare={isCreatingShare}
                    isCheckingShare={isCheckingShare}
                    isRevokingShare={isRevokingShare}
                    {...(onCreateShareLink ? { onCreateShareLink } : {})}
                    {...(onCopyShareLink ? { onCopyShareLink } : {})}
                    {...(onCheckShareReply ? { onCheckShareReply } : {})}
                    {...(onRevokeShareLink ? { onRevokeShareLink } : {})}
                  />
                </Tabs.Content>

                <Tabs.Content value="findings" className="focus-visible:outline-none">
                  <FindingsPanel
                    items={analysis.items}
                    vagueTerms={analysis.vagueTerms}
                    downgradeCount={analysis.downgradeCount}
                    filter={findingsFilter}
                    onFilterChange={onFindingsFilterChange}
                    selectedItemId={selection.itemId}
                    selectionSource={selection.source}
                    selectionNonce={selection.nonce}
                    onSelectFinding={onSelectFinding}
                    onEditFindingSummary={onEditFindingSummary}
                  />
                </Tabs.Content>
              </div>
            </Tabs.Root>
          </div>
        </div>

        <PrintBriefSheet
          state={editableState}
          clarifySignOff={shareSession?.signOff ?? null}
          revisionDiff={analysis.revisionDiff ?? null}
          shareToken={shareSession?.token ?? null}
        />
      </motion.div>
    </MotionConfig>
  );
}
