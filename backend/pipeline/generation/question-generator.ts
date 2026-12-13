import type {
  ClientQuestion,
  KeyDecisionId,
  QuestionPriority,
  VerifiedItem,
} from '../../schemas/brief';
import { KEY_DECISIONS } from '../verification/gap-checker';
import { resolveOptionChartForQuestion } from './option-charts';

export const MAX_CLIENT_QUESTIONS = 8;

const PRIORITY_RANK: Record<QuestionPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

const HIGH_PRIORITY_KEYS = new Set<KeyDecisionId>([
  'scope_pages',
  'core_features',
  'deadline',
  'definition_of_done',
]);

const MEDIUM_PRIORITY_KEYS = new Set<KeyDecisionId>([
  'content_provider',
  'budget',
  'audience',
  'platform_tech',
]);

function resolvePriority(item: VerifiedItem): QuestionPriority {
  if (item.decisionKey) {
    if (HIGH_PRIORITY_KEYS.has(item.decisionKey)) {
      return 'High';
    }
    if (MEDIUM_PRIORITY_KEYS.has(item.decisionKey)) {
      return 'Medium';
    }
    return 'Low';
  }
  if (item.category === 'date' || item.category === 'deliverable' || item.category === 'feature') {
    return 'High';
  }
  if (item.category === 'responsibility' || item.category === 'constraint') {
    return 'Medium';
  }
  return 'Medium';
}

function buildQuestionText(item: VerifiedItem): { question: string; riskIfUnanswered: string } {
  const decisionSpec = item.decisionKey
    ? KEY_DECISIONS.find((spec) => spec.key === item.decisionKey)
    : undefined;

  if (item.what_to_ask) {
    return {
      question: item.what_to_ask,
      riskIfUnanswered:
        decisionSpec?.riskIfUnanswered ??
        (item.why_vague ||
          'Unsettled wording often causes rework when client and builder assume different outcomes.'),
    };
  }

  if (decisionSpec && item.label === 'Missing') {
    return {
      question: decisionSpec.defaultQuestion,
      riskIfUnanswered: decisionSpec.riskIfUnanswered,
    };
  }

  const target = item.quote ? `"${item.quote}"` : item.summary;
  return {
    question: `Could you clarify what you specifically expect regarding ${target}?`,
    riskIfUnanswered:
      decisionSpec?.riskIfUnanswered ??
      'Proceeding on an assumption here risks mismatched expectations at review.',
  };
}

/**
 * Generates up to 8 prioritised client questions across Unclear and Missing findings.
 * High priority is assigned to scope, features, deadline, and definition of done.
 */
export function generateQuestions(items: readonly VerifiedItem[]): ClientQuestion[] {
  const candidates: ClientQuestion[] = [];
  const seenKeys = new Set<string>();
  const seenQuestions = new Set<string>();

  // Process Unclear items first so quote-specific questions take priority over generic missing prompts
  const orderedSource = [
    ...items.filter((item) => item.label === 'Unclear' && !item.supersededBy),
    ...items.filter((item) => item.label === 'Missing' && !item.supersededBy),
  ];

  let qIdx = 1;
  for (const item of orderedSource) {
    if (item.decisionKey && seenKeys.has(item.decisionKey)) {
      continue;
    }

    const { question, riskIfUnanswered } = buildQuestionText(item);
    const normalizedQuestion = question.trim().toLowerCase();
    if (seenQuestions.has(normalizedQuestion)) {
      continue;
    }

    if (item.decisionKey) {
      seenKeys.add(item.decisionKey);
    }
    seenQuestions.add(normalizedQuestion);

    const optionChart = resolveOptionChartForQuestion({
      ...(item.decisionKey ? { decisionKey: item.decisionKey } : {}),
      ...(item.quote ? { quote: item.quote } : {}),
      question,
    });

    candidates.push({
      id: `q-${qIdx++}`,
      priority: resolvePriority(item),
      question,
      riskIfUnanswered,
      sourceLabel: item.label === 'Unclear' ? 'Unclear' : 'Missing',
      ...(item.decisionKey ? { decisionKey: item.decisionKey } : {}),
      ...(item.quote ? { quote: item.quote } : {}),
      optionChart,
    });
  }

  candidates.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  return candidates.slice(0, MAX_CLIENT_QUESTIONS);
}
