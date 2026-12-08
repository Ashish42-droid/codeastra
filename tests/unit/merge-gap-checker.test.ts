import { describe, expect, it } from 'vitest';
import {
  checkGaps,
  KEY_DECISIONS,
  mergeFindings,
  runDeterministicPipeline,
  runRuleEngine,
} from '@/backend/pipeline';
import type { VerifiedItem } from '@/backend/schemas/brief';

describe('merge & gap-checker', () => {
  it('produces all expected Missing key decisions for "Build a modern website quickly"', () => {
    const res = runDeterministicPipeline('Build a modern website quickly');
    expect(res.ok).toBe(true);
    if (!res.ok) {
      return;
    }

    const { items, clarity } = res.response;
    const confirmed = items.filter((i) => i.label === 'Confirmed');
    const unclear = items.filter((i) => i.label === 'Unclear');
    const missing = items.filter((i) => i.label === 'Missing');

    expect(confirmed).toHaveLength(1);
    expect(confirmed[0]?.quote).toBe('website');
    expect(unclear.map((u) => u.quote)).toEqual(['modern', 'quickly']);

    const missingKeys = new Set(missing.map((m) => m.decisionKey));
    for (const decision of KEY_DECISIONS) {
      expect(missingKeys.has(decision.key)).toBe(true);
    }

    expect(clarity.confirmed).toBe(0);
    expect(clarity.total).toBe(10);
    expect(clarity.label).toBe('0 of 10 key decisions confirmed');
  });

  it('prevents an overlapping LLM Confirmed claim from overriding a vague lexicon term', () => {
    const text = 'Build a modern design quickly';
    const { vagueTerms, ruleItems } = runRuleEngine(text);
    const llmItems: VerifiedItem[] = [
      {
        id: 'llm-1',
        category: 'decision',
        label: 'Confirmed',
        summary: 'Design style is modern design',
        quote: 'modern design',
        start: 8,
        end: 21,
        source: 'llm',
      },
    ];

    const merged = mergeFindings(ruleItems, llmItems, vagueTerms);
    const confirmed = merged.filter((i) => i.label === 'Confirmed');
    expect(confirmed).toHaveLength(0);
    expect(merged.some((i) => i.label === 'Unclear' && i.quote === 'modern')).toBe(true);
  });

  it('marks explicitly stated key decisions as confirmed in gap-checker', () => {
    const text =
      'Build a 6 pages Next.js website for small bakeries with contact form and menu filter by 2026-07-01, budget $3000, 2 revision rounds, client will provide copy and photos, 50% deposit upfront, done when Lighthouse mobile score passes 90.';
    const { vagueTerms, ruleItems } = runRuleEngine(text);
    const llmItems: VerifiedItem[] = [
      {
        id: 'llm-feat',
        category: 'feature',
        label: 'Confirmed',
        summary: 'Contact form and menu filter required',
        quote: 'contact form and menu filter',
        start: text.indexOf('contact form and menu filter'),
        end: text.indexOf('contact form and menu filter') + 'contact form and menu filter'.length,
        source: 'llm',
        decisionKey: 'core_features',
      },
      {
        id: 'llm-aud',
        category: 'decision',
        label: 'Confirmed',
        summary: 'Audience is small bakeries',
        quote: 'small bakeries',
        start: text.indexOf('small bakeries'),
        end: text.indexOf('small bakeries') + 'small bakeries'.length,
        source: 'llm',
        decisionKey: 'audience',
      },
      {
        id: 'llm-pay',
        category: 'constraint',
        label: 'Confirmed',
        summary: '50% deposit upfront',
        quote: '50% deposit upfront',
        start: text.indexOf('50% deposit upfront'),
        end: text.indexOf('50% deposit upfront') + '50% deposit upfront'.length,
        source: 'llm',
        decisionKey: 'payment_ownership',
      },
      {
        id: 'llm-done',
        category: 'decision',
        label: 'Confirmed',
        summary: 'Lighthouse mobile score passes 90',
        quote: 'done when Lighthouse mobile score passes 90',
        start: text.indexOf('done when Lighthouse mobile score passes 90'),
        end:
          text.indexOf('done when Lighthouse mobile score passes 90') +
          'done when Lighthouse mobile score passes 90'.length,
        source: 'llm',
        decisionKey: 'definition_of_done',
      },
    ];

    const merged = mergeFindings(ruleItems, llmItems, vagueTerms);
    const { decisions } = checkGaps(merged);
    const confirmedCount = decisions.filter((d) => d.status === 'confirmed').length;
    expect(confirmedCount).toBe(10);
  });

  it('downgrades contradictory deadlines to Unclear, consolidates repeated phrases, and warns on multi-deliverable bundles', () => {
    const contradictory = runDeterministicPipeline(
      'Launch the store by 2026-05-01, actually June 20 or July 15 ASAP.',
    );
    expect(contradictory.ok).toBe(true);
    if (contradictory.ok) {
      const deadlineStatus = contradictory.response.clarity.decisions.find(
        (d) => d.key === 'deadline',
      );
      expect(deadlineStatus?.status).toBe('unclear');
      expect(contradictory.response.clarity.confirmed).toBe(0);
      const deadlineField = contradictory.response.brief.fields.find((f) => f.key === 'deadline');
      expect(deadlineField?.value).toBe('To be confirmed');
    }

    const repeated = runDeterministicPipeline(
      'We need a web portal. '.repeat(25) + 'Budget is $5000.',
    );
    expect(repeated.ok).toBe(true);
    if (repeated.ok) {
      const portalCards = repeated.response.items.filter(
        (i) => i.quote?.toLowerCase() === 'web portal',
      );
      expect(portalCards).toHaveLength(1);
      expect(portalCards[0]?.occurrenceCount).toBe(25);
    }

    const bundled = runDeterministicPipeline(
      'Build a website, an Android app, and a dashboard for $4000.',
    );
    expect(bundled.ok).toBe(true);
    if (bundled.ok) {
      expect(bundled.response.warnings.some((w) => /Multiple distinct deliverables/i.test(w))).toBe(
        true,
      );
    }

    const followUpScope = runDeterministicPipeline(
      '[Original Request]\nBuild a dashboard\n\n[Follow-up Answers]\n- Scope & Page Count: workflow 1: patient registration 1. receptionist logs in. 2. registers a new patient. workflow 2: appointment booking.',
    );
    expect(followUpScope.ok).toBe(true);
    if (followUpScope.ok) {
      expect(
        followUpScope.response.warnings.some((w) => /Multiple distinct deliverables/i.test(w)),
      ).toBe(false);
    }
  });
});
