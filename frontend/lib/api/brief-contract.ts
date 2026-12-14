export type Category =
  'deliverable' | 'feature' | 'constraint' | 'date' | 'responsibility' | 'decision';

export type Label = 'Confirmed' | 'Unclear' | 'Missing';

export type KeyDecisionId =
  | 'scope_pages'
  | 'core_features'
  | 'content_provider'
  | 'deadline'
  | 'definition_of_done'
  | 'budget'
  | 'audience'
  | 'platform_tech'
  | 'revision_rounds'
  | 'payment_ownership';

export type SourceType = 'paste' | 'text' | 'pdf' | 'docx' | 'thread' | 'follow_up';

export interface SourceChunkInput {
  id: string;
  sourceName: string;
  sourceType: SourceType;
  pageOrSection?: string | undefined;
  speaker?: string | undefined;
  timestamp?: string | undefined;
  order: number;
  text: string;
}

export interface SourceChunk extends SourceChunkInput {
  globalStart: number;
  globalEnd: number;
}

export interface VerifiedItem {
  id: string;
  category: Category;
  label: Label;
  summary: string;
  quote: string | null;
  start?: number | undefined;
  end?: number | undefined;
  source: 'rule' | 'llm' | 'gap';
  occurrenceCount?: number | undefined;
  decisionKey?: KeyDecisionId | undefined;
  verifier_note?: string | undefined;
  why_vague?: string | undefined;
  what_to_ask?: string | undefined;
  sourceId?: string | undefined;
  sourceName?: string | undefined;
  pageOrSection?: string | undefined;
  speaker?: string | undefined;
  timestamp?: string | undefined;
  localStart?: number | undefined;
  localEnd?: number | undefined;
  supersededBy?: string | undefined;
  supersedes?: string[] | undefined;
}

export interface ChronologicalOverride {
  id: string;
  decisionKey: KeyDecisionId;
  previousItemId: string;
  replacementItemId: string;
  previousQuote: string;
  replacementQuote: string;
  previousSpeaker?: string | undefined;
  replacementSpeaker?: string | undefined;
  previousTimestamp?: string | undefined;
  replacementTimestamp?: string | undefined;
  reason: string;
}

export interface FeasibilityWarning {
  id: string;
  ruleId: string;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
  involvedKeys: KeyDecisionId[];
  quotes: string[];
  itemIds?: string[] | undefined;
}

export interface VagueTermHit {
  id: string;
  term: string;
  quote: string;
  start: number;
  end: number;
  category: Category;
  why_vague: string;
  what_to_ask: string;
}

export interface BriefField {
  key: KeyDecisionId | 'deliverable';
  label: string;
  value: string;
  status: 'confirmed' | 'to_be_confirmed';
  quotes: string[];
}

export interface ClarificationNote {
  id: string;
  summary: string;
  quote: string;
  why_vague: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  status: 'confirmed' | 'to_be_confirmed';
  checked: boolean;
  quote?: string | undefined;
}

export interface BriefDocument {
  title: string;
  fields: BriefField[];
  needsClarification: ClarificationNote[];
  checklist: ChecklistItem[];
  footerNote: string;
}

export type QuestionPriority = 'High' | 'Medium' | 'Low';

export interface OptionPreset {
  id: string;
  label: string;
  hint: string;
  templateText: string;
}

export interface OptionChartSpec {
  chartKey: string;
  title: string;
  helperTip: string;
  customTemplate: string;
  presets: OptionPreset[];
}

export interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  question: string;
  riskIfUnanswered: string;
  sourceLabel: 'Unclear' | 'Missing';
  decisionKey?: KeyDecisionId | undefined;
  quote?: string | undefined;
  optionChart?: OptionChartSpec | undefined;
}

export interface KeyDecisionStatus {
  key: KeyDecisionId;
  label: string;
  status: 'confirmed' | 'unclear' | 'missing';
  summary: string;
}

export interface ClaritySummary {
  confirmed: number;
  total: 10;
  label: string;
  decisions: KeyDecisionStatus[];
}

export interface DecisionTransition {
  decisionKey: KeyDecisionId;
  label: string;
  fromStatus: 'confirmed' | 'unclear' | 'missing';
  toStatus: 'confirmed' | 'unclear' | 'missing';
  reason: string;
  evidenceQuote?: string | undefined;
}

export interface ScopeRevisionDiff {
  fromVersion: number;
  toVersion: number;
  previousConfirmed: number;
  nextConfirmed: number;
  clarityDelta: number;
  transitions: DecisionTransition[];
  newFeasibilityFlags: number;
  resolvedQuestions: number;
  contradictionNotes: string[];
}

export interface PreviousAnalysisSnapshot {
  version: number;
  clarity: ClaritySummary;
  feasibilityCount?: number | undefined;
  questionCount?: number | undefined;
}

export interface DecoySpan {
  start: number;
  end: number;
  reason: string;
}

export interface DecoySummary {
  maskedCount: number;
  reasons: string[];
}

