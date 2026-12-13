import { describe, expect, it } from 'vitest';
import { runDeterministicPipeline } from '@/backend/pipeline';
import { KEY_DECISION_LABELS, type ClientQuestion } from '@/frontend/lib/api/brief-contract';
import { buildEditedMarkdown, createEditableBriefState } from '@/frontend/lib/export/brief-export';
import { buildCombinedFollowUpRequest } from '@/frontend/lib/scoping/follow-up';
import {
  applyBlueprintToQuestions,
  EXCLUSIONS_DRAFT_KEY,
  evaluateChatbotConflicts,
  STARTER_BLUEPRINTS,
} from '@/frontend/lib/scoping/scoping-templates';

const SAMPLE_QUESTIONS: ClientQuestion[] = [
  {
    id: 'q-scope',
    priority: 'High',
    question: 'How many pages or screens are needed?',
    riskIfUnanswered: 'Scope changes late.',
    sourceLabel: 'Missing',
    decisionKey: 'scope_pages',
  },
  {
    id: 'q-features',
    priority: 'High',
    question: 'Which core actions are required?',
    riskIfUnanswered: 'Missing integrations.',
    sourceLabel: 'Missing',
    decisionKey: 'core_features',
  },
  {
    id: 'q-deadline',
    priority: 'High',
    question: 'What is the target deadline?',
    riskIfUnanswered: 'Missed launch.',
    sourceLabel: 'Missing',
    decisionKey: 'deadline',
  },
  {
    id: 'q-budget',
    priority: 'Medium',
    question: 'What budget is allocated?',
    riskIfUnanswered: 'Misaligned effort.',
    sourceLabel: 'Missing',
    decisionKey: 'budget',
  },
  {
    id: 'q-content',
    priority: 'Medium',
    question: 'Who provides text and photos?',
    riskIfUnanswered: 'Blocked launch.',
    sourceLabel: 'Missing',
    decisionKey: 'content_provider',
  },
  {
    id: 'q-revisions',
    priority: 'Low',
    question: 'How many revision rounds?',
    riskIfUnanswered: 'Scope creep.',
    sourceLabel: 'Missing',
    decisionKey: 'revision_rounds',
  },
];

describe('Starter Blueprints & Step-by-Step Chatbot Helpers', () => {
  it('provides 4 distinct starter blueprints with explicit v1 restrictions', () => {
    expect(STARTER_BLUEPRINTS).toHaveLength(4);
    for (const bp of STARTER_BLUEPRINTS) {
      expect(bp.restrictions.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(bp.draftAnswers).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('loads blueprint drafts onto open questions and verifies cleanly through quote-verifier pipeline', () => {
    const initial = runDeterministicPipeline('Build a modern website quickly.');
    expect(initial.ok).toBe(true);
    if (!initial.ok) {
      return;
    }

    const bp = STARTER_BLUEPRINTS[0]!;
    const drafts = applyBlueprintToQuestions(bp, initial.response.questions, {});
    expect(Object.keys(drafts).length).toBeGreaterThan(0);
    expect(drafts[EXCLUSIONS_DRAFT_KEY]).toContain(bp.restrictions[0]!);

    const followUps = initial.response.questions
      .filter((q) => (drafts[q.id] ?? '').trim().length > 0)
      .map((q) => ({
        id: q.id,
        label: q.decisionKey ? KEY_DECISION_LABELS[q.decisionKey] : 'Clarification',
        question: q.question,
        answer: drafts[q.id]!,
      }));

    followUps.push({
      id: 'custom-v1-exclusions',
      label: 'v1 Scope Exclusions',
      question: 'What is explicitly out of scope or restricted in v1?',
      answer: drafts[EXCLUSIONS_DRAFT_KEY]!,
    });

    const combined = buildCombinedFollowUpRequest('Build a modern website quickly.', followUps);
    const verified = runDeterministicPipeline(combined);
    expect(verified.ok).toBe(true);
    if (!verified.ok) {
      return;
    }

    expect(verified.response.clarity.confirmed).toBeGreaterThanOrEqual(5);
    expect(verified.response.downgradeCount).toBe(0);

    const editable = createEditableBriefState(verified.response);
    const constraintsSection = editable.sections.find((s) => s.key === 'constraints');
    expect(constraintsSection?.value).toContain(bp.restrictions[0]!);
    const md = buildEditedMarkdown(editable);
    expect(md).toContain(bp.restrictions[0]!);
  });

  it('detects live chatbot restriction & conflict tips across scope, timeline, budget, and revisions', () => {
    const conflicts = evaluateChatbotConflicts(SAMPLE_QUESTIONS, {
      'q-scope': '8 screens: SaaS dashboard with auth and Stripe checkout',
      'q-deadline': 'Target launch within 2 weeks',
      'q-budget': 'Budget is $1,500 fixed cap',
      'q-content': 'Builder will write all copy',
      'q-revisions': 'Unlimited revision rounds included',
    });

    const ids = conflicts.map((c) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'conflict-scope-timeline',
        'conflict-scope-budget',
        'conflict-content-handoff',
        'conflict-unlimited-revisions',
      ]),
    );
  });
});
