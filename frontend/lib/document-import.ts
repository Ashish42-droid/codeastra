import { MAX_INPUT_CHARS } from './brief-contract';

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

/**
 * Extracts plain paragraph-separated text from a Word (.docx) XML payload.
 */
export function extractTextFromDocxXml(documentXml: string): string {
  const withBreaks = documentXml
    .replace(/<w:tab\b[^>]*\/>/gi, '\t')
    .replace(/<w:(?:br|cr)\b[^>]*\/>/gi, '\n')
    .replace(/<\/w:(?:p|tr)>/gi, '\n')
    .replace(/<\/w:tc>/gi, '  ')
    .replace(/<[^>]+>/g, '');

  return normalizeExtractedText(decodeXmlEntities(withBreaks));
}

export async function extractTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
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
  const extracted = extractTextFromDocxXml(xml);
  if (!extracted) {
    throw new Error('This .docx file contains no readable text.');
  }
  return extracted;
}

export async function extractTextFromPdfBytes(
  bytes: Uint8Array,
): Promise<{ text: string; pageCount: number }> {
  const { extractText } = await import('unpdf');
  try {
    const result = await extractText(bytes, { mergePages: true });
    const cleaned = normalizeExtractedText(
      Array.isArray(result.text) ? result.text.join('\n\n') : result.text,
    );
    if (!cleaned) {
      throw new Error(
        'This PDF contains no selectable text (it may be a scanned image). Please copy-paste or export selectable text instead.',
      );
    }
    return { text: cleaned, pageCount: result.totalPages };
  } catch (err) {
    if (err instanceof Error && err.message.includes('selectable text')) {
      throw err;
    }
    throw new Error(
      'Could not read text from this PDF file. Please verify the file is not encrypted or corrupted.',
    );
  }
}

/**
 * Extracts client request text completely inside the browser from .txt, .md, .eml,
 * .docx, or selectable-text .pdf files without sending files to any server first.
 */
export async function importRequestFile(file: File): Promise<DocumentImportResult> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 5 MB file size limit.`);
  }

  const ext = getFileExtension(file.name);

  if (ext === '.docx') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = await extractTextFromDocxBytes(bytes);
    return {
      fileName: file.name,
      fileType: 'docx',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
    };
  }

  if (ext === '.pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { text, pageCount } = await extractTextFromPdfBytes(bytes);
    return {
      fileName: file.name,
      fileType: 'pdf',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
      pageCount,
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
    return {
      fileName: file.name,
      fileType: 'text',
      text,
      charCount: text.length,
      exceedsLimit: text.length > MAX_INPUT_CHARS,
    };
  }

  throw new Error(
    `Unsupported file "${file.name}". Supported formats: .txt, .md, .eml, .docx, and .pdf.`,
  );
}
