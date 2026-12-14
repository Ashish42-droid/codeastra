import { type AnalyzeResponse, type SourceChunkInput } from '../schemas/brief';
import { guardInput } from './ingestion/input-guard';
import { runRuleEngine } from './verification/rule-engine';
import { mergeFindings } from './verification/merge';
import { checkGaps, collectScopeWarnings } from './verification/gap-checker';
import { collectVerifiedOutOfScope, generateBrief } from './generation/brief-generator';
import { generateQuestions } from './generation/question-generator';
import { computeClarityScore } from './verification/clarity-score';
import { buildCanonicalChunks } from './ingestion/source-chunks';

export {
  guardInput,
  MAX_IMPORT_FILES,
  MAX_INPUT_CHARS,
  MAX_SOURCE_CHUNKS,
  type InputGuardResult,
} from './ingestion/input-guard';
export {
  getLexiconEntries,
  runRuleEngine,
  type RuleEngineResult,
} from './verification/rule-engine';
export { verifyQuotes, type QuoteVerificationResult } from './verification/quote-verifier';
export { mergeFindings } from './verification/merge';
export {
  buildDecoyMaskedText,
  type DecoyMaskResult,
  type DecoyMaskSpan,
} from './ingestion/decoy-mask';
export {
  attachChunkProvenance,
  buildCanonicalChunks,
  resolveChronologicalOverrides,
} from './ingestion/source-chunks';
export { computeScopeRevisionDiff, type RevisionDiffInput } from './verification/revision-diff';
export {
  checkFeasibilityMatrix,
  checkGaps,
  collectScopeWarnings,
  inferDecisionKey,
  KEY_DECISIONS,
  type GapCheckResult,
} from './verification/gap-checker';
export {
  BRIEF_EXPORT_FOOTER,
  collectVerifiedOutOfScope,
  formatBriefAsMarkdown,
  formatBriefAsText,
  generateBrief,
  TBC_TEXT,
} from './generation/brief-generator';
export { generateQuestions, MAX_CLIENT_QUESTIONS } from './generation/question-generator';
export {
  attachOptionCharts,
  KEY_DECISION_OPTION_CHARTS,
  resolveOptionChartForItem,
  resolveOptionChartForQuestion,
  VAGUE_STYLE_OPTION_CHART,
} from './generation/option-charts';
export { computeClarityScore } from './verification/clarity-score';
export { KEY_DECISION_LABELS } from './constants';
export {
  runAnalyzePipeline,
  type AnalyzeStageEvent,
  type LlmExtractorFn,
  type OrchestratorResult,
  type PipelineOptions,
} from './orchestrator';

export type DeterministicRunResult =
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
 * Runs the complete deterministic pipeline (no LLM required).
 */
export function runDeterministicPipeline(
  rawInput: unknown,
  providedChunks?: readonly SourceChunkInput[],
): DeterministicRunResult {
  const guarded = guardInput(rawInput);
  if (!guarded.ok) {
    return guarded;
  }

  const { text: canonicalText, chunks } = buildCanonicalChunks(guarded.text, providedChunks);
  const { vagueTerms, ruleItems, decoyMaskCount, decoyReasons, decoySpans } = runRuleEngine(
    canonicalText,
    chunks,
  );
  const merged = mergeFindings(ruleItems, [], vagueTerms, canonicalText);
  const { items, decisions, overrides, feasibilityWarnings } = checkGaps(merged, chunks);
  const warnings = [...guarded.warnings, ...collectScopeWarnings(items)];
  if (decoyMaskCount > 0) {
    warnings.push(
      `Decoy shield masked ${decoyMaskCount} ${decoyReasons.join('/')} span${decoyMaskCount === 1 ? '' : 's'} to prevent false rule extraction.`,
    );
  }
  const brief = generateBrief(items);
  const outOfScope = collectVerifiedOutOfScope(items);
  const questions = generateQuestions(items);
  const clarity = computeClarityScore(decisions);

  return {
    ok: true,
    cleanedText: canonicalText,
    response: {
      items,
      vagueTerms,
      brief,
      questions,
      clarity,
      mode: 'rules-only',
      warnings,
      downgradeCount: 0,
      chunks,
      overrides,
      feasibilityWarnings,
      outOfScope,
      decoySummary: {
        maskedCount: decoyMaskCount,
        reasons: decoyReasons,
      },
      decoySpans,
    },
  };
}
