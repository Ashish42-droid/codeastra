'use client';

import { useEffect, useRef, useState } from 'react';
import { describeFetchFailure, getClarifyEndpoint } from '@/lib/api/client';
import type {
  AnalyzeResponse,
  BriefField,
  ClarifySessionPublic,
  ClaritySummary,
  ClientQuestion,
  SourceChunkInput,
} from '@/lib/api/brief-contract';

export interface CreateSharePayload {
  originalText: string;
  chunks?: readonly SourceChunkInput[];
  briefTitle: string;
  confirmedContext: readonly BriefField[];
  outOfScope?: readonly string[];
  openQuestions: readonly ClientQuestion[];
  clarity: ClaritySummary;
  latestAnalysis: AnalyzeResponse;
}

interface UseClarifyShareOptions {
  currentVersion: number;
  onError: (msg: string) => void;
  onToast: (msg: string) => void;
  onRevisionApplied: (session: ClarifySessionPublic) => void;
}

/**
 * Manages token-scoped `/api/clarify` share links: create, active 4s polling,
 * `window.focus` sync, manual reply check, `404`/`410` recovery, and revocation.
 */
export function useClarifyShare({
  currentVersion,
  onError,
  onToast,
  onRevisionApplied,
}: UseClarifyShareOptions) {
  const [shareSession, setShareSession] = useState<ClarifySessionPublic | null>(null);
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [isCheckingShare, setIsCheckingShare] = useState(false);
  const [isRevokingShare, setIsRevokingShare] = useState(false);

  const isCreatingShareRef = useRef(false);
  const isCheckingShareRef = useRef(false);
  const isRevokingShareRef = useRef(false);

  const onErrorRef = useRef(onError);
  const onToastRef = useRef(onToast);
  const onRevisionAppliedRef = useRef(onRevisionApplied);

  useEffect(() => {
    onErrorRef.current = onError;
    onToastRef.current = onToast;
    onRevisionAppliedRef.current = onRevisionApplied;
  }, [onError, onToast, onRevisionApplied]);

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
        onToastRef.current('Clarification link expired or was revoked.');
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
        onRevisionAppliedRef.current(data);
        onToastRef.current(
          `Client replied (v${data.version}): ${data.latestAnalysis.clarity.label}`,
        );
      } else if (!options.silent && !hadUpdate) {
        onToastRef.current('No new client replies yet.');
      }
    } catch {
      if (!options.silent) {
        onToastRef.current('Unable to check client portal right now.');
      }
    } finally {
      isCheckingShareRef.current = false;
      if (!options.silent) {
        setIsCheckingShare(false);
      }
    }
  };

  const checkShareReply = async (silent = false) => {
    if (!shareSession) {
      return;
    }
    await syncShareTokenSession(shareSession, { silent, currentVersion });
  };

  useEffect(() => {
    if (!shareSession || shareSession.revoked) {
      return;
    }
    const intervalId = setInterval(() => {
      void syncShareTokenSession(shareSession, { silent: true, currentVersion });
    }, 4000);
    const onFocus = () => {
      void syncShareTokenSession(shareSession, { silent: true, currentVersion });
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [shareSession, currentVersion]);

  const createShareLink = async (payload: CreateSharePayload) => {
    if (isCreatingShare || isCreatingShareRef.current) {
      return;
    }
    isCreatingShareRef.current = true;
    setIsCreatingShare(true);
    const endpoint = getClarifyEndpoint();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
      onToastRef.current('Created & copied 7-day client clarification link.');
    } catch (err) {
      onErrorRef.current(describeFetchFailure(err, endpoint));
    } finally {
      isCreatingShareRef.current = false;
      setIsCreatingShare(false);
    }
  };

  const revokeShareLink = async () => {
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
    onToastRef.current('Clarification link revoked.');
  };

  return {
    shareSession,
    setShareSession,
    isCreatingShare,
    isCheckingShare,
    isRevokingShare,
    syncShareTokenSession,
    checkShareReply,
    createShareLink,
    revokeShareLink,
  };
}
