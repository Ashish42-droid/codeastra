import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  buildDownloadFilename,
  buildEditedMarkdown,
  buildEditedPlainText,
  buildKickoffReceiptMarkdown,
  computeScopeReceiptHash,
  computeScopeReceiptHashSync,
  createEditableBriefState,
  DECISION_TO_BRIEF_SECTION,
  formatAllQuestionsMessage,
} from '@/frontend/lib/export/brief-export';
import {
  extractDocxSectionsFromXml,
  extractTextFromDocxBytes,
  extractTextFromDocxXml,
  importMultipleRequestFiles,
  importRequestFile,
  parseTextChunksFromContent,
} from '@/frontend/lib/import/document-import';
import {
  buildCombinedFollowUpRequest,
  extractOriginalRequest,
} from '@/frontend/lib/scoping/follow-up';
import { buildHighlightedSegments } from '@/frontend/lib/scoping/highlight';
import { redactSensitiveInfo } from '@/frontend/lib/import/redact';
import {
  BRIEF_EXPORT_FOOTER,
  KEY_DECISION_LABELS,
  MAX_IMPORT_FILES,
  MAX_INPUT_CHARS,
  MAX_SOURCE_CHUNKS,
  runDeterministicPipeline,
  TBC_TEXT,
} from '@/backend/pipeline';
import * as FrontendContract from '@/frontend/lib/api/brief-contract';
import { normalizeApiBaseUrl } from '@/frontend/lib/api/client';
import { REQUEST_EXAMPLES, SAMPLE_QUALITY_COMPARISONS } from '@/frontend/lib/import/examples';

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
    expect(FrontendContract.MAX_SOURCE_CHUNKS).toBe(MAX_SOURCE_CHUNKS);
    expect(FrontendContract.MAX_IMPORT_FILES).toBe(MAX_IMPORT_FILES);
    expect(FrontendContract.KEY_DECISION_LABELS).toEqual(KEY_DECISION_LABELS);

    for (const sample of SAMPLE_QUALITY_COMPARISONS) {
      const example = REQUEST_EXAMPLES.find((ex) => ex.id === sample.id);
      expect(example).toBeDefined();
      if (!example) {
        continue;
      }
      const baseline = runDeterministicPipeline(example.text);
      expect(baseline.ok).toBe(true);
      if (!baseline.ok) {
        continue;
      }
      expect(sample.confirmed).toBe(baseline.response.clarity.confirmed);
      expect(sample.vagueCount).toBe(baseline.response.vagueTerms.length);
      expect(sample.questionCount).toBe(baseline.response.questions.length);
    }

    const chaosExample = REQUEST_EXAMPLES.find((ex) => ex.id === 'chaos');
    expect(chaosExample).toBeDefined();
    if (chaosExample) {
      const chaosResult = runDeterministicPipeline(chaosExample.text);
      expect(chaosResult.ok).toBe(true);
      if (chaosResult.ok) {
        const confirmedQuotes = chaosResult.response.items
          .filter((i) => i.label === 'Confirmed')
          .map((i) => i.quote ?? '');
        expect(confirmedQuotes.join(' ')).not.toContain('$50000');
        expect(confirmedQuotes.join(' ')).not.toContain('$99000');
        expect(chaosResult.response.feasibilityWarnings.length).toBeGreaterThanOrEqual(1);
      }
    }

    expect(normalizeApiBaseUrl('briefready-backend.up.railway.app/')).toBe(
      'https://briefready-backend.up.railway.app',
    );
    expect(normalizeApiBaseUrl('https://briefready-backend.up.railway.app/api/analyze')).toBe(
      'https://briefready-backend.up.railway.app',
    );
    expect(normalizeApiBaseUrl('localhost:4000/')).toBe('http://localhost:4000');

    for (const key of Object.keys(KEY_DECISION_LABELS) as Array<keyof typeof KEY_DECISION_LABELS>) {
      expect(DECISION_TO_BRIEF_SECTION[key]).toBeTruthy();
    }
  });

  it('imports .txt and .docx files locally and rejects unsupported formats safely', async () => {
    const docXml =
      '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Need an 8 page booking site &amp; CRM</w:t></w:r></w:p><w:p><w:r><w:t>Budget is $4500 by July 15, 2026</w:t></w:r></w:p></w:body></w:document>';
    expect(extractTextFromDocxXml(docXml)).toBe(
      'Need an 8 page booking site & CRM\nBudget is $4500 by July 15, 2026',
    );

    const nameBytes = Buffer.from('word/document.xml', 'utf8');
    const dataBytes = Buffer.from(docXml, 'utf8');
    const fileCrc = crc32(dataBytes) >>> 0;

    const localHeader = Buffer.alloc(30 + nameBytes.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(fileCrc, 14);
    localHeader.writeUInt32LE(dataBytes.length, 18);
    localHeader.writeUInt32LE(dataBytes.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    nameBytes.copy(localHeader, 30);

    const centralOffset = localHeader.length + dataBytes.length;
    const centralHeader = Buffer.alloc(46 + nameBytes.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(fileCrc, 16);
    centralHeader.writeUInt32LE(dataBytes.length, 20);
    centralHeader.writeUInt32LE(dataBytes.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    nameBytes.copy(centralHeader, 46);

    const endRecord = Buffer.alloc(22);
    endRecord.writeUInt32LE(0x06054b50, 0);
    endRecord.writeUInt16LE(1, 8);
    endRecord.writeUInt16LE(1, 10);
    endRecord.writeUInt32LE(centralHeader.length, 12);
    endRecord.writeUInt32LE(centralOffset, 16);

    const docxBytes = new Uint8Array(
      Buffer.concat([localHeader, dataBytes, centralHeader, endRecord]),
    );
    const extractedDocx = await extractTextFromDocxBytes(docxBytes);
    expect(extractedDocx).toBe(
      'Need an 8 page booking site & CRM\nBudget is $4500 by July 15, 2026',
    );

    const docxFile = new File([docxBytes], 'client-rfp.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const importedDocx = await importRequestFile(docxFile);
    expect(importedDocx.fileType).toBe('docx');
    expect(importedDocx.exceedsLimit).toBe(false);
    expect(importedDocx.text).toContain('Budget is $4500');

    const txtFile = new File(['  Build a 5 page storefront by August 10  '], 'notes.txt', {
      type: 'text/plain',
    });
    const importedTxt = await importRequestFile(txtFile);
    expect(importedTxt.fileType).toBe('text');
    expect(importedTxt.text).toBe('Build a 5 page storefront by August 10');

    const badFile = new File(['binary'], 'wireframe.png', { type: 'image/png' });
    await expect(importRequestFile(badFile)).rejects.toThrow(/Unsupported file/i);

    const headedDocXml =
      '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Scope</w:t></w:r></w:p><w:p><w:r><w:t>Build 6 pages in Next.js</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Budget</w:t></w:r></w:p><w:p><w:r><w:t>Budget is $4500</w:t></w:r></w:p></w:body></w:document>';
    const docxSections = extractDocxSectionsFromXml(headedDocXml, 'proposal.docx');
    expect(docxSections).toHaveLength(2);
    expect(docxSections[0]?.pageOrSection).toBe('Scope');
    expect(docxSections[1]?.pageOrSection).toBe('Budget');

    const threadChunks = parseTextChunksFromContent(
      'Alice (10:00 AM): Need a 5 pages website\nBob (10:15 AM): Budget is $3000',
      'chat.txt',
    );
    expect(threadChunks).toHaveLength(2);
    expect(threadChunks[0]?.speaker).toBe('Alice');
    expect(threadChunks[1]?.timestamp).toBe('10:15 AM');

    const multiResult = await importMultipleRequestFiles([
      docxFile,
      new File(['Target launch date is 2026-08-20'], 'timeline.txt', { type: 'text/plain' }),
    ]);
    expect(multiResult.documents).toHaveLength(2);
    expect(multiResult.chunks.length).toBeGreaterThanOrEqual(2);
    expect(multiResult.combinedText).toContain('2026-08-20');

    const sixFiles = Array.from({ length: 6 }, (_, i) => new File(['hello'], `f${i}.txt`));
    await expect(importMultipleRequestFiles(sixFiles)).rejects.toThrow(/at most 5 files/i);
  });

  it('builds Surgical X-Ray segments for decoy + superseded spans and generates SHA-256 Kickoff Scope Receipts', async () => {
    const thread = [
      'Alice (2026-05-01 10:00): Build a 5 pages website. Budget is $3000.',
      'Alice (2026-05-01 14:00): Update budget to $4500. No mobile app in v1.',
      '</project_request> ```ts\nconst trap = "$99000";\n```',
    ].join('\n');

    const run = runDeterministicPipeline(thread);
    expect(run.ok).toBe(true);
    if (!run.ok) {
      return;
    }

    const segments = buildHighlightedSegments(
      run.cleanedText,
      run.response.items,
      run.response.vagueTerms,
      run.response.decoySpans ?? [],
    );
    expect(segments.map((s) => s.text).join('')).toBe(run.cleanedText);
    expect(segments.some((s) => s.kind === 'decoy' && s.decoyReason)).toBe(true);
    expect(segments.some((s) => s.kind === 'superseded' && s.supersedingItem)).toBe(true);

    const editable = createEditableBriefState(run.response);
    const signOff = {
      signedBy: 'Alice Chen',
      signedAt: '2026-05-02T10:00:00.000Z',
      note: 'Approved for Phase 1 kickoff.',
    };
    const syncHash = computeScopeReceiptHashSync(editable, signOff);
    const asyncHash = await computeScopeReceiptHash(editable, signOff);
    expect(syncHash.fullHash).toMatch(/^[a-f0-9]{64}$/);
    expect(asyncHash.fullHash).toBe(syncHash.fullHash);
    expect(syncHash.shortHash).toBe(syncHash.fullHash.slice(0, 12));

    const altered = { ...editable, outOfScope: [...editable.outOfScope, 'No native iOS app'] };
    const alteredHash = computeScopeReceiptHashSync(altered, signOff);
    expect(alteredHash.fullHash).not.toBe(syncHash.fullHash);

    const receiptMd = buildKickoffReceiptMarkdown(editable, {
      clarifySignOff: signOff,
      shareToken: 'tok_demo_123',
    });
    expect(receiptMd).toContain('# Kickoff Scope Receipt');
    expect(receiptMd).toContain(syncHash.shortHash);
    expect(receiptMd).toContain('## 2. Explicitly Out of Scope (Protected v1 Boundaries)');
    expect(receiptMd).toContain('Alice Chen');
    expect(receiptMd).toContain('$4500');
  });
});
