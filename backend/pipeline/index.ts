import { type AnalyzeResponse, type SourceChunkInput } from '../schemas/brief';
import { guardInput } from './input-guard';
import { runRuleEngine } from './rule-engine';
import { mergeFindings } from './merge';
import { checkGaps, collectScopeWarnings } from './gap-checker';
import { generateBrief } from './brief-generator';
import { generateQuestions } from './question-generator';
import { computeClarityScore } from './clarity-score';
import { buildCanonicalChunks } from './source-chunks';

export {
  guardInput,
  MAX_IMPORT_FILES,
  MAX_INPUT_CHARS,
  MAX_SOURCE_CHUNKS,
  type InputGuardResult,
} from './input-guard';
export { getLexiconEntries, runRuleEngine, type RuleEngineResult } from './rule-engine';
export { verifyQuotes, type QuoteVerificationResult } from './quote-verifier';
export { mergeFindings } from './merge';
export { buildDecoyMaskedText, type DecoyMaskResult } from './decoy-mask';
export {
  attachChunkProvenance,
  buildCanonicalChunks,
  resolveChronologicalOverrides,
} from './source-chunks';
export { computeScopeRevisionDiff, type RevisionDiffInput } from './revision-diff';
export {
  checkFeasibilityMatrix,
  checkGaps,
  collectScopeWarnings,
  inferDecisionKey,
  KEY_DECISIONS,
  type GapCheckResult,
} from './gap-checker';
export {
  BRIEF_EXPORT_FOOTER,
  formatBriefAsMarkdown,
  formatBriefAsText,
  generateBrief,
  TBC_TEXT,
} from './brief-generator';
export { generateQuestions, MAX_CLIENT_QUESTIONS } from './question-generator';
export {
  attachOptionCharts,
  KEY_DECISION_OPTION_CHARTS,
  resolveOptionChartForItem,
  resolveOptionChartForQuestion,
  VAGUE_STYLE_OPTION_CHART,
} from './option-charts';
export { computeClarityScore } from './clarity-score';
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
  const { vagueTerms, ruleItems, decoyMaskCount, decoyReasons } = runRuleEngine(
    canonicalText,
    chunks,
  );
  const merged = mergeFindings(ruleItems, [], vagueTerms);
  const { items, decisions, overrides, feasibilityWarnings } = checkGaps(merged, chunks);
  const warnings = [...guarded.warnings, ...collectScopeWarnings(items)];
  if (decoyMaskCount > 0) {
    warnings.push(
      `Decoy shield masked ${decoyMaskCount} ${decoyReasons.join('/')} span${decoyMaskCount === 1 ? '' : 's'} to prevent false rule extraction.`,
    );
  }
  const brief = generateBrief(items);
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
    },
  };
}
