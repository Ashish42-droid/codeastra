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

export interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  question: string;
  riskIfUnanswered: string;
  sourceLabel: 'Unclear' | 'Missing';
  decisionKey?: KeyDecisionId | undefined;
  quote?: string | undefined;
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

export interface AnalyzeResponse {
  items: VerifiedItem[];
  vagueTerms: VagueTermHit[];
  brief: BriefDocument;
  questions: ClientQuestion[];
  clarity: ClaritySummary;
  mode: 'ai' | 'rules-only';
  warnings: string[];
  downgradeCount: number;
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

export const MAX_INPUT_CHARS = 6000;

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
