import type {
  AnalyzeResponse,
  ClarifySessionPublic,
  PreviousAnalysisSnapshot,
  SourceChunkInput,
} from '../api/brief-contract';
import type { EditableBriefState } from '../export/brief-export';
import type { FollowUpAnswer } from './follow-up';

export interface SavedRequestEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  originalRequest: string;
  followUps: FollowUpAnswer[];
  title: string;
  clarityLabel: string;
  confirmedCount: number;
  mode: 'ai' | 'rules-only';
  outOfScope?: string[];
  cachedAnalysis?: AnalyzeResponse;
  cachedEditableState?: EditableBriefState;
  cachedAnalyzedText?: string;
  cachedRedactionCounts?: { emails: number; phones: number } | null;
  cachedChunks?: SourceChunkInput[];
  cachedVersion?: number;
  cachedPreviousSnapshot?: PreviousAnalysisSnapshot | null;
  cachedShareSession?: ClarifySessionPublic | null;
}

const HISTORY_STORAGE_KEY = 'briefready-previous-requests-v1';
const ACTIVE_WORKSPACE_SESSION_KEY = 'briefready-active-workspace-id-v1';
const HISTORY_EVENT = 'briefready-history-change';
const MAX_SAVED_REQUESTS = 25;
const SERVER_EMPTY_SNAPSHOT: SavedRequestEntry[] = [];

let cachedRawJson: string | null = null;
let cachedEntries: SavedRequestEntry[] = SERVER_EMPTY_SNAPSHOT;

function stripSnapshot(entry: SavedRequestEntry): SavedRequestEntry {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    originalRequest: entry.originalRequest,
    followUps: entry.followUps,
    title: entry.title,
    clarityLabel: entry.clarityLabel,
    confirmedCount: entry.confirmedCount,
    mode: entry.mode,
    ...(entry.outOfScope ? { outOfScope: entry.outOfScope } : {}),
  };
}

function parseEntries(raw: string | null): SavedRequestEntry[] {
  if (!raw) {
    return SERVER_EMPTY_SNAPSHOT;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return SERVER_EMPTY_SNAPSHOT;
    }
    return parsed.filter(
      (item): item is SavedRequestEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as SavedRequestEntry).id === 'string' &&
        typeof (item as SavedRequestEntry).originalRequest === 'string',
    );
  } catch {
    return SERVER_EMPTY_SNAPSHOT;
  }
}

export function getSavedRequestsSnapshot(): SavedRequestEntry[] {
  if (typeof window === 'undefined') {
    return SERVER_EMPTY_SNAPSHOT;
  }
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw === cachedRawJson) {
      return cachedEntries;
    }
    cachedRawJson = raw;
    cachedEntries = parseEntries(raw);
    return cachedEntries;
  } catch {
    return SERVER_EMPTY_SNAPSHOT;
  }
}

export function getSavedRequestsServerSnapshot(): SavedRequestEntry[] {
  return SERVER_EMPTY_SNAPSHOT;
}

export function subscribeSavedRequests(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const onChange = () => onStoreChange();
  window.addEventListener(HISTORY_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(HISTORY_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function writeEntries(next: SavedRequestEntry[]): void {
  let candidate = next;
  let json = JSON.stringify(candidate);
  cachedRawJson = json;
  cachedEntries = candidate;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, json);
  } catch {
    // Trim heavy cached snapshots on older entries before giving up on quota limits
    try {
      candidate = next.map((entry, idx) => (idx === 0 ? entry : stripSnapshot(entry)));
      json = JSON.stringify(candidate);
      window.localStorage.setItem(HISTORY_STORAGE_KEY, json);
      cachedRawJson = json;
      cachedEntries = candidate;
    } catch {
      try {
        candidate = next.map(stripSnapshot);
        json = JSON.stringify(candidate);
        window.localStorage.setItem(HISTORY_STORAGE_KEY, json);
        cachedRawJson = json;
        cachedEntries = candidate;
      } catch {
        // Ignore remaining storage errors cleanly
      }
    }
  }
  window.dispatchEvent(new Event(HISTORY_EVENT));
}

export interface UpsertSavedRequestInput {
  originalRequest: string;
  followUps: FollowUpAnswer[];
  title: string;
  clarityLabel: string;
  confirmedCount: number;
  mode: 'ai' | 'rules-only';
  outOfScope?: string[];
  cachedAnalysis?: AnalyzeResponse;
  cachedEditableState?: EditableBriefState;
  cachedAnalyzedText?: string;
  cachedRedactionCounts?: { emails: number; phones: number } | null;
  cachedChunks?: SourceChunkInput[];
  cachedVersion?: number;
  cachedPreviousSnapshot?: PreviousAnalysisSnapshot | null;
  cachedShareSession?: ClarifySessionPublic | null;
}

export function setActiveWorkspaceOriginalRequest(originalRequest: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (!originalRequest) {
      window.sessionStorage.removeItem(ACTIVE_WORKSPACE_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(ACTIVE_WORKSPACE_SESSION_KEY, originalRequest.trim());
    }
  } catch {
    // Ignore sessionStorage restrictions cleanly
  }
}

export function getActiveWorkspaceEntry(): SavedRequestEntry | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const targetOriginal = window.sessionStorage.getItem(ACTIVE_WORKSPACE_SESSION_KEY);
    if (!targetOriginal) {
      return null;
    }
    return (
      getSavedRequestsSnapshot().find(
        (entry) => entry.originalRequest.trim() === targetOriginal.trim(),
      ) ?? null
    );
  } catch {
    return null;
  }
}