export interface ExtractionClassificationSummary {
  complexityTier: 'trivial-vague' | 'standard' | 'complex-adversarial';
  domainProfile:
    'marketing-site' | 'saas-webapp' | 'ecommerce' | 'mobile-app' | 'booking-service' | 'general';
  preferTier: 'fast' | 'balanced' | 'reasoning';
}

export interface AnalyzeResponse {
  items: VerifiedItem[];
  vagueTerms: VagueTermHit[];
  brief: BriefDocument;
  questions: ClientQuestion[];
  clarity: ClaritySummary;
  mode: 'ai' | 'rules-only';
  warnings: string[];
  downgradeCount: number;
  chunks: SourceChunk[];
  overrides: ChronologicalOverride[];
  feasibilityWarnings: FeasibilityWarning[];
  outOfScope?: string[] | undefined;
  decoySummary?: DecoySummary | undefined;
  decoySpans?: DecoySpan[] | undefined;
  classification?: ExtractionClassificationSummary | undefined;
  revisionDiff?: ScopeRevisionDiff | undefined;
}

export interface ClarifyAnswerInput {
  questionId: string;
  label: string;
  question: string;
  answer: string;
}

export interface ClarifySubmissionRecord {
  id: string;
  submittedAt: string;
  clientName?: string | undefined;
  answers: ClarifyAnswerInput[];
  signedOff: boolean;
  clarityConfirmed: number;
}

export interface ClarifySignOff {
  signedBy: string;
  signedAt: string;
  note?: string | undefined;
}

export type FeedbackCategory = 'bug' | 'ux' | 'feature' | 'other';

export interface FeedbackRequest {
  category: FeedbackCategory;
  message: string;
  replyEmail?: string | undefined;
  pageContext?: string | undefined;
}

export interface FeedbackResponse {
  ok: true;
  ticketId: string;
  mode: 'email' | 'mailto-fallback';
  recipient: string;
  mailtoUrl?: string | undefined;
}

export interface ClarifySessionPublic {
  token: string;
  createdAt: string;
  expiresAt: string;
  ttlSeconds: number;
  revoked: boolean;
  version: number;
  briefTitle: string;
  confirmedContext: BriefField[];
  outOfScope?: string[] | undefined;
  openQuestions: ClientQuestion[];
  clarity: ClaritySummary;
  revisionDiff?: ScopeRevisionDiff | undefined;
  latestAnalysis?: AnalyzeResponse | undefined;
  analyzedText?: string | undefined;
  submissions: ClarifySubmissionRecord[];
  signOff?: ClarifySignOff | undefined;
}

export type AnalyzeStageEvent =
  | { type: 'stage'; stage: 'guard'; message: string }
  | {
      type: 'stage';
      stage: 'rules';
      message: string;
      vagueTerms: VagueTermHit[];
    }
  | { type: 'stage'; stage: 'llm'; message: string }
  | { type: 'stage'; stage: 'verify'; message: string; downgradeCount: number }
  | { type: 'stage'; stage: 'gaps'; message: string }
  | { type: 'stage'; stage: 'brief'; message: string }
  | { type: 'result'; data: AnalyzeResponse };

export const TBC_TEXT = 'To be confirmed';
export const BRIEF_EXPORT_FOOTER =
  'Generated from confirmed statements only. Items marked To be confirmed need client input.';

export const KEY_DECISION_LABELS: Record<KeyDecisionId, string> = {
  scope_pages: 'Scope & Page Count',
  core_features: 'Core Features & User Actions',
  content_provider: 'Content & Asset Provider',
  deadline: 'Target Deadline',
  definition_of_done: 'Definition of Done',
  budget: 'Budget & Constraints',
  audience: 'Target Audience',
  platform_tech: 'Platform, Tech & Hosting',
  revision_rounds: 'Revision Rounds',
  payment_ownership: 'Payment & Ownership',
};

export const MAX_INPUT_CHARS = 24_000;
export const MAX_SOURCE_CHUNKS = 30;
export const MAX_IMPORT_FILES = 5;

export type ClientInputGuardResult =
  | {
      ok: true;
      text: string;
    }
  | {
      ok: false;
      code: 'INVALID_TYPE' | 'EMPTY_INPUT' | 'INPUT_TOO_LONG';
      error: string;
    };

export function preflightGuardInput(raw: unknown): ClientInputGuardResult {
  if (typeof raw !== 'string') {
    return {
      ok: false,
      code: 'INVALID_TYPE',
      error: 'Request text must be a string.',
    };
  }

  const cleaned = raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();

  if (cleaned.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_INPUT',
      error: 'Please paste a project request before analysing.',
    };
  }

  if (cleaned.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      code: 'INPUT_TOO_LONG',
      error: `Project request exceeds the ${MAX_INPUT_CHARS.toLocaleString('en-US')}-character limit (${cleaned.length.toLocaleString('en-US')} characters provided).`,
    };
  }

  return {
    ok: true,
    text: cleaned,
  };
}
