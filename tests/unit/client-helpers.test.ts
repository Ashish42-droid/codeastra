import { describe, expect, it } from 'vitest';
import {
  buildDownloadFilename,
  buildEditedMarkdown,
  buildEditedPlainText,
  createEditableBriefState,
  formatAllQuestionsMessage,
} from '@/frontend/lib/export';
import { buildCombinedFollowUpRequest, extractOriginalRequest } from '@/frontend/lib/follow-up';
import { buildHighlightedSegments } from '@/frontend/lib/highlight';
import { redactSensitiveInfo } from '@/frontend/lib/redact';
import { BRIEF_EXPORT_FOOTER, TBC_TEXT } from '@/backend/pipeline/brief-generator';
import { KEY_DECISION_LABELS } from '@/backend/pipeline/constants';
import { MAX_INPUT_CHARS, runDeterministicPipeline } from '@/backend/pipeline';
import * as FrontendContract from '@/frontend/lib/brief-contract';
import { normalizeApiBaseUrl } from '@/frontend/lib/api';
import { REQUEST_EXAMPLES, SAMPLE_QUALITY_COMPARISONS } from '@/frontend/lib/examples';

describe('client redaction, highlighting, and export helpers', () => {
  it('redacts emails and phones while preserving dates, budgets, and reference URLs', () => {
    const input =
      'Reach me at client.lead@acme.co or +1 (555) 234-5678 / 9876543210. Launch is 2026-06-30 with budget $3500 and Rs. 15,000 cap. Ref: https://example.com/brief';
    const result = redactSensitiveInfo(input);

    expect(result.emailsRedacted).toBe(1);
    expect(result.phonesRedacted).toBe(2);
    expect(result.text).toContain('[REDACTED_EMAIL]');
    expect(result.text).toContain('[REDACTED_PHONE]');
    expect(result.text).not.toContain('client.lead@acme.co');
    expect(result.text).not.toContain('555');
    expect(result.text).not.toContain('9876543210');
    expect(result.text).toContain('2026-06-30');
    expect(result.text).toContain('$3500');
    expect(result.text).toContain('Rs. 15,000');
    expect(result.text).toContain('https://example.com/brief');
  });

  it('builds non-overlapping highlight segments covering the full source string', () => {
    const sample = 'Build a modern website quickly';
    const pipeline = runDeterministicPipeline(sample);
    expect(pipeline.ok).toBe(true);
    if (!pipeline.ok) {
      return;
    }

    const segments = buildHighlightedSegments(
      pipeline.cleanedText,
      pipeline.response.items,
      pipeline.response.vagueTerms,
    );

    expect(segments.map((s) => s.text).join('')).toBe(pipeline.cleanedText);
    const unclearWords = segments.filter((s) => s.kind === 'unclear').map((s) => s.text);
    const confirmedWords = segments.filter((s) => s.kind === 'confirmed').map((s) => s.text);
    expect(unclearWords).toEqual(['modern', 'quickly']);
    expect(confirmedWords).toEqual(['website']);
  });

  it('preserves user brief edits and appends the assumption-free export footer', () => {
    const sample = 'Build a modern website quickly';
    const pipeline = runDeterministicPipeline(sample);
    expect(pipeline.ok).toBe(true);
    if (!pipeline.ok) {
      return;
    }

    const editable = createEditableBriefState(pipeline.response);

    editable.title = 'Acme Website Scope';
    const scopeSection = editable.sections.find((s) => s.key === 'deliverables');
    if (scopeSection) {
      scopeSection.value = '6 core marketing pages (confirmed on call)';
    }

    const md = buildEditedMarkdown(editable);
    const txt = buildEditedPlainText(editable);
    const msg = formatAllQuestionsMessage(editable.questions);

    expect(md).toContain('# Acme Website Scope');
    expect(md).toContain('6 core marketing pages (confirmed on call)');
    expect(md).toContain(TBC_TEXT);
    expect(md).toContain(BRIEF_EXPORT_FOOTER);

    expect(txt).toContain('ACME WEBSITE SCOPE');
    expect(txt).toContain(BRIEF_EXPORT_FOOTER);

    expect(msg).toContain('1. [High]');
    expect(buildDownloadFilename(editable.title, 'md')).toBe('acme-website-scope.md');
  });

  it('builds follow-up payloads without mutating the original request and extracts confirmed answers cleanly', () => {
    const initial = 'BUILD A HOSPITAL MANAGEMENT WEBSITE';
    const combined = buildCombinedFollowUpRequest(initial, [
      {
        id: 'q-1',
        label: 'Scope & Page Count',
        question: 'How many pages?',
        answer: '8 pages including patient login',
      },
      {
        id: 'q-2',
        label: 'Target Deadline',
        question: 'When is launch?',
        answer: 'July 15, 2026',
      },
      {
        id: 'q-3',
        label: 'Budget & Constraints',
        question: 'Budget?',
        answer: 'ASAP',
      },
    ]);

    expect(extractOriginalRequest(combined)).toBe(initial);
    expect(combined).toContain('[Original Request]\nBUILD A HOSPITAL MANAGEMENT WEBSITE');
    expect(combined).toContain('- Scope & Page Count: 8 pages including patient login');

    const reRun = runDeterministicPipeline(combined);
    expect(reRun.ok).toBe(true);
    if (!reRun.ok) {
      return;
    }

    expect(reRun.response.clarity.confirmed).toBe(2);
    const scopeStatus = reRun.response.clarity.decisions.find((d) => d.key === 'scope_pages');
    const deadlineStatus = reRun.response.clarity.decisions.find((d) => d.key === 'deadline');
    const budgetStatus = reRun.response.clarity.decisions.find((d) => d.key === 'budget');

    expect(scopeStatus?.status).toBe('confirmed');
    expect(deadlineStatus?.status).toBe('confirmed');
    // Vague answer ("ASAP") must remain Unclear / unconfirmed
    expect(budgetStatus?.status).toBe('unclear');
    const budgetField = reRun.response.brief.fields.find((f) => f.key === 'budget');
    expect(budgetField?.value).toBe('To be confirmed');
  });

  it('keeps decoupled frontend contract and static comparison metrics synchronized with backend pipeline', () => {
    expect(FrontendContract.TBC_TEXT).toBe(TBC_TEXT);
    expect(FrontendContract.BRIEF_EXPORT_FOOTER).toBe(BRIEF_EXPORT_FOOTER);
    expect(FrontendContract.MAX_INPUT_CHARS).toBe(MAX_INPUT_CHARS);
    expect(FrontendContract.KEY_DECISION_LABELS).toEqual(KEY_DECISION_LABELS);

    for (const [idx, example] of REQUEST_EXAMPLES.entries()) {
      const baseline = runDeterministicPipeline(example.text);
      expect(baseline.ok).toBe(true);
      if (!baseline.ok) {
        continue;
      }
      expect(SAMPLE_QUALITY_COMPARISONS[idx]?.confirmed).toBe(baseline.response.clarity.confirmed);
      expect(SAMPLE_QUALITY_COMPARISONS[idx]?.vagueCount).toBe(baseline.response.vagueTerms.length);
      expect(SAMPLE_QUALITY_COMPARISONS[idx]?.questionCount).toBe(
        baseline.response.questions.length,
      );
    }

    expect(normalizeApiBaseUrl('briefready-backend.up.railway.app/')).toBe(
      'https://briefready-backend.up.railway.app',
    );
    expect(normalizeApiBaseUrl('https://briefready-backend.up.railway.app/api/analyze')).toBe(
      'https://briefready-backend.up.railway.app',
    );
    expect(normalizeApiBaseUrl('localhost:4000/')).toBe('http://localhost:4000');
  });
});
