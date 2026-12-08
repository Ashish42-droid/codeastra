import { type AnalyzeResponse } from '@/lib/schemas/brief';
import { guardInput } from '@/lib/pipeline/input-guard';
import { runRuleEngine } from '@/lib/pipeline/rule-engine';
import { mergeFindings } from '@/lib/pipeline/merge';
import { checkGaps, collectScopeWarnings } from '@/lib/pipeline/gap-checker';
import { generateBrief } from '@/lib/pipeline/brief-generator';
import { generateQuestions } from '@/lib/pipeline/question-generator';
import { computeClarityScore } from '@/lib/pipeline/clarity-score';

export { guardInput, MAX_INPUT_CHARS, type InputGuardResult } from '@/lib/pipeline/input-guard';
export {
  getLexiconEntries,
  runRuleEngine,
  type RuleEngineResult,
} from '@/lib/pipeline/rule-engine';
export { verifyQuotes, type QuoteVerificationResult } from '@/lib/pipeline/quote-verifier';
export { mergeFindings } from '@/lib/pipeline/merge';
export {
  checkGaps,
  collectScopeWarnings,
  inferDecisionKey,
  KEY_DECISIONS,
  type GapCheckResult,
} from '@/lib/pipeline/gap-checker';
export {
  BRIEF_EXPORT_FOOTER,
  formatBriefAsMarkdown,
  formatBriefAsText,
  generateBrief,
  TBC_TEXT,
} from '@/lib/pipeline/brief-generator';
export { generateQuestions, MAX_CLIENT_QUESTIONS } from '@/lib/pipeline/question-generator';
export { computeClarityScore } from '@/lib/pipeline/clarity-score';
export {
  runAnalyzePipeline,
  type AnalyzeStageEvent,
  type LlmExtractorFn,
  type OrchestratorResult,
  type PipelineOptions,
} from '@/lib/pipeline/orchestrator';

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
