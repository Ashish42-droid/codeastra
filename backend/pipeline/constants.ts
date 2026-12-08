import type { KeyDecisionId } from '@/backend/schemas/brief';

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
