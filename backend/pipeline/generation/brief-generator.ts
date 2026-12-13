import {
  type BriefDocument,
  type BriefField,
  type ChecklistItem,
  type ClarificationNote,
  type ClientQuestion,
  type ClaritySummary,
  type VerifiedItem,
} from '../../schemas/brief';
import { BRIEF_EXPORT_FOOTER, TBC_TEXT } from '../constants';
import { KEY_DECISIONS } from '../verification/gap-checker';

export { BRIEF_EXPORT_FOOTER, TBC_TEXT };

/**
 * Extracts deduplicated verified out-of-scope boundaries from confirmed exclusion findings.
 */
export function collectVerifiedOutOfScope(items: readonly VerifiedItem[]): string[] {
  return Array.from(
    new Set(
      items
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
        .map((segment) => segment.trim())
        .filter((segment) => segment.length > 0),
    ),
  );
}

/**
 * Generates the editable brief, separate clarification block, and checklist
 * strictly from verified Confirmed items. Never inserts Unclear or Missing claims as facts.
 */
export function generateBrief(items: readonly VerifiedItem[]): BriefDocument {
  const confirmedItems = items.filter((item) => item.label === 'Confirmed' && !item.supersededBy);
  const unclearItems = items.filter((item) => item.label === 'Unclear' && !item.supersededBy);

  const deliverableItems = confirmedItems.filter(
    (item) => item.category === 'deliverable' && !item.decisionKey,
  );
  const allDeliverables =
    deliverableItems.length > 0
      ? deliverableItems
      : confirmedItems.filter((item) => item.category === 'deliverable');

  const uniqueSummaries = (list: readonly VerifiedItem[]): string =>
    Array.from(new Set(list.map((item) => item.summary))).join('; ');

  const uniqueQuotes = (list: readonly VerifiedItem[]): string[] =>
    Array.from(
      new Set(
        list
          .map((item) => item.quote)
          .filter((q): q is string => typeof q === 'string' && q.length > 0),
      ),
    );

  const fields: BriefField[] = [
    allDeliverables.length > 0
      ? {
          key: 'deliverable',
          label: 'Project Deliverable',
          value: uniqueSummaries(allDeliverables),
          status: 'confirmed',
          quotes: uniqueQuotes(allDeliverables),
        }
      : {
          key: 'deliverable',
          label: 'Project Deliverable',
          value: TBC_TEXT,
          status: 'to_be_confirmed',
          quotes: [],
        },
  ];

  for (const spec of KEY_DECISIONS) {
    const slotConfirmed = confirmedItems.filter((item) => item.decisionKey === spec.key);
    if (slotConfirmed.length > 0) {
      fields.push({
        key: spec.key,
        label: spec.label,
        value: uniqueSummaries(slotConfirmed),
        status: 'confirmed',
        quotes: uniqueQuotes(slotConfirmed),
      });
    } else {
      fields.push({
        key: spec.key,
        label: spec.label,
        value: TBC_TEXT,
        status: 'to_be_confirmed',
        quotes: [],
      });
    }
  }

  const needsClarification: ClarificationNote[] = unclearItems
    .filter((item): item is VerifiedItem & { quote: string } => typeof item.quote === 'string')
    .map((item) => ({
      id: item.id,
      summary: item.summary,
      quote: item.quote,
      why_vague:
        item.why_vague ??
        'Wording is subjective or underspecified and needs client confirmation before scoping.',
    }));

  const checklist: ChecklistItem[] = [];
  for (const item of confirmedItems) {
    checklist.push({
      id: `chk-${item.id}`,
      text: item.summary,
      status: 'confirmed',
      checked: true,
      ...(item.quote ? { quote: item.quote } : {}),
    });
  }

  for (const field of fields) {
    if (field.status === 'to_be_confirmed') {
      checklist.push({
        id: `chk-tbc-${field.key}`,
        text: `Confirm ${field.label.toLowerCase()} (${TBC_TEXT})`,
        status: 'to_be_confirmed',
        checked: false,
      });
    }
  }

  const primaryDeliverable = allDeliverables[0]?.quote;
  const title = primaryDeliverable ? `Project Brief: ${primaryDeliverable}` : 'Draft Project Brief';

  return {
    title,
    fields,
    needsClarification,
    checklist,
    footerNote: BRIEF_EXPORT_FOOTER,
  };
}

export function formatBriefAsMarkdown(
  brief: BriefDocument,
  questions: readonly ClientQuestion[],
  clarity: ClaritySummary,
): string {
  const lines: string[] = [
    `# ${brief.title}`,
    '',
    `**Clarity:** ${clarity.label}`,
    '',
    '## Project Brief (Confirmed Facts Only)',
    ...brief.fields.map((field) => {
      const citations =
        field.quotes.length > 0
          ? ` *(cites: ${field.quotes.map((q) => `"${q}"`).join(', ')})*`
          : '';
      return `- **${field.label}:** ${field.value}${citations}`;
    }),
  ];

  if (brief.needsClarification.length > 0) {
    lines.push('', '## Needs Clarification (Not Confirmed)');
    for (const note of brief.needsClarification) {
      lines.push(`- "${note.quote}" — ${note.summary} (${note.why_vague})`);
    }
  }

  lines.push('', '## Deliverables & Readiness Checklist');
  for (const item of brief.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`- ${box} ${item.text}`);
  }

  if (questions.length > 0) {
    lines.push('', '## Prioritised Client Questions');
    questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority}]** ${q.question} *(Risk: ${q.riskIfUnanswered})*`);
    });
  }

  lines.push('', '---', brief.footerNote);
  return lines.join('\n');
}

export function formatBriefAsText(
  brief: BriefDocument,
  questions: readonly ClientQuestion[],
  clarity: ClaritySummary,
): string {
  const lines: string[] = [
    brief.title.toUpperCase(),
    `Clarity: ${clarity.label}`,
    '',
    'PROJECT BRIEF (CONFIRMED FACTS ONLY)',
    ...brief.fields.map((field) => `- ${field.label}: ${field.value}`),
  ];

  if (brief.needsClarification.length > 0) {
    lines.push('', 'NEEDS CLARIFICATION');
    for (const note of brief.needsClarification) {
      lines.push(`- "${note.quote}": ${note.why_vague}`);
    }
  }

  lines.push('', 'CHECKLIST');
  for (const item of brief.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`${box} ${item.text}`);
  }

  if (questions.length > 0) {
    lines.push('', 'CLIENT QUESTIONS');
    questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${q.priority}] ${q.question} (Risk: ${q.riskIfUnanswered})`);
    });
  }

  lines.push('', brief.footerNote);
  return lines.join('\n');
}
