import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import type { RoutingPreferTier } from './classifier';

export type LlmProviderName = 'groq' | 'openrouter' | 'google' | 'openai' | 'anthropic';

export interface ResolveModelsOptions {
  preferTier?: RoutingPreferTier | undefined;
}

const DEFAULT_PROVIDER_ORDER: readonly LlmProviderName[] = [
  'groq',
  'openrouter',
  'google',
  'openai',
  'anthropic',
];

const DEFAULT_MODELS: Record<LlmProviderName, string> = {
  groq: 'openai/gpt-oss-120b',
  openrouter: 'openai/gpt-4o-mini',
  google: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5',
};

const KEY_COOLDOWN_MS = 60_000;
const roundRobinCounters = new Map<LlmProviderName, number>();
const keyCooldowns = new Map<string, number>();

export function parseProviderName(raw: string | undefined): LlmProviderName | null {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  if (
    trimmed === 'groq' ||
    trimmed === 'openrouter' ||
    trimmed === 'google' ||
    trimmed === 'openai' ||
    trimmed === 'anthropic'
  ) {
    return trimmed;
  }
  if (trimmed === 'gemini') {
    return 'google';
  }
  return null;
}

function splitCsvList(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function uniqueNonEmpty(entries: readonly string[]): string[] {
  return Array.from(new Set(entries.map((entry) => entry.trim()).filter(Boolean)));
}

function inferProviderFromKey(apiKey: string | undefined): LlmProviderName | null {
  const trimmed = apiKey?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('AIza')) {
    return 'google';
  }
  if (trimmed.startsWith('gsk_')) {
    return 'groq';
  }
  if (trimmed.startsWith('sk-or-')) {
    return 'openrouter';
  }
  if (trimmed.startsWith('sk-ant-')) {
    return 'anthropic';
  }
  if (trimmed.startsWith('sk-')) {
    return 'openai';
  }
  return 'anthropic';
}

function resolveKeysForProvider(
  provider: LlmProviderName,
  primarySingleProvider: LlmProviderName | null,
): string[] {
  const collected: string[] = [];

  if (primarySingleProvider === provider) {
    collected.push(...splitCsvList(process.env.LLM_API_KEYS));
    collected.push(...splitCsvList(process.env.LLM_API_KEY));
  }

  switch (provider) {
    case 'groq':
      collected.push(...splitCsvList(process.env.GROQ_API_KEYS));
      collected.push(...splitCsvList(process.env.GROQ_API_KEY));
      break;
    case 'openrouter':
      collected.push(...splitCsvList(process.env.OPENROUTER_API_KEYS));
      collected.push(...splitCsvList(process.env.OPENROUTER_API_KEY));
      break;
    case 'google':
      collected.push(...splitCsvList(process.env.GEMINI_API_KEYS));
      collected.push(...splitCsvList(process.env.GOOGLE_GENERATIVE_AI_API_KEYS));
      collected.push(...splitCsvList(process.env.GOOGLE_GENERATIVE_AI_API_KEY));
      collected.push(...splitCsvList(process.env.GEMINI_API_KEY));
      break;
    case 'openai':
      collected.push(...splitCsvList(process.env.OPENAI_API_KEYS));
      collected.push(...splitCsvList(process.env.OPENAI_API_KEY));
      break;
    case 'anthropic':
      collected.push(...splitCsvList(process.env.ANTHROPIC_API_KEYS));
      collected.push(...splitCsvList(process.env.ANTHROPIC_API_KEY));
      break;
  }

  return uniqueNonEmpty(collected);
}

