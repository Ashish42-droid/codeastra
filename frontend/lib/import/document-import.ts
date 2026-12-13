import {
  MAX_IMPORT_FILES,
  MAX_INPUT_CHARS,
  MAX_SOURCE_CHUNKS,
  type SourceChunkInput,
  type SourceType,
} from '../api/brief-contract';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;

export const SUPPORTED_IMPORT_EXTENSIONS = [
  '.txt',
  '.md',
  '.markdown',
  '.eml',
  '.csv',
  '.json',
  '.docx',
  '.pdf',
] as const;

export interface DocumentImportResult {
  fileName: string;
  fileType: 'text' | 'docx' | 'pdf';
  text: string;
  charCount: number;
  exceedsLimit: boolean;
  pageCount?: number;
  chunks: SourceChunkInput[];
}

export interface MultiDocumentImportResult {
  documents: DocumentImportResult[];
  chunks: SourceChunkInput[];
  combinedText: string;
  totalChars: number;
  exceedsLimit: boolean;
  exceedsChunkLimit: boolean;
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx === -1 ? '' : fileName.slice(idx).toLowerCase();
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractParagraphPlainText(paragraphXml: string): string {
  const withBreaks = paragraphXml
    .replace(/<w:tab\b[^>]*\/>/gi, '\t')
    .replace(/<w:(?:br|cr)\b[^>]*\/>/gi, '\n')
    .replace(/<\/w:(?:p|tr)>/gi, '\n')
    .replace(/<\/w:tc>/gi, '  ')
    .replace(/<[^>]+>/g, '');
  return normalizeExtractedText(decodeXmlEntities(withBreaks));
}

/**
 * Extracts plain paragraph-separated text from a Word (.docx) XML payload.
 */
export function extractTextFromDocxXml(documentXml: string): string {
  return extractParagraphPlainText(documentXml);
}

/**
 * Splits a Word (.docx) XML payload into section-by-section chunks using Word heading styles.
 */
export function extractDocxSectionsFromXml(
  documentXml: string,
  fileName: string,
  startOrder = 0,
): SourceChunkInput[] {
  const paragraphMatches = Array.from(documentXml.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/gi));
  if (paragraphMatches.length === 0) {
    const plain = extractTextFromDocxXml(documentXml);
    return plain
      ? [
          {
            id: `doc-${startOrder + 1}`,
            sourceName: fileName,
            sourceType: 'docx',
            pageOrSection: 'Document Body',
            order: startOrder,
            text: plain,
          },
        ]
      : [];
  }

  const sections: Array<{ heading: string; lines: string[] }> = [];
  let currentHeading = 'Section 1';
  let currentLines: string[] = [];

  for (const match of paragraphMatches) {
    const pXml = match[0];
    const pText = extractParagraphPlainText(pXml);
    if (!pText) {
      continue;
    }

    const isHeading =
      /<w:pStyle\b[^>]*w:val="(?:Heading\d+|Title|Subtitle)"/i.test(pXml) ||
      /<w:outlineLvl\b/i.test(pXml);

    if (isHeading) {
      if (currentLines.length > 0) {
        sections.push({ heading: currentHeading, lines: currentLines });
      }
      currentHeading = pText.slice(0, 64);
      currentLines = [pText];
    } else {
      currentLines.push(pText);
    }
  }

  if (currentLines.length > 0) {
    sections.push({ heading: currentHeading, lines: currentLines });
  }

  return sections.map((sec, idx) => ({
    id: `docx-${startOrder + idx + 1}`,
    sourceName: fileName,
    sourceType: 'docx' as const,
    pageOrSection: sec.heading,
    order: startOrder + idx,
    text: sec.lines.join('\n'),
  }));
}

export async function extractTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
  const sections = await extractDocxChunksFromBytes(bytes, 'document.docx');
  return sections.map((s) => s.text).join('\n\n');
}

