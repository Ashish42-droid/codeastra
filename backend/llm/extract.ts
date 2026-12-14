import {
  generateText,
  JSONParseError,
  NoObjectGeneratedError,
  Output,
  TypeValidationError,
  type LanguageModel,
} from 'ai';
import { LlmExtractionResponseSchema, type LlmExtractionItem } from '../schemas/brief';
import type { ExtractionClassification } from './classifier';
import { buildExtractionSystemPrompt, buildUserExtractionPrompt } from './prompt';
import {
  markCandidateCooldown,
  resolveLanguageModel,
  resolveLanguageModels,
  type LanguageModelCandidate,
  type ResolvedModelsResult,
  type ResolveModelsOptions,
} from './provider';

export const DEFAULT_LLM_TIMEOUT_MS = 25_000;
export const DEFAULT_PER_PROVIDER_TIMEOUT_MS = 15_000;
export const DEFAULT_LLM_JSON_RETRIES = 1;

export type LlmExtractFailureReason =
  'not-configured' | 'timeout' | 'invalid-json' | 'provider-error';

export interface LlmCandidateFailure {
  provider: string;
  modelId: string;
  reason: Exclude<LlmExtractFailureReason, 'not-configured'>;
  message: string;
}

export type LlmExtractResult =
  | {
      ok: true;
      items: LlmExtractionItem[];
      provider: string;
      modelId: string;
      attemptedProviders?: number;
    }
  | {
      ok: false;
      reason: LlmExtractFailureReason;
      message: string;
      failures?: LlmCandidateFailure[];
    };

export type StructuredCallFn = (args: {
  model: LanguageModel;
  system: string;
  prompt: string;
  abortSignal: AbortSignal;
  temperature?: number | undefined;
  topP?: number | undefined;
  maxOutputTokens?: number | undefined;
}) => Promise<unknown>;

const defaultStructuredCall: StructuredCallFn = async ({
  model,
  system,
  prompt,
  abortSignal,
  temperature = 0,
  topP = 1,
  maxOutputTokens,
}) => {
  const result = await generateText({
    model,
    output: Output.object({ schema: LlmExtractionResponseSchema }),
    system,
    prompt,
    temperature,
    topP,
    ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
    maxRetries: 0,
    abortSignal,
  });
  return result.output;
};

function isJsonOrSchemaError(err: unknown): boolean {
  if (
    NoObjectGeneratedError.isInstance(err) ||
    JSONParseError.isInstance(err) ||
    TypeValidationError.isInstance(err)
  ) {
    return true;
  }
  if (err instanceof SyntaxError) {
    return true;
  }
  if (err instanceof Error && /json|schema|parse|object/i.test(err.message)) {
    return true;
  }
  return false;
}

