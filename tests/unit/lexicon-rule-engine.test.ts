import { describe, expect, it } from 'vitest';
import { getLexiconEntries, runRuleEngine } from '@/backend/pipeline';

describe('lexicon & rule-engine', () => {
  it('loads at least 60 valid unique entries from lexicon.json', () => {
    const entries = getLexiconEntries();
    expect(entries.length).toBeGreaterThanOrEqual(60);

    const terms = new Set(entries.map((e) => e.term.toLowerCase()));
    expect(terms.size).toBe(entries.length);
  });

  it('flags exactly "modern" and "quickly" as vague on the sample input and confirms "website"', () => {
    const text = 'Build a modern website quickly';
    const result = runRuleEngine(text);

    expect(result.vagueTerms.map((v) => v.term)).toEqual(['modern', 'quickly']);
    expect(result.vagueTerms.map((v) => text.slice(v.start, v.end))).toEqual(['modern', 'quickly']);

    const confirmed = result.ruleItems.filter((item) => item.label === 'Confirmed');
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0]?.category).toBe('deliverable');
    expect(confirmed[0]?.quote).toBe('website');
    expect(text.slice(confirmed[0]!.start!, confirmed[0]!.end!)).toBe('website');
  });

  it('detects dates, budgets, scope counts, URLs, platforms, and responsibilities accurately', () => {
    const text =
      'Create a 5 pages Next.js landing page by 2026-06-15 with budget $1500, 2 revision rounds, client will provide copy and images, reference https://example.com';
    const result = runRuleEngine(text);
    const confirmed = result.ruleItems.filter((item) => item.label === 'Confirmed');

    const keys = new Set(confirmed.map((item) => item.decisionKey).filter(Boolean));
    expect(keys.has('scope_pages')).toBe(true);
    expect(keys.has('platform_tech')).toBe(true);
    expect(keys.has('deadline')).toBe(true);
    expect(keys.has('budget')).toBe(true);
    expect(keys.has('revision_rounds')).toBe(true);
    expect(keys.has('content_provider')).toBe(true);

    for (const item of confirmed) {
      expect(text.slice(item.start!, item.end!)).toBe(item.quote);
    }
  });

  it('avoids false substring matches inside unrelated English words', () => {
    const text = 'Breakfast menu updates for Venice bakery portal';
    const result = runRuleEngine(text);
    expect(result.vagueTerms).toEqual([]);
  });

  it('extracts shorthand/Indian budget formats in budget context while ignoring non-budget unit counts and negated amounts', () => {
    const text =
      'Website budget is 50k, phase 2 cap 2.5L, enterprise tier 1.5 Cr, expecting 100K users and 2 lakh visitors. Cannot afford ₹6,00,000.';
    const result = runRuleEngine(text);
    const budgetQuotes = result.ruleItems
      .filter((i) => i.decisionKey === 'budget' && i.label === 'Confirmed')
      .map((i) => i.quote);

    expect(budgetQuotes).toEqual(expect.arrayContaining(['50k', '2.5L', '1.5 Cr']));
    expect(budgetQuotes).not.toContain('100K');
    expect(budgetQuotes).not.toContain('2 lakh');
    expect(budgetQuotes).not.toContain('₹6,00,000');
  });
});
