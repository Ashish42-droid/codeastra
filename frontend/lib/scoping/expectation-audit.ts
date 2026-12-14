import type { AnalyzeResponse, KeyDecisionId } from '../api/brief-contract';

export interface ExpectationDivergencePair {
  id: string;
  slotLabel: string;
  clientAssumes: string;
  engineeringProof: string;
  severity: 'high' | 'medium' | 'low';
}

export interface ExpectationAuditResult {
  exposurePct: number;
  confirmedCount: number;
  totalDecisions: number;
  sealedSlotsCount: number;
  vagueSignals: string[];
  deliverableSummary: string;
  decoyTelemetry: {
    maskedCount: number;
    reasons: string[];
  };
  divergencePairs: ExpectationDivergencePair[];
}

const VAGUE_ILLUSION_MAP: Array<{
  pattern: RegExp;
  clientAssumes: (quote: string) => string;
  engineeringProof: (ctx: {
    confirmedKeys: ReadonlySet<KeyDecisionId>;
    sealedSlotsCount: number;
  }) => string;
}> = [
  {
    pattern:
      /\b(?:modern|clean|sleek|minimal|minimalist|aesthetic|beautiful|stunning|fresh|cool)\b/i,
    clientAssumes: (q) => `Client imagines bespoke typography, motion & design system ("${q}").`,
    engineeringProof: () =>
      '0 verified Figma links, 0 brand guidelines, 0 UI component specs confirmed.',
  },
  {
    pattern: /\b(?:quickly|asap|fast|soon|urgent|urgently|immediately|rush)\b/i,
    clientAssumes: (q) => `Client expects rapid multi-day turnaround ("${q}").`,
    engineeringProof: ({ confirmedKeys }) =>
      confirmedKeys.has('content_provider')
        ? '0 calendar target dates locked; urgency phrasing is unverifiable for scheduling.'
        : '0 calendar target dates locked and content handoff owner still Missing.',
  },
  {
    pattern: /\b(?:simple|easy|basic|standard|regular)\b/i,
    clientAssumes: (q) => `Client thinks "${q}" needs minimal effort despite hidden edge cases.`,
    engineeringProof: ({ confirmedKeys }) =>
      confirmedKeys.has('scope_pages')
        ? 'No acceptance criteria or out-of-scope exclusions confirmed to bound edge cases.'
        : 'No explicit screen count or out-of-scope boundaries quoted yet.',
  },
  {
    pattern: /\b(?:flexible|scalable|modular|future-?proof|enterprise|robust)\b/i,
    clientAssumes: (q) =>
      `Client imagines multi-tenant extensibility & plugin hooks implied by "${q}".`,
    engineeringProof: ({ confirmedKeys }) =>
      confirmedKeys.has('platform_tech')
        ? 'Platform noted, but traffic SLA, integrations & extension boundaries remain unquoted.'
        : '0 architecture specs, traffic SLAs, or hosting boundaries locked.',
  },
  {
    pattern:
      /\b(?:user-?friendly|intuitive|seamless|polished|professional|nice|good|high-?quality)\b/i,
    clientAssumes: (q) =>
      `Client expects finished UX copy, empty states & mobile ergonomics under "${q}".`,
    engineeringProof: () =>
      '0 wireframe states, 0 error-handling rules, and 0 subjective sign-off checks locked.',
  },
  {
    pattern: /\b(?:affordable|reasonable|fair|budget-?friendly|cheap)\b/i,
    clientAssumes: (q) =>
      `Client assumes a low nominal fee covers full wish-list expectations ("${q}").`,
    engineeringProof: ({ confirmedKeys }) =>
      confirmedKeys.has('budget')
        ? 'Cost cap stated separately, yet feature tradeoffs against budget remain unconfirmed.'
        : '0 numeric currency ceilings or milestone payment caps confirmed.',
  },
  {
    pattern: /\b(?:responsive|mobile-?friendly|all devices)\b/i,
    clientAssumes: (q) => `Client expects tuned desktop, tablet & mobile app-like parity ("${q}").`,
    engineeringProof: () =>
      '0 target breakpoints, browser support tiers, or native app exclusions confirmed.',
  },
  {
    pattern: /\b(?:everything|complete|all features|full|custom|etc\.?|and more)\b/i,
    clientAssumes: (q) => `Client expects unbounded end-to-end delivery covering "${q}".`,
    engineeringProof: ({ sealedSlotsCount }) =>
      `Unbounded wish-list phrasing alongside ${sealedSlotsCount} unresolved scoping decisions.`,
  },
];

const MISSING_SLOT_DIVERGENCE: Partial<
  Record<
    KeyDecisionId,
    { severity: 'high' | 'medium' | 'low'; clientAssumes: string; engineeringProof: string }
  >