/**
 * Saves or updates a client request entry (plus optional offline workspace snapshot)
 * in browser-local storage while keeping the original request wording separate and immutable.
 */
export function saveOrUpdateRequestEntry(input: UpsertSavedRequestInput): SavedRequestEntry[] {
  const existing = getSavedRequestsSnapshot();
  const normalizedOriginal = input.originalRequest.trim();
  const nowIso = new Date().toISOString();

  const snapshotFields = {
    ...(input.outOfScope !== undefined ? { outOfScope: input.outOfScope } : {}),
    ...(input.cachedAnalysis !== undefined ? { cachedAnalysis: input.cachedAnalysis } : {}),
    ...(input.cachedEditableState !== undefined
      ? { cachedEditableState: input.cachedEditableState }
      : {}),
    ...(input.cachedAnalyzedText !== undefined
      ? { cachedAnalyzedText: input.cachedAnalyzedText }
      : {}),
    ...(input.cachedRedactionCounts !== undefined
      ? { cachedRedactionCounts: input.cachedRedactionCounts }
      : {}),
    ...(input.cachedChunks !== undefined ? { cachedChunks: input.cachedChunks } : {}),
    ...(input.cachedVersion !== undefined ? { cachedVersion: input.cachedVersion } : {}),
    ...(input.cachedPreviousSnapshot !== undefined
      ? { cachedPreviousSnapshot: input.cachedPreviousSnapshot }
      : {}),
    ...(input.cachedShareSession !== undefined
      ? { cachedShareSession: input.cachedShareSession }
      : {}),
  };

  const match = existing.find((item) => item.originalRequest.trim() === normalizedOriginal);
  let next: SavedRequestEntry[];

  if (match) {
    const updated: SavedRequestEntry = {
      ...match,
      updatedAt: nowIso,
      followUps: input.followUps.map((f) => ({ ...f })),
      title: input.title,
      clarityLabel: input.clarityLabel,
      confirmedCount: input.confirmedCount,
      mode: input.mode,
      ...snapshotFields,
    };
    next = [updated, ...existing.filter((item) => item.id !== match.id)].slice(
      0,
      MAX_SAVED_REQUESTS,
    );
  } else {
    const created: SavedRequestEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      originalRequest: normalizedOriginal,
      followUps: input.followUps.map((f) => ({ ...f })),
      title: input.title,
      clarityLabel: input.clarityLabel,
      confirmedCount: input.confirmedCount,
      mode: input.mode,
      ...snapshotFields,
    };
    next = [created, ...existing].slice(0, MAX_SAVED_REQUESTS);
  }

  writeEntries(next);
  return next;
}

export function deleteSavedRequest(id: string): SavedRequestEntry[] {
  const next = getSavedRequestsSnapshot().filter((item) => item.id !== id);
  writeEntries(next);
  return next;
}

export function clearSavedRequests(): SavedRequestEntry[] {
  cachedRawJson = '[]';
  cachedEntries = SERVER_EMPTY_SNAPSHOT;
  setActiveWorkspaceOriginalRequest(null);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
    window.dispatchEvent(new Event(HISTORY_EVENT));
  }
  return SERVER_EMPTY_SNAPSHOT;
}
