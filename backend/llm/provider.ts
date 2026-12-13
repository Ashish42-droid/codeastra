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
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'openai/gpt-4o-mini',
  google: 'gemini-3.5-flash',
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

function splitKeyList(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function resolveKeysForProvider(
  provider: LlmProviderName,
  primarySingleProvider: LlmProviderName | null,
): string[] {
  const collected: string[] = [];

  if (primarySingleProvider === provider) {
    collected.push(...splitKeyList(process.env.LLM_API_KEYS));
    collected.push(...splitKeyList(process.env.LLM_API_KEY));
  }

  switch (provider) {
    case 'groq':
      collected.push(...splitKeyList(process.env.GROQ_API_KEYS));
      collected.push(...splitKeyList(process.env.GROQ_API_KEY));
      break;
    case 'openrouter':
      collected.push(...splitKeyList(process.env.OPENROUTER_API_KEYS));
      collected.push(...splitKeyList(process.env.OPENROUTER_API_KEY));
      break;
    case 'google':
      collected.push(...splitKeyList(process.env.GEMINI_API_KEYS));
      collected.push(...splitKeyList(process.env.GOOGLE_GENERATIVE_AI_API_KEYS));
      collected.push(...splitKeyList(process.env.GOOGLE_GENERATIVE_AI_API_KEY));
      collected.push(...splitKeyList(process.env.GEMINI_API_KEY));
      break;
    case 'openai':
      collected.push(...splitKeyList(process.env.OPENAI_API_KEYS));
      collected.push(...splitKeyList(process.env.OPENAI_API_KEY));
      break;
    case 'anthropic':
      collected.push(...splitKeyList(process.env.ANTHROPIC_API_KEYS));
      collected.push(...splitKeyList(process.env.ANTHROPIC_API_KEY));
      break;
  }

  return Array.from(new Set(collected));
}

function resolveModelIdForProvider(
  provider: LlmProviderName,
  primarySingleProvider: LlmProviderName | null,
): string {
  if (primarySingleProvider === provider) {
    const sharedOverride = process.env.LLM_MODEL?.trim();
    if (sharedOverride) {
      return sharedOverride;
    }
  }

  switch (provider) {
    case 'groq':
      return process.env.GROQ_MODEL?.trim() || DEFAULT_MODELS.groq;
    case 'openrouter':
      return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODELS.openrouter;
    case 'google':
      return (
        process.env.GEMINI_MODEL?.trim() ||
        process.env.GOOGLE_MODEL?.trim() ||
        DEFAULT_MODELS.google
      );
    case 'openai':
      return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODELS.openai;
    case 'anthropic':
      return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODELS.anthropic;
  }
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

  // If LLM_PROVIDER is pinned without LLM_PROVIDER_ORDER, restrict to that provider.
  if (singlePrimary) {
    return [singlePrimary];
  }

  // If only legacy LLM_API_KEY is set without LLM_PROVIDER or provider-specific keys, try anthropic + all configured fallbacks.
  return [...DEFAULT_PROVIDER_ORDER];
}

function rotateHealthyKeys(provider: LlmProviderName, keys: readonly string[]): string[] {
  if (keys.length <= 1) {
    return [...keys];
  }
  const now = Date.now();
  const startIdx = (roundRobinCounters.get(provider) ?? 0) % keys.length;
  roundRobinCounters.set(provider, (startIdx + 1) % keys.length);

  const rotated: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(startIdx + i) % keys.length];
    if (key) {
      rotated.push(key);
    }
  }

  const healthy = rotated.filter((key) => (keyCooldowns.get(`${provider}:${key}`) ?? 0) <= now);
  return healthy.length > 0 ? healthy : rotated;
}

export function markCandidateCooldown(
  provider: LlmProviderName,
  keyToken: string,
  cooldownMs = KEY_COOLDOWN_MS,
): void {
  if (!keyToken) {
    return;
  }
  keyCooldowns.set(`${provider}:${keyToken}`, Date.now() + cooldownMs);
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
  providers: Array<{ provider: LlmProviderName; model: string; keyCount: number }>;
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
    parsedSingleProvider ?? (process.env.LLM_API_KEY?.trim() ? 'anthropic' : null);

  const candidates: LanguageModelCandidate[] = [];

  for (const provider of orderedProviders) {
    const keys = resolveKeysForProvider(provider, effectiveSinglePrimary);
    if (keys.length === 0) {
      continue;
    }
    const modelId = resolveModelIdForProvider(provider, effectiveSinglePrimary);
    const orderedKeys = rotateHealthyKeys(provider, keys);
    for (const apiKey of orderedKeys) {
      candidates.push({
        provider,
        modelId,
        keyToken: apiKey,
        model: instantiateLanguageModel(provider, apiKey, modelId),
      });
    }
  }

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
  const effectiveSinglePrimary =
    parsedSingle ?? (process.env.LLM_API_KEY?.trim() ? 'anthropic' : null);

  const configuredProviders: Array<{
    provider: LlmProviderName;
    model: string;
    keyCount: number;
  }> = [];

  for (const provider of orderedProviders) {
    const keys = resolveKeysForProvider(provider, effectiveSinglePrimary);
    if (keys.length > 0) {
      configuredProviders.push({
        provider,
        model: resolveModelIdForProvider(provider, effectiveSinglePrimary),
        keyCount: keys.length,
      });
    }
  }

  const primary = configuredProviders[0];
  if (!primary) {
    const fallbackName = parsedSingle ?? 'groq';
    return {
      configured: false,
      provider: fallbackName,
      model: resolveModelIdForProvider(fallbackName, parsedSingle),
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
