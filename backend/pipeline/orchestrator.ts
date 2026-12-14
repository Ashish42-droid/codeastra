import { extractWithLlm, type ExtractOptions, type LlmExtractResult } from '../llm/extract';
import { checkGaps, collectScopeWarnings } from './verification/gap-checker';
import { guardInput, MAX_INPUT_CHARS, MAX_SOURCE_CHUNKS } from './ingestion/input-guard';
import { mergeFindings } from './verification/merge';
import { collectVerifiedOutOfScope, generateBrief } from './generation/brief-generator';
import { generateQuestions } from './generation/question-generator';
import { computeClarityScore } from './verification/clarity-score';
import { verifyQuotes } from './verification/quote-verifier';
import { runRuleEngine } from './verification/rule-engine';
import { computeScopeRevisionDiff } from './verification/revision-diff';
import { buildCanonicalChunks } from './ingestion/source-chunks';
import type {
  AnalyzeResponse,
  PreviousAnalysisSnapshot,
  SourceChunkInput,
  VagueTermHit,
  VerifiedItem,
} from '../schemas/brief';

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
  chunks?: readonly SourceChunkInput[];
  previousSnapshot?: PreviousAnalysisSnapshot;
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
      code: 'INVALID_TYPE' | 'EMPTY_INPUT' | 'INPUT_TOO_LONG' | 'TOO_MANY_CHUNKS';
      error: string;
    };

/**
 * Full BriefReady pipeline orchestrator.
 * Supports multi-document & multi-turn SourceChunk[] provenance, index-preserving decoy masking,
 * chronological override resolution, cross-slot feasibility checks, and v1->v2 revision diffs.
 */
export async function runAnalyzePipeline(
  rawInput: unknown,
  options: PipelineOptions = {},
): Promise<OrchestratorResult> {
  const startedAt = Date.now();
  const emit = options.onStage;

  emit?.({ type: 'stage', stage: 'guard', message: 'Validating request...' });

  if (options.chunks && options.chunks.length > MAX_SOURCE_CHUNKS) {
    return {
      ok: false,
      code: 'TOO_MANY_CHUNKS',
      error: `Request exceeds the maximum of ${MAX_SOURCE_CHUNKS} document/thread chunks.`,
    };
  }

  let effectiveRawInput: unknown = rawInput;
  if (
    (typeof rawInput !== 'string' || rawInput.trim().length === 0) &&
    options.chunks &&
    options.chunks.length > 0
  ) {
    effectiveRawInput = options.chunks
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join('\n\n');
  }

  const guarded = guardInput(effectiveRawInput);
  if (!guarded.ok) {
    return guarded;
  }

  const { text: canonicalText, chunks } = buildCanonicalChunks(guarded.text, options.chunks);
  if (canonicalText.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_INPUT',
      error: 'Please paste a project request before analysing.',
    };
  }
  if (canonicalText.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      code: 'INPUT_TOO_LONG',
      error: `Combined project request exceeds the ${MAX_INPUT_CHARS.toLocaleString('en-US')}-character limit (${canonicalText.length.toLocaleString('en-US')} characters provided).`,
    };
  }

  const warnings = [...guarded.warnings];
  const { vagueTerms, ruleItems, decoyMaskCount, decoyReasons, decoySpans, maskedText } =
    runRuleEngine(canonicalText, chunks);

  if (decoyMaskCount > 0) {
    warnings.push(
      `Decoy shield masked ${decoyMaskCount} ${decoyReasons.join('/')} span${decoyMaskCount === 1 ? '' : 's'} to prevent false rule extraction.`,
    );
  }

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
    const llmInputText = maskedText.replace(/^[ \t]+$/gm, '');
    const llmOutcome = await extractor(
      llmInputText,
      options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {},
    );

    emit?.({ type: 'stage', stage: 'verify', message: 'Checking evidence quotes...' });

    if (llmOutcome.ok) {
      mode = 'ai';
      const verification = verifyQuotes(canonicalText, llmOutcome.items, chunks, decoySpans);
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

  const merged = mergeFindings(ruleItems, verifiedLlmItems, vagueTerms, canonicalText);
  emit?.({ type: 'stage', stage: 'gaps', message: 'Identifying missing decisions...' });
  const { items, decisions, overrides, feasibilityWarnings } = checkGaps(merged, chunks);
  warnings.push(...collectScopeWarnings(items));

  emit?.({ type: 'stage', stage: 'brief', message: 'Building project brief...' });
  const brief = generateBrief(items);
  const outOfScope = collectVerifiedOutOfScope(items);
  const questions = generateQuestions(items);
  const clarity = computeClarityScore(decisions);

  const revisionDiff = options.previousSnapshot
    ? computeScopeRevisionDiff({
        fromVersion: options.previousSnapshot.version,
        toVersion: options.previousSnapshot.version + 1,
        previousClarity: options.previousSnapshot.clarity,
        nextClarity: clarity,
        ...(options.previousSnapshot.feasibilityCount !== undefined
          ? { previousFeasibilityCount: options.previousSnapshot.feasibilityCount }
          : {}),
        nextFeasibilityWarnings: feasibilityWarnings,
        ...(options.previousSnapshot.questionCount !== undefined
          ? { previousQuestionCount: options.previousSnapshot.questionCount }
          : {}),
        nextQuestionCount: questions.length,
        items,
      })
    : undefined;

  const response: AnalyzeResponse = {
    items,
    vagueTerms,
    brief,
    questions,
    clarity,
    mode,
    warnings,
    downgradeCount,
    chunks,
    overrides,
    feasibilityWarnings,
    outOfScope,
    decoySummary: {
      maskedCount: decoyMaskCount,
      reasons: decoyReasons,
    },
    decoySpans,
    ...(revisionDiff ? { revisionDiff } : {}),
  };

  // Log only non-PII counters (never log request text or user quotes)
  console.info('[briefready] analyze_complete', {
    mode,
    downgradeCount,
    confirmedDecisions: clarity.confirmed,
    warningsCount: warnings.length,
    chunksCount: chunks.length,
    overridesCount: overrides.length,
    feasibilityCount: feasibilityWarnings.length,
    durationMs: Date.now() - startedAt,
  });

  emit?.({ type: 'result', data: response });

  return {
    ok: true,
    cleanedText: canonicalText,
    response,
  };
}
