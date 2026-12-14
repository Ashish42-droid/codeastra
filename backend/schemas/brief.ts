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

export const SourceTypeSchema = z.enum(['paste', 'text', 'pdf', 'docx', 'thread', 'follow_up']);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const SourceChunkInputSchema = z.object({
  id: z.string().min(1),
  sourceName: z.string().min(1),
  sourceType: SourceTypeSchema,
  pageOrSection: z.string().min(1).optional(),
  speaker: z.string().min(1).optional(),
  timestamp: z.string().min(1).optional(),
  order: z.number().int().nonnegative(),
  text: z.string(),
});
export type SourceChunkInput = z.infer<typeof SourceChunkInputSchema>;

export const SourceChunkSchema = SourceChunkInputSchema.extend({
  globalStart: z.number().int().nonnegative(),
  globalEnd: z.number().int().nonnegative(),
});
export type SourceChunk = z.infer<typeof SourceChunkSchema>;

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
  sourceId: z.string().min(1).optional(),
  sourceName: z.string().min(1).optional(),
  pageOrSection: z.string().min(1).optional(),
  speaker: z.string().min(1).optional(),
  timestamp: z.string().min(1).optional(),
  localStart: z.number().int().nonnegative().optional(),
  localEnd: z.number().int().nonnegative().optional(),
  supersededBy: z.string().min(1).optional(),
  supersedes: z.array(z.string().min(1)).optional(),
});
export type VerifiedItem = z.infer<typeof VerifiedItemSchema>;

export const ChronologicalOverrideSchema = z.object({
  id: z.string().min(1),
  decisionKey: KeyDecisionIdSchema,
  previousItemId: z.string().min(1),
  replacementItemId: z.string().min(1),
  previousQuote: z.string().min(1),
  replacementQuote: z.string().min(1),
  previousSpeaker: z.string().min(1).optional(),
  replacementSpeaker: z.string().min(1).optional(),
  previousTimestamp: z.string().min(1).optional(),
  replacementTimestamp: z.string().min(1).optional(),
  reason: z.string().min(1),
});
export type ChronologicalOverride = z.infer<typeof ChronologicalOverrideSchema>;

export const FeasibilityWarningSchema = z.object({
  id: z.string().min(1),
  ruleId: z.string().min(1),
  severity: z.enum(['high', 'medium']),
  title: z.string().min(1),
  detail: z.string().min(1),
  involvedKeys: z.array(KeyDecisionIdSchema),
  quotes: z.array(z.string()),
  itemIds: z.array(z.string()).optional(),
});
export type FeasibilityWarning = z.infer<typeof FeasibilityWarningSchema>;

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

export const OptionPresetSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  hint: z.string().min(1),
  templateText: z.string().min(1),
});
export type OptionPreset = z.infer<typeof OptionPresetSchema>;

export const OptionChartSpecSchema = z.object({
  chartKey: z.string().min(1),
  title: z.string().min(1),
  helperTip: z.string().min(1),
  customTemplate: z.string().min(1),
  presets: z.array(OptionPresetSchema).min(1),
});
export type OptionChartSpec = z.infer<typeof OptionChartSpecSchema>;

