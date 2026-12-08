import {
  generateText,
  JSONParseError,
  NoObjectGeneratedError,
  Output,
  TypeValidationError,
  type LanguageModel,
} from 'ai';
import { LlmExtractionResponseSchema, type LlmExtractionItem } from '@/backend/schemas/brief';
import { buildUserExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from '@/backend/llm/prompt';
import { resolveLanguageModel } from '@/backend/llm/provider';

export const DEFAULT_LLM_TIMEOUT_MS = 25_000;
export const DEFAULT_LLM_JSON_RETRIES = 1;

export type LlmExtractFailureReason =
  'not-configured' | 'timeout' | 'invalid-json' | 'provider-error';

export type LlmExtractResult =
  | {
      ok: true;
      items: LlmExtractionItem[];
      provider: string;
      modelId: string;
    }
  | {
      ok: false;
      reason: LlmExtractFailureReason;
      message: string;
    };

export type StructuredCallFn = (args: {
  model: LanguageModel;
  system: string;
  prompt: string;
  abortSignal: AbortSignal;
}) => Promise<unknown>;

const defaultStructuredCall: StructuredCallFn = async ({ model, system, prompt, abortSignal }) => {
  const result = await generateText({
    model,
    output: Output.object({ schema: LlmExtractionResponseSchema }),
    system,
    prompt,
    temperature: 0,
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

export interface ExtractOptions {
  timeoutMs?: number;
  maxInvalidJsonRetries?: number;
  callModel?: StructuredCallFn;
  resolveModel?: typeof resolveLanguageModel;
}

/**
 * Extracts structured requirements using the configured LLM provider.
 * Applies a 25s overall timeout budget and retries once on invalid JSON/schema output.
 */
export async function extractWithLlm(
  cleanedText: string,
  options: ExtractOptions = {},
): Promise<LlmExtractResult> {
  const resolveFn = options.resolveModel ?? resolveLanguageModel;
  const resolved = resolveFn();
  if (!resolved.ok) {
    return {
      ok: false,
      reason: 'not-configured',
      message: resolved.message,
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
  const maxRetries = options.maxInvalidJsonRetries ?? DEFAULT_LLM_JSON_RETRIES;
  const callModel = options.callModel ?? defaultStructuredCall;
  const userPrompt = buildUserExtractionPrompt(cleanedText);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('LLM request timed out'));
  }, timeoutMs);

  try {
    let lastJsonError: string | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (timedOut || controller.signal.aborted) {
        return {
          ok: false,
          reason: 'timeout',
          message: `AI extraction timed out after ${timeoutMs}ms.`,
        };
      }

      try {
        const rawOutput = await callModel({
          model: resolved.model,
          system: EXTRACTION_SYSTEM_PROMPT,
          prompt: userPrompt,
          abortSignal: controller.signal,
        });

        const parsed = LlmExtractionResponseSchema.safeParse(rawOutput);
        if (parsed.success) {
          return {
            ok: true,
            items: parsed.data.items,
            provider: resolved.provider,
            modelId: resolved.modelId,
          };
        }

        lastJsonError = 'LLM returned output that failed schema validation.';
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
            message: `AI extraction timed out after ${timeoutMs}ms.`,
          };
        }

        if (isJsonOrSchemaError(err)) {
          lastJsonError = 'LLM returned invalid JSON or malformed structured output.';
          if (attempt < maxRetries) {
            continue;
          }
          return {
            ok: false,
            reason: 'invalid-json',
            message: lastJsonError,
          };
        }

        return {
          ok: false,
          reason: 'provider-error',
          message: err instanceof Error ? err.message : 'LLM provider request failed.',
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
