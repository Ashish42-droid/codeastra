'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ClarityDeltaInfo } from '@/components/analysis-banners';
import type { LoadingStageKey } from '@/components/analysis-progress';
import type { FindingsFilter } from '@/components/findings-panel';
import { HeroSection } from '@/components/hero-section';
import { LandingSections } from '@/components/landing-sections';
import type { QualityComparisonItem } from '@/components/quality-comparison-panel';
import { RequestInputPanel } from '@/components/request-input-panel';
import type { RightTabKey, SelectionState } from '@/components/results-workspace';
import { SiteNavbar } from '@/components/site-navbar';
import { ToastBanner } from '@/components/toast-banner';
import {
  createEditableBriefState,
  DECISION_TO_BRIEF_SECTION,
  type BriefSectionKey,
  type EditableBriefState,
} from '@/lib/export';
import {
  buildCombinedFollowUpRequest,
  extractOriginalRequest,
  type FollowUpAnswer,
} from '@/lib/follow-up';
import { EXCLUSIONS_DRAFT_KEY } from '@/lib/scoping-templates';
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
} from '@/lib/history';
import { redactSensitiveInfo } from '@/lib/redact';
import {
  describeFetchFailure,
  getAnalyzeEndpoint,
  getClarifyEndpoint,
  validateEndpointForBrowser,
} from '@/lib/api';
import {
  KEY_DECISION_LABELS,
  preflightGuardInput as guardInput,
  type AnalyzeResponse,
  type AnalyzeStageEvent,
  type ClarifySessionPublic,
  type ClaritySummary,
  type ClientQuestion,
  type KeyDecisionStatus,
  type PreviousAnalysisSnapshot,
  type SourceChunkInput,
  type VagueTermHit,
} from '@/lib/brief-contract';

const QualityComparisonPanel = dynamic(() =>
  import('@/components/quality-comparison-panel').then((m) => m.QualityComparisonPanel),
);

const AnalysisProgress = dynamic(() =>
  import('@/components/analysis-progress').then((m) => m.AnalysisProgress),
);

const PreviousRequestsPanel = dynamic(() =>
  import('@/components/previous-requests-panel').then((m) => m.PreviousRequestsPanel),
);

