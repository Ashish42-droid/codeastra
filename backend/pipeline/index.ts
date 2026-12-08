import { type AnalyzeResponse } from '@/backend/schemas/brief';
import { guardInput } from '@/backend/pipeline/input-guard';
import { runRuleEngine } from '@/backend/pipeline/rule-engine';
import { mergeFindings } from '@/backend/pipeline/merge';
import { checkGaps, collectScopeWarnings } from '@/backend/pipeline/gap-checker';
import { generateBrief } from '@/backend/pipeline/brief-generator';
import { generateQuestions } from '@/backend/pipeline/question-generator';
import { computeClarityScore } from '@/backend/pipeline/clarity-score';

export { guardInput, MAX_INPUT_CHARS, type InputGuardResult } from '@/backend/pipeline/input-guard';
export {
  getLexiconEntries,
  runRuleEngine,
  type RuleEngineResult,
} from '@/backend/pipeline/rule-engine';
export { verifyQuotes, type QuoteVerificationResult } from '@/backend/pipeline/quote-verifier';
export { mergeFindings } from '@/backend/pipeline/merge';
export {
  checkGaps,
  collectScopeWarnings,
  inferDecisionKey,
  KEY_DECISIONS,
  type GapCheckResult,
} from '@/backend/pipeline/gap-checker';
export {
  BRIEF_EXPORT_FOOTER,
  formatBriefAsMarkdown,
  formatBriefAsText,
  generateBrief,
  TBC_TEXT,
} from '@/backend/pipeline/brief-generator';
export { generateQuestions, MAX_CLIENT_QUESTIONS } from '@/backend/pipeline/question-generator';
export { computeClarityScore } from '@/backend/pipeline/clarity-score';
export {
  runAnalyzePipeline,
  type AnalyzeStageEvent,
  type LlmExtractorFn,
  type OrchestratorResult,
  type PipelineOptions,
} from '@/backend/pipeline/orchestrator';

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
export function runDeterministicPipeline(rawInput: unknown): DeterministicRunResult {
  const guarded = guardInput(rawInput);
  if (!guarded.ok) {
    return guarded;
  }

  const { vagueTerms, ruleItems } = runRuleEngine(guarded.text);
  const merged = mergeFindings(ruleItems, [], vagueTerms);
  const { items, decisions } = checkGaps(merged);
  const warnings = [...guarded.warnings, ...collectScopeWarnings(items)];
  const brief = generateBrief(items);
  const questions = generateQuestions(items);
  const clarity = computeClarityScore(decisions);

  return {
    ok: true,
    cleanedText: guarded.text,
    response: {
      items,
      vagueTerms,
      brief,
      questions,
      clarity,
      mode: 'rules-only',
      warnings,
      downgradeCount: 0,
    },
  };
}