function resolveModelIdsForProvider(
  provider: LlmProviderName,
  primarySingleProvider: LlmProviderName | null,
): string[] {
  const collected: string[] = [];

  if (primarySingleProvider === provider) {
    collected.push(...splitCsvList(process.env.LLM_MODELS));
    collected.push(...splitCsvList(process.env.LLM_MODEL));
  }

  switch (provider) {
    case 'groq':
      collected.push(...splitCsvList(process.env.GROQ_MODELS));
      collected.push(...splitCsvList(process.env.GROQ_MODEL));
      break;
    case 'openrouter':
      collected.push(...splitCsvList(process.env.OPENROUTER_MODELS));
      collected.push(...splitCsvList(process.env.OPENROUTER_MODEL));
      break;
    case 'google':
      collected.push(...splitCsvList(process.env.GEMINI_MODELS));
      collected.push(...splitCsvList(process.env.GOOGLE_MODELS));
      collected.push(...splitCsvList(process.env.GEMINI_MODEL));
      collected.push(...splitCsvList(process.env.GOOGLE_MODEL));
      break;
    case 'openai':
      collected.push(...splitCsvList(process.env.OPENAI_MODELS));
      collected.push(...splitCsvList(process.env.OPENAI_MODEL));
      break;
    case 'anthropic':
      collected.push(...splitCsvList(process.env.ANTHROPIC_MODELS));
      collected.push(...splitCsvList(process.env.ANTHROPIC_MODEL));
      break;
  }

  const deduped = uniqueNonEmpty(collected);
  return deduped.length > 0 ? deduped : [DEFAULT_MODELS[provider]];
}

function instantiateLanguageModel(
  provider: LlmProviderName,
  apiKey: string,
  modelId: string,
): LanguageModel {
  switch (provider) {
    case 'groq': {
      const baseURL = process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1';
      const groq = createOpenAI({ apiKey, baseURL });
      return groq.chat(modelId);
    }
    case 'openrouter': {
      const baseURL = process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1';
      const openrouter = createOpenAI({
        apiKey,
        baseURL,
        headers: {
          'X-Title': 'BriefReady',
        },
      });
      return openrouter.chat(modelId);
    }
    case 'openai': {
      const baseURL = process.env.OPENAI_BASE_URL?.trim() || undefined;
      const openai = createOpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
      return baseURL ? openai.chat(modelId) : openai(modelId);
    }
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey });
      return google(modelId);
    }
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey });
      return anthropic(modelId);
    }
  }
}

function getProviderOrder(
  preferTier: RoutingPreferTier = 'balanced',
  inferredSingleProvider: LlmProviderName | null = null,
): LlmProviderName[] {
  const explicitOrderRaw = process.env.LLM_PROVIDER_ORDER?.trim();
  const singlePrimary = parseProviderName(process.env.LLM_PROVIDER);

  if (explicitOrderRaw) {
    const explicitList = explicitOrderRaw
      .split(',')
      .map((entry) => parseProviderName(entry))
      .filter((entry): entry is LlmProviderName => entry !== null);

    const combined: LlmProviderName[] = [];
    for (const entry of explicitList) {
      if (!combined.includes(entry)) {
        combined.push(entry);
      }
    }
    if (singlePrimary && !combined.includes(singlePrimary)) {
      combined.unshift(singlePrimary);
    }
    return combined;
  }

  // If LLM_PROVIDER is pinned without LLM_PROVIDER_ORDER, try it first and keep configured fallbacks active.
  if (singlePrimary) {
    const combined: LlmProviderName[] = [singlePrimary];
    for (const fallback of DEFAULT_PROVIDER_ORDER) {
      if (!combined.includes(fallback)) {
        combined.push(fallback);
      }
    }
    return combined;
  }

  if (preferTier === 'fast') {
    const prioritized: LlmProviderName[] = ['groq'];
    if (inferredSingleProvider && !prioritized.includes(inferredSingleProvider)) {
      prioritized.push(inferredSingleProvider);
    }
    prioritized.push('openrouter');
    for (const fallback of DEFAULT_PROVIDER_ORDER) {
      if (!prioritized.includes(fallback)) {
        prioritized.push(fallback);
      }
    }
    return prioritized;
  }

  if (preferTier === 'reasoning') {
    const prioritized: LlmProviderName[] = [];
    if (
      inferredSingleProvider &&
      (inferredSingleProvider === 'google' ||
        inferredSingleProvider === 'openai' ||
        inferredSingleProvider === 'anthropic')
    ) {
      prioritized.push(inferredSingleProvider);
    }
    for (const candidate of ['openrouter', 'groq', ...DEFAULT_PROVIDER_ORDER] as const) {
      if (!prioritized.includes(candidate)) {
        prioritized.push(candidate);
      }
    }
    return prioritized;
  }

  // Try all configured providers in default priority order.
  return [...DEFAULT_PROVIDER_ORDER];
}

