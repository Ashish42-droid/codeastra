'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ClarityDeltaInfo } from '@/components/workbench/analysis-banners';
import type { FindingsFilter } from '@/components/workspace-tabs/findings-panel';
import { HeroSection } from '@/components/landing/hero-section';
import { LandingSections } from '@/components/landing/landing-sections';
import type { QualityComparisonItem } from '@/components/workbench/quality-comparison-panel';
import { RequestInputPanel } from '@/components/workbench/request-input-panel';
import type { RightTabKey, SelectionState } from '@/components/workbench/results-workspace';
import { FeedbackModal } from '@/components/layout/feedback-modal';
import { SiteNavbar } from '@/components/layout/site-navbar';
import { ToastBanner } from '@/components/ui/toast-banner';
import { useAnalysisStream, type PipelineRequestMeta } from '@/hooks/use-analysis-stream';
import { useClarifyShare } from '@/hooks/use-clarify-share';
import {
  createEditableBriefState,
  DECISION_TO_BRIEF_SECTION,
  type BriefSectionKey,
  type EditableBriefState,
} from '@/lib/export/brief-export';
import {
  buildCombinedFollowUpRequest,
  extractOriginalRequest,
  type FollowUpAnswer,
} from '@/lib/scoping/follow-up';
import { EXCLUSIONS_DRAFT_KEY } from '@/lib/scoping/scoping-templates';
import {
  clearSavedRequests,
  deleteSavedRequest,
  getActiveWorkspaceEntry,
  getSavedRequestsServerSnapshot,
  getSavedRequestsSnapshot,
  saveOrUpdateRequestEntry,
  setActiveWorkspaceOriginalRequest,
  subscribeSavedRequests,
  type SavedRequestEntry,
} from '@/lib/scoping/history';
import { redactSensitiveInfo } from '@/lib/import/redact';
import {
  KEY_DECISION_LABELS,
  preflightGuardInput as guardInput,
  type AnalyzeResponse,
  type ClientQuestion,
  type KeyDecisionStatus,
  type PreviousAnalysisSnapshot,
  type SourceChunkInput,
} from '@/lib/api/brief-contract';

const QualityComparisonPanel = dynamic(() =>
  import('@/components/workbench/quality-comparison-panel').then((m) => m.QualityComparisonPanel),
);

const AnalysisProgress = dynamic(() =>
  import('@/components/workbench/analysis-progress').then((m) => m.AnalysisProgress),
);

const PreviousRequestsPanel = dynamic(() =>
  import('@/components/workbench/previous-requests-panel').then((m) => m.PreviousRequestsPanel),
);

const ResultsWorkspace = dynamic(
  () => import('@/components/workbench/results-workspace').then((m) => m.ResultsWorkspace),
  {
    loading: () => (
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 text-sm text-[#475569] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#CBD5E1]">
        Loading results workspace...
      </div>
    ),
  },
);

interface BriefWorkbenchProps {
  comparisons: readonly QualityComparisonItem[];
}

function mergeOutOfScopeLists(...lists: ReadonlyArray<readonly string[] | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!list) continue;
    for (const raw of list) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  }
  return out;
}

