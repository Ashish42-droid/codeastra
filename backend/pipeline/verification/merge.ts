import type { VagueTermHit, VerifiedItem } from '../../schemas/brief';
import { isNegatedOrSpeculativeDecisionSpan } from './rule-engine';

function spanOverlapRatio(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const overlap = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
  if (overlap <= 0) {
    return 0;
  }
  const minLen = Math.max(1, Math.min(aEnd - aStart, bEnd - bStart));
  return overlap / minLen;
}

function spansOverlap(a: VerifiedItem, b: VerifiedItem): boolean {
  if (
    a.start === undefined ||
    a.end === undefined ||
    b.start === undefined ||
    b.end === undefined
  ) {
    return false;
  }
  return a.start < b.end && b.start < a.end;
}

/**
 * Merges deterministic rule findings with quote-verified LLM findings.
 * Deduplicates overlapping spans and ensures rule vague-term explanations take priority
 * whenever an LLM span overlaps a deterministic vague term.
 */
export function mergeFindings(
  ruleItems: readonly VerifiedItem[],
  llmItems: readonly VerifiedItem[],
  vagueTerms: readonly VagueTermHit[],
  sourceText?: string,
): VerifiedItem[] {
  const ruleUnclear: VerifiedItem[] = ruleItems
    .filter((item) => item.label === 'Unclear')
    .map((item) => ({ ...item }));
  const ruleConfirmed = ruleItems.filter((item) => item.label === 'Confirmed');

  const merged: VerifiedItem[] = [...ruleUnclear];

  // Process LLM items first so rich semantic summaries and decisionKeys are kept,
  // while protecting against vague phrases slipping through as Confirmed.
  for (const llmItem of llmItems) {
    if (llmItem.label === 'Missing') {
      const dupMissing = merged.some(
        (existing) =>
          existing.label === 'Missing' &&
          ((llmItem.decisionKey && existing.decisionKey === llmItem.decisionKey) ||
            existing.summary.toLowerCase() === llmItem.summary.toLowerCase()),
      );
      if (!dupMissing) {
        merged.push(llmItem);
      }
      continue;
    }

    const llmStart = llmItem.start;
    const llmEnd = llmItem.end;
    if (llmStart === undefined || llmEnd === undefined) {
      merged.push(llmItem);
      continue;
    }

    // Drop negated/rejected or speculative LLM Confirmed claims on budget/deadline spans
    if (
      sourceText &&
      llmItem.label === 'Confirmed' &&
      (llmItem.decisionKey === 'budget' ||
        llmItem.decisionKey === 'deadline' ||
        llmItem.category === 'date') &&
      isNegatedOrSpeculativeDecisionSpan(sourceText, llmStart, llmEnd)
    ) {
      continue;
    }

    const overlappingVague = ruleUnclear.find((vague) => spansOverlap(llmItem, vague));
    if (overlappingVague) {
      const overlap = spanOverlapRatio(
        llmStart,
        llmEnd,
        overlappingVague.start ?? 0,
        overlappingVague.end ?? 0,
      );
      // If the LLM span mostly repeats a vague term, keep the richer rule explanation.
      if (overlap >= 0.7 || llmItem.label === 'Unclear') {
        if (!overlappingVague.decisionKey && llmItem.decisionKey) {
          overlappingVague.decisionKey = llmItem.decisionKey;
        }
        continue;
      }

      // If an LLM Confirmed span wraps a vague modifier (e.g. "modern website"),
      // downgrade that span to Unclear and attach the vague explanation unless covered cleanly.
      if (llmItem.label === 'Confirmed') {
        merged.push({
          ...llmItem,
          label: 'Unclear',
          ...(overlappingVague.why_vague ? { why_vague: overlappingVague.why_vague } : {}),
          ...(overlappingVague.what_to_ask ? { what_to_ask: overlappingVague.what_to_ask } : {}),
        });
        continue;
      }
    }

    // Check overlap with existing merged items of the same label
    const sameLabelDup = merged.find(
      (existing) =>
        existing.label === llmItem.label &&
        existing.start !== undefined &&
        existing.end !== undefined &&
        spanOverlapRatio(existing.start, existing.end, llmStart, llmEnd) >= 0.6,
    );
    if (sameLabelDup) {
      if (!sameLabelDup.decisionKey && llmItem.decisionKey) {
        sameLabelDup.decisionKey = llmItem.decisionKey;
      }
      continue;
    }

    // Attach lexicon metadata if quote happens to match a vague term string
    const matchedVague = vagueTerms.find(
      (vt) => spanOverlapRatio(vt.start, vt.end, llmStart, llmEnd) >= 0.7,
    );
    if (matchedVague && llmItem.label === 'Unclear') {
      merged.push({
        ...llmItem,
        why_vague: llmItem.why_vague ?? matchedVague.why_vague,
        what_to_ask: llmItem.what_to_ask ?? matchedVague.what_to_ask,
      });
    } else {
      merged.push(llmItem);
    }
  }

  // Add deterministic Confirmed rule matches not already covered by an LLM span
  for (const rItem of ruleConfirmed) {
    const rStart = rItem.start;
    const rEnd = rItem.end;
    if (rStart === undefined || rEnd === undefined) {
      continue;
    }
    const covered = merged.find(
      (existing) =>
        existing.start !== undefined &&
        existing.end !== undefined &&
        spanOverlapRatio(existing.start, existing.end, rStart, rEnd) >= 0.5,
    );
    if (covered) {
      if (!covered.decisionKey && rItem.decisionKey) {
        covered.decisionKey = rItem.decisionKey;
      }
      continue;
    }
    merged.push(rItem);
  }

  merged.sort((a, b) => {
    if (a.start !== undefined && b.start !== undefined) {
      return a.start - b.start;
    }
    if (a.start !== undefined) {
      return -1;
    }
    if (b.start !== undefined) {
      return 1;
    }
    return a.id.localeCompare(b.id);
  });

  return merged;
}
