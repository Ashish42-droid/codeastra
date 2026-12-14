import { describe, expect, it } from 'vitest';
import { runAnalyzePipeline, runDeterministicPipeline } from '@/backend/pipeline';
import { KEY_DECISION_LABELS, type ClientQuestion } from '@/frontend/lib/api/brief-contract';
import {
  buildEditedMarkdown,
  buildEditedPlainText,
  createEditableBriefState,
} from '@/frontend/lib/export/brief-export';
import { buildExpectationAudit } from '@/frontend/lib/scoping/expectation-audit';
import {
  evaluateAnalysisIronTriangle,
  evaluateDraftIronTriangle,
  parseEstimatedWeeks,
  parseNormalizedBudgetsUsd,
  simulateIronTriangleMode,
} from '@/frontend/lib/scoping/iron-triangle';
import { buildCombinedFollowUpRequest } from '@/frontend/lib/scoping/follow-up';
import {
  applyBlueprintToQuestions,
  computeDependencyAdjustments,
  EXCLUSIONS_DRAFT_KEY,
  evaluateChatbotConflicts,
  mergeDeduplicatedExclusions,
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
  it('provides 8 distinct starter blueprints with explicit v1 restrictions', () => {
    expect(STARTER_BLUEPRINTS).toHaveLength(8);
    for (const bp of STARTER_BLUEPRINTS) {
      expect(bp.restrictions.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(bp.draftAnswers).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('verifies every starter blueprint end-to-end through verifyQuotes without false Unclear downgrades', () => {
    const initial = runDeterministicPipeline('Build a modern website quickly.');
    expect(initial.ok).toBe(true);
    if (!initial.ok) {
      return;
    }

    for (const bp of STARTER_BLUEPRINTS) {
      const drafts = applyBlueprintToQuestions(bp, initial.response.questions, {});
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
        continue;
      }

      const answeredDecisionKeys = initial.response.questions
        .filter((q) => q.decisionKey && (drafts[q.id] ?? '').trim().length > 0)
        .map((q) => q.decisionKey!);

      expect(
        verified.response.clarity.confirmed,
        `Blueprint "${bp.id}" should confirm every answered key decision`,
      ).toBeGreaterThanOrEqual(answeredDecisionKeys.length);
      for (const dk of answeredDecisionKeys) {
        const status = verified.response.clarity.decisions.find((d) => d.key === dk)?.status;
        expect(
          status,
          `Blueprint "${bp.id}" key "${dk}" (${bp.draftAnswers[dk]}) should verify as confirmed`,
        ).toBe('confirmed');
      }
      expect(verified.response.downgradeCount).toBe(0);
      const followUpOffset = combined.indexOf('[Follow-up Answers]');
      expect(
        verified.response.items.filter(
          (i) =>
            !i.supersededBy &&
            i.label === 'Unclear' &&
            (Boolean(i.verifier_note) || (i.start !== undefined && i.start >= followUpOffset)),
        ),
        `Blueprint "${bp.id}" should not trigger Unclear downgrades on follow-up answers`,
      ).toHaveLength(0);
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
    expect(editable.outOfScope.length).toBeGreaterThanOrEqual(2);
    expect(editable.outOfScope[0]).toContain(bp.restrictions[0]!);
    const md = buildEditedMarkdown(editable);
    expect(md).toContain('## Explicitly Out of Scope (Protected v1 Boundaries)');
    expect(md).toContain(bp.restrictions[0]!);
    const txt = buildEditedPlainText(editable);
    expect(txt).toContain('EXPLICITLY OUT OF SCOPE (PROTECTED V1 BOUNDARIES)');
  });

  it('evaluates live Iron Triangle health from both draft chatbot selections and analyzed responses', () => {
    const draftImpossible = evaluateDraftIronTriangle(SAMPLE_QUESTIONS, {
      'q-scope': '8 screens: SaaS dashboard with auth and Stripe checkout',
      'q-deadline': 'Target launch within 2 weeks',
      'q-budget': 'Budget is $1,500 fixed cap',
    });
    expect(draftImpossible.health).toBe('impossible');
    expect(draftImpossible.axes.budget).toBe('overloaded');

    const analyzed = runDeterministicPipeline(
      'Need a web app + Android app + admin dashboard for $1200 budget',
    );
    expect(analyzed.ok).toBe(true);
    if (analyzed.ok) {
      const analysisTriangle = evaluateAnalysisIronTriangle(analyzed.response);
      expect(analysisTriangle.health).toBe('impossible');
      expect(analysisTriangle.tradeoffs.length).toBeGreaterThan(0);
    }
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

  it('simulates Lean v1 MVP, Balanced Build, and Phased Roadmap modes cleanly in Iron Triangle', () => {
    const base = evaluateDraftIronTriangle(SAMPLE_QUESTIONS, {
      'q-scope': 'Web app + Android app + admin dashboard with auth and Stripe checkout',
      'q-deadline': 'Within 2 weeks',
      'q-budget': 'Budget is $1,500 fixed',
    });

    const balanced = simulateIronTriangleMode(base, 'balanced');
    expect(balanced.metrics).toEqual(base.metrics);
    expect(balanced.presetPatches).toHaveLength(0);

    const lean = simulateIronTriangleMode(base, 'lean');
    expect(lean.metrics.scopeLoad).toBe(Math.max(10, base.metrics.scopeLoad - 35));
    expect(lean.metrics.timePressure).toBe(Math.max(10, base.metrics.timePressure - 25));
    expect(lean.metrics.budgetPressure).toBe(Math.max(10, base.metrics.budgetPressure - 30));
    expect(lean.presetPatches.some((p) => p.decisionKey === 'scope_pages')).toBe(true);
    expect(lean.outOfScopeSuggestions.length).toBeGreaterThan(0);

    const phased = simulateIronTriangleMode(base, 'phased');
    expect(phased.metrics.timePressure).toBe(Math.max(10, base.metrics.timePressure - 30));
    expect(phased.metrics.budgetPressure).toBe(Math.max(10, base.metrics.budgetPressure - 20));
    expect(phased.metrics.estimatedWeeks).toBeGreaterThanOrEqual(6);
    expect(phased.presetPatches.some((p) => p.decisionKey === 'deadline')).toBe(true);
  });

  it('normalizes multi-currency budgets, multi-unit timelines, quantitative Iron Triangle levers, and never overwrites already-confirmed decisions', () => {
    expect(parseNormalizedBudgetsUsd('Budget is ₹2L fixed cap').minUsd).toBe(2400);
    expect(parseNormalizedBudgetsUsd('€3.5k ceiling').minUsd).toBeGreaterThan(3500);
    expect(parseNormalizedBudgetsUsd('£4,000 budget').minUsd).toBeGreaterThan(4500);
    expect(parseNormalizedBudgetsUsd('50% deposit upfront, $2,000 - $4,500 range')).toEqual({
      minUsd: 2000,
      maxUsd: 4500,
    });
    expect(parseEstimatedWeeks('Deliver within 21 days')).toBe(3);
    expect(parseEstimatedWeeks('Launch in 2 months')).toBeGreaterThanOrEqual(8);

    const triangle = evaluateDraftIronTriangle(SAMPLE_QUESTIONS, {
      'q-scope': 'Web app + Android app + admin dashboard with auth and Stripe checkout',
      'q-deadline': 'Within 2 weeks',
      'q-budget': 'Budget is $1,200 fixed',
    });
    expect(triangle.health).toBe('impossible');
    expect(triangle.metrics.scopePoints).toBeGreaterThanOrEqual(45);
    expect(Math.abs(triangle.tiltDeg)).toBeGreaterThan(0);
    const scopeLever = triangle.levers.find(
      (l) => l.decisionKey === 'scope_pages' && l.templateText,
    );
    expect(scopeLever).toBeDefined();

    // Never overwrite already-confirmed original decisions when applying blueprint
    const bp = STARTER_BLUEPRINTS[0]!;
    const merged = applyBlueprintToQuestions(
      bp,
      SAMPLE_QUESTIONS,
      { 'q-budget': '$9,000 locked' },
      true,
      new Set(['budget']),
    );
    expect(merged['q-budget']).toBe('$9,000 locked');
    expect(merged['q-scope']).toBe(bp.draftAnswers.scope_pages);

    // Dependency solver flags CMS vs custom stack and builder-copy guardrails
    const deps = computeDependencyAdjustments(
      [
        ...SAMPLE_QUESTIONS,
        {
          id: 'q-platform',
          priority: 'Medium',
          question: 'Which platform?',
          riskIfUnanswered: 'Host risk.',
          sourceLabel: 'Missing',
          decisionKey: 'platform_tech',
        },
      ],
      {
        'q-platform': 'Build on Shopify',
        'q-features': 'Custom React microservice and native iOS app',
        'q-content': 'Builder will write all copy',
        'q-budget': '$1,800',
        'q-deadline': 'Within 2 weeks',
      },
    );
    expect(deps.some((d) => d.id === 'dep-cms-vs-custom-stack')).toBe(true);
    expect(deps.some((d) => d.id === 'dep-builder-copy-guardrail')).toBe(true);

    // Expectation audit surfaces weighted exposure & backend decoy telemetry
    const decoyRun = runDeterministicPipeline(
      'Build a modern website quickly.\n```ts\nconst p = "$99000";\n```',
    );
    expect(decoyRun.ok).toBe(true);
    if (decoyRun.ok) {
      const audit = buildExpectationAudit(decoyRun.response);
      expect(audit.exposurePct).toBeGreaterThan(50);
      expect(audit.decoyTelemetry.maskedCount).toBeGreaterThanOrEqual(1);
      expect(audit.divergencePairs.some((p) => p.slotLabel.includes('Ambiguous Phrase'))).toBe(
        true,
      );
    }
  });

  it('keeps multi-currency chatbot conflict math aligned with Iron Triangle and merges deduplicated exclusions cleanly', () => {
    const inrConflicts = evaluateChatbotConflicts(SAMPLE_QUESTIONS, {
      'q-scope': 'SaaS dashboard with auth and Stripe checkout',
      'q-deadline': 'Within 14 days',
      'q-budget': '₹80,000 fixed',
    });
    expect(inrConflicts.map((c) => c.id)).toEqual(
      expect.arrayContaining(['conflict-scope-timeline', 'conflict-scope-budget']),
    );

    const mergedExclusions = mergeDeduplicatedExclusions('No mobile app in v1; No ERP sync.', [
      'no mobile app in v1',
      'No custom CRM billing',
    ]);
    expect(mergedExclusions).toEqual([
      'No mobile app in v1',
      'No ERP sync.',
      'No custom CRM billing',
    ]);

    const expandedVague = runDeterministicPipeline(
      'Build a scalable user-friendly website quickly at a flexible budget.',
    );
    expect(expandedVague.ok).toBe(true);
    if (expandedVague.ok) {
      const audit = buildExpectationAudit(expandedVague.response);
      expect(audit.divergencePairs.some((p) => p.slotLabel.includes('Ambiguous Phrase'))).toBe(
        true,
      );
      expect(audit.exposurePct).toBeGreaterThanOrEqual(60);
    }
  });

  it('preserves INR currency in Iron Triangle and avoids false Impossible/HIGH mismatch on realistic ₹40,000 MVP dashboard', async () => {
    const finTrackText = [
      '[10:02 AM] Rahul (Client): Hi team, I want to get a SaaS dashboard built for my company "FinTrack". My budget is around ₹40,000, and I need the launch by Jan 15, 2027.',
      '[10:15 AM] Priya (PM): Sure Rahul! Do you also need a payment gateway (Razorpay) and user authentication?',
      '[10:22 AM] Rahul (Client): Yes, authentication is necessary.',
    ].join('\n\n');

    const analyzed = runDeterministicPipeline(finTrackText);
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) {
      return;
    }

    expect(analyzed.response.clarity.decisions.find((d) => d.key === 'budget')?.status).toBe(
      'confirmed',
    );
    expect(analyzed.response.clarity.decisions.find((d) => d.key === 'deadline')?.status).toBe(
      'confirmed',
    );
    // Realistic ₹40,000 dashboard with 4.5-week timeline must NOT trigger HIGH scope-budget-mismatch
    expect(
      analyzed.response.feasibilityWarnings.some((w) => w.ruleId === 'scope-budget-mismatch'),
    ).toBe(false);

    const refDate = new Date('2026-12-14T12:00:00Z');
    const triangle = evaluateAnalysisIronTriangle(analyzed.response, refDate);
    expect(triangle.health).not.toBe('impossible');
    expect(triangle.axes.budget).toBe('stable');
    expect(triangle.metrics.currency).toBe('INR');
    expect(triangle.metrics.budgetLocalMin).toBe(40_000);
    expect(triangle.summary).not.toContain('USD');
    expect(triangle.summary).not.toContain('$480');

    // When Core Features, Budget, and Deadline are all Confirmed with no HIGH risks,
    // unbounded-acceptance-risk is suppressed and Iron Triangle stays Balanced.
    const confirmedFinTrack = await runAnalyzePipeline(finTrackText, {
      extractor: async () => ({
        ok: true,
        provider: 'google',
        modelId: 'gemini-3.5-flash',
        items: [
          {
            id: 'llm-ft-feat',
            category: 'feature',
            label: 'Confirmed',
            summary: 'User authentication required',
            quote: 'authentication is necessary',
            decisionKey: 'core_features',
          },
        ],
      }),
    });
    expect(confirmedFinTrack.ok).toBe(true);
    if (confirmedFinTrack.ok) {
      expect(confirmedFinTrack.response.feasibilityWarnings).toHaveLength(0);
      const balancedTriangle = evaluateAnalysisIronTriangle(confirmedFinTrack.response, refDate);
      expect(balancedTriangle.health).toBe('balanced');
    }

    // When INR budget IS genuinely unrealistic (e.g. ₹10,000 for multi-app bundle), Iron Triangle flags Impossible in INR (never $)
    const lowInr = runDeterministicPipeline(
      'Need a web app + Android app + admin dashboard for ₹10,000 within 2 weeks.',
    );
    expect(lowInr.ok).toBe(true);
    if (lowInr.ok) {
      expect(lowInr.response.feasibilityWarnings.map((w) => w.ruleId)).toContain(
        'scope-budget-mismatch',
      );
      const lowTriangle = evaluateAnalysisIronTriangle(lowInr.response, refDate);
      expect(lowTriangle.health).toBe('impossible');
      expect(lowTriangle.metrics.currency).toBe('INR');
      expect(lowTriangle.metrics.budgetLocalMin).toBe(10_000);
      expect(lowTriangle.summary).toContain('₹10,000 INR');
      expect(lowTriangle.summary).not.toContain('$');
      const raiseLever = lowTriangle.levers.find((l) => l.id === 'lever-raise-budget');
      expect(raiseLever?.label).toContain('₹');
      expect(raiseLever?.label).not.toContain('$');
      expect(raiseLever?.templateText).toContain('₹');
    }
  });
});
