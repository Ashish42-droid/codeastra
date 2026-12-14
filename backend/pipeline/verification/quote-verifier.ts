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

function findOwningChunk(
  start: number,
  end: number,
  chunks: readonly SourceChunk[],
): SourceChunk | undefined {
  const exact = chunks.find((c) => c.globalStart <= start && end <= c.globalEnd);
  if (exact) {
    return exact;
  }
  let bestOverlap = 0;
  let bestChunk: SourceChunk | undefined;
  for (const c of chunks) {
    const overlap = Math.min(c.globalEnd, end) - Math.max(c.globalStart, start);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestChunk = c;
    }
  }
  return bestChunk;
}

function parseChunkTimestampMs(raw: string | undefined): number {
  if (!raw) {
    return -1;
  }
  const iso = Date.parse(raw);
  if (Number.isFinite(iso)) {
    return iso;
  }
  const timeOnly = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([APap][Mm])?$/.exec(raw.trim());
  if (timeOnly) {
    let hours = Number.parseInt(timeOnly[1]!, 10);
    const mins = Number.parseInt(timeOnly[2]!, 10);
    const secs = timeOnly[3] ? Number.parseInt(timeOnly[3], 10) : 0;
    const ampm = timeOnly[4]?.toLowerCase();
    if (ampm === 'pm' && hours < 12) hours += 12;
    else if (ampm === 'am' && hours === 12) hours = 0;
    return ((hours * 60 + mins) * 60 + secs) * 1000;
  }
  return -1;
}

interface OffsetCandidate {
  origStart: number;
  origEnd: number;
  chunk: SourceChunk | undefined;
}

function selectBestOccurrence(
  candidates: readonly OffsetCandidate[],
  chunks: readonly SourceChunk[],
): OffsetCandidate {
  if (candidates.length <= 1 || chunks.length <= 1) {
    return candidates[0]!;
  }

  // Prefer the chronologically latest active chunk when a quote repeats across thread turns.
  const sorted = [...candidates].sort((a, b) => {
    const cA = a.chunk;
    const cB = b.chunk;
    const aFollow = cA?.sourceType === 'follow_up' ? 1 : 0;
    const bFollow = cB?.sourceType === 'follow_up' ? 1 : 0;
    if (aFollow !== bFollow) {
      return bFollow - aFollow;
    }
    const tA = parseChunkTimestampMs(cA?.timestamp);
    const tB = parseChunkTimestampMs(cB?.timestamp);
    if (tA !== -1 && tB !== -1 && tA !== tB) {
      return tB - tA;
    }
    const orderA = cA?.order ?? -1;
    const orderB = cB?.order ?? -1;
    if (orderA !== orderB) {
      return orderB - orderA;
    }
    return a.origStart - b.origStart;
  });

  return sorted[0]!;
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

    const occurrences: OffsetCandidate[] = [];
    let searchFrom = 0;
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

      occurrences.push({
        origStart: candStart,
        origEnd: candEnd,
        chunk: chunks.length > 0 ? findOwningChunk(candStart, candEnd, chunks) : undefined,
      });
      searchFrom = matchIndex + 1;
    }

    if (occurrences.length === 0) {
      if (matchedOnlyInDecoy) {
        // Ignore items whose only occurrence is inside a masked decoy/quoted/ignored span
        continue;
      }
      const hasRawIndex = haystack.indexOf(needle);
      downgradeCount += 1;
      verified.push({
        id: item.id,
        category: item.category,
        label: 'Missing',
        summary: item.summary,
        quote: null,
        source: 'llm',
        verifier_note:
          hasRawIndex === -1
            ? 'Downgraded: cited phrase was not found verbatim in original text.'
            : 'Downgraded: failed to map normalized quote back to original offsets.',
        ...decisionPart,
      });
      continue;
    }

    const chosen = selectBestOccurrence(occurrences, chunks);
    const exactSlice = originalText.slice(chosen.origStart, chosen.origEnd);

    const verifiedItem: VerifiedItem = {
      id: item.id,
      category: item.category,
      label: item.label,
      summary: item.summary,
      quote: exactSlice,
      start: chosen.origStart,
      end: chosen.origEnd,
      source: 'llm',
      ...(occurrences.length > 1 ? { occurrenceCount: occurrences.length } : {}),
      ...decisionPart,
    };

    verified.push(chunks.length > 0 ? attachChunkProvenance(verifiedItem, chunks) : verifiedItem);
  }

  return { items: verified, downgradeCount };
}
