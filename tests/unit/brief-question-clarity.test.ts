import { describe, expect, it } from 'vitest';
import {
  BRIEF_EXPORT_FOOTER,
  formatBriefAsMarkdown,
  formatBriefAsText,
  generateBrief,
  generateQuestions,
  KEY_DECISIONS,
  MAX_CLIENT_QUESTIONS,
  runDeterministicPipeline,
  TBC_TEXT,
} from '@/backend/pipeline';
import type { Category, VerifiedItem } from '@/backend/schemas/brief';

describe('brief-generator, question-generator & clarity-score invariants', () => {
  it('keeps unresolved brief fields as "To be confirmed" and prioritizes questions on sample input', () => {
    const res = runDeterministicPipeline('Build a modern website quickly');
    expect(res.ok).toBe(true);
    if (!res.ok) {
      return;
    }

    const { brief, questions, clarity } = res.response;
    const deliverableField = brief.fields.find((f) => f.key === 'deliverable');
    expect(deliverableField?.status).toBe('confirmed');
    expect(deliverableField?.value).toContain('website');

    for (const keySpec of KEY_DECISIONS) {
      const field = brief.fields.find((f) => f.key === keySpec.key);
      expect(field?.status).toBe('to_be_confirmed');
      expect(field?.value).toBe(TBC_TEXT);
    }

    expect(brief.needsClarification.map((c) => c.quote)).toEqual(['modern', 'quickly']);
    expect(brief.footerNote).toBe(BRIEF_EXPORT_FOOTER);

    expect(questions.length).toBeLessThanOrEqual(MAX_CLIENT_QUESTIONS);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0]?.priority).toBe('High');

    const ranks = questions.map((q) =>
      q.priority === 'High' ? 0 : q.priority === 'Medium' ? 1 : 2,
    );
    for (let i = 1; i < ranks.length; i++) {
      expect(ranks[i]!).toBeGreaterThanOrEqual(ranks[i - 1]!);
    }
    for (const q of questions) {
      expect(q.riskIfUnanswered.length).toBeGreaterThan(5);
    }

    const md = formatBriefAsMarkdown(brief, questions, clarity);
    const txt = formatBriefAsText(brief, questions, clarity);
    expect(md).toContain(BRIEF_EXPORT_FOOTER);
    expect(txt).toContain(BRIEF_EXPORT_FOOTER);
  });

  it('property check: Unclear or Missing content never appears in confirmed brief fields', () => {
    const categories: Category[] = [
      'deliverable',
      'feature',
      'constraint',
      'date',
      'responsibility',
      'decision',
    ];

    for (let trial = 0; trial < 50; trial++) {
      const items: VerifiedItem[] = [];
      const forbiddenTokens: string[] = [];

      for (let idx = 0; idx < KEY_DECISIONS.length; idx++) {
        const decision = KEY_DECISIONS[idx]!;
        const roll = (trial * 7 + idx * 3) % 3;
        const category = categories[(trial + idx) % categories.length]!;

        if (roll === 0) {
          const confirmedToken = `CONFIRMED_FACT_${trial}_${idx}`;
          items.push({
            id: `c-${trial}-${idx}`,
            category,
            label: 'Confirmed',
            summary: confirmedToken,
            quote: confirmedToken,
            start: 0,
            end: confirmedToken.length,
            source: 'llm',
            decisionKey: decision.key,
          });
        } else if (roll === 1) {
          const unclearToken = `UNCLEAR_TOKEN_${trial}_${idx}`;
          forbiddenTokens.push(unclearToken);
          items.push({
            id: `u-${trial}-${idx}`,
            category,
            label: 'Unclear',
            summary: `Unclear note ${unclearToken}`,
            quote: unclearToken,
            start: 0,
            end: unclearToken.length,
            source: 'llm',
            decisionKey: decision.key,
          });
        } else {
          const missingToken = `MISSING_TOKEN_${trial}_${idx}`;
          forbiddenTokens.push(missingToken);
          items.push({
            id: `m-${trial}-${idx}`,
            category,
            label: 'Missing',
            summary: `Missing item ${missingToken}`,
            quote: null,
            source: 'gap',
            decisionKey: decision.key,
          });
        }
      }

      const brief = generateBrief(items);
      const fieldValuesJoined = brief.fields.map((f) => f.value).join('\n');

      for (const forbidden of forbiddenTokens) {
        expect(fieldValuesJoined).not.toContain(forbidden);
      }

      for (const field of brief.fields) {
        if (field.status === 'to_be_confirmed') {
          expect(field.value).toBe(TBC_TEXT);
          expect(field.quotes).toEqual([]);
        }
      }

      for (const note of brief.needsClarification) {
        expect(note.quote).toContain('UNCLEAR_TOKEN_');
      }
    }
  });

  it('caps generated questions at 8, deduplicates by decisionKey, and orders High before Medium and Low', () => {
    const items: VerifiedItem[] = KEY_DECISIONS.map((d, idx) => ({
      id: `m-${idx}`,
      category: d.key === 'deadline' ? 'date' : 'decision',
      label: 'Missing',
      summary: d.missingSummary,
      quote: null,
      source: 'gap',
      decisionKey: d.key,
    }));
    items.push({
      id: 'u-dup-deadline',
      category: 'date',
      label: 'Unclear',
      summary: 'Vague timeline "ASAP"',
      quote: 'ASAP',
      start: 0,
      end: 4,
      source: 'rule',
      decisionKey: 'deadline',
      why_vague: 'Urgent without date',
      what_to_ask: 'What exact date does ASAP mean?',
    });

    const questions = generateQuestions(items);
    expect(questions).toHaveLength(MAX_CLIENT_QUESTIONS);

    const deadlineQuestions = questions.filter((q) => q.decisionKey === 'deadline');
    expect(deadlineQuestions).toHaveLength(1);
    expect(deadlineQuestions[0]?.question).toBe('What exact date does ASAP mean?');
    expect(deadlineQuestions[0]?.priority).toBe('High');
    expect(questions.some((q) => q.priority === 'Low')).toBe(false);
  });
});
