import type { FollowUpAnswer } from '@/frontend/lib/follow-up';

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
}

const HISTORY_STORAGE_KEY = 'briefready-previous-requests-v1';
const HISTORY_EVENT = 'briefready-history-change';
const MAX_SAVED_REQUESTS = 25;
const SERVER_EMPTY_SNAPSHOT: SavedRequestEntry[] = [];

let cachedRawJson: string | null = null;
let cachedEntries: SavedRequestEntry[] = SERVER_EMPTY_SNAPSHOT;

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
  const json = JSON.stringify(next);
  cachedRawJson = json;
  cachedEntries = next;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, json);
  } catch {
    // Ignore storage quota errors safely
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
}

/**
 * Saves or updates a client request entry in browser-local storage while keeping
 * the original request wording separate and immutable.
 */
export function saveOrUpdateRequestEntry(input: UpsertSavedRequestInput): SavedRequestEntry[] {
  const existing = getSavedRequestsSnapshot();
  const normalizedOriginal = input.originalRequest.trim();
  const nowIso = new Date().toISOString();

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
