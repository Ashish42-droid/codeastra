import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';
import type {
  AnalyzeResponse,
  BriefField,
  ClarifySessionPublic,
  ClarifySignOff,
  ClarifySubmissionRecord,
  ClaritySummary,
  ClientQuestion,
  ScopeRevisionDiff,
  SourceChunkInput,
} from '../schemas/brief';
import { isUpstashConfigured } from '../rate-limit';

export const DEFAULT_CLARIFY_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days (604,800s)

export interface StoredClarifySession {
  token: string;
  createdAt: string;
  expiresAt: string;
  ttlSeconds: number;
  revoked: boolean;
  version: number;
  originalText: string;
  chunks?: SourceChunkInput[];
  briefTitle: string;
  confirmedContext: BriefField[];
  outOfScope?: string[];
  openQuestions: ClientQuestion[];
  clarity: ClaritySummary;
  revisionDiff?: ScopeRevisionDiff;
  latestAnalysis?: AnalyzeResponse;
  analyzedText?: string;
  submissions: ClarifySubmissionRecord[];
  signOff?: ClarifySignOff;
  rulesOnly?: boolean;
}

const memorySessions = new Map<string, StoredClarifySession>();
const tokenLocks = new Map<string, Promise<void>>();

/**
 * Serializes mutations (submit / revoke) per clarify token in-process so rapid
 * double submissions cannot overwrite versions or drop answers.
 */
export async function withClarifyTokenLock<T>(token: string, fn: () => Promise<T>): Promise<T> {
  const cleanToken = token.trim();
  const prev = tokenLocks.get(cleanToken) ?? Promise.resolve();
  let releaseCurrent!: () => void;
  const currentGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });
  const chained = prev.then(() => currentGate);
  tokenLocks.set(cleanToken, chained);

  await prev;
  try {
    return await fn();
  } finally {
    releaseCurrent();
    if (tokenLocks.get(cleanToken) === chained) {
      tokenLocks.delete(cleanToken);
    }
  }
}
let cachedRedis: Redis | null = null;

export function getClarifyTtlSeconds(): number {
  const raw = Number.parseInt(process.env.CLARIFY_TTL_SECONDS ?? '', 10);
  if (Number.isFinite(raw) && raw >= 60 && raw <= 30 * 24 * 60 * 60) {
    return raw;
  }
  return DEFAULT_CLARIFY_TTL_SECONDS;
}

function getRedisClient(): Redis | null {
  if (!isUpstashConfigured()) {
    return null;
  }
  if (!cachedRedis) {
    cachedRedis = Redis.fromEnv();
  }
  return cachedRedis;
}

function redisKey(token: string): string {
  return `briefready:clarify:${token}`;
}

export function generateClarifyToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

function isExpired(session: StoredClarifySession, nowMs = Date.now()): boolean {
  const expMs = Date.parse(session.expiresAt);
  return !Number.isFinite(expMs) || expMs <= nowMs;
}

function cleanupExpiredMemory(nowMs = Date.now()): void {
  if (memorySessions.size < 100) {
    return;
  }
  for (const [k, v] of memorySessions.entries()) {
    if (isExpired(v, nowMs) || v.revoked) {
      memorySessions.delete(k);
    }
  }
}

export function toPublicClarifySession(session: StoredClarifySession): ClarifySessionPublic {
  return {
    token: session.token,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    ttlSeconds: session.ttlSeconds,
    revoked: session.revoked,
    version: session.version,
    briefTitle: session.briefTitle,
    confirmedContext: session.confirmedContext,
    ...(session.outOfScope ? { outOfScope: session.outOfScope } : {}),
    openQuestions: session.openQuestions,
    clarity: session.clarity,
    ...(session.revisionDiff ? { revisionDiff: session.revisionDiff } : {}),
    ...(session.latestAnalysis ? { latestAnalysis: session.latestAnalysis } : {}),
    ...(session.analyzedText ? { analyzedText: session.analyzedText } : {}),
    submissions: session.submissions,
    ...(session.signOff ? { signOff: session.signOff } : {}),
  };
}

export async function saveClarifySession(session: StoredClarifySession): Promise<void> {
  cleanupExpiredMemory();
  memorySessions.set(session.token, session);

  const redis = getRedisClient();
  if (!redis) {
    return;
  }

  const remainingSeconds = Math.max(
    60,
    Math.ceil((Date.parse(session.expiresAt) - Date.now()) / 1000),
  );
  try {
    await redis.set(redisKey(session.token), JSON.stringify(session), { ex: remainingSeconds });
  } catch (err) {
    console.warn('[briefready] Upstash clarify save failed; retained in memory fallback', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
  }
}

export async function getClarifySession(token: string): Promise<StoredClarifySession | null> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return null;
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<string | StoredClarifySession>(redisKey(cleanToken));
      if (raw) {
        const parsed = typeof raw === 'string' ? (JSON.parse(raw) as StoredClarifySession) : raw;
        if (parsed.revoked || isExpired(parsed)) {
          await redis.del(redisKey(cleanToken)).catch(() => {});
          memorySessions.delete(cleanToken);
          return null;
        }
        return parsed;
      }
    } catch (err) {
      console.warn('[briefready] Upstash clarify read failed; checking memory fallback', {
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
    }
  }

  const mem = memorySessions.get(cleanToken);
  if (!mem) {
    return null;
  }
  if (mem.revoked || isExpired(mem)) {
    memorySessions.delete(cleanToken);
    return null;
  }
  return mem;
}

export async function deleteClarifySession(token: string): Promise<boolean> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return false;
  }

  const existedMemory = memorySessions.delete(cleanToken);
  const redis = getRedisClient();
  if (!redis) {
    return existedMemory;
  }

  try {
    const deletedCount = await redis.del(redisKey(cleanToken));
    return existedMemory || deletedCount > 0;
  } catch (err) {
    console.warn('[briefready] Upstash clarify delete failed; removed from memory fallback', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    return existedMemory;
  }
}

export function resetInMemoryClarifyStore(): void {
  memorySessions.clear();
}