> = {
  definition_of_done: {
    severity: 'high',
    clientAssumes: 'Client assumes "done" means infinite polish until subjective sign-off.',
    engineeringProof: 'Definition of Done is Sealed TBC — 0 measurable acceptance checks locked.',
  },
  scope_pages: {
    severity: 'high',
    clientAssumes: 'Client may assume all secondary views & admin flows are included.',
    engineeringProof: 'Scope & Page Count is Sealed TBC — exact screen count unquoted.',
  },
  budget: {
    severity: 'high',
    clientAssumes: 'Client expects full build without an approved cost ceiling.',
    engineeringProof: 'Budget & Constraints is Sealed TBC — 0 verified currency limits.',
  },
  content_provider: {
    severity: 'medium',
    clientAssumes: 'Client often assumes the engineering team writes copy & sources photos.',
    engineeringProof: 'Content & Asset Provider is Sealed TBC — no copy/asset owner confirmed.',
  },
  revision_rounds: {
    severity: 'low',
    clientAssumes: 'Client expects ongoing tweaks after each staging preview.',
    engineeringProof: 'Revision Rounds is Sealed TBC — 0 numerical iteration caps set.',
  },
};

const SLOT_EXPOSURE_WEIGHT: Record<KeyDecisionId, number> = {
  scope_pages: 12,
  core_features: 12,
  deadline: 12,
  budget: 12,
  definition_of_done: 10,
  content_provider: 8,
  audience: 7,
  platform_tech: 7,
  revision_rounds: 5,
  payment_ownership: 5,
};

/**
 * Computes deterministic Slot-by-Slot Divergence Pairs, Unscoped Assumption Exposure %,
 * and direct backend Decoy Shield telemetry from AnalyzeResponse.
 */
export function buildExpectationAudit(analysis: AnalyzeResponse): ExpectationAuditResult {
  const activeItems = analysis.items.filter((i) => !i.supersededBy);
  const deliverableQuotes = Array.from(
    new Set(
      activeItems
        .filter((i) => i.category === 'deliverable' && i.quote)
        .map((i) => i.quote as string),
    ),
  ).slice(0, 3);

  const vagueSignals = Array.from(
    new Set([
      ...analysis.vagueTerms.map((v) => v.quote),
      ...activeItems.filter((i) => i.label === 'Unclear' && i.quote).map((i) => i.quote as string),
    ]),
  );

  const sealedSlotsCount = analysis.clarity.decisions.filter(
    (d) => d.status !== 'confirmed',
  ).length;
  const confirmedKeys = new Set<KeyDecisionId>(
    analysis.clarity.decisions.filter((d) => d.status === 'confirmed').map((d) => d.key),
  );

  const divergencePairs: ExpectationDivergencePair[] = [];

  for (const quote of vagueSignals.slice(0, 3)) {
    const matched = VAGUE_ILLUSION_MAP.find((m) => m.pattern.test(quote));
    divergencePairs.push({
      id: `vague-${quote}`,
      slotLabel: `Ambiguous Phrase: "${quote}"`,
      clientAssumes: matched
        ? matched.clientAssumes(quote)
        : `Client expects a specific outcome implied by "${quote}".`,
      engineeringProof: matched
        ? matched.engineeringProof({ confirmedKeys, sealedSlotsCount })
        : 'Flagged Unclear by verifyQuotes() — requires concrete client wording.',
      severity: 'high',
    });
  }

  for (const decision of analysis.clarity.decisions) {
    if (decision.status === 'confirmed') continue;
    const spec = MISSING_SLOT_DIVERGENCE[decision.key];
    if (spec) {
      divergencePairs.push({
        id: `slot-${decision.key}`,
        slotLabel: `${decision.label} (${decision.status === 'unclear' ? 'Unclear' : 'Missing'})`,
        clientAssumes: spec.clientAssumes,
        engineeringProof: spec.engineeringProof,
        severity: spec.severity,
      });
    }
  }

  const missingExposure = analysis.clarity.decisions
    .filter((d) => d.status !== 'confirmed')
    .reduce((sum, d) => sum + (SLOT_EXPOSURE_WEIGHT[d.key] ?? 6), 0);

  const penaltyExposure =
    Math.min(18, vagueSignals.length * 4) +
    Math.min(15, analysis.feasibilityWarnings.length * 6 + analysis.downgradeCount * 5);

  const exposurePct = Math.min(100, missingExposure + penaltyExposure);

  const decoyTelemetry = analysis.decoySummary ?? {
    maskedCount: 0,
    reasons: [],
  };

  return {
    exposurePct,
    confirmedCount: analysis.clarity.confirmed,
    totalDecisions: analysis.clarity.total,
    sealedSlotsCount,
    vagueSignals,
    deliverableSummary:
      deliverableQuotes.length > 0
        ? `Broad intent: ${deliverableQuotes.join(' + ')}`
        : 'Open-ended product concept without locked build boundaries',
    decoyTelemetry,
    divergencePairs: divergencePairs.slice(0, 5),
  };
}
