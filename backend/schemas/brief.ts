import { z } from 'zod';

export const CategorySchema = z.enum([
  'deliverable',
  'feature',
  'constraint',
  'date',
  'responsibility',
  'decision',
]);
export type Category = z.infer<typeof CategorySchema>;

export const LabelSchema = z.enum(['Confirmed', 'Unclear', 'Missing']);
export type Label = z.infer<typeof LabelSchema>;

export const KeyDecisionIdSchema = z.enum([
  'scope_pages',
  'core_features',
  'content_provider',
  'deadline',
  'definition_of_done',
  'budget',
  'audience',
  'platform_tech',
  'revision_rounds',
  'payment_ownership',
]);
export type KeyDecisionId = z.infer<typeof KeyDecisionIdSchema>;

export const LexiconEntrySchema = z.object({
  term: z.string().min(1),
  why_vague: z.string().min(1),
  what_to_ask: z.string().min(1),
  category: CategorySchema,
});
export type LexiconEntry = z.infer<typeof LexiconEntrySchema>;

export const LlmExtractionItemSchema = z.object({
  id: z.string().min(1),
  category: CategorySchema,
  label: LabelSchema,
  summary: z.string().min(1),
  quote: z.string().nullable(),
  decisionKey: KeyDecisionIdSchema.nullable(),
});
export type LlmExtractionItem = z.infer<typeof LlmExtractionItemSchema>;

export const LlmExtractionResponseSchema = z.object({
  items: z.array(LlmExtractionItemSchema),
});
export type LlmExtractionResponse = z.infer<typeof LlmExtractionResponseSchema>;

export const VerifiedItemSchema = z.object({
  id: z.string().min(1),
  category: CategorySchema,
  label: LabelSchema,
  summary: z.string().min(1),
  quote: z.string().nullable(),
  start: z.number().int().nonnegative().optional(),
  end: z.number().int().nonnegative().optional(),
  source: z.enum(['rule', 'llm', 'gap']),
  occurrenceCount: z.number().int().positive().optional(),
  decisionKey: KeyDecisionIdSchema.optional(),
  verifier_note: z.string().optional(),
  why_vague: z.string().optional(),
  what_to_ask: z.string().optional(),
});
export type VerifiedItem = z.infer<typeof VerifiedItemSchema>;

export const VagueTermHitSchema = z.object({
  id: z.string().min(1),
  term: z.string().min(1),
  quote: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  category: CategorySchema,
  why_vague: z.string().min(1),
  what_to_ask: z.string().min(1),
});
export type VagueTermHit = z.infer<typeof VagueTermHitSchema>;

export const BriefFieldSchema = z.object({
  key: z.union([KeyDecisionIdSchema, z.literal('deliverable')]),
  label: z.string().min(1),
  value: z.string().min(1),
  status: z.enum(['confirmed', 'to_be_confirmed']),
  quotes: z.array(z.string()),
});
export type BriefField = z.infer<typeof BriefFieldSchema>;

export const ClarificationNoteSchema = z.object({
  id: z.string().min(1),
  summary: z.string().min(1),
  quote: z.string().min(1),
  why_vague: z.string(),
});
export type ClarificationNote = z.infer<typeof ClarificationNoteSchema>;

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  status: z.enum(['confirmed', 'to_be_confirmed']),
  checked: z.boolean(),
  quote: z.string().optional(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const BriefDocumentSchema = z.object({
  title: z.string().min(1),
  fields: z.array(BriefFieldSchema),
  needsClarification: z.array(ClarificationNoteSchema),
  checklist: z.array(ChecklistItemSchema),
  footerNote: z.string().min(1),
});
export type BriefDocument = z.infer<typeof BriefDocumentSchema>;

export const QuestionPrioritySchema = z.enum(['High', 'Medium', 'Low']);
export type QuestionPriority = z.infer<typeof QuestionPrioritySchema>;

export const ClientQuestionSchema = z.object({
  id: z.string().min(1),
  priority: QuestionPrioritySchema,
  question: z.string().min(1),
  riskIfUnanswered: z.string().min(1),
  sourceLabel: z.enum(['Unclear', 'Missing']),
  decisionKey: KeyDecisionIdSchema.optional(),
  quote: z.string().optional(),
});
export type ClientQuestion = z.infer<typeof ClientQuestionSchema>;

export const KeyDecisionStatusSchema = z.object({
  key: KeyDecisionIdSchema,
  label: z.string().min(1),
  status: z.enum(['confirmed', 'unclear', 'missing']),
  summary: z.string().min(1),
});
export type KeyDecisionStatus = z.infer<typeof KeyDecisionStatusSchema>;

export const ClaritySummarySchema = z.object({
  confirmed: z.number().int().nonnegative(),
  total: z.literal(10),
  label: z.string().min(1),
  decisions: z.array(KeyDecisionStatusSchema),
});
export type ClaritySummary = z.infer<typeof ClaritySummarySchema>;

export const AnalyzeRequestSchema = z.object({
  text: z.string(),
  rulesOnly: z.boolean().optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const AnalyzeResponseSchema = z.object({
  items: z.array(VerifiedItemSchema),
  vagueTerms: z.array(VagueTermHitSchema),
  brief: BriefDocumentSchema,
  questions: z.array(ClientQuestionSchema),
  clarity: ClaritySummarySchema,
  mode: z.enum(['ai', 'rules-only']),
  warnings: z.array(z.string()),
  downgradeCount: z.number().int().nonnegative(),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
