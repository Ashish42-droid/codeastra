import type { LlmExtractionItem, SourceChunk, VerifiedItem } from '../../schemas/brief';
import type { DecoyMaskSpan } from '../ingestion/decoy-mask';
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
  decoySpans: readonly DecoyMaskSpan[] = [],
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

    let searchFrom = 0;
    let origStart: number | undefined;
    let origEnd: number | undefined;
    let matchedOnlyInDecoy = false;

    while (searchFrom <= haystack.length - needle.length) {
      const matchIndex = haystack.indexOf(needle, searchFrom);
      if (matchIndex === -1) {
        break;
      }

      const candStart = indexMap[matchIndex];
      const lastNormIdx = matchIndex + needle.length - 1;
      const origEndBase = indexMap[lastNormIdx];

      if (candStart === undefined || origEndBase === undefined) {
        searchFrom = matchIndex + 1;
        continue;
      }

      const lastCodePoint = originalText.codePointAt(origEndBase);
      const lastStep = lastCodePoint !== undefined ? String.fromCodePoint(lastCodePoint).length : 1;
      const candEnd = origEndBase + lastStep;

      const overlapsDecoy = decoySpans.some((span) => candStart < span.end && span.start < candEnd);
      if (overlapsDecoy) {
        matchedOnlyInDecoy = true;
        searchFrom = matchIndex + 1;
        continue;
      }

      origStart = candStart;
      origEnd = candEnd;
      break;
    }

    if (origStart === undefined || origEnd === undefined) {
      if (matchedOnlyInDecoy) {
        // Ignore items whose only occurrence is inside a masked decoy/quoted/ignored span
        continue;
      }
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