const ResultsWorkspace = dynamic(
  () => import('@/components/results-workspace').then((m) => m.ResultsWorkspace),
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

export function BriefWorkbench({ comparisons }: BriefWorkbenchProps) {
  const [rawInput, setRawInput] = useState('');
  const [importedChunks, setImportedChunks] = useState<SourceChunkInput[]>([]);
  const [analysisVersion, setAnalysisVersion] = useState(1);
  const [redactContactInfo, setRedactContactInfo] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [showPreviousRequests, setShowPreviousRequests] = useState(false);

  const savedRequests = useSyncExternalStore(
    subscribeSavedRequests,
    getSavedRequestsSnapshot,
    getSavedRequestsServerSnapshot,
  );

  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<LoadingStageKey>('guard');
  const [statusMessage, setStatusMessage] = useState('Scanning wording...');
  const [earlyVagueTerms, setEarlyVagueTerms] = useState<VagueTermHit[]>([]);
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

  const [shareSession, setShareSession] = useState<ClarifySessionPublic | null>(null);
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [isCheckingShare, setIsCheckingShare] = useState(false);
  const [isRevokingShare, setIsRevokingShare] = useState(false);

  const isAnalyzingRef = useRef(false);
  const isCreatingShareRef = useRef(false);
  const isCheckingShareRef = useRef(false);
  const isRevokingShareRef = useRef(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingRequestRef = useRef<{
    textToSend: string;
    meta: {
      immutableOriginal: string;
      nextFollowUps: FollowUpAnswer[];
      redactionCounts: { emails: number; phones: number } | null;
      nextTab?: RightTabKey;
      toastOnSuccess?: string;
      previousClarity?: ClaritySummary;
      previousSnapshot?: PreviousAnalysisSnapshot;
      chunksToSend?: readonly SourceChunkInput[];
      nextVersion?: number;
      appliedAnswersCount?: number;
      rulesOnly?: boolean;
    };
  } | null>(null);
  const skipNextHistorySyncRef = useRef(false);
  const workspaceSectionRef = useRef<HTMLElement | null>(null);
  const inputTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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
      abortControllerRef.current?.abort();
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const syncShareTokenSession = async (
    targetSession: ClarifySessionPublic,
    options: { silent?: boolean; currentVersion?: number } = {},
  ) => {
    if (isCheckingShareRef.current) {
      return;
    }
    const endpoint = getClarifyEndpoint(`/${encodeURIComponent(targetSession.token)}`);
    isCheckingShareRef.current = true;
    if (!options.silent) {
      setIsCheckingShare(true);
    }
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      if (res.status === 404 || res.status === 410) {
        setShareSession(null);
        showToast('Clarification link expired or was revoked.');
        return;
      }
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as ClarifySessionPublic;
      const baseVer = options.currentVersion ?? targetSession.version;
      const hadUpdate = data.version > baseVer || Boolean(data.signOff && !targetSession.signOff);
      setShareSession(data);
      if (data.latestAnalysis && data.version > baseVer) {
        const nextAnalysis = data.latestAnalysis;
        const nextEditable = createEditableBriefState(nextAnalysis);
        setAnalysis(nextAnalysis);
        if (data.analyzedText) {
          setAnalyzedText(data.analyzedText);
        }
        setAnalysisVersion(data.version);
        setEditableState(nextEditable);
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
        showToast(`Client replied (v${data.version}): ${nextAnalysis.clarity.label}`);
      } else if (!options.silent && !hadUpdate) {
        showToast('No new client replies yet.');
      }
    } catch {
      if (!options.silent) {
        showToast('Unable to check client portal right now.');
      }
    } finally {
      isCheckingShareRef.current = false;
      if (!options.silent) {
        setIsCheckingShare(false);
      }
    }
  };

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
      setEditableState(activeEntry.cachedEditableState);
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
    if (!shareSession) {
      return;
    }
    await syncShareTokenSession(shareSession, { silent, currentVersion: analysisVersion });
  };

  useEffect(() => {
    if (!shareSession || shareSession.revoked) {
      return;
    }
    const intervalId = setInterval(() => {
      void handleCheckShareReply(true);
    }, 4000);
    const onFocus = () => {
      void handleCheckShareReply(true);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareSession?.token, shareSession?.version, shareSession?.revoked, analysisVersion]);

  const handleCreateShareLink = async () => {
    if (!analysis || !editableState || isCreatingShare || isCreatingShareRef.current) {
      return;
    }
    isCreatingShareRef.current = true;
    setIsCreatingShare(true);
    const endpoint = getClarifyEndpoint();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalText: originalRequestText || analyzedText,
          ...(importedChunks.length > 0 && !redactContactInfo ? { chunks: importedChunks } : {}),
          briefTitle: editableState.title || analysis.brief.title,
          confirmedContext: analysis.brief.fields,
          openQuestions: editableState.questions,
          clarity: analysis.clarity,
          latestAnalysis: analysis,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        (ClarifySessionPublic & { error?: string }) | null;
      if (!res.ok || !data) {
        throw new Error(data?.error ?? 'Failed to create client portal link.');
      }
      setShareSession(data);
      const fullUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/c/${data.token}`
          : `/c/${data.token}`;
      await navigator.clipboard?.writeText(fullUrl).catch(() => {});
      showToast('Created & copied 7-day client clarification link.');
    } catch (err) {
      setErrorMessage(describeFetchFailure(err, endpoint));
    } finally {
      isCreatingShareRef.current = false;
      setIsCreatingShare(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!shareSession || isRevokingShare || isRevokingShareRef.current) {
      return;
    }
    isRevokingShareRef.current = true;
    setIsRevokingShare(true);
    const endpoint = getClarifyEndpoint(`/${encodeURIComponent(shareSession.token)}`);
    try {
      await fetch(endpoint, { method: 'DELETE' });
    } catch {
      // Clear locally regardless
    } finally {
      isRevokingShareRef.current = false;
      setIsRevokingShare(false);
    }
    setShareSession(null);
    showToast('Clarification link revoked.');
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

  const executePipelineRequest = async (
    textToSend: string,
    meta: {
      immutableOriginal: string;
      nextFollowUps: FollowUpAnswer[];
      redactionCounts: { emails: number; phones: number } | null;
      nextTab?: RightTabKey;
      toastOnSuccess?: string;
      previousClarity?: ClaritySummary;
      previousSnapshot?: PreviousAnalysisSnapshot;
      chunksToSend?: readonly SourceChunkInput[];
      nextVersion?: number;
      appliedAnswersCount?: number;
      rulesOnly?: boolean;
    },
  ) => {
    setErrorMessage(null);

    const preflight = guardInput(textToSend);
    if (!preflight.ok) {
      setErrorMessage(preflight.error);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    pendingRequestRef.current = { textToSend, meta };

    isAnalyzingRef.current = true;
    setIsLoading(true);
    setLoadingStage('guard');
    setStatusMessage(
      meta.rulesOnly ? 'Running instant deterministic rules...' : 'Scanning wording...',
    );
    setEarlyVagueTerms([]);

    const cleanedSource = preflight.text;
    const endpoint = getAnalyzeEndpoint();
    const configError = validateEndpointForBrowser(endpoint);
    if (configError) {
      setErrorMessage(configError);
      setIsLoading(false);
      pendingRequestRef.current = null;
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          text: textToSend,
          ...(meta.rulesOnly ? { rulesOnly: true } : {}),
          ...(meta.chunksToSend && meta.chunksToSend.length > 0
            ? { chunks: meta.chunksToSend }
            : {}),
          ...(meta.previousSnapshot ? { previousSnapshot: meta.previousSnapshot } : {}),
        }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errJson?.error ?? `Request failed with status ${res.status}.`);
      }

      let finalResponse: AnalyzeResponse | null = null;

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const dataLine = block
              .split('\n')
              .find((line) => line.startsWith('data: '))
              ?.slice(6);
            if (!dataLine) {
              continue;
            }
            const parsed = JSON.parse(dataLine) as
              AnalyzeStageEvent | { type: 'error'; error: string };
            if (parsed.type === 'stage') {
              setLoadingStage(parsed.stage);
              setStatusMessage(parsed.message);
              if (parsed.stage === 'rules') {
                setEarlyVagueTerms(parsed.vagueTerms);
              }
            } else if (parsed.type === 'error') {
              throw new Error(parsed.error);
            } else if (parsed.type === 'result') {
              finalResponse = parsed.data;
            }
          }
        }
      } else {
        finalResponse = (await res.json()) as AnalyzeResponse;
      }

      if (!finalResponse) {
        throw new Error('Analysis ended without returning a structured brief.');
      }

      const initialEditable = createEditableBriefState(finalResponse);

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

      if (meta.toastOnSuccess) {
        showToast(meta.toastOnSuccess);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMessage(describeFetchFailure(err, endpoint));
    } finally {
      if (abortControllerRef.current === controller) {
        isAnalyzingRef.current = false;
        setIsLoading(false);
        pendingRequestRef.current = null;
      }
    }
  };

  const handleCancelAnalysis = () => {
    abortControllerRef.current?.abort();
    pendingRequestRef.current = null;
    isAnalyzingRef.current = false;
    setIsLoading(false);
    showToast('Analysis cancelled.');
  };

  const handleSwitchToInstantRules = async () => {
    const pending = pendingRequestRef.current;
    if (!pending) {
      return;
    }
    abortControllerRef.current?.abort();
    await executePipelineRequest(pending.textToSend, {
      ...pending.meta,
      rulesOnly: true,
      toastOnSuccess: 'Completed instant deterministic rules-only analysis.',
    });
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
      setEditableState(entry.cachedEditableState);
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
    abortControllerRef.current?.abort();
    pendingRequestRef.current = null;
    isAnalyzingRef.current = false;
    setActiveWorkspaceOriginalRequest(null);
    setIsLoading(false);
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
    setEarlyVagueTerms([]);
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
                onCancel={handleCancelAnalysis}
                onSwitchToInstantRules={handleSwitchToInstantRules}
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

        <LandingSections onJumpToAnalyze={jumpToAnalyze} />
      </main>

      <ToastBanner message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </div>
  );
}