function isAbortOrTimeoutError(err: unknown, timedOut: boolean): boolean {
  if (timedOut) {
    return true;
  }
  if (err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (
    err instanceof Error &&
    (err.name === 'AbortError' || /timeout|timed out/i.test(err.message))
  ) {
    return true;
  }
  return false;
}

function isCooldownWorthyError(message: string): boolean {
  return /429|rate.?limit|quota|credit|billing|insufficient_quota|too many requests|overloaded|503|unavailable|not found|404|decommissioned|does not exist|no longer available|not supported|unauthorized|401|invalid x-api-key/i.test(
    message,
  );
}

export interface ExtractOptions {
  timeoutMs?: number;
  perProviderTimeoutMs?: number;
  maxInvalidJsonRetries?: number;
  classification?: ExtractionClassification | undefined;
  retryQuoteRepair?: { downgradedCount: number } | undefined;
  callModel?: StructuredCallFn;
  resolveModel?: (options?: ResolveModelsOptions) => ReturnType<typeof resolveLanguageModel>;
  resolveModels?: (options?: ResolveModelsOptions) => ResolvedModelsResult;
}

function resolveCandidatePool(options: ExtractOptions): ResolvedModelsResult {
  const preferTier = options.classification?.recommendedBudget.preferTier;
  const resolveOpts: ResolveModelsOptions = preferTier ? { preferTier } : {};

  if (options.resolveModels) {
    return options.resolveModels(resolveOpts);
  }
  if (options.resolveModel) {
    const single = options.resolveModel(resolveOpts);
    if (!single.ok) {
      return single;
    }
    return {
      ok: true,
      candidates: [
        {
          provider: single.provider,
          modelId: single.modelId,
          keyToken: 'custom',
          model: single.model,
        },
      ],
    };
  }
  return resolveLanguageModels(resolveOpts);
}

async function runSingleCandidate(
  candidate: LanguageModelCandidate,
  systemPrompt: string,
  userPrompt: string,
  budgetMs: number,
  maxRetries: number,
  maxOutputTokens: number | undefined,
  callModel: StructuredCallFn,
): Promise<
  | {
      ok: true;
      items: LlmExtractionItem[];
    }
  | {
      ok: false;
      reason: Exclude<LlmExtractFailureReason, 'not-configured'>;
      message: string;
    }
> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Provider ${candidate.provider} timed out`));
  }, budgetMs);

  try {
    let lastJsonError: string | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (timedOut || controller.signal.aborted) {
        return {
          ok: false,
          reason: 'timeout',
          message: `Provider ${candidate.provider} timed out after ${budgetMs}ms.`,
        };
      }

      try {
        const rawOutput = await callModel({
          model: candidate.model,
          system: systemPrompt,
          prompt: userPrompt,
          abortSignal: controller.signal,
          temperature: 0,
          topP: 1,
          ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
        });

        const parsed = LlmExtractionResponseSchema.safeParse(rawOutput);
        if (parsed.success) {
          return {
            ok: true,
            items: parsed.data.items,
          };
        }

        lastJsonError = `Provider ${candidate.provider} returned output that failed schema validation.`;
        if (attempt < maxRetries) {
          continue;
        }
        return {
          ok: false,
          reason: 'invalid-json',
          message: lastJsonError,
        };
      } catch (err) {
        if (isAbortOrTimeoutError(err, timedOut)) {
          return {
            ok: false,
            reason: 'timeout',
            message: `Provider ${candidate.provider} timed out after ${budgetMs}ms.`,
          };
        }

        if (isJsonOrSchemaError(err)) {
          lastJsonError = `Provider ${candidate.provider} returned invalid JSON or malformed structured output.`;
          if (attempt < maxRetries) {
            continue;
          }
          return {
            ok: false,
            reason: 'invalid-json',
            message: lastJsonError,
          };
        }

        const msg = err instanceof Error ? err.message : 'LLM provider request failed.';
        if (isCooldownWorthyError(msg)) {
          markCandidateCooldown(
            candidate.provider,
            candidate.keyToken,
            undefined,
            candidate.modelId,
          );
        }
        return {
          ok: false,
          reason: 'provider-error',
          message: msg,
        };
      }
    }

    return {
      ok: false,
      reason: 'invalid-json',
      message: lastJsonError ?? 'AI extraction failed schema validation.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracts structured requirements across all configured API providers/keys in priority order.
 * Supports Groq, OpenRouter, Google Gemini, OpenAI, and Anthropic with automatic failover
 * and a 25s total timeout budget before graceful degradation to deterministic rules.
 */
export async function extractWithLlm(
  cleanedText: string,
  options: ExtractOptions = {},
): Promise<LlmExtractResult> {
  const resolvedPool = resolveCandidatePool(options);
  if (!resolvedPool.ok) {
    return {
      ok: false,
      reason: 'not-configured',
      message: resolvedPool.message,
    };
  }

  const parsedEnvTimeout = Number.parseInt(process.env.LLM_TIMEOUT_MS ?? '', 10);
  const totalTimeoutMs =
    options.timeoutMs ??
    (Number.isFinite(parsedEnvTimeout) && parsedEnvTimeout > 0
      ? parsedEnvTimeout
      : DEFAULT_LLM_TIMEOUT_MS);

  const maxRetries = options.maxInvalidJsonRetries ?? DEFAULT_LLM_JSON_RETRIES;
  const callModel = options.callModel ?? defaultStructuredCall;
  const systemPrompt = buildExtractionSystemPrompt(options.classification);
  const userPrompt = buildUserExtractionPrompt(
    cleanedText,
    options.classification,
    options.retryQuoteRepair ? { retryQuoteRepair: options.retryQuoteRepair } : undefined,
  );
  const maxOutputTokens = options.classification?.recommendedBudget.maxOutputTokens;
  const deadline = Date.now() + totalTimeoutMs;

  let lastFailure: { reason: Exclude<LlmExtractFailureReason, 'not-configured'>; message: string } =
    {
      reason: 'timeout',
      message: `AI extraction timed out after ${totalTimeoutMs}ms.`,
    };
  const failures: LlmCandidateFailure[] = [];

  let attemptedProviders = 0;

  for (const candidate of resolvedPool.candidates) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 10) {
      const timeoutMsg = `AI extraction timed out after ${totalTimeoutMs}ms.`;
      failures.push({
        provider: candidate.provider,
        modelId: candidate.modelId,
        reason: 'timeout',
        message: timeoutMsg,
      });
      return {
        ok: false,
        reason: 'timeout',
        message: timeoutMsg,
        failures,
      };
    }

    const tierProviderTimeout =
      options.classification?.recommendedBudget.perProviderTimeoutMs ??
      DEFAULT_PER_PROVIDER_TIMEOUT_MS;
    const perProviderCap =
      options.perProviderTimeoutMs ??
      (resolvedPool.candidates.length > 1 ? tierProviderTimeout : totalTimeoutMs);
    const attemptBudgetMs = Math.min(remainingMs, perProviderCap);
    attemptedProviders += 1;

    const attemptOutcome = await runSingleCandidate(
      candidate,
      systemPrompt,
      userPrompt,
      attemptBudgetMs,
      maxRetries,
      maxOutputTokens,
      callModel,
    );

    if (attemptOutcome.ok) {
      return {
        ok: true,
        items: attemptOutcome.items,
        provider: candidate.provider,
        modelId: candidate.modelId,
        attemptedProviders,
      };
    }

    failures.push({
      provider: candidate.provider,
      modelId: candidate.modelId,
      reason: attemptOutcome.reason,
      message: attemptOutcome.message,
    });
    lastFailure = attemptOutcome;
  }

  return {
    ok: false,
    reason: lastFailure.reason,
    message: lastFailure.message,
    ...(failures.length > 0 ? { failures } : {}),
  };
}