export function BriefWorkbench({ comparisons }: BriefWorkbenchProps) {
  const [rawInput, setRawInput] = useState('');
  const [importedChunks, setImportedChunks] = useState<SourceChunkInput[]>([]);
  const [analysisVersion, setAnalysisVersion] = useState(1);
  const [redactContactInfo, setRedactContactInfo] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [showPreviousRequests, setShowPreviousRequests] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  const savedRequests = useSyncExternalStore(
    subscribeSavedRequests,
    getSavedRequestsSnapshot,
    getSavedRequestsServerSnapshot,
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [originalRequestText, setOriginalRequestText] = useState('');
  const [followUpAnswers, setFollowUpAnswers] = useState<FollowUpAnswer[]>([]);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [clarityDelta, setClarityDelta] = useState<ClarityDeltaInfo | null>(null);

  const [analyzedText, setAnalyzedText] = useState('');
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [editableState, setEditableState] = useState<EditableBriefState | null>(null);
  const [redactionCounts, setRedactionCounts] = useState<{
    emails: number;
    phones: number;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<RightTabKey>('findings');
  const [autoScrollNonce, setAutoScrollNonce] = useState(0);
  const [findingsFilter, setFindingsFilter] = useState<FindingsFilter>('All');
  const [selection, setSelection] = useState<SelectionState>({
    itemId: null,
    source: null,
    nonce: 0,
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextHistorySyncRef = useRef(false);
  const workspaceSectionRef = useRef<HTMLElement | null>(null);
  const inputTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const {
    shareSession,
    setShareSession,
    isCreatingShare,
    isCheckingShare,
    isRevokingShare,
    syncShareTokenSession,
    checkShareReply,
    createShareLink,
    revokeShareLink,
  } = useClarifyShare({
    currentVersion: analysisVersion,
    onError: setErrorMessage,
    onToast: showToast,
    onRevisionApplied: (data) => {
      if (!data.latestAnalysis) {
        return;
      }
      const nextAnalysis = data.latestAnalysis;
      const nextEditable = createEditableBriefState(nextAnalysis);
      const mergedOutOfScope = mergeOutOfScopeLists(
        editableState?.outOfScope,
        data.outOfScope,
        nextEditable.outOfScope,
      );
      setAnalysis(nextAnalysis);
      if (data.analyzedText) {
        setAnalyzedText(data.analyzedText);
      }
      setAnalysisVersion(data.version);
      setEditableState({
        ...nextEditable,
        outOfScope: mergedOutOfScope,
      });
      if (data.revisionDiff) {
        setClarityDelta({
          previousConfirmed: data.revisionDiff.previousConfirmed,
          nextConfirmed: data.revisionDiff.nextConfirmed,
          newlyConfirmedLabels: data.revisionDiff.transitions
            .filter((t) => t.toStatus === 'confirmed')
            .map((t) => t.label),
          appliedAnswersCount: data.submissions.at(-1)?.answers.length ?? 0,
        });
      }
    },
  });

  const handlePipelineResult = ({
    response: finalResponse,
    cleanedSource,
    meta,
  }: {
    response: AnalyzeResponse;
    cleanedSource: string;
    meta: PipelineRequestMeta;
  }) => {
    const baseEditable = createEditableBriefState(finalResponse);
    const sameRequest = meta.immutableOriginal === originalRequestText;
    const initialEditable: EditableBriefState = {
      ...baseEditable,
      outOfScope: mergeOutOfScopeLists(
        sameRequest ? editableState?.outOfScope : undefined,
        baseEditable.outOfScope,
      ),
    };

    let nextDelta: ClarityDeltaInfo | null = null;
    if (meta.previousClarity) {
      const prevConfirmed = new Set(
        meta.previousClarity.decisions.filter((d) => d.status === 'confirmed').map((d) => d.key),
      );
      const newlyConfirmedLabels = finalResponse.clarity.decisions
        .filter((d) => d.status === 'confirmed' && !prevConfirmed.has(d.key))
        .map((d) => d.label);

      nextDelta = {
        previousConfirmed: meta.previousClarity.confirmed,
        nextConfirmed: finalResponse.clarity.confirmed,
        newlyConfirmedLabels,
        appliedAnswersCount: meta.appliedAnswersCount ?? meta.nextFollowUps.length,
      };
    }

    const resolvedVersion = meta.nextVersion ?? 1;
    skipNextHistorySyncRef.current = true;
    setOriginalRequestText(meta.immutableOriginal);
    setFollowUpAnswers(meta.nextFollowUps);
    setAnswerDrafts({});
    setAnalyzedText(cleanedSource);
    setAnalysis(finalResponse);
    setAnalysisVersion(resolvedVersion);
    setEditableState(initialEditable);
    setRedactionCounts(meta.redactionCounts);
    setClarityDelta(nextDelta);
    setFindingsFilter('All');
    setActiveTab(meta.nextTab ?? 'findings');
    setAutoScrollNonce((prev) => prev + 1);
    setSelection({ itemId: null, source: null, nonce: 0 });

    saveOrUpdateRequestEntry({
      originalRequest: meta.immutableOriginal,
      followUps: meta.nextFollowUps,
      title: finalResponse.brief.title,
      clarityLabel: finalResponse.clarity.label,
      confirmedCount: finalResponse.clarity.confirmed,
      mode: finalResponse.mode,
      outOfScope: initialEditable.outOfScope,
      cachedAnalysis: finalResponse,
      cachedEditableState: initialEditable,
      cachedAnalyzedText: cleanedSource,
      cachedRedactionCounts: meta.redactionCounts,
      ...(meta.chunksToSend ? { cachedChunks: [...meta.chunksToSend] } : {}),
      cachedVersion: resolvedVersion,
      ...(meta.previousSnapshot ? { cachedPreviousSnapshot: meta.previousSnapshot } : {}),
      cachedShareSession: shareSession,
    });
    setActiveWorkspaceOriginalRequest(meta.immutableOriginal);
  };

  const {
    isLoading,
    loadingStage,
    statusMessage,
    earlyVagueTerms,
    isAnalyzingRef,
    executePipelineRequest,
    cancelAnalysis,
    switchToInstantRules,
    resetStream,
  } = useAnalysisStream({
    onError: setErrorMessage,
    onToast: showToast,
    onResult: handlePipelineResult,
  });

  useEffect(() => {
    if (skipNextHistorySyncRef.current) {
      skipNextHistorySyncRef.current = false;
      return;
    }
    if (!originalRequestText || !analysis || !editableState || isLoading) {
      return;
    }
    saveOrUpdateRequestEntry({
      originalRequest: originalRequestText,
      followUps: followUpAnswers,
      title: editableState.title || analysis.brief.title,
      clarityLabel: analysis.clarity.label,
      confirmedCount: analysis.clarity.confirmed,
      mode: analysis.mode,
      outOfScope: editableState.outOfScope,
      cachedAnalysis: analysis,
      cachedEditableState: editableState,
      cachedAnalyzedText: analyzedText,
      cachedRedactionCounts: redactionCounts,
      cachedChunks: importedChunks,
      cachedVersion: analysisVersion,
      cachedShareSession: shareSession,
    });
  }, [
    analysis,
    analysisVersion,
    analyzedText,
    editableState,
    followUpAnswers,
    importedChunks,
    isLoading,
    originalRequestText,
    redactionCounts,
    shareSession,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const activeEntry = getActiveWorkspaceEntry();
    if (!activeEntry?.cachedAnalysis || !activeEntry.cachedEditableState) {
      return;
    }

    const restoreAsync = async () => {
      await Promise.resolve();
      if (!active || !activeEntry.cachedAnalysis || !activeEntry.cachedEditableState) {
        return;
      }
      skipNextHistorySyncRef.current = true;
      setRawInput(activeEntry.originalRequest);
      setOriginalRequestText(activeEntry.originalRequest);
      setFollowUpAnswers(activeEntry.followUps);
      setAnalyzedText(
        activeEntry.cachedAnalyzedText ??
          buildCombinedFollowUpRequest(activeEntry.originalRequest, activeEntry.followUps),
      );
      setAnalysis(activeEntry.cachedAnalysis);
      const restoredVersion = activeEntry.cachedVersion ?? 1;
      setAnalysisVersion(restoredVersion);
      setImportedChunks(activeEntry.cachedChunks ?? []);
      setEditableState({
        ...activeEntry.cachedEditableState,
        outOfScope: mergeOutOfScopeLists(
          activeEntry.cachedEditableState.outOfScope,
          activeEntry.outOfScope,
          activeEntry.cachedAnalysis.outOfScope,
        ),
      });
      setRedactionCounts(activeEntry.cachedRedactionCounts ?? null);
      if (activeEntry.cachedShareSession && !activeEntry.cachedShareSession.revoked) {
        setShareSession(activeEntry.cachedShareSession);
        void syncShareTokenSession(activeEntry.cachedShareSession, {
          silent: true,
          currentVersion: restoredVersion,
        });
      }
    };

    void restoreAsync();
    return () => {
      active = false;
    };
    // Restore active workspace once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheckShareReply = async (silent = false) => {
    await checkShareReply(silent);
  };

  const handleCreateShareLink = async () => {
    if (!analysis || !editableState) {
      return;
    }
    await createShareLink({
      originalText: originalRequestText || analyzedText,
      ...(importedChunks.length > 0 && !redactContactInfo ? { chunks: importedChunks } : {}),
      briefTitle: editableState.title || analysis.brief.title,
      confirmedContext: analysis.brief.fields,
      outOfScope: editableState.outOfScope,
      openQuestions: editableState.questions,
      clarity: analysis.clarity,
      latestAnalysis: analysis,
    });
  };

  const handleRevokeShareLink = async () => {
    await revokeShareLink();
  };

  const jumpToAnalyze = () => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    workspaceSectionRef.current?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
    setTimeout(
      () => {
        inputTextareaRef.current?.focus({ preventScroll: true });
      },
      reduced ? 0 : 250,
    );
  };

  const handleAnalyze = async () => {
    if (isLoading || isAnalyzingRef.current) {
      return;
    }
    let textForPipeline = rawInput;
    let appliedRedaction: { emails: number; phones: number } | null = null;
    if (redactContactInfo) {
      const redacted = redactSensitiveInfo(rawInput);
      textForPipeline = redacted.text;
      appliedRedaction = {
        emails: redacted.emailsRedacted,
        phones: redacted.phonesRedacted,
      };
    }

    const preflight = guardInput(textForPipeline);
    if (!preflight.ok) {
      setErrorMessage(preflight.error);
      return;
    }

    const cleanOriginal = extractOriginalRequest(preflight.text);
    const activeChunks =
      importedChunks.length > 0 && !redactContactInfo ? importedChunks : undefined;
    const prevSnapshot: PreviousAnalysisSnapshot | undefined =
      analysis && cleanOriginal === originalRequestText
        ? {
            version: analysisVersion,
            clarity: analysis.clarity,
            feasibilityCount: analysis.feasibilityWarnings.length,
            questionCount: analysis.questions.length,
          }
        : undefined;

    await executePipelineRequest(textForPipeline, {
      immutableOriginal: cleanOriginal,
      nextFollowUps: [],
      redactionCounts: appliedRedaction,
      nextTab: 'findings',
      ...(activeChunks ? { chunksToSend: activeChunks } : {}),
      ...(prevSnapshot
        ? {
            previousClarity: analysis!.clarity,
            previousSnapshot: prevSnapshot,
            nextVersion: analysisVersion + 1,
          }
        : { nextVersion: 1 }),
    });
  };

  const handleApplyAnswers = async (overrideDrafts?: Readonly<Record<string, string>>) => {
    if (!editableState || !analysis || isLoading || isAnalyzingRef.current) {
      return;
    }
    const sourceDrafts = overrideDrafts ?? answerDrafts;
    const baseOriginal = originalRequestText || extractOriginalRequest(rawInput);
    const newlyAnswered: FollowUpAnswer[] = [];

    for (const q of editableState.questions) {
      const rawAnswer = (sourceDrafts[q.id] ?? '').trim();
      if (!rawAnswer) {
        continue;
      }
      const cleanAnswer = redactContactInfo ? redactSensitiveInfo(rawAnswer).text : rawAnswer;
      const label = q.decisionKey ? KEY_DECISION_LABELS[q.decisionKey] : 'Clarification';
      newlyAnswered.push({
        id: q.id,
        label,
        question: q.question,
        answer: cleanAnswer,
      });
    }

    const rawExclusion = (sourceDrafts[EXCLUSIONS_DRAFT_KEY] ?? '').trim();
    if (rawExclusion) {
      const cleanExclusion = redactContactInfo
        ? redactSensitiveInfo(rawExclusion).text
        : rawExclusion;
      newlyAnswered.push({
        id: 'custom-v1-exclusions',
        label: 'v1 Scope Exclusions',
        question: 'What is explicitly out of scope or restricted in v1?',
        answer: cleanExclusion,
      });
    }

    if (newlyAnswered.length === 0) {
      return;
    }

    const mergedAnswers = [...followUpAnswers];
    for (const item of newlyAnswered) {
      const existingIdx = mergedAnswers.findIndex(
        (existing) =>
          existing.label.toLowerCase() === item.label.toLowerCase() &&
          item.label !== 'Clarification',
      );
      if (existingIdx !== -1) {
        mergedAnswers[existingIdx] = item;
      } else {
        mergedAnswers.push(item);
      }
    }

    const combinedPayload = buildCombinedFollowUpRequest(baseOriginal, mergedAnswers);
    const prevSnapshot: PreviousAnalysisSnapshot = {
      version: analysisVersion,
      clarity: analysis.clarity,
      feasibilityCount: analysis.feasibilityWarnings.length,
      questionCount: analysis.questions.length,
    };
    await executePipelineRequest(combinedPayload, {
      immutableOriginal: baseOriginal,
      nextFollowUps: mergedAnswers,
      redactionCounts,
      nextTab: 'brief',
      previousClarity: analysis.clarity,
      previousSnapshot: prevSnapshot,
      nextVersion: analysisVersion + 1,
      ...(importedChunks.length > 0 ? { chunksToSend: importedChunks } : {}),
      appliedAnswersCount: newlyAnswered.length,
      toastOnSuccess: `Applied ${newlyAnswered.length} client answer${newlyAnswered.length === 1 ? '' : 's'} and updated the brief.`,
    });
  };

  const handleReanalyzeSaved = async (entry: SavedRequestEntry) => {
    setRawInput(entry.originalRequest);
    setShowPreviousRequests(false);
    const combinedPayload = buildCombinedFollowUpRequest(entry.originalRequest, entry.followUps);
    await executePipelineRequest(combinedPayload, {
      immutableOriginal: entry.originalRequest,
      nextFollowUps: entry.followUps,
      redactionCounts: null,
      nextTab: 'findings',
      toastOnSuccess: 'Re-ran fresh analysis on saved client request.',
    });
  };

  const handleLoadSavedFull = async (entry: SavedRequestEntry) => {
    setRawInput(entry.originalRequest);
    setShowPreviousRequests(false);
    setErrorMessage(null);

    if (entry.cachedAnalysis && entry.cachedEditableState) {
      skipNextHistorySyncRef.current = true;
      setOriginalRequestText(entry.originalRequest);
      setFollowUpAnswers(entry.followUps);
      setAnswerDrafts({});
      setAnalyzedText(
        entry.cachedAnalyzedText ??
          buildCombinedFollowUpRequest(entry.originalRequest, entry.followUps),
      );
      const restoredVersion = entry.cachedVersion ?? 1;
      setAnalysis(entry.cachedAnalysis);
      setAnalysisVersion(restoredVersion);
      setImportedChunks(entry.cachedChunks ?? []);
      setEditableState({
        ...entry.cachedEditableState,
        outOfScope: mergeOutOfScopeLists(
          entry.cachedEditableState.outOfScope,
          entry.outOfScope,
          entry.cachedAnalysis.outOfScope,
        ),
      });
      setRedactionCounts(entry.cachedRedactionCounts ?? null);
      setClarityDelta(null);
      setFindingsFilter('All');
      setActiveTab('brief');
      setSelection({ itemId: null, source: null, nonce: 0 });
      setActiveWorkspaceOriginalRequest(entry.originalRequest);
      if (entry.cachedShareSession && !entry.cachedShareSession.revoked) {
        setShareSession(entry.cachedShareSession);
        void syncShareTokenSession(entry.cachedShareSession, {
          silent: true,
          currentVersion: restoredVersion,
        });
      } else {
        setShareSession(null);
      }
      showToast('Restored saved brief & edits instantly (offline cache).');
      return;
    }

    await handleReanalyzeSaved(entry);
  };

  const handleLoadSavedOriginalOnly = (entry: SavedRequestEntry) => {
    setRawInput(entry.originalRequest);
    setFollowUpAnswers([]);
    setAnswerDrafts({});
    setClarityDelta(null);
    setShowPreviousRequests(false);
    showToast('Loaded original client wording into the editor.');
  };

  const handleClear = () => {
    resetStream();
    setActiveWorkspaceOriginalRequest(null);
    setRawInput('');
    setImportedChunks([]);
    setAnalysisVersion(1);
    setShareSession(null);
    setOriginalRequestText('');
    setFollowUpAnswers([]);
    setAnswerDrafts({});
    setClarityDelta(null);
    setErrorMessage(null);
    setAnalysis(null);
    setEditableState(null);
    setAnalyzedText('');
    setRedactionCounts(null);
    setSelection({ itemId: null, source: null, nonce: 0 });
  };

  const handleSelectDecision = (decision: KeyDecisionStatus) => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (decision.status === 'confirmed') {
      setActiveTab('brief');
      const sectionKey = DECISION_TO_BRIEF_SECTION[decision.key];
      setTimeout(() => {
        const el = document.getElementById(`brief-section-${sectionKey}`);
        if (el) {
          el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
          el.focus({ preventScroll: true });
        }
      }, 60);
      return;
    }

    setActiveTab('questions');
    const matchingQuestion = editableState?.questions.find((q) => q.decisionKey === decision.key);
    if (matchingQuestion) {
      setTimeout(() => {
        const el = document.getElementById(`answer-input-${matchingQuestion.id}`);
        if (el) {
          el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
          el.focus({ preventScroll: true });
        }
      }, 60);
    }
  };

  const handleSelectFinding = (itemId: string) => {
    setSelection((prev) => ({
      itemId,
      source: 'finding',
      nonce: prev.nonce + 1,
    }));
  };

  const handleSelectHighlight = (itemId: string) => {
    setActiveTab('findings');
    setFindingsFilter('All');
    setSelection((prev) => ({
      itemId,
      source: 'highlight',
      nonce: prev.nonce + 1,
    }));
  };

  const handleEditFindingSummary = (itemId: string, nextSummary: string) => {
    const prevItem = analysis?.items.find((item) => item.id === itemId);
    setAnalysis((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId ? { ...item, summary: nextSummary } : item,
        ),
      };
    });
    if (prevItem && prevItem.summary !== nextSummary) {
      const targetSectionKey = prevItem.decisionKey
        ? DECISION_TO_BRIEF_SECTION[prevItem.decisionKey]
        : undefined;
      setEditableState((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          sections: prev.sections.map((section) => {
            if (
              targetSectionKey &&
              section.key !== targetSectionKey &&
              !section.value.includes(prevItem.summary)
            ) {
              return section;
            }
            if (!section.value.includes(prevItem.summary)) {
              return section;
            }
            return {
              ...section,
              value: section.value.replace(prevItem.summary, nextSummary),
            };
          }),
          needsClarification: prev.needsClarification.map((note) =>
            note.id === itemId ? { ...note, summary: nextSummary } : note,
          ),
          checklist: prev.checklist.map((entry) =>
            entry.text === prevItem.summary ? { ...entry, text: nextSummary } : entry,
          ),
        };
      });
    }
    showToast('Updated finding note and synced brief.');
  };

  const copyToClipboard = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMessage);
    } catch {
      showToast('Clipboard access blocked. Please select and copy the text manually.');
    }
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}`);
  };

  const handleUpdateSection = (key: BriefSectionKey, value: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        sections: prev.sections.map((section) =>
          section.key === key ? { ...section, value } : section,
        ),
      };
    });
  };

  const handleUpdateOutOfScope = (outOfScope: string[]) => {
    setEditableState((prev) => (prev ? { ...prev, outOfScope } : prev));
  };

  const handleToggleChecklistItem = (id: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        checklist: prev.checklist.map((item) =>
          item.id === id ? { ...item, checked: !item.checked } : item,
        ),
      };
    });
  };

  const handleEditChecklistItem = (id: string, nextText: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        checklist: prev.checklist.map((item) =>
          item.id === id ? { ...item, text: nextText } : item,
        ),
      };
    });
  };

  const handleDeleteChecklistItem = (id: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        checklist: prev.checklist.filter((item) => item.id !== id),
      };
    });
  };

  const handleAddChecklistItem = (text: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        checklist: [
          ...prev.checklist,
          {
            id: `chk-custom-${Date.now()}`,
            title: 'Custom Decision',
            text,
            status: 'Missing',
            checked: false,
          },
        ],
      };
    });
  };

  const handleEditQuestion = (id: string, question: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        questions: prev.questions.map((q) => (q.id === id ? { ...q, question } : q)),
      };
    });
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.questions.length) {
        return prev;
      }
      const next = [...prev.questions];
      const moved = next[index]!;
      next[index] = next[targetIndex]!;
      next[targetIndex] = moved;
      return { ...prev, questions: next };
    });
  };

  const handleDeleteQuestion = (id: string) => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
      };
    });
  };

  const handleAddCustomQuestion = () => {
    setEditableState((prev) => {
      if (!prev) {
        return prev;
      }
      const customQuestion: ClientQuestion = {
        id: `q-custom-${Date.now()}`,
        priority: 'Medium',
        question: 'Could you clarify this project detail before we finalize the scope?',
        riskIfUnanswered: 'Unclarified expectations may cause rework during delivery.',
        sourceLabel: 'Missing',
      };
      return {
        ...prev,
        questions: [...prev.questions, customQuestion],
      };
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#0F172A] dark:bg-[#0A0D12] dark:text-slate-100 print:bg-white print:text-slate-900">
      <div className="print:hidden">
        <SiteNavbar
          savedRequestCount={savedRequests.length}
          showPreviousRequests={showPreviousRequests}
          onTogglePreviousRequests={() => {
            setShowPreviousRequests((prev) => {
              const next = !prev;
              if (next) {
                jumpToAnalyze();
              }
              return next;
            });
            setShowComparison(false);
          }}
          onJumpToAnalyze={jumpToAnalyze}
          onOpenFeedback={() => setShowFeedbackModal(true)}
        />
      </div>

      <main className="print:p-0">
        <div className="print:hidden">
          <HeroSection
            onAnalyzeFirstRequest={jumpToAnalyze}
            onLoadHeroSample={() => {
              setRawInput('Build a modern website quickly.');
              jumpToAnalyze();
            }}
          />
        </div>

        <section
          ref={workspaceSectionRef}
          id="analyze-workspace"
          aria-label="BriefReady interactive workspace"
          className="scroll-mt-24 border-t border-[#E2E5EB] bg-[#FAF9F5] py-14 sm:py-16 dark:border-[#1F2937] dark:bg-[#0A0D12] print:border-0 print:bg-white print:py-0"
        >
          <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8 print:max-w-none print:p-0">
            {showPreviousRequests && (
              <PreviousRequestsPanel
                entries={savedRequests}
                onLoadFull={handleLoadSavedFull}
                onReanalyzeEntry={handleReanalyzeSaved}
                onLoadOriginalOnly={handleLoadSavedOriginalOnly}
                onDeleteEntry={(id: string) => {
                  deleteSavedRequest(id);
                  showToast('Removed request from history.');
                }}
                onClearAll={() => {
                  clearSavedRequests();
                  showToast('Cleared previous requests history.');
                }}
              />
            )}

            {showComparison && (
              <QualityComparisonPanel
                comparisons={comparisons}
                onLoadExample={(text: string) => {
                  setRawInput(text);
                  setShowComparison(false);
                  inputTextareaRef.current?.focus({ preventScroll: true });
                }}
              />
            )}

            <RequestInputPanel
              value={rawInput}
              onChange={setRawInput}
              importedChunks={importedChunks}
              onImportedChunksChange={setImportedChunks}
              redactContactInfo={redactContactInfo}
              onRedactChange={setRedactContactInfo}
              isLoading={isLoading}
              errorMessage={errorMessage}
              onSubmit={handleAnalyze}
              onClear={handleClear}
              onToggleComparison={() => {
                setShowComparison((prev) => !prev);
                setShowPreviousRequests(false);
              }}
              showComparison={showComparison}
              textareaRef={inputTextareaRef}
              onNotify={showToast}
            />

            {isLoading && (
              <AnalysisProgress
                currentStage={loadingStage}
                statusMessage={statusMessage}
                earlyVagueTerms={earlyVagueTerms}
                onCancel={cancelAnalysis}
                onSwitchToInstantRules={switchToInstantRules}
              />
            )}

            {!isLoading && analysis && editableState && (
              <ResultsWorkspace
                analyzedText={analyzedText}
                analysis={analysis}
                editableState={editableState}
                redactionCounts={redactionCounts}
                activeTab={activeTab}
                autoScrollNonce={autoScrollNonce}
                onActiveTabChange={setActiveTab}
                findingsFilter={findingsFilter}
                onFindingsFilterChange={setFindingsFilter}
                selection={selection}
                onSelectFinding={handleSelectFinding}
                onSelectHighlight={handleSelectHighlight}
                onEditFindingSummary={handleEditFindingSummary}
                onTitleChange={(title: string) =>
                  setEditableState((prev) => (prev ? { ...prev, title } : prev))
                }
                onSectionChange={handleUpdateSection}
                onOutOfScopeChange={handleUpdateOutOfScope}
                onToggleChecklistItem={handleToggleChecklistItem}
                onEditChecklistItem={handleEditChecklistItem}
                onDeleteChecklistItem={handleDeleteChecklistItem}
                onAddChecklistItem={handleAddChecklistItem}
                answerDrafts={answerDrafts}
                appliedFollowUpCount={followUpAnswers.length}
                isApplyingAnswers={isLoading}
                onAnswerDraftChange={(questionId: string, answer: string) =>
                  setAnswerDrafts((prev) => ({ ...prev, [questionId]: answer }))
                }
                onReplaceAnswerDrafts={setAnswerDrafts}
                onApplyAnswers={handleApplyAnswers}
                onEditQuestion={handleEditQuestion}
                onMoveQuestion={handleMoveQuestion}
                onDeleteQuestion={handleDeleteQuestion}
                onAddCustomQuestion={handleAddCustomQuestion}
                onCopyToClipboard={copyToClipboard}
                onDownload={triggerDownload}
                clarityDelta={clarityDelta}
                onSelectDecision={handleSelectDecision}
                shareSession={shareSession}
                isCreatingShare={isCreatingShare}
                isCheckingShare={isCheckingShare}
                isRevokingShare={isRevokingShare}
                onCreateShareLink={() => void handleCreateShareLink()}
                onCopyShareLink={() => {
                  if (!shareSession) {
                    return;
                  }
                  const url =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/c/${shareSession.token}`
                      : `/c/${shareSession.token}`;
                  void copyToClipboard(url, 'Copied client clarification link.');
                }}
                onCheckShareReply={() => void handleCheckShareReply(false)}
                onRevokeShareLink={() => void handleRevokeShareLink()}
              />
            )}
          </div>
        </section>

        <LandingSections
          onJumpToAnalyze={jumpToAnalyze}
          onOpenFeedback={() => setShowFeedbackModal(true)}
        />
      </main>

      <FeedbackModal
        open={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        pageContext={analysis ? `workspace (${analysis.clarity.label})` : 'landing'}
        onNotify={showToast}
      />

      <ToastBanner message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </div>
  );
}