export const ClientQuestionSchema = z.object({
  id: z.string().min(1),
  priority: QuestionPrioritySchema,
  question: z.string().min(1),
  riskIfUnanswered: z.string().min(1),
  sourceLabel: z.enum(['Unclear', 'Missing']),
  decisionKey: KeyDecisionIdSchema.optional(),
  quote: z.string().optional(),
  optionChart: OptionChartSpecSchema.optional(),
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

export const DecisionTransitionSchema = z.object({
  decisionKey: KeyDecisionIdSchema,
  label: z.string().min(1),
  fromStatus: z.enum(['confirmed', 'unclear', 'missing']),
  toStatus: z.enum(['confirmed', 'unclear', 'missing']),
  reason: z.string().min(1),
  evidenceQuote: z.string().optional(),
});
export type DecisionTransition = z.infer<typeof DecisionTransitionSchema>;

export const ScopeRevisionDiffSchema = z.object({
  fromVersion: z.number().int().positive(),
  toVersion: z.number().int().positive(),
  previousConfirmed: z.number().int().nonnegative(),
  nextConfirmed: z.number().int().nonnegative(),
  clarityDelta: z.number().int(),
  transitions: z.array(DecisionTransitionSchema),
  newFeasibilityFlags: z.number().int(),
  resolvedQuestions: z.number().int(),
  contradictionNotes: z.array(z.string()),
});
export type ScopeRevisionDiff = z.infer<typeof ScopeRevisionDiffSchema>;

export const PreviousAnalysisSnapshotSchema = z.object({
  version: z.number().int().positive(),
  clarity: ClaritySummarySchema,
  feasibilityCount: z.number().int().nonnegative().optional(),
  questionCount: z.number().int().nonnegative().optional(),
});
export type PreviousAnalysisSnapshot = z.infer<typeof PreviousAnalysisSnapshotSchema>;

export const AnalyzeRequestSchema = z.object({
  text: z.string(),
  rulesOnly: z.boolean().optional(),
  chunks: z.array(SourceChunkInputSchema).max(30).optional(),
  previousSnapshot: PreviousAnalysisSnapshotSchema.optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const DecoySpanSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  reason: z.string().min(1),
});
export type DecoySpan = z.infer<typeof DecoySpanSchema>;

export const DecoySummarySchema = z.object({
  maskedCount: z.number().int().nonnegative(),
  reasons: z.array(z.string()),
});
export type DecoySummary = z.infer<typeof DecoySummarySchema>;

export const ExtractionClassificationSummarySchema = z.object({
  complexityTier: z.enum(['trivial-vague', 'standard', 'complex-adversarial']),
  domainProfile: z.enum([
    'marketing-site',
    'saas-webapp',
    'ecommerce',
    'mobile-app',
    'booking-service',
    'general',
  ]),
  preferTier: z.enum(['fast', 'balanced', 'reasoning']),
});
export type ExtractionClassificationSummary = z.infer<typeof ExtractionClassificationSummarySchema>;

export const AnalyzeResponseSchema = z.object({
  items: z.array(VerifiedItemSchema),
  vagueTerms: z.array(VagueTermHitSchema),
  brief: BriefDocumentSchema,
  questions: z.array(ClientQuestionSchema),
  clarity: ClaritySummarySchema,
  mode: z.enum(['ai', 'rules-only']),
  warnings: z.array(z.string()),
  downgradeCount: z.number().int().nonnegative(),
  chunks: z.array(SourceChunkSchema),
  overrides: z.array(ChronologicalOverrideSchema),
  feasibilityWarnings: z.array(FeasibilityWarningSchema),
  outOfScope: z.array(z.string()).optional(),
  decoySummary: DecoySummarySchema.optional(),
  decoySpans: z.array(DecoySpanSchema).optional(),
  classification: ExtractionClassificationSummarySchema.optional(),
  revisionDiff: ScopeRevisionDiffSchema.optional(),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

export const ClarifyAnswerInputSchema = z.object({
  questionId: z.string().min(1),
  label: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().min(1),
});
export type ClarifyAnswerInput = z.infer<typeof ClarifyAnswerInputSchema>;

export const ClarifySubmissionRecordSchema = z.object({
  id: z.string().min(1),
  submittedAt: z.string().min(1),
  clientName: z.string().min(1).optional(),
  answers: z.array(ClarifyAnswerInputSchema),
  signedOff: z.boolean(),
  clarityConfirmed: z.number().int().nonnegative(),
});
export type ClarifySubmissionRecord = z.infer<typeof ClarifySubmissionRecordSchema>;

export const ClarifySignOffSchema = z.object({
  signedBy: z.string().min(1),
  signedAt: z.string().min(1),
  note: z.string().min(1).optional(),
});
export type ClarifySignOff = z.infer<typeof ClarifySignOffSchema>;

export const ClarifySessionPublicSchema = z.object({
  token: z.string().min(1),
  createdAt: z.string().min(1),
  expiresAt: z.string().min(1),
  ttlSeconds: z.number().int().positive(),
  revoked: z.boolean(),
  version: z.number().int().positive(),
  briefTitle: z.string().min(1),
  confirmedContext: z.array(BriefFieldSchema),
  outOfScope: z.array(z.string()).optional(),
  openQuestions: z.array(ClientQuestionSchema),
  clarity: ClaritySummarySchema,
  revisionDiff: ScopeRevisionDiffSchema.optional(),
  latestAnalysis: AnalyzeResponseSchema.optional(),
  analyzedText: z.string().optional(),
  submissions: z.array(ClarifySubmissionRecordSchema),
  signOff: ClarifySignOffSchema.optional(),
});
export type ClarifySessionPublic = z.infer<typeof ClarifySessionPublicSchema>;

export const CreateClarifyRequestSchema = z.object({
  originalText: z.string().min(1),
  chunks: z.array(SourceChunkInputSchema).max(30).optional(),
  briefTitle: z.string().min(1),
  confirmedContext: z.array(BriefFieldSchema),
  outOfScope: z.array(z.string()).optional(),
  openQuestions: z.array(ClientQuestionSchema),
  clarity: ClaritySummarySchema,
  latestAnalysis: AnalyzeResponseSchema.optional(),
  rulesOnly: z.boolean().optional(),
});
export type CreateClarifyRequest = z.infer<typeof CreateClarifyRequestSchema>;

export const SubmitClarifyRequestSchema = z.object({
  clientName: z.string().max(80).optional(),
  answers: z.array(ClarifyAnswerInputSchema),
  outOfScope: z.array(z.string()).optional(),
  signOff: z.boolean().optional(),
  signOffNote: z.string().max(300).optional(),
  rulesOnly: z.boolean().optional(),
});
export type SubmitClarifyRequest = z.infer<typeof SubmitClarifyRequestSchema>;

export const FeedbackCategorySchema = z.enum(['bug', 'ux', 'feature', 'other']);
export type FeedbackCategory = z.infer<typeof FeedbackCategorySchema>;

export const FeedbackRequestSchema = z.object({
  category: FeedbackCategorySchema,
  message: z.string().trim().min(10).max(1500),
  replyEmail: z.string().trim().email().max(120).optional(),
  pageContext: z.string().trim().max(120).optional(),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;

export const FeedbackResponseSchema = z.object({
  ok: z.literal(true),
  ticketId: z.string().min(1),
  mode: z.enum(['email', 'mailto-fallback']),
  recipient: z.string().email(),
  mailtoUrl: z.string().optional(),
});
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>;