export async function extractDocxChunksFromBytes(
  bytes: Uint8Array,
  fileName: string,
  startOrder = 0,
): Promise<SourceChunkInput[]> {
  const { unzipSync, strFromU8 } = await import('fflate');
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(bytes);
  } catch {
    throw new Error('Could not read .docx archive. Ensure the file is a valid Word document.');
  }

  const docEntry = archive['word/document.xml'];
  if (!docEntry) {
    throw new Error('No document body found inside this .docx file.');
  }

  const xml = strFromU8(docEntry);
  const chunks = extractDocxSectionsFromXml(xml, fileName, startOrder);
  if (chunks.length === 0) {
    throw new Error('This .docx file contains no readable text.');
  }
  return chunks;
}

export async function extractTextFromPdfBytes(
  bytes: Uint8Array,
): Promise<{ text: string; pageCount: number }> {
  const { pages, pageCount } = await extractPdfChunksFromBytes(bytes, 'document.pdf');
  return {
    text: pages.map((p) => p.text).join('\n\n'),
    pageCount,
  };
}

export async function extractPdfChunksFromBytes(
  bytes: Uint8Array,
  fileName: string,
  startOrder = 0,
): Promise<{ pages: SourceChunkInput[]; pageCount: number }> {
  const { extractText } = await import('unpdf');
  try {
    const result = await extractText(bytes, { mergePages: false });
    const rawPages = Array.isArray(result.text) ? result.text : [result.text];
    const pages: SourceChunkInput[] = [];

    for (let i = 0; i < rawPages.length; i++) {
      const cleaned = normalizeExtractedText(rawPages[i] ?? '');
      if (!cleaned) {
        continue;
      }
      pages.push({
        id: `pdf-${startOrder + pages.length + 1}`,
        sourceName: fileName,
        sourceType: 'pdf',
        pageOrSection: `Page ${i + 1}`,
        order: startOrder + pages.length,
        text: cleaned,
      });
    }

    if (pages.length === 0) {
      throw new Error(
        'This PDF contains no selectable text (it may be a scanned image). Please copy-paste or export selectable text instead.',
      );
    }

    return { pages, pageCount: result.totalPages };
  } catch (err) {
    if (err instanceof Error && err.message.includes('selectable text')) {
      throw err;
    }
    throw new Error(
      'Could not read text from this PDF file. Please verify the file is not encrypted or corrupted.',
    );
  }
}

const NON_SPEAKER_LABELS = new Set([
  'features',
  'feature',
  'budget',
  'timeline',
  'deadline',
  'scope',
  'deliverable',
  'deliverables',
  'notes',
  'note',
  'summary',
  'requirements',
  'requirement',
  'clarification',
  'http',
  'https',
  'mailto',
  'from',
  'to',
  'cc',
  'subject',
  'date',
]);

