'use client';

import { useEffect, useRef, useState } from 'react';
import type { LoadingStageKey } from '@/components/workbench/analysis-progress';
import type { RightTabKey } from '@/components/workbench/results-workspace';
import {
  describeFetchFailure,
  getAnalyzeEndpoint,
  validateEndpointForBrowser,
} from '@/lib/api/client';
import {
  preflightGuardInput as guardInput,
  type AnalyzeResponse,
  type AnalyzeStageEvent,
  type ClaritySummary,
  type PreviousAnalysisSnapshot,
  type SourceChunkInput,
  type VagueTermHit,
} from '@/lib/api/brief-contract';
import type { FollowUpAnswer } from '@/lib/scoping/follow-up';

export interface PipelineRequestMeta {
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
}

interface UseAnalysisStreamOptions {
  onError: (msg: string | null) => void;
  onToast: (msg: string) => void;
  onResult: (payload: {
    response: AnalyzeResponse;
    cleanedSource: string;
    meta: PipelineRequestMeta;
  }) => void;
}

/**
 * Manages SSE / JSON `/api/analyze` execution, cancellation, early vague-term streaming,
 * and instant rules-only retry fallback.
 */
export function useAnalysisStream({ onError, onToast, onResult }: UseAnalysisStreamOptions) {
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<LoadingStageKey>('guard');
  const [statusMessage, setStatusMessage] = useState('Scanning wording...');
  const [earlyVagueTerms, setEarlyVagueTerms] = useState<VagueTermHit[]>([]);

  const isAnalyzingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingRequestRef = useRef<{
    textToSend: string;
    meta: PipelineRequestMeta;
  } | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const executePipelineRequest = async (textToSend: string, meta: PipelineRequestMeta) => {
    onError(null);

    const preflight = guardInput(textToSend);
    if (!preflight.ok) {
      onError(preflight.error);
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
      onError(configError);
      isAnalyzingRef.current = false;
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

      onResult({ response: finalResponse, cleanedSource, meta });

      if (meta.toastOnSuccess) {
        onToast(meta.toastOnSuccess);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      onError(describeFetchFailure(err, endpoint));
    } finally {
      if (abortControllerRef.current === controller) {
        isAnalyzingRef.current = false;
        setIsLoading(false);
        pendingRequestRef.current = null;
      }
    }
  };

  const cancelAnalysis = () => {
    abortControllerRef.current?.abort();
    pendingRequestRef.current = null;
    isAnalyzingRef.current = false;
    setIsLoading(false);
    onToast('Analysis cancelled.');
  };

  const switchToInstantRules = async () => {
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

  const resetStream = () => {
    abortControllerRef.current?.abort();
    pendingRequestRef.current = null;
    isAnalyzingRef.current = false;
    setIsLoading(false);
    setEarlyVagueTerms([]);
  };

  return {
    isLoading,
    loadingStage,
    statusMessage,
    earlyVagueTerms,
    isAnalyzingRef,
    executePipelineRequest,
    cancelAnalysis,
    switchToInstantRules,
    resetStream,
  };
}