const FAST_MODEL_RE =
  /(?:^|[-/:])(?:.*-)?(?:lite|mini|8b|instant|haiku|nano|small|20b)(?:$|[-/:])/i;
const REASONING_MODEL_RE =
  /(?:120b|70b|pro|sonnet|opus|gpt-4o(?!-mini)|gemini-3\.5-flash(?!-lite)|gemini-2\.5-flash(?!-lite)|reasoning)/i;

function modelTierRank(modelId: string, preferTier: RoutingPreferTier): number {
  const isFast = FAST_MODEL_RE.test(modelId);
  const isHeavy = REASONING_MODEL_RE.test(modelId);
  if (preferTier === 'fast') {
    if (isFast) return 0;
    if (isHeavy) return 2;
    return 1;
  }
  if (preferTier === 'reasoning') {
    if (isHeavy) return 0;
    if (isFast) return 2;
    return 1;
  }
  return 0;
}

function sortModelsForTier(modelIds: readonly string[], preferTier: RoutingPreferTier): string[] {
  if (preferTier === 'balanced' || modelIds.length <= 1) {
    return [...modelIds];
  }
  return modelIds
    .map((modelId, index) => ({ modelId, index, rank: modelTierRank(modelId, preferTier) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.modelId);
}

function rotateKeysRoundRobin(provider: LlmProviderName, keys: readonly string[]): string[] {
  if (keys.length <= 1) {
    return [...keys];
  }
  const startIdx = (roundRobinCounters.get(provider) ?? 0) % keys.length;
  roundRobinCounters.set(provider, (startIdx + 1) % keys.length);

  const rotated: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(startIdx + i) % keys.length];
    if (key) {
      rotated.push(key);
    }
  }
  return rotated;
}

function isCandidateCooledDown(
  provider: LlmProviderName,
  modelId: string,
  keyToken: string,
  now: number,
): boolean {
  const keyLevelExpiry = keyCooldowns.get(`${provider}:${keyToken}`) ?? 0;
  const modelLevelExpiry = keyCooldowns.get(`${provider}:${modelId}:${keyToken}`) ?? 0;
  return keyLevelExpiry > now || modelLevelExpiry > now;
}

export function markCandidateCooldown(
  provider: LlmProviderName,
  keyToken: string,
  cooldownMs = KEY_COOLDOWN_MS,
  modelId?: string,
): void {
  if (!keyToken) {
    return;
  }
  const expiresAt = Date.now() + cooldownMs;
  if (modelId) {
    keyCooldowns.set(`${provider}:${modelId}:${keyToken}`, expiresAt);
    return;
  }
  keyCooldowns.set(`${provider}:${keyToken}`, expiresAt);
}

export function resetProviderPoolsForTest(): void {
  roundRobinCounters.clear();
  keyCooldowns.clear();
}

export interface LanguageModelCandidate {
  provider: LlmProviderName;
  modelId: string;
  keyToken: string;
  model: LanguageModel;
}

export interface LlmConfigSummary {
  configured: boolean;
  provider: string;
  model: string;
  providers: Array<{
    provider: LlmProviderName;
    model: string;
    models?: string[];
    keyCount: number;
  }>;
}

export type ResolvedModelResult =
  | {
      ok: true;
      provider: LlmProviderName;
      modelId: string;
      model: LanguageModel;
    }
  | {
      ok: false;
      reason: 'not-configured' | 'unsupported-provider';
      message: string;
    };

export type ResolvedModelsResult =
  | {
      ok: true;
      candidates: LanguageModelCandidate[];
    }
  | {
      ok: false;
      reason: 'not-configured' | 'unsupported-provider';
      message: string;
    };