const WHATSAPP_LINE_RE =
  /^\[?(\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?\s*[-–]\s*([^:\n]{1,40}):\s*(.+)$/;
const ISO_OR_SLACK_LINE_RE =
  /^\[?(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?|\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?\s+([A-Za-z][^:\n]{1,40}):\s*(.+)$/;
const NAMED_LINE_RE =
  /^([A-Z][A-Za-z0-9 ._()-]{1,32}?)(?:\s*(?:\(([^)\n]{3,32})\)|\[([^\]\n]{3,32})]))?\s*:\s+(.+)$/;

/**
 * Parses a plain text / email / chat thread into speaker+timestamp SourceChunkInput entries
 * when >= 2 turns are detected, or falls back to a single file chunk.
 */
export function parseTextChunksFromContent(
  text: string,
  fileName: string,
  sourceType: SourceType = 'text',
  startOrder = 0,
): SourceChunkInput[] {
  const lines = text.split('\n');
  const turns: Array<{ speaker: string; timestamp?: string; lines: string[] }> = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const wa = WHATSAPP_LINE_RE.exec(trimmed);
    const iso = !wa ? ISO_OR_SLACK_LINE_RE.exec(trimmed) : null;
    const named = !wa && !iso ? NAMED_LINE_RE.exec(trimmed) : null;

    let speaker = '';
    let timestamp: string | undefined;
    if (wa) {
      timestamp = wa[1]?.trim();
      speaker = wa[2]?.trim() ?? '';
    } else if (iso) {
      timestamp = iso[1]?.trim();
      speaker = iso[2]?.trim() ?? '';
    } else if (named) {
      speaker = named[1]?.trim() ?? '';
      timestamp = (named[2] ?? named[3])?.trim();
    }

    if (speaker && !NON_SPEAKER_LABELS.has(speaker.toLowerCase())) {
      turns.push({
        speaker,
        ...(timestamp ? { timestamp } : {}),
        lines: [trimmed],
      });
    } else if (turns.length > 0) {
      turns[turns.length - 1]!.lines.push(trimmed);
    }
  }

  if (turns.length >= 2) {
    return turns.map((turn, idx) => ({
      id: `thread-${startOrder + idx + 1}`,
      sourceName: fileName,
      sourceType: sourceType === 'paste' ? 'thread' : sourceType,
      pageOrSection: `Turn ${idx + 1}`,
      speaker: turn.speaker,
      ...(turn.timestamp ? { timestamp: turn.timestamp } : {}),
      order: startOrder + idx,
      text: turn.lines.join('\n'),
    }));
  }

  return [
    {
      id: `file-${startOrder + 1}`,
      sourceName: fileName,
      sourceType,
      order: startOrder,
      text,
    },
  ];
}

/**
 * Extracts client request text completely inside the browser from .txt, .md, .eml,
 * .docx, or selectable-text .pdf files without sending files to any server first.
 */
export async function importRequestFile(file: File, startOrder = 0): Promise<DocumentImportResult> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty.`);
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 5 MB file size limit.`);
  }

  const ext = getFileExtension(file.name);

  if (ext === '.docx') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const chunks = await extractDocxChunksFromBytes(bytes, file.name, startOrder);
    const text = chunks.map((c) => c.text).join('\n\n');
    return {
      fileName: file.name,
      fileType: 'docx',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
      chunks,
    };
  }

  if (ext === '.pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { pages, pageCount } = await extractPdfChunksFromBytes(bytes, file.name, startOrder);
    const text = pages.map((p) => p.text).join('\n\n');
    return {
      fileName: file.name,
      fileType: 'pdf',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
      pageCount,
      chunks: pages,
    };
  }

  if (
    ext === '.txt' ||
    ext === '.md' ||
    ext === '.markdown' ||
    ext === '.eml' ||
    ext === '.csv' ||
    ext === '.json' ||
    file.type.startsWith('text/')
  ) {
    const raw = await file.text();
    const text = normalizeExtractedText(raw);
    if (!text) {
      throw new Error(`"${file.name}" is empty.`);
    }
    const chunks = parseTextChunksFromContent(text, file.name, 'text', startOrder);
    return {
      fileName: file.name,
      fileType: 'text',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
      chunks,
    };
  }

  throw new Error(
    `Unsupported file "${file.name}". Supported formats: .txt, .md, .eml, .docx, and .pdf.`,
  );
}

/**
 * Extracts and stitches up to MAX_IMPORT_FILES (5) documents locally into ordered SourceChunkInput[]
 * while validating character and chunk bounds cleanly.
 */
export async function importMultipleRequestFiles(
  files: FileList | readonly File[],
  existingFileCount = 0,
): Promise<MultiDocumentImportResult> {
  const fileArray = Array.from(files);
  if (fileArray.length === 0) {
    throw new Error('No files selected for import.');
  }
  if (existingFileCount + fileArray.length > MAX_IMPORT_FILES) {
    throw new Error(
      `You can import at most ${MAX_IMPORT_FILES} files per analysis (${existingFileCount + fileArray.length} selected).`,
    );
  }

  const documents: DocumentImportResult[] = [];
  const chunks: SourceChunkInput[] = [];

  for (const file of fileArray) {
    const imported = await importRequestFile(file, chunks.length);
    documents.push(imported);
    for (const chunk of imported.chunks) {
      chunks.push({
        ...chunk,
        order: chunks.length,
      });
    }
  }

  const combinedText = chunks.map((c) => c.text).join('\n\n');

  return {
    documents,
    chunks,
    combinedText,
    totalChars: combinedText.length,
    exceedsLimit: combinedText.length > MAX_INPUT_CHARS,
    exceedsChunkLimit: chunks.length > MAX_SOURCE_CHUNKS,
  };
}
