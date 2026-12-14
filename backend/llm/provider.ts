import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';

export type LlmProviderName = 'groq' | 'openrouter' | 'google' | 'openai' | 'anthropic';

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

function getProviderOrder(): LlmProviderName[] {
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

  // Try all configured providers in default priority order.
  return [...DEFAULT_PROVIDER_ORDER];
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

export function resolveLanguageModels(): ResolvedModelsResult {
  const rawSingleProvider = process.env.LLM_PROVIDER?.trim();
  const parsedSingleProvider = parseProviderName(rawSingleProvider);
  if (rawSingleProvider && !parsedSingleProvider) {
    return {
      ok: false,
      reason: 'unsupported-provider',
      message: `Unsupported LLM_PROVIDER "${rawSingleProvider}". Expected groq, openrouter, google, openai, or anthropic.`,
    };
  }

  const orderedProviders = getProviderOrder();
  const effectiveSinglePrimary =
    parsedSingleProvider ?? inferProviderFromKey(process.env.LLM_API_KEY);

  const healthyCandidates: LanguageModelCandidate[] = [];
  const cooledDownCandidates: LanguageModelCandidate[] = [];
  const now = Date.now();

  for (const provider of orderedProviders) {
    const keys = resolveKeysForProvider(provider, effectiveSinglePrimary);
    if (keys.length === 0) {
      continue;
    }
    const modelIds = resolveModelIdsForProvider(provider, effectiveSinglePrimary);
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

export function resolveLanguageModel(): ResolvedModelResult {
  const resolved = resolveLanguageModels();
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
