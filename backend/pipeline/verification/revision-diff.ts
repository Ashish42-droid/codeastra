import type {
  ClaritySummary,
  DecisionTransition,
  FeasibilityWarning,
  KeyDecisionStatus,
  ScopeRevisionDiff,
  VerifiedItem,
} from '../../schemas/brief';

export interface RevisionDiffInput {
  fromVersion: number;
  toVersion: number;
  previousClarity: ClaritySummary;
  nextClarity: ClaritySummary;
  previousFeasibilityCount?: number;
  nextFeasibilityWarnings: readonly FeasibilityWarning[];
  previousQuestionCount?: number;
  nextQuestionCount: number;
  items: readonly VerifiedItem[];
}

/**
 * Computes a structured v1 -> v2 Scope Revision Diff between two analysis runs.
 */
export function computeScopeRevisionDiff(input: RevisionDiffInput): ScopeRevisionDiff {
  const prevByKey = new Map<string, KeyDecisionStatus>(
    input.previousClarity.decisions.map((d) => [d.key, d]),
  );

  const transitions: DecisionTransition[] = [];
  const contradictionNotes: string[] = [];

  for (const nextDecision of input.nextClarity.decisions) {
    const prevDecision = prevByKey.get(nextDecision.key);
    if (!prevDecision) {
      continue;
    }

    if (
      prevDecision.status !== nextDecision.status ||
      prevDecision.summary !== nextDecision.summary
    ) {
      const matchingItems = input.items.filter(
        (i) => i.decisionKey === nextDecision.key && !i.supersededBy,
      );
      const confirmedItem = matchingItems.find((i) => i.label === 'Confirmed');
      const unclearItem = matchingItems.find((i) => i.label === 'Unclear');

      let reason = nextDecision.summary;
      if (prevDecision.status !== 'confirmed' && nextDecision.status === 'confirmed') {
        reason = confirmedItem?.summary ?? `Confirmed ${nextDecision.label.toLowerCase()}.`;
      } else if (prevDecision.status === 'confirmed' && nextDecision.status === 'unclear') {
        reason =
          unclearItem?.why_vague ??
          unclearItem?.verifier_note ??
          'Downgraded to Unclear due to conflicting statements.';
        contradictionNotes.push(`${nextDecision.label}: ${reason}`);
      } else if (prevDecision.status === 'missing' && nextDecision.status === 'unclear') {
        reason =
          unclearItem?.why_vague ??
          'New wording was ambiguous and requires concrete client confirmation.';
      } else if (prevDecision.status === nextDecision.status) {
        // Only record same-status change if the confirmed evidence actually updated
        if (nextDecision.status !== 'confirmed') {
          continue;
        }
        reason = `Updated confirmed scope: ${confirmedItem?.summary ?? nextDecision.summary}`;
      }

      const evidenceQuote = confirmedItem?.quote ?? unclearItem?.quote ?? undefined;
      transitions.push({
        decisionKey: nextDecision.key,
        label: nextDecision.label,
        fromStatus: prevDecision.status,
        toStatus: nextDecision.status,
        reason,
        ...(evidenceQuote ? { evidenceQuote } : {}),
      });
    }
  }

  for (const fw of input.nextFeasibilityWarnings) {
    contradictionNotes.push(`${fw.title}: ${fw.detail}`);
  }

  const prevFeas = input.previousFeasibilityCount ?? 0;
  const prevQ = input.previousQuestionCount ?? input.nextQuestionCount;

  return {
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    previousConfirmed: input.previousClarity.confirmed,
    nextConfirmed: input.nextClarity.confirmed,
    clarityDelta: input.nextClarity.confirmed - input.previousClarity.confirmed,
    transitions,
    newFeasibilityFlags: input.nextFeasibilityWarnings.length - prevFeas,
    resolvedQuestions: Math.max(0, prevQ - input.nextQuestionCount),
    contradictionNotes: Array.from(new Set(contradictionNotes)),
  };
}
