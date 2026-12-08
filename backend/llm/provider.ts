import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';

export type LlmProviderName = 'anthropic' | 'openai' | 'google';

const DEFAULT_MODELS: Record<LlmProviderName, string> = {
  anthropic: 'claude-haiku-4-5',
  openai: 'gpt-4o-mini',
  google: 'gemini-3.5-flash',
};

function parseProvider(raw: string | undefined): LlmProviderName | null {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) {
    if (process.env.ANTHROPIC_API_KEY?.trim()) {
      return 'anthropic';
    }
    if (process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim()) {
      return 'google';
    }
    if (process.env.OPENAI_API_KEY?.trim()) {
      return 'openai';
    }
    return 'anthropic';
  }
  if (trimmed === 'anthropic' || trimmed === 'openai' || trimmed === 'google') {
    return trimmed;
  }
  if (trimmed === 'gemini') {
    return 'google';
  }
  return null;
}

function resolveApiKey(provider: LlmProviderName): string | undefined {
  const genericKey = process.env.LLM_API_KEY?.trim();
  if (genericKey) {
    return genericKey;
  }
  switch (provider) {
    case 'anthropic':
      return process.env.ANTHROPIC_API_KEY?.trim() || undefined;
    case 'openai':
      return process.env.OPENAI_API_KEY?.trim() || undefined;
    case 'google':
      return (
        process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
        process.env.GEMINI_API_KEY?.trim() ||
        undefined
      );
  }
}

export interface LlmConfigSummary {
  configured: boolean;
  provider: string;
  model: string;
}

export function getLlmConfigSummary(): LlmConfigSummary {
  const rawProvider = process.env.LLM_PROVIDER;
  const provider = parseProvider(rawProvider);
  if (!provider) {
    return {
      configured: false,
      provider: rawProvider?.trim() || 'unknown',
      model: process.env.LLM_MODEL?.trim() || 'none',
    };
  }
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_MODELS[provider];
  const apiKey = resolveApiKey(provider);
  return {
    configured: Boolean(apiKey),
    provider,
    model,
  };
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

export function resolveLanguageModel(): ResolvedModelResult {
  const provider = parseProvider(process.env.LLM_PROVIDER);
  if (!provider) {
    return {
      ok: false,
      reason: 'unsupported-provider',
      message: `Unsupported LLM_PROVIDER "${process.env.LLM_PROVIDER ?? ''}". Expected anthropic, openai, or google.`,
    };
  }

  const apiKey = resolveApiKey(provider);
  if (!apiKey) {
    return {
      ok: false,
      reason: 'not-configured',
      message: 'No LLM API key configured.',
    };
  }

  const modelId = process.env.LLM_MODEL?.trim() || DEFAULT_MODELS[provider];

  switch (provider) {
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey });
      return { ok: true, provider, modelId, model: anthropic(modelId) };
    }
    case 'openai': {
      const openai = createOpenAI({ apiKey });
      return { ok: true, provider, modelId, model: openai(modelId) };
    }
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey });
      return { ok: true, provider, modelId, model: google(modelId) };
    }
  }
}
