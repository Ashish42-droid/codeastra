import type { VagueTermHit, VerifiedItem } from '../api/brief-contract';

export interface HighlightSegment {
  id: string;
  text: string;
  start: number;
  end: number;
  kind: 'plain' | 'confirmed' | 'unclear';
  itemIds: string[];
  primaryItem: VerifiedItem | null;
  vagueHit: VagueTermHit | null;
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
 * Handles overlapping Confirmed/Unclear spans cleanly, giving Unclear precedence so vague modifiers stay visible,
 * and preferring active (non-superseded) items over superseded turns.
 */
export function buildHighlightedSegments(
  sourceText: string,
  items: readonly VerifiedItem[],
  vagueTerms: readonly VagueTermHit[],
): HighlightSegment[] {
  if (sourceText.length === 0) {
    return [];
  }

  const highlightable = items.filter(
    (item): item is VerifiedItem & { start: number; end: number } =>
      (item.label === 'Confirmed' || item.label === 'Unclear') &&
      typeof item.start === 'number' &&
      typeof item.end === 'number' &&
      item.start >= 0 &&
      item.end <= sourceText.length &&
      item.start < item.end,
  );

  if (highlightable.length === 0) {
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
  const sorted = Array.from(boundaries).sort((a, b) => a - b);

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i]!;
    const end = sorted[i + 1]!;
    if (start >= end) {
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
    const poolBase = activeCovering.length > 0 ? activeCovering : covering;
    const unclearCovering = poolBase.filter((item) => item.label === 'Unclear');
    const candidatePool = unclearCovering.length > 0 ? unclearCovering : poolBase;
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
