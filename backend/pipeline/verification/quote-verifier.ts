import type { LlmExtractionItem, SourceChunk, VerifiedItem } from '../../schemas/brief';
import { attachChunkProvenance } from '../ingestion/source-chunks';

interface NormalizedMap {
  normalized: string;
  indexMap: number[];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case '\u2018':
    case '\u2019':
    case '\u201A':
    case '\u201B':
    case '\u2032':
      return "'";
    case '\u201C':
    case '\u201D':
    case '\u201E':
    case '\u201F':
    case '\u2033':
      return '"';
    case '\u2013':
    case '\u2014':
    case '\u2212':
      return '-';
    default:
      return ch.toLowerCase();
  }
}

/**
 * Normalizes whitespace, case, and smart quotes while preserving an exact
 * character-index map back to offsets in the original string.
 */
function buildNormalizedMap(input: string): NormalizedMap {
  let normalized = '';
  const indexMap: number[] = [];
  let pendingSpaceIndex: number | null = null;

  for (let i = 0; i < input.length;) {
    const codePoint = input.codePointAt(i);
    if (codePoint === undefined) {
      break;
    }
    const rawChar = String.fromCodePoint(codePoint);
    const charStep = rawChar.length;

    if (/\s/.test(rawChar)) {
      if (normalized.length > 0 && pendingSpaceIndex === null) {
        pendingSpaceIndex = i;
      }
      i += charStep;
      continue;
    }

    if (pendingSpaceIndex !== null) {
      normalized += ' ';
      indexMap.push(pendingSpaceIndex);
      pendingSpaceIndex = null;
    }

    const mapped = normalizeChar(rawChar);
    for (let j = 0; j < mapped.length; j++) {
      normalized += mapped[j];
      indexMap.push(i);
    }

    i += charStep;
  }

  return { normalized, indexMap };
}

export interface QuoteVerificationResult {
  items: VerifiedItem[];
  downgradeCount: number;
}

/**
 * Verifies every Confirmed/Unclear citation quote exists verbatim (modulo whitespace,
 * case, and smart-quote/dash normalization) in the original text.
 * Unverified items are downgraded to Missing with quote cleared to null.
 */
export function verifyQuotes(
  originalText: string,
  candidates: readonly LlmExtractionItem[],
  chunks: readonly SourceChunk[] = [],
): QuoteVerificationResult {
  const { normalized: haystack, indexMap } = buildNormalizedMap(originalText);
  let downgradeCount = 0;
  const verified: VerifiedItem[] = [];

  for (const item of candidates) {
    const decisionPart = item.decisionKey ? { decisionKey: item.decisionKey } : {};

    if (item.label === 'Missing') {
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        ...decisionPart,
      });
      continue;
    }

    const rawQuote = item.quote?.trim() ?? '';
    if (rawQuote.length === 0) {
      downgradeCount += 1;
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        verifier_note: 'Downgraded: Confirmed/Unclear item had an empty citation quote.',
        ...decisionPart,
      });
      continue;
    }

    const { normalized: needle } = buildNormalizedMap(rawQuote);
    if (needle.length === 0) {
      downgradeCount += 1;
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        verifier_note: 'Downgraded: citation quote normalized to empty.',
        ...decisionPart,
      });
      continue;
    }

    const matchIndex = haystack.indexOf(needle);
    if (matchIndex === -1) {
      downgradeCount += 1;
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        verifier_note: 'Downgraded: cited phrase was not found verbatim in original text.',
        ...decisionPart,
      });
      continue;
    }

    const origStart = indexMap[matchIndex];
    const lastNormIdx = matchIndex + needle.length - 1;
    const origEndBase = indexMap[lastNormIdx];

    if (origStart === undefined || origEndBase === undefined) {
      downgradeCount += 1;
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        verifier_note: 'Downgraded: failed to map normalized quote back to original offsets.',
        ...decisionPart,
      });
      continue;
    }

    const lastCodePoint = originalText.codePointAt(origEndBase);
    const lastStep = lastCodePoint !== undefined ? String.fromCodePoint(lastCodePoint).length : 1;
    const origEnd = origEndBase + lastStep;
    const exactSlice = originalText.slice(origStart, origEnd);

    const verifiedItem: VerifiedItem = {
      id: item.id,
      category: item.category,
      label: item.label,
      summary: item.summary,
      quote: exactSlice,
      start: origStart,
      end: origEnd,
      source: 'llm',
      ...decisionPart,
    };

    verified.push(chunks.length > 0 ? attachChunkProvenance(verifiedItem, chunks) : verifiedItem);
  }

  return { items: verified, downgradeCount };
}
