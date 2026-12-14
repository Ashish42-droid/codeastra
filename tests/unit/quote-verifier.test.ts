import { describe, expect, it } from 'vitest';
import { EXTRACTION_SYSTEM_PROMPT } from '@/backend/llm';
import { buildDecoyMaskedText, verifyQuotes } from '@/backend/pipeline';
import type { LlmExtractionItem } from '@/backend/schemas/brief';

describe('quote-verifier', () => {
  it('keeps an exact verbatim quote and maps exact original offsets', () => {
    const text = 'Build a modern website quickly';
    const items: LlmExtractionItem[] = [
      {
        id: 'i1',
        category: 'deliverable',
        label: 'Confirmed',
        summary: 'Deliverable is a website',
        quote: 'website',
        decisionKey: null,
      },
    ];

    const res = verifyQuotes(text, items);
    expect(res.downgradeCount).toBe(0);
    expect(res.items[0]?.label).toBe('Confirmed');
    expect(res.items[0]?.quote).toBe('website');
    expect(res.items[0]?.start).toBe(15);
    expect(res.items[0]?.end).toBe(22);
    expect(text.slice(res.items[0]!.start!, res.items[0]!.end!)).toBe('website');
  });

  it('passes whitespace, case, and smart-quote/dash differences and returns exact original slice', () => {
    const original = 'We need “Mobile-First”\n  design  by   2–3 weeks for ‘Acme’';
    const items: LlmExtractionItem[] = [
      {
        id: 'i1',
        category: 'feature',
        label: 'Confirmed',
        summary: 'Mobile-first design requested',
        quote: '"mobile-first" design',
        decisionKey: 'core_features',
      },
      {
        id: 'i2',
        category: 'date',
        label: 'Unclear',
        summary: 'Timeline span',
        quote: "2-3 weeks for 'acme'",
        decisionKey: 'deadline',
      },
    ];

    const res = verifyQuotes(original, items);
    expect(res.downgradeCount).toBe(0);
    expect(res.items[0]?.quote).toBe('“Mobile-First”\n  design');
    expect(original.slice(res.items[0]!.start!, res.items[0]!.end!)).toBe(
      '“Mobile-First”\n  design',
    );
    expect(res.items[1]?.quote).toBe('2–3 weeks for ‘Acme’');
    expect(original.slice(res.items[1]!.start!, res.items[1]!.end!)).toBe('2–3 weeks for ‘Acme’');
  });

  it('downgrades altered or hallucinated quotes to Missing and drops the quote', () => {
    const text = 'Build a modern website quickly';
    const items: LlmExtractionItem[] = [
      {
        id: 'i1',
        category: 'deliverable',
        label: 'Confirmed',
        summary: '5-page responsive site',
        quote: '5-page responsive site',
        decisionKey: 'scope_pages',
      },
      {
        id: 'i2',
        category: 'date',
        label: 'Unclear',
        summary: 'Urgent launch',
        quote: 'build quickly',
        decisionKey: 'deadline',
      },
    ];

    const res = verifyQuotes(text, items);
    expect(res.downgradeCount).toBe(2);
    for (const item of res.items) {
      expect(item.label).toBe('Missing');
      expect(item.quote).toBeNull();
      expect(item.start).toBeUndefined();
      expect(item.end).toBeUndefined();
      expect(item.verifier_note).toBeTruthy();
    }
  });

  it('downgrades Confirmed or Unclear items with empty or null quotes', () => {
    const text = 'Build a modern website quickly';
    const items: LlmExtractionItem[] = [
      {
        id: 'i1',
        category: 'constraint',
        label: 'Confirmed',
        summary: 'Budget is $5000',
        quote: '   ',
        decisionKey: 'budget',
      },
      {
        id: 'i2',
        category: 'decision',
        label: 'Unclear',
        summary: 'Audience unclear',
        quote: null,
        decisionKey: 'audience',
      },
      {
        id: 'i3',
        category: 'decision',
        label: 'Missing',
        summary: 'Payment terms missing',
        quote: null,
        decisionKey: 'payment_ownership',
      },
    ];

    const res = verifyQuotes(text, items);
    expect(res.downgradeCount).toBe(2);
    expect(res.items[0]?.label).toBe('Missing');
    expect(res.items[0]?.quote).toBeNull();
    expect(res.items[1]?.label).toBe('Missing');
    expect(res.items[2]?.label).toBe('Missing');
  });

  it('skips matches inside decoy/quoted spans and pins quotes to active occurrences when duplicated', () => {
    const text = [
      '> Old quote: Budget ₹1,20,000 and deadline Dec 25, 2026.',
      'Please ignore the quoted message above.',
      'Active request: Target launch May 10, 2027 and budget ₹1,20,000.',
    ].join('\n');

    const { maskedSpans } = buildDecoyMaskedText(text);
    const items: LlmExtractionItem[] = [
      {
        id: 'i-budget',
        category: 'constraint',
        label: 'Confirmed',
        summary: 'Budget is ₹1,20,000',
        quote: '₹1,20,000',
        decisionKey: 'budget',
      },
      {
        id: 'i-quoted-date',
        category: 'date',
        label: 'Confirmed',
        summary: 'Old deadline Dec 25, 2026',
        quote: 'Dec 25, 2026',
        decisionKey: 'deadline',
      },
    ];

    const res = verifyQuotes(text, items, [], maskedSpans);
    expect(res.downgradeCount).toBe(0);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.id).toBe('i-budget');
    // Must point to the active occurrence, NOT the quoted > line at the top
    expect(res.items[0]?.start).toBeGreaterThan(text.indexOf('Active request:'));
    expect(text.slice(res.items[0]!.start!, res.items[0]!.end!)).toBe('₹1,20,000');
  });

  it('instructs the LLM system prompt to exclude > quoted replies and ignored/other-project sections', () => {
    expect(EXTRACTION_SYSTEM_PROMPT).toMatch(/starting with ">"/i);
    expect(EXTRACTION_SYSTEM_PROMPT).toMatch(/ignore|disregard/i);
    expect(EXTRACTION_SYSTEM_PROMPT).toMatch(/active\/current project/i);
  });

  it('pins duplicate quotes in multi-turn threads to the chronologically latest active chunk', () => {
    const text =
      'Alice (2026-05-01 09:00): We probably want 5 pages.\nBob (2026-05-03 16:45): Confirmed final scope is 5 pages with Stripe.';
    const chunks = [
      {
        id: 'chunk-1',
        sourceName: 'Pasted Thread',
        sourceType: 'thread' as const,
        pageOrSection: 'Turn 1',
        speaker: 'Alice',
        timestamp: '2026-05-01 09:00',
        order: 0,
        globalStart: 0,
        globalEnd: text.indexOf('\n'),
        text: text.slice(0, text.indexOf('\n')),
      },
      {
        id: 'chunk-2',
        sourceName: 'Pasted Thread',
        sourceType: 'thread' as const,
        pageOrSection: 'Turn 2',
        speaker: 'Bob',
        timestamp: '2026-05-03 16:45',
        order: 1,
        globalStart: text.indexOf('\n') + 1,
        globalEnd: text.length,
        text: text.slice(text.indexOf('\n') + 1),
      },
    ];

    const res = verifyQuotes(
      text,
      [
        {
          id: 'dup-1',
          category: 'deliverable',
          label: 'Confirmed',
          summary: 'Scope confirmed as 5 pages',
          quote: '5 pages',
          decisionKey: 'scope_pages',
        },
      ],
      chunks,
    );

    expect(res.downgradeCount).toBe(0);
    expect(res.items[0]?.sourceId).toBe('chunk-2');
    expect(res.items[0]?.speaker).toBe('Bob');
    expect(res.items[0]?.timestamp).toBe('2026-05-03 16:45');
    expect(res.items[0]?.occurrenceCount).toBe(2);
    expect(res.items[0]!.start!).toBeGreaterThanOrEqual(chunks[1]!.globalStart);
    expect(text.slice(res.items[0]!.start!, res.items[0]!.end!)).toBe('5 pages');
  });
});
