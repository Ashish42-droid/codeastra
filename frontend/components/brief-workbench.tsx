'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  type BriefSectionKey,
  type EditableBriefState,
} from '@/lib/export';
import {
  buildCombinedFollowUpRequest,
  extractOriginalRequest,
  type FollowUpAnswer,
} from '@/lib/follow-up';
import {
  clearSavedRequests,
  deleteSavedRequest,
  getSavedRequestsServerSnapshot,
  getSavedRequestsSnapshot,
  saveOrUpdateRequestEntry,
  subscribeSavedRequests,
  type SavedRequestEntry,
} from '@/lib/history';
import { redactSensitiveInfo } from '@/lib/redact';
import { describeFetchFailure, getAnalyzeEndpoint, validateEndpointForBrowser } from '@/lib/api';
import {
  KEY_DECISION_LABELS,
  preflightGuardInput as guardInput,
  type AnalyzeResponse,
  type AnalyzeStageEvent,
  type ClientQuestion,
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
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-6 text-sm text-[#526077] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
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

  const [analyzedText, setAnalyzedText] = useState('');
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [editableState, setEditableState] = useState<EditableBriefState | null>(null);
  const [redactionCounts, setRedactionCounts] = useState<{
    emails: number;
    phones: number;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<RightTabKey>('findings');
  const [findingsFilter, setFindingsFilter] = useState<FindingsFilter>('All');
  const [selection, setSelection] = useState<SelectionState>({
    itemId: null,
    source: null,
    nonce: 0,
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const workspaceSectionRef = useRef<HTMLElement | null>(null);
  const inputTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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

    setIsLoading(true);
    setLoadingStage('guard');
    setStatusMessage('Scanning wording...');
    setEarlyVagueTerms([]);

    const cleanedSource = preflight.text;
    const endpoint = getAnalyzeEndpoint();
    const configError = validateEndpointForBrowser(endpoint);
    if (configError) {
      setErrorMessage(configError);
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ text: textToSend }),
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

      setOriginalRequestText(meta.immutableOriginal);
      setFollowUpAnswers(meta.nextFollowUps);
      setAnswerDrafts({});
      setAnalyzedText(cleanedSource);
      setAnalysis(finalResponse);
      setEditableState(createEditableBriefState(finalResponse));
      setRedactionCounts(meta.redactionCounts);
      setFindingsFilter('All');
      setActiveTab(meta.nextTab ?? 'findings');
      setSelection({ itemId: null, source: null, nonce: 0 });

      saveOrUpdateRequestEntry({
        originalRequest: meta.immutableOriginal,
        followUps: meta.nextFollowUps,
        title: finalResponse.brief.title,
        clarityLabel: finalResponse.clarity.label,
        confirmedCount: finalResponse.clarity.confirmed,
        mode: finalResponse.mode,
      });

      if (meta.toastOnSuccess) {
        showToast(meta.toastOnSuccess);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMessage(describeFetchFailure(err, endpoint));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyze = async () => {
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
    await executePipelineRequest(textForPipeline, {
      immutableOriginal: cleanOriginal,
      nextFollowUps: [],
      redactionCounts: appliedRedaction,
      nextTab: 'findings',
    });
  };

  const handleApplyAnswers = async () => {
    if (!editableState) {
      return;
    }
    const baseOriginal = originalRequestText || extractOriginalRequest(rawInput);
    const newlyAnswered: FollowUpAnswer[] = [];

    for (const q of editableState.questions) {
      const rawAnswer = (answerDrafts[q.id] ?? '').trim();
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
    await executePipelineRequest(combinedPayload, {
      immutableOriginal: baseOriginal,
      nextFollowUps: mergedAnswers,
      redactionCounts,
      nextTab: 'brief',
      toastOnSuccess: `Applied ${newlyAnswered.length} client answer${newlyAnswered.length === 1 ? '' : 's'} and updated the brief.`,
    });
  };

  const handleLoadSavedFull = async (entry: SavedRequestEntry) => {
    setRawInput(entry.originalRequest);
    setShowPreviousRequests(false);
    const combinedPayload = buildCombinedFollowUpRequest(entry.originalRequest, entry.followUps);
    await executePipelineRequest(combinedPayload, {
      immutableOriginal: entry.originalRequest,
      nextFollowUps: entry.followUps,
      redactionCounts: null,
      nextTab: 'findings',
      toastOnSuccess: 'Loaded saved client request.',
    });
  };

  const handleLoadSavedOriginalOnly = (entry: SavedRequestEntry) => {
    setRawInput(entry.originalRequest);
    setFollowUpAnswers([]);
    setAnswerDrafts({});
    setShowPreviousRequests(false);
    showToast('Loaded original client wording into the editor.');
  };

  const handleClear = () => {
    abortControllerRef.current?.abort();
    setRawInput('');
    setOriginalRequestText('');
    setFollowUpAnswers([]);
    setAnswerDrafts({});
    setErrorMessage(null);
    setAnalysis(null);
    setEditableState(null);
    setAnalyzedText('');
    setRedactionCounts(null);
    setEarlyVagueTerms([]);
    setSelection({ itemId: null, source: null, nonce: 0 });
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
    showToast('Updated finding note.');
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
    <div className="min-h-screen bg-[#F7F9FC] text-[#17243A] dark:bg-[#090E1A] dark:text-slate-100 print:bg-white print:text-slate-900">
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
          className="scroll-mt-24 border-t border-[#E5EAF1] bg-[#F7F9FC] py-14 sm:py-16 dark:border-slate-800 dark:bg-[#090E1A] print:border-0 print:bg-white print:py-0"
        >
          <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8 print:max-w-none print:p-0">
            {showPreviousRequests && (
              <PreviousRequestsPanel
                entries={savedRequests}
                onLoadFull={handleLoadSavedFull}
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
            />

            {isLoading && (
              <AnalysisProgress
                currentStage={loadingStage}
                statusMessage={statusMessage}
                earlyVagueTerms={earlyVagueTerms}
              />
            )}

            {!isLoading && analysis && editableState && (
              <ResultsWorkspace
                analyzedText={analyzedText}
                analysis={analysis}
                editableState={editableState}
                redactionCounts={redactionCounts}
                activeTab={activeTab}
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
                onApplyAnswers={handleApplyAnswers}
                onEditQuestion={handleEditQuestion}
                onMoveQuestion={handleMoveQuestion}
                onDeleteQuestion={handleDeleteQuestion}
                onAddCustomQuestion={handleAddCustomQuestion}
                onCopyToClipboard={copyToClipboard}
                onDownload={triggerDownload}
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