export function resolveLanguageModels(options: ResolveModelsOptions = {}): ResolvedModelsResult {
  const preferTier = options.preferTier ?? 'balanced';
  const rawSingleProvider = process.env.LLM_PROVIDER?.trim();
  const parsedSingleProvider = parseProviderName(rawSingleProvider);
  if (rawSingleProvider && !parsedSingleProvider) {
    return {
      ok: false,
      reason: 'unsupported-provider',
      message: `Unsupported LLM_PROVIDER "${rawSingleProvider}". Expected groq, openrouter, google, openai, or anthropic.`,
    };
  }

  const inferredSinglePrimary = inferProviderFromKey(process.env.LLM_API_KEY);
  const orderedProviders = getProviderOrder(preferTier, inferredSinglePrimary);
  const effectiveSinglePrimary = parsedSingleProvider ?? inferredSinglePrimary;

  const healthyCandidates: LanguageModelCandidate[] = [];
  const cooledDownCandidates: LanguageModelCandidate[] = [];
  const now = Date.now();

  for (const provider of orderedProviders) {
    const keys = resolveKeysForProvider(provider, effectiveSinglePrimary);
    if (keys.length === 0) {
      continue;
    }
    const modelIds = sortModelsForTier(
      resolveModelIdsForProvider(provider, effectiveSinglePrimary),
      preferTier,
    );
    const rotatedKeys = rotateKeysRoundRobin(provider, keys);

    for (const modelId of modelIds) {
      for (const apiKey of rotatedKeys) {
        const candidate: LanguageModelCandidate = {
          provider,
          modelId,
          keyToken: apiKey,
          model: instantiateLanguageModel(provider, apiKey, modelId),
        };
        if (isCandidateCooledDown(provider, modelId, apiKey, now)) {
          cooledDownCandidates.push(candidate);
        } else {
          healthyCandidates.push(candidate);
        }
      }
    }
  }

  const candidates = [...healthyCandidates, ...cooledDownCandidates];

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'not-configured',
      message: 'No LLM API key configured.',
    };
  }

  return { ok: true, candidates };
}

export function resolveLanguageModel(options: ResolveModelsOptions = {}): ResolvedModelResult {
  const resolved = resolveLanguageModels(options);
  if (!resolved.ok) {
    return resolved;
  }
  const first = resolved.candidates[0];
  if (!first) {
    return {
      ok: false,
      reason: 'not-configured',
      message: 'No LLM API key configured.',
    };
  }
  return {
    ok: true,
    provider: first.provider,
    modelId: first.modelId,
    model: first.model,
  };
}

export function getLlmConfigSummary(): LlmConfigSummary {
  const rawSingleProvider = process.env.LLM_PROVIDER?.trim();
  const parsedSingle = parseProviderName(rawSingleProvider);

  if (rawSingleProvider && !parsedSingle) {
    return {
      configured: false,
      provider: rawSingleProvider,
      model: process.env.LLM_MODEL?.trim() || 'none',
      providers: [],
    };
  }

  const orderedProviders = getProviderOrder();
  const effectiveSinglePrimary = parsedSingle ?? inferProviderFromKey(process.env.LLM_API_KEY);

  const configuredProviders: Array<{
    provider: LlmProviderName;
    model: string;
    models?: string[];
    keyCount: number;
  }> = [];

  for (const provider of orderedProviders) {
    const keys = resolveKeysForProvider(provider, effectiveSinglePrimary);
    if (keys.length > 0) {
      const modelIds = resolveModelIdsForProvider(provider, effectiveSinglePrimary);
      configuredProviders.push({
        provider,
        model: modelIds[0] ?? DEFAULT_MODELS[provider],
        ...(modelIds.length > 1 ? { models: modelIds } : {}),
        keyCount: keys.length,
      });
    }
  }

  const primary = configuredProviders[0];
  if (!primary) {
    const fallbackName = parsedSingle ?? 'groq';
    const fallbackModels = resolveModelIdsForProvider(fallbackName, parsedSingle);
    return {
      configured: false,
      provider: fallbackName,
      model: fallbackModels[0] ?? DEFAULT_MODELS[fallbackName],
      providers: [],
    };
  }

  return {
    configured: true,
    provider: primary.provider,
    model: primary.model,
    providers: configuredProviders,
  };
}
