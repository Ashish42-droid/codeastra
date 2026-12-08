import type { ClaritySummary, KeyDecisionStatus } from '@/backend/schemas/brief';

/**
 * Computes an explainable clarity count strictly from confirmed key decisions.
 */
export function computeClarityScore(decisions: readonly KeyDecisionStatus[]): ClaritySummary {
  const confirmed = decisions.filter((d) => d.status === 'confirmed').length;
  const total = 10 as const;

  return {
    confirmed,
    total,
    label: `${confirmed} of ${total} key decisions confirmed`,
    decisions: [...decisions],
  };
}
