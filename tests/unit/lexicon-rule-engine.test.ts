import { describe, expect, it } from 'vitest';
import { getLexiconEntries, runRuleEngine } from '@/backend/pipeline/rule-engine';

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
});
