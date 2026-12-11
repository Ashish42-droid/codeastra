import { extractWithLlm, type ExtractOptions, type LlmExtractResult } from '../llm/extract';
import { checkGaps, collectScopeWarnings } from './gap-checker';
import { guardInput } from './input-guard';
import { mergeFindings } from './merge';
import { generateBrief } from './brief-generator';
import { generateQuestions } from './question-generator';
import { computeClarityScore } from './clarity-score';
import { verifyQuotes } from './quote-verifier';
import { runRuleEngine } from './rule-engine';
import type { AnalyzeResponse, VagueTermHit, VerifiedItem } from '../schemas/brief';

export type AnalyzeStageEvent =
  | { type: 'stage'; stage: 'guard'; message: string }
  | {
      type: 'stage';
      stage: 'rules';
      message: string;
      vagueTerms: VagueTermHit[];
    }
  | { type: 'stage'; stage: 'llm'; message: string }
  | { type: 'stage'; stage: 'verify'; message: string }
  | { type: 'stage'; stage: 'gaps'; message: string }
  | { type: 'stage'; stage: 'brief'; message: string }
  | { type: 'result'; data: AnalyzeResponse };

export type LlmExtractorFn = (
  cleanedText: string,
  options?: ExtractOptions,
) => Promise<LlmExtractResult>;

export interface PipelineOptions {
  extractor?: LlmExtractorFn;
  timeoutMs?: number;
  rulesOnly?: boolean;
  onStage?: (event: AnalyzeStageEvent) => void;
}

export type OrchestratorResult =
  | {
      ok: true;
      cleanedText: string;
      response: AnalyzeResponse;
    }
  | {
      ok: false;
      code: 'INVALID_TYPE' | 'EMPTY_INPUT' | 'INPUT_TOO_LONG';
      error: string;
    };

/**
 * Full 10-stage BriefReady pipeline orchestrator.
 * Never returns unverified LLM quotes and automatically degrades to rules-only mode
 * when no API key is configured or the LLM fails, times out, or emits invalid JSON.
 */
export async function runAnalyzePipeline(
  rawInput: unknown,
  options: PipelineOptions = {},
): Promise<OrchestratorResult> {
  const startedAt = Date.now();
  const emit = options.onStage;

  emit?.({ type: 'stage', stage: 'guard', message: 'Validating request...' });
  const guarded = guardInput(rawInput);
  if (!guarded.ok) {
    return guarded;
  }

  const warnings = [...guarded.warnings];
  const { vagueTerms, ruleItems } = runRuleEngine(guarded.text);

  emit?.({
    type: 'stage',
    stage: 'rules',
    message: 'Scanning wording...',
    vagueTerms,
  });

  let mode: 'ai' | 'rules-only' = 'rules-only';
  let downgradeCount = 0;
  let verifiedLlmItems: VerifiedItem[] = [];

  if (options.rulesOnly) {
    emit?.({ type: 'stage', stage: 'verify', message: 'Applying deterministic rules...' });
    warnings.push('Running instant deterministic rules-only analysis (AI step skipped).');
  } else {
    emit?.({ type: 'stage', stage: 'llm', message: 'Extracting requirements...' });
    const extractor = options.extractor ?? extractWithLlm;
    const llmOutcome = await extractor(
      guarded.text,
      options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {},
    );

    emit?.({ type: 'stage', stage: 'verify', message: 'Checking evidence quotes...' });

    if (llmOutcome.ok) {
      mode = 'ai';
      const verification = verifyQuotes(guarded.text, llmOutcome.items);
      verifiedLlmItems = verification.items;
      downgradeCount = verification.downgradeCount;
      if (downgradeCount > 0) {
        warnings.push(`Quote verifier downgraded ${downgradeCount} unverified item(s) to Missing.`);
      }
    } else {
      mode = 'rules-only';
      if (llmOutcome.reason === 'not-configured') {
        warnings.push(
          'Running in rules-only mode (no LLM API key configured). Set LLM_API_KEY for full AI extraction.',
        );
      } else if (llmOutcome.reason === 'timeout') {
        warnings.push(
          'AI extraction timed out; showing deterministic rules-only analysis instead.',
        );
      } else if (llmOutcome.reason === 'invalid-json') {
        warnings.push(
          'AI response did not match the strict schema; showing deterministic rules-only analysis instead.',
        );
      } else {
        const msg = llmOutcome.message;
        if (/credit|quota|billing|insufficient_quota/i.test(msg)) {
          warnings.push(
            'AI provider credits or quota exhausted; showing deterministic rules-only analysis instead. Switch LLM_PROVIDER/LLM_API_KEY in .env.local or top up credits for AI extraction.',
          );
        } else if (/401|unauthorized|invalid x-api-key|authentication/i.test(msg)) {
          warnings.push(
            'AI provider rejected the configured API key; showing deterministic rules-only analysis instead.',
          );
        } else if (/no longer available|not found|404|model/i.test(msg)) {
          warnings.push(
            'Configured LLM_MODEL was rejected by the provider; showing deterministic rules-only analysis instead. Check LLM_MODEL in .env.local.',
          );
        } else {
          warnings.push(
            'AI service was unavailable; showing deterministic rules-only analysis instead.',
          );
        }
      }
    }
  }

  const merged = mergeFindings(ruleItems, verifiedLlmItems, vagueTerms);
  emit?.({ type: 'stage', stage: 'gaps', message: 'Identifying missing decisions...' });
  const { items, decisions } = checkGaps(merged);
  warnings.push(...collectScopeWarnings(items));

  emit?.({ type: 'stage', stage: 'brief', message: 'Building project brief...' });
  const brief = generateBrief(items);
  const questions = generateQuestions(items);
  const clarity = computeClarityScore(decisions);

  const response: AnalyzeResponse = {
    items,
    vagueTerms,
    brief,
    questions,
    clarity,
    mode,
    warnings,
    downgradeCount,
  };

  // Log only non-PII counters (never log request text or user quotes)
  console.info('[briefready] analyze_complete', {
    mode,
    downgradeCount,
    confirmedDecisions: clarity.confirmed,
    warningsCount: warnings.length,
    durationMs: Date.now() - startedAt,
  });

  emit?.({ type: 'result', data: response });

  return {
    ok: true,
    cleanedText: guarded.text,
    response,
  };
}
