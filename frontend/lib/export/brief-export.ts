import { BRIEF_EXPORT_FOOTER, KEY_DECISION_LABELS, TBC_TEXT } from '../api/brief-contract';
import type {
  AnalyzeResponse,
  ClaritySummary,
  ClientQuestion,
  KeyDecisionId,
  Label,
  VerifiedItem,
} from '../api/brief-contract';

export type BriefSectionKey =
  | 'overview'
  | 'deliverables'
  | 'features'
  | 'constraints'
  | 'timeline'
  | 'responsibilities'
  | 'technical'
  | 'audience'
  | 'acceptance';

export const DECISION_TO_BRIEF_SECTION: Record<KeyDecisionId, BriefSectionKey> = {
  scope_pages: 'deliverables',
  core_features: 'features',
  content_provider: 'responsibilities',
  deadline: 'timeline',
  definition_of_done: 'acceptance',
  budget: 'constraints',
  audience: 'audience',
  platform_tech: 'technical',
  revision_rounds: 'constraints',
  payment_ownership: 'constraints',
};

export const BRIEF_SECTION_TO_DECISION: Partial<Record<BriefSectionKey, KeyDecisionId>> = {
  deliverables: 'scope_pages',
  features: 'core_features',
  constraints: 'budget',
  timeline: 'deadline',
  responsibilities: 'content_provider',
  technical: 'platform_tech',
  audience: 'audience',
  acceptance: 'definition_of_done',
};

export interface EditableBriefSection {
  key: BriefSectionKey;
  label: string;
  value: string;
  status: 'confirmed' | 'to_be_confirmed';
  quotes: string[];
}

export interface EditableChecklistDecision {
  id: string;
  decisionKey?: KeyDecisionId;
  title: string;
  text: string;
  status: Label;
  checked: boolean;
  quote?: string;
}

export interface EditableBriefState {
  title: string;
  sections: EditableBriefSection[];
  outOfScope: string[];
  needsClarification: AnalyzeResponse['brief']['needsClarification'];
  checklist: EditableChecklistDecision[];
  questions: ClientQuestion[];
  clarity: ClaritySummary;
  footerNote: string;
}

function collectConfirmedSection(
  key: BriefSectionKey,
  label: string,
  items: readonly VerifiedItem[],
  predicate: (item: VerifiedItem) => boolean,
): EditableBriefSection {
  const matched = items.filter((item) => item.label === 'Confirmed' && predicate(item));
  if (matched.length === 0) {
    return {
      key,
      label,
      value: TBC_TEXT,
      status: 'to_be_confirmed',
      quotes: [],
    };
  }
  const uniqueSummaries = Array.from(new Set(matched.map((item) => item.summary))).join('; ');
  const uniqueQuotes = Array.from(
    new Set(
      matched
        .map((item) => item.quote)
        .filter((q): q is string => typeof q === 'string' && q.length > 0),
    ),
  );
  return {
    key,
    label,
    value: uniqueSummaries,
    status: 'confirmed',
    quotes: uniqueQuotes,
  };
}

/**
 * Builds editable 9-section Project Brief state strictly from verified Confirmed findings.
 * Never places Unclear or Missing claims as facts into any brief section.
 */
export function createEditableBriefState(
  response: Pick<AnalyzeResponse, 'brief' | 'items' | 'questions' | 'clarity' | 'outOfScope'>,
): EditableBriefState {
  const { brief, items, questions, clarity, outOfScope: responseOutOfScope } = response;

  const sections: EditableBriefSection[] = [
    collectConfirmedSection(
      'overview',
      'Project Overview',
      items,
      (item) => item.category === 'deliverable' && !item.decisionKey,
    ),
    collectConfirmedSection(
      'deliverables',
      'Deliverables',
      items,
      (item) =>
        (item.category === 'deliverable' && !item.decisionKey) ||
        item.decisionKey === 'scope_pages',
    ),
    collectConfirmedSection(
      'features',
      'Core Features',
      items,
      (item) => item.category === 'feature' || item.decisionKey === 'core_features',
    ),
    collectConfirmedSection(
      'constraints',
      'Constraints',
      items,
      (item) =>
        item.decisionKey === 'budget' ||
        item.decisionKey === 'revision_rounds' ||
        item.decisionKey === 'payment_ownership' ||
        (item.category === 'constraint' && item.decisionKey !== 'platform_tech'),
    ),
    collectConfirmedSection(
      'timeline',
      'Timeline',
      items,
      (item) => item.category === 'date' || item.decisionKey === 'deadline',
    ),
    collectConfirmedSection(
      'responsibilities',
      'Responsibilities',
      items,
      (item) => item.category === 'responsibility' || item.decisionKey === 'content_provider',
    ),
    collectConfirmedSection(
      'technical',
      'Technical Requirements',
      items,
      (item) => item.decisionKey === 'platform_tech',
    ),
    collectConfirmedSection(
      'audience',
      'Target Audience',
      items,
      (item) => item.decisionKey === 'audience',
    ),
    collectConfirmedSection(
      'acceptance',
      'Acceptance Criteria',
      items,
      (item) => item.decisionKey === 'definition_of_done',
    ),
  ];

  const checklist: EditableChecklistDecision[] = clarity.decisions.map((decision) => {
    const matchingItems = items.filter((item) => item.decisionKey === decision.key);
    const confirmedItem = matchingItems.find((i) => i.label === 'Confirmed');
    const unclearItem = matchingItems.find((i) => i.label === 'Unclear');

    const statusLabel: Label =
      decision.status === 'confirmed'
        ? 'Confirmed'
        : decision.status === 'unclear'
          ? 'Unclear'
          : 'Missing';

    const evidenceQuote = confirmedItem?.quote ?? unclearItem?.quote ?? undefined;

    return {
      id: `chk-decision-${decision.key}`,
      decisionKey: decision.key,
      title: KEY_DECISION_LABELS[decision.key],
      text: confirmedItem?.summary ?? unclearItem?.summary ?? decision.summary,
      status: statusLabel,
      checked: statusLabel === 'Confirmed',
      ...(evidenceQuote ? { quote: evidenceQuote } : {}),
    };
  });

  const outOfScope = Array.from(
    new Set([
      ...(responseOutOfScope ?? []),
      ...items
        .filter(
          (item) =>
            !item.supersededBy &&
            item.label === 'Confirmed' &&
            item.category === 'constraint' &&
            /^(?:(?:v1\s+)?scope\s+(?:exclusions|restrictions)|out\s+of\s+scope)\s+confirmed:/i.test(
              item.summary,
            ),
        )
        .flatMap((item) => (item.quote ?? '').split(/[;\n]+/))
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    ]),
  );

  return {
    title: brief.title,
    sections,
    outOfScope,
    needsClarification: brief.needsClarification.map((note) => ({ ...note })),
    checklist,
    questions: questions.map((q) => ({ ...q })),
    clarity,
    footerNote: brief.footerNote || BRIEF_EXPORT_FOOTER,
  };
}

