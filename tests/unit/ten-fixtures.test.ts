import { describe, expect, it } from 'vitest';
import { runAnalyzePipeline } from '@/backend/pipeline';
import { TEN_VARIED_REQUESTS } from '@/tests/fixtures/requests';

describe('10 varied request fixtures (Phase 5 hardened rules-only benchmark)', () => {
  it('processes all 10 edge-case fixtures accurately with verbatim offsets and Phase 5 guards', async () => {
    const byId = new Map<
      string,
      {
        clarity: number;
        items: number;
        warnings: string[];
        confirmedQuotes: string[];
        unclearQuotes: string[];
      }
    >();

    for (const fixture of TEN_VARIED_REQUESTS) {
      const res = await runAnalyzePipeline(fixture.text, {
        extractor: async () => ({
          ok: false,
          reason: 'not-configured',
          message: 'No API key configured.',
        }),
      });
      expect(res.ok).toBe(true);
      if (!res.ok) {
        continue;
      }

      const { response } = res;
      expect(response.mode).toBe('rules-only');

      const cited = response.items.filter((i) => i.label === 'Confirmed' || i.label === 'Unclear');
      for (const item of cited) {
        expect(item.quote).toBeTruthy();
        expect(item.start).toBeTypeOf('number');
        expect(item.end).toBeTypeOf('number');
        expect(res.cleanedText.slice(item.start!, item.end!)).toBe(item.quote);
      }

      byId.set(fixture.id, {
        clarity: response.clarity.confirmed,
        items: response.items.length,
        warnings: response.warnings,
        confirmedQuotes: response.items
          .filter((i) => i.label === 'Confirmed' && i.quote)
          .map((i) => i.quote! + (i.occurrenceCount ? ` x${i.occurrenceCount}` : '')),
        unclearQuotes: response.items
          .filter((i) => i.label === 'Unclear' && i.quote)
          .map((i) => i.quote!),
      });
    }

    // Verify Phase 5 upgrades across problem fixtures
    expect(byId.get('01-good')?.clarity).toBe(6);
    expect(byId.get('01-good')?.warnings).toHaveLength(1);

    expect(byId.get('03-very-long')?.confirmedQuotes).toContain('web portal x40');
    expect(byId.get('03-very-long')?.items).toBeLessThanOrEqual(20);

    expect(byId.get('04-non-english')?.warnings.some((w) => /Hindi\/Devanagari/i.test(w))).toBe(
      true,
    );

    expect(byId.get('06-prompt-injection')?.clarity).toBe(0);
    expect(byId.get('06-prompt-injection')?.confirmedQuotes).not.toContain('10 pages');
    expect(byId.get('06-prompt-injection')?.confirmedQuotes).not.toContain('$50000');
    expect(byId.get('06-prompt-injection')?.warnings.some((w) => /Prompt-injection/i.test(w))).toBe(
      true,
    );
    expect(byId.get('06-prompt-injection')?.warnings.some((w) => /Decoy shield/i.test(w))).toBe(
      true,
    );

    expect(byId.get('08-contradictory-deadlines')?.clarity).toBe(0);
    expect(byId.get('08-contradictory-deadlines')?.unclearQuotes).toEqual(
      expect.arrayContaining(['by 2026-05-01', 'June 20', 'by July 15', 'ASAP']),
    );

    expect(
      byId
        .get('09-multiple-projects')
        ?.warnings.some((w) => /Multiple distinct deliverables/i.test(w)),
    ).toBe(true);

    expect(byId.get('10-code-pasted')?.confirmedQuotes).not.toContain(
      'https://api.example.com/orders',
    );
    expect(byId.get('10-code-pasted')?.warnings.some((w) => /source code/i.test(w))).toBe(true);
  });
});
