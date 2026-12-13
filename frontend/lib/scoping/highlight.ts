import type { DecoySpan, VagueTermHit, VerifiedItem } from '../api/brief-contract';

export interface HighlightSegment {
  id: string;
  text: string;
  start: number;
  end: number;
  kind: 'plain' | 'confirmed' | 'unclear' | 'superseded' | 'decoy';
  itemIds: string[];
  primaryItem: VerifiedItem | null;
  vagueHit: VagueTermHit | null;
  decoyReason?: string | undefined;
  supersedingItem?: VerifiedItem | null | undefined;
}

function findMatchingVagueHit(
  start: number,
  end: number,
  vagueTerms: readonly VagueTermHit[],
): VagueTermHit | null {
  let best: VagueTermHit | null = null;
  for (const hit of vagueTerms) {
    if (hit.start < end && start < hit.end) {
      if (!best || hit.end - hit.start < best.end - best.start) {
        best = hit;
      }
    }
  }
  return best;
}

/**
 * Splits sourceText into non-overlapping segments covering every character in [0, sourceText.length).
 * Handles Decoy quarantine spans cleanly alongside active Confirmed/Unclear and Superseded spans
 * without shifting character offsets.
 */
export function buildHighlightedSegments(
  sourceText: string,
  items: readonly VerifiedItem[],
  vagueTerms: readonly VagueTermHit[],
  decoySpans: readonly DecoySpan[] = [],
): HighlightSegment[] {
  if (sourceText.length === 0) {
    return [];
  }

  const itemById = new Map(items.map((item) => [item.id, item]));

  const highlightable = items.filter(
    (item): item is VerifiedItem & { start: number; end: number } =>
      (item.label === 'Confirmed' || item.label === 'Unclear') &&
      typeof item.start === 'number' &&
      typeof item.end === 'number' &&
      item.start >= 0 &&
      item.end <= sourceText.length &&
      item.start < item.end,
  );

  const validDecoys = decoySpans.filter(
    (span) => span.start >= 0 && span.end <= sourceText.length && span.start < span.end,
  );

  if (highlightable.length === 0 && validDecoys.length === 0) {
    return [
      {
        id: `seg-0-${sourceText.length}`,
        text: sourceText,
        start: 0,
        end: sourceText.length,
        kind: 'plain',
        itemIds: [],
        primaryItem: null,
        vagueHit: null,
      },
    ];
  }

  const boundaries = new Set<number>([0, sourceText.length]);
  for (const item of highlightable) {
    boundaries.add(item.start);
    boundaries.add(item.end);
  }
  for (const decoy of validDecoys) {
    boundaries.add(decoy.start);
    boundaries.add(decoy.end);
  }
  const sorted = Array.from(boundaries).sort((a, b) => a - b);

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i]!;
    const end = sorted[i + 1]!;
    if (start >= end) {
      continue;
    }

    const decoyCovering = validDecoys.filter((span) => span.start <= start && span.end >= end);
    if (decoyCovering.length > 0) {
      const reasons = Array.from(new Set(decoyCovering.map((d) => d.reason))).join(' + ');
      segments.push({
        id: `seg-${start}-${end}`,
        text: sourceText.slice(start, end),
        start,
        end,
        kind: 'decoy',
        itemIds: [],
        primaryItem: null,
        vagueHit: null,
        decoyReason: reasons,
      });
      continue;
    }

    const covering = highlightable.filter((item) => item.start <= start && item.end >= end);
    if (covering.length === 0) {
      segments.push({
        id: `seg-${start}-${end}`,
        text: sourceText.slice(start, end),
        start,
        end,
        kind: 'plain',
        itemIds: [],
        primaryItem: null,
        vagueHit: null,
      });
      continue;
    }

    const activeCovering = covering.filter((item) => !item.supersededBy);
    if (activeCovering.length === 0) {
      const supersededItem =
        covering.slice().sort((a, b) => a.end - a.start - (b.end - b.start))[0] ?? null;
      const supersedingItem = supersededItem?.supersededBy
        ? (itemById.get(supersededItem.supersededBy) ?? null)
        : null;
      segments.push({
        id: `seg-${start}-${end}`,
        text: sourceText.slice(start, end),
        start,
        end,
        kind: 'superseded',
        itemIds: covering.map((item) => item.id),
        primaryItem: supersededItem,
        vagueHit: null,
        supersedingItem,
      });
      continue;
    }

    const unclearCovering = activeCovering.filter((item) => item.label === 'Unclear');
    const candidatePool = unclearCovering.length > 0 ? unclearCovering : activeCovering;
    const primaryItem =
      candidatePool.slice().sort((a, b) => a.end - a.start - (b.end - b.start))[0] ?? null;

    const kind: 'confirmed' | 'unclear' = unclearCovering.length > 0 ? 'unclear' : 'confirmed';
    const matchedVague =
      findMatchingVagueHit(start, end, vagueTerms) ??
      (primaryItem && primaryItem.label === 'Unclear' && primaryItem.why_vague
        ? {
            id: `vague-${primaryItem.id}`,
            term: primaryItem.quote ?? sourceText.slice(start, end),
            quote: primaryItem.quote ?? sourceText.slice(start, end),
            start,
            end,
            category: primaryItem.category,
            why_vague: primaryItem.why_vague,
            what_to_ask:
              primaryItem.what_to_ask ??
              `Could you define concrete acceptance details for "${primaryItem.quote ?? sourceText.slice(start, end)}"?`,
          }
        : null);

    segments.push({
      id: `seg-${start}-${end}`,
      text: sourceText.slice(start, end),
      start,
      end,
      kind,
      itemIds: covering.map((item) => item.id),
      primaryItem,
      vagueHit: matchedVague,
    });
  }

  return segments;
}