export function buildEditedMarkdown(state: EditableBriefState): string {
  const lines: string[] = [
    `# ${state.title.trim() || 'Draft Project Brief'}`,
    '',
    `**Clarity:** ${state.clarity.label}`,
    '',
    '## Project Brief (Confirmed Facts Only)',
    ...state.sections.map((section) => {
      const citations =
        section.quotes.length > 0
          ? ` *(cites: ${section.quotes.map((q) => `"${q}"`).join(', ')})*`
          : '';
      return `- **${section.label}:** ${section.value}${citations}`;
    }),
  ];

  const outOfScopeList = state.outOfScope ?? [];
  if (outOfScopeList.length > 0) {
    lines.push('', '## Explicitly Out of Scope (Protected v1 Boundaries)');
    for (const boundary of outOfScopeList) {
      lines.push(`- ${boundary}`);
    }
  }

  if (state.needsClarification.length > 0) {
    lines.push('', '## Needs Clarification (Not Confirmed)');
    for (const note of state.needsClarification) {
      lines.push(`- "${note.quote}" - ${note.summary} (${note.why_vague})`);
    }
  }

  lines.push('', '## 10-Decision Readiness Checklist');
  for (const item of state.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`- ${box} **${item.title} [${item.status}]:** ${item.text}`);
  }

  if (state.questions.length > 0) {
    lines.push('', '## Prioritised Client Questions');
    state.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority}]** ${q.question} *(Risk: ${q.riskIfUnanswered})*`);
    });
  }

  lines.push('', '---', state.footerNote);
  return lines.join('\n');
}

export function buildEditedPlainText(state: EditableBriefState): string {
  const title = state.title.trim() || 'Draft Project Brief';
  const lines: string[] = [
    title.toUpperCase(),
    `Clarity: ${state.clarity.label}`,
    '',
    'PROJECT BRIEF (CONFIRMED FACTS ONLY)',
    ...state.sections.map((section) => `- ${section.label}: ${section.value}`),
  ];

  const outOfScopeList = state.outOfScope ?? [];
  if (outOfScopeList.length > 0) {
    lines.push('', 'EXPLICITLY OUT OF SCOPE (PROTECTED V1 BOUNDARIES)');
    for (const boundary of outOfScopeList) {
      lines.push(`- ${boundary}`);
    }
  }

  if (state.needsClarification.length > 0) {
    lines.push('', 'NEEDS CLARIFICATION');
    for (const note of state.needsClarification) {
      lines.push(`- "${note.quote}": ${note.why_vague}`);
    }
  }

  lines.push('', 'CHECKLIST');
  for (const item of state.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`${box} ${item.title} (${item.status}): ${item.text}`);
  }

  if (state.questions.length > 0) {
    lines.push('', 'CLIENT QUESTIONS');
    state.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${q.priority}] ${q.question} (Risk: ${q.riskIfUnanswered})`);
    });
  }

  lines.push('', state.footerNote);
  return lines.join('\n');
}

export function formatSingleQuestionMessage(q: ClientQuestion): string {
  return `${q.question} (${q.riskIfUnanswered})`;
}

export function formatAllQuestionsMessage(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return 'No open clarification questions remain.';
  }
  const lines: string[] = [
    'Before we lock scope and timeline, could you please confirm the following details?',
    '',
  ];
  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.priority}] ${q.question}`);
    lines.push(`   Why this matters: ${q.riskIfUnanswered}`);
  });
  return lines.join('\n');
}

export function buildDownloadFilename(title: string, ext: 'md' | 'txt'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'briefready-brief'}.${ext}`;
}
