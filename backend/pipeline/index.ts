import { type AnalyzeResponse } from '../schemas/brief';
import { guardInput } from './input-guard';
import { runRuleEngine } from './rule-engine';
import { mergeFindings } from './merge';
import { checkGaps, collectScopeWarnings } from './gap-checker';
import { generateBrief } from './brief-generator';
import { generateQuestions } from './question-generator';
import { computeClarityScore } from './clarity-score';

export { guardInput, MAX_INPUT_CHARS, type InputGuardResult } from './input-guard';
export { getLexiconEntries, runRuleEngine, type RuleEngineResult } from './rule-engine';
export { verifyQuotes, type QuoteVerificationResult } from './quote-verifier';
export { mergeFindings } from './merge';
export {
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
