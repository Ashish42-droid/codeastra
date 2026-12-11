'use client';

import * as Tabs from '@radix-ui/react-tabs';
import { FileCheck2, ListChecks, MessageSquareMore, SearchCheck } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useEffect, useRef } from 'react';
import { AnalysisBanners, type ClarityDeltaInfo } from '@/components/analysis-banners';
import { AnnotatedRequestPane } from '@/components/annotated-request-pane';
import { BriefEditorPanel } from '@/components/brief-editor-panel';
import { ChecklistPanel } from '@/components/checklist-panel';
import { ExportToolbar } from '@/components/export-toolbar';
import { FindingsPanel, type FindingsFilter } from '@/components/findings-panel';
import { PrintBriefSheet } from '@/components/print-brief-sheet';
import { QuestionsPanel } from '@/components/questions-panel';
import { cn } from '@/lib/cn';
import {
  buildDownloadFilename,
  buildEditedMarkdown,
  buildEditedPlainText,
  formatAllQuestionsMessage,
  formatSingleQuestionMessage,
  type BriefSectionKey,
  type EditableBriefState,
} from '@/lib/export';
import type { AnalyzeResponse, ClientQuestion, KeyDecisionStatus } from '@/lib/brief-contract';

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
  onActiveTabChange: (tab: RightTabKey) => void;
  findingsFilter: FindingsFilter;
  onFindingsFilterChange: (filter: FindingsFilter) => void;
  selection: SelectionState;
  onSelectFinding: (itemId: string) => void;
  onSelectHighlight: (itemId: string) => void;
  onEditFindingSummary: (itemId: string, nextSummary: string) => void;
  onTitleChange: (title: string) => void;
  onSectionChange: (key: BriefSectionKey, value: string) => void;
  onToggleChecklistItem: (id: string) => void;
  onEditChecklistItem: (id: string, nextText: string) => void;
  onDeleteChecklistItem: (id: string) => void;
  onAddChecklistItem: (text: string) => void;
  answerDrafts: Readonly<Record<string, string>>;
  appliedFollowUpCount: number;
  isApplyingAnswers: boolean;
  onAnswerDraftChange: (questionId: string, answer: string) => void;
  onApplyAnswers: () => void;
  onEditQuestion: (id: string, nextText: string) => void;
  onMoveQuestion: (index: number, direction: -1 | 1) => void;
  onDeleteQuestion: (id: string) => void;
  onAddCustomQuestion: () => void;
  onCopyToClipboard: (text: string, successMessage: string) => void;
  onDownload: (content: string, filename: string, mimeType: string) => void;
  clarityDelta?: ClarityDeltaInfo | null;
  onSelectDecision?: (decision: KeyDecisionStatus) => void;
}

export function ResultsWorkspace({
  analyzedText,
  analysis,
  editableState,
  redactionCounts,
  activeTab,
  onActiveTabChange,
  findingsFilter,
  onFindingsFilterChange,
  selection,
  onSelectFinding,
  onSelectHighlight,
  onEditFindingSummary,
  onTitleChange,
  onSectionChange,
  onToggleChecklistItem,
  onEditChecklistItem,
  onDeleteChecklistItem,
  onAddChecklistItem,
  answerDrafts,
  appliedFollowUpCount,
  isApplyingAnswers,
  onAnswerDraftChange,
  onApplyAnswers,
  onEditQuestion,
  onMoveQuestion,
  onDeleteQuestion,
  onAddCustomQuestion,
  onCopyToClipboard,
  onDownload,
  clarityDelta,
  onSelectDecision,
}: ResultsWorkspaceProps) {
  const workspaceTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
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
  }, [analysis]);

  const tabClasses = (tab: RightTabKey) =>
    cn(
      'inline-flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition-colors sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:focus-visible:outline-indigo-400',
      activeTab === tab
        ? 'border-[#101D35] text-[#101D35] dark:border-indigo-400 dark:text-indigo-200'
        : 'border-transparent text-[#526077] hover:text-[#17243A] dark:text-slate-300 dark:hover:text-white',
    );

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
          clarity={analysis.clarity}
          mode={analysis.mode}
          warnings={analysis.warnings}
          downgradeCount={analysis.downgradeCount}
          redactionCounts={redactionCounts}
          clarityDelta={clarityDelta ?? null}
          {...(onSelectDecision ? { onSelectDecision } : {})}
          onJumpToQuestions={() => onActiveTabChange('questions')}
          onJumpToBrief={() => onActiveTabChange('brief')}
        />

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
          onPrintPdf={() => window.print()}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 print:hidden">
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <AnnotatedRequestPane
              sourceText={analyzedText}
              items={analysis.items}
              vagueTerms={analysis.vagueTerms}
              selectedItemId={selection.itemId}
              selectionSource={selection.source}
              selectionNonce={selection.nonce}
              onSelectHighlight={onSelectHighlight}
              onJumpToQuestions={() => onActiveTabChange('questions')}
            />
          </div>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <Tabs.Root
              value={activeTab}
              onValueChange={(value) => onActiveTabChange(value as RightTabKey)}
            >
              <Tabs.List
                aria-label="Workspace result views"
                className="flex flex-wrap gap-1 border-b border-[#E5EAF1] px-4 pt-1 sm:px-5 dark:border-slate-800"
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
                    onApplyAnswers={onApplyAnswers}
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

        <PrintBriefSheet state={editableState} />
      </motion.div>
    </MotionConfig>
  );
}
