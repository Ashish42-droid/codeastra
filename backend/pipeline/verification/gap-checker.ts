import type {
  ChronologicalOverride,
  FeasibilityWarning,
  KeyDecisionId,
  KeyDecisionStatus,
  SourceChunk,
  VerifiedItem,
} from '../../schemas/brief';
import { resolveChronologicalOverrides } from '../ingestion/source-chunks';

export interface KeyDecisionSpec {
  key: KeyDecisionId;
  label: string;
  missingSummary: string;
  defaultQuestion: string;
  riskIfUnanswered: string;
}

export const KEY_DECISIONS: readonly KeyDecisionSpec[] = [
  {
    key: 'scope_pages',
    label: 'Scope & Page Count',
    missingSummary: 'Page count, screens, or deliverables scope is not confirmed.',
    defaultQuestion:
      'Which exact pages, screens, or deliverables should be included in this release?',
    riskIfUnanswered: 'Builders and clients often expect very different project sizes and effort.',
  },
  {
    key: 'core_features',
    label: 'Core Features & User Actions',
    missingSummary: 'Specific features and user actions are not stated.',
    defaultQuestion:
      'What core actions must visitors or users be able to complete (forms, login, payments, search)?',
    riskIfUnanswered: 'Missing functional requirements lead to major mid-project scope creep.',
  },
  {
    key: 'content_provider',
    label: 'Content & Asset Provider',
    missingSummary: 'Who provides text copy, images, branding, and media is unspecified.',
    defaultQuestion:
      'Will you provide all copy, logo, and images, or should content creation be scoped separately?',
    riskIfUnanswered:
      'Projects routinely stall while waiting on unscheduled copy and brand assets.',
  },
  {
    key: 'deadline',
    label: 'Target Deadline',
    missingSummary: 'No confirmed target launch date or milestone schedule is given.',
    defaultQuestion:
      'What exact target launch date are you aiming for, and are there interim milestones?',
    riskIfUnanswered:
      'Without a real calendar date, delivery priority and resource planning remain guesswork.',
  },
  {
    key: 'definition_of_done',
    label: 'Definition of Done',
    missingSummary: 'Acceptance and sign-off criteria for final delivery are missing.',
    defaultQuestion:
      'What concrete checks or outcomes must pass for you to sign off on the finished project?',
    riskIfUnanswered:
      'Final handoff can drag into endless unpaid changes without shared acceptance rules.',
  },
  {
    key: 'budget',
    label: 'Budget & Constraints',
    missingSummary: 'No budget ceiling or pricing range is stated.',
    defaultQuestion:
      'What budget range have you allocated so we can match scope and complexity appropriately?',
    riskIfUnanswered:
      'Proposed architecture and polish may fall far outside commercial expectations.',
  },
  {
    key: 'audience',
    label: 'Target Audience',
    missingSummary: 'Target users or customer audience are not identified.',
    defaultQuestion:
      'Who is the primary audience or user role for this product, and how will they find or use it?',
    riskIfUnanswered: 'Design tone, onboarding, and information hierarchy lack user grounding.',
  },
  {
    key: 'platform_tech',
    label: 'Platform, Tech & Hosting',
    missingSummary: 'Preferred tech stack, CMS, or hosting environment is not specified.',
    defaultQuestion:
      'Do you require a specific platform, CMS, or hosting account, or can we recommend one?',
    riskIfUnanswered:
      'Late platform constraints can force rework or unexpected hosting and licence costs.',
  },
  {
    key: 'revision_rounds',
    label: 'Revision Rounds',
    missingSummary: 'Number of included feedback or revision rounds is unspecified.',
    defaultQuestion:
      'How many feedback and revision rounds should be included before additional changes are billed?',
    riskIfUnanswered:
      'Open-ended revisions turn fixed-scope work into indefinite unpaid iterations.',
  },
  {
    key: 'payment_ownership',
    label: 'Payment & Ownership',
    missingSummary: 'Payment milestones and IP/repository ownership transfer are unstated.',
    defaultQuestion:
      'What payment schedule (deposit/milestones) and final code/domain ownership handoff do you expect?',
    riskIfUnanswered: 'Ambiguous payment triggers and account ownership cause friction at launch.',
  },
];

export function inferDecisionKey(item: VerifiedItem): KeyDecisionId | undefined {
  if (item.decisionKey) {
    return item.decisionKey;
  }
  if (
    item.category === 'constraint' &&
    /^(?:(?:v1\s+)?scope\s+(?:exclusions|restrictions)|out\s+of\s+scope)\s+confirmed:/i.test(
      item.summary,
    )
  ) {
    return undefined;
  }
  const text = `${item.summary} ${item.quote ?? ''}`.toLowerCase();

  if (
    item.category === 'date' ||
    /\b(deadline|launch date|due date|timeline|schedule|weeks?|months?|days?)\b/.test(text)
  ) {
    return 'deadline';
  }
  if (/\b(budget|cost|price|pricing|fee|usd|eur|inr|\$|€|£|₹)\b/.test(text)) {
    return 'budget';
  }
  if (/\b(pages?|screens?|sections?|sitemap|how many)\b/.test(text)) {
    return 'scope_pages';
  }
  if (
    item.category === 'feature' ||
    /\b(feature|form|checkout|cart|auth|login|search|filter|booking|dashboard|cms)\b/.test(text)
  ) {
    return 'core_features';
  }
  if (/\b(content|copy|images?|photos?|logo|brand|assets?|videos?)\b/.test(text)) {
    return 'content_provider';
  }
  if (/\b(done|acceptance|sign[- ]?off|testing|qa|criteria|launch checklist)\b/.test(text)) {
    return 'definition_of_done';
  }
  if (/\b(audience|users?|customers?|visitors?|b2b|b2c|demographic)\b/.test(text)) {
    return 'audience';
  }
  if (
    /\b(hosting|domain|wordpress|shopify|webflow|react|next\.js|vercel|aws|ios|android|stack|cms|platform)\b/.test(
      text,
    )
  ) {
    return 'platform_tech';
  }
  if (/\b(revisions?|iterations?|feedback rounds?)\b/.test(text)) {
    return 'revision_rounds';
  }
  if (/\b(payment|deposit|milestone|invoice|ownership|ip|source code|repo)\b/.test(text)) {
    return 'payment_ownership';
  }
  return undefined;
}

export interface GapCheckResult {
  items: VerifiedItem[];
  decisions: KeyDecisionStatus[];
  overrides: ChronologicalOverride[];
  feasibilityWarnings: FeasibilityWarning[];
}

function downgradeConflictingSlotItems(items: VerifiedItem[]): void {
  const deadlineConfirmed = items.filter(
    (item) => item.decisionKey === 'deadline' && item.label === 'Confirmed' && !item.supersededBy,
  );
  const deadlineUnclear = items.filter(
    (item) => item.decisionKey === 'deadline' && item.label === 'Unclear' && !item.supersededBy,
  );
  const distinctDates = new Set(
    deadlineConfirmed.map((i) => (i.quote ?? i.summary).toLowerCase().trim()),
  );

  // Flag contradictory timelines when >= 3 distinct dates appear or >= 2 dates compete with vague timing ("ASAP")
  if (distinctDates.size >= 3 || (distinctDates.size >= 2 && deadlineUnclear.length > 0)) {
    const listedQuotes = Array.from(distinctDates).slice(0, 4).join(', ');
    for (const item of deadlineConfirmed) {
      item.label = 'Unclear';
      item.why_vague = `Multiple or conflicting timing references (${listedQuotes}) appear in the same request; confirm one final deadline.`;
      item.what_to_ask =
        'Which single target launch date applies across your request (conflicting dates were mentioned)?';
      item.verifier_note =
        'Downgraded from Confirmed to Unclear due to conflicting timeline signals.';
    }
  }

  const budgetConfirmed = items.filter(
    (item) => item.decisionKey === 'budget' && item.label === 'Confirmed' && !item.supersededBy,
  );
  const normalizedBudgetTokens = budgetConfirmed.map((i) => {
    const raw = (i.quote ?? i.summary).trim();
    const parsed = normalizeBudgetAmountUsd(raw);
    return parsed ? `usd:${parsed.usd}` : `raw:${raw.toLowerCase()}`;
  });
  const distinctBudgets = new Set(normalizedBudgetTokens);
  const hasMilestoneCue = budgetConfirmed.some((i) =>
    /(?:deposit|milestone|phase|upfront)/i.test(`${i.summary} ${i.quote ?? ''}`),
  );
  if (distinctBudgets.size >= 2 && !hasMilestoneCue) {
    const listedBudgets = Array.from(
      new Set(
        budgetConfirmed.map((i) => {
          const raw = (i.quote ?? i.summary).trim();
          const parsed = normalizeBudgetAmountUsd(raw);
          return parsed ? `${raw} (~$${parsed.usd} USD)` : raw;
        }),
      ),
    )
      .slice(0, 4)
      .join(', ');
    for (const item of budgetConfirmed) {
      item.label = 'Unclear';
      item.why_vague = `Conflicting budget figures (${listedBudgets}) appear in the same request without milestone context.`;
      item.what_to_ask = 'Which final total budget ceiling applies to this project scope?';
      item.verifier_note =
        'Downgraded from Confirmed to Unclear due to conflicting budget figures.';
    }
  }
}

function deliverableFamily(quote: string): string {
  const q = quote.toLowerCase();
  if (/(?:android|ios|mobile)\s+app/.test(q)) {
    return 'mobile-app';
  }
  if (/(?:dashboard|web portal|saas platform|web app|rest api)/.test(q)) {
    return 'application-or-portal';
  }
  if (/e-?commerce|online store/.test(q)) {
    return 'commerce-store';
  }
  return 'marketing-or-content-site';
}

/**
 * Checks whether a single request bundles multiple distinct product types with an undivided scope.
 */
export function collectScopeWarnings(items: readonly VerifiedItem[]): string[] {
  const deliverableItems = items.filter(
    (i) =>
      !i.supersededBy &&
      i.category === 'deliverable' &&
      i.label === 'Confirmed' &&
      i.decisionKey !== 'scope_pages' &&
      (i.quote?.trim().length ?? 0) <= 45,
  );
  const families = new Set(deliverableItems.map((i) => deliverableFamily(i.quote ?? '')));
  const uniqueQuotes = Array.from(
    new Set(deliverableItems.map((i) => (i.quote ?? '').trim().toLowerCase()).filter(Boolean)),
  );

  if (families.size >= 2) {
    return [
      `Multiple distinct deliverables (${uniqueQuotes.join(', ')}) appear in one request; confirm per-deliverable scope, priorities, and budget split.`,
    ];
  }
  return [];
}

const CURRENCY_USD_RATES: Record<string, number> = {
  USD: 1,
  $: 1,
  DOLLAR: 1,
  DOLLARS: 1,
  BUCK: 1,
  BUCKS: 1,
  EUR: 1.08,
  '€': 1.08,
  GBP: 1.27,
  '£': 1.27,
  INR: 0.012,
  RS: 0.012,
  '₹': 0.012,
  RUPEE: 0.012,
  RUPEES: 0.012,
};

function suffixScaleFactor(rawSuffix: string | undefined): number {
  if (!rawSuffix) {
    return 1;
  }
  const s = rawSuffix.toLowerCase();
  if (s === 'k') return 1_000;
  if (s === 'm' || s === 'million') return 1_000_000;
  if (s === 'l' || s.startsWith('lakh') || s.startsWith('lac')) return 100_000;
  if (s === 'cr' || s.startsWith('crore')) return 10_000_000;
  return 1;
}

export function normalizeBudgetAmountUsd(
  raw: string,
): { usd: number; quote: string; isInr: boolean; rawAmount: number } | null {
  const cleaned = raw.trim();
  const match =
    /(?:(USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(lakhs?|lacs?|crores?|cr|million|[kmL])?|(\d[\d,]*(?:\.\d{1,2})?)\s*(lakhs?|lacs?|crores?|cr|million|[kmL])?\s*(USD|EUR|GBP|INR|Rs\.?|dollars?|rupees?|bucks)?)/i.exec(
      cleaned,
    );
  if (!match) {
    return null;
  }
  const suffixRaw = (match[3] ?? match[5] ?? '').toLowerCase();
  const rawCurrency = (match[1] ?? match[6] ?? '').replace(/\./g, '').toUpperCase();
  if (!rawCurrency && !suffixRaw) {
    return null;
  }
  const numStr = (match[2] ?? match[4] ?? '0').replace(/,/g, '');
  const qty = Number.parseFloat(numStr);
  if (!Number.isFinite(qty) || qty <= 0) {
    return null;
  }
  const rawAmount = qty * suffixScaleFactor(suffixRaw);

  const isInr =
    rawCurrency.startsWith('INR') ||
    rawCurrency.startsWith('RS') ||
    rawCurrency === '₹' ||
    rawCurrency.startsWith('RUPEE') ||
    suffixRaw === 'l' ||
    suffixRaw.startsWith('lakh') ||
    suffixRaw.startsWith('lac') ||
    suffixRaw === 'cr' ||
    suffixRaw.startsWith('crore');
  const effectiveCurrency = rawCurrency || (isInr ? 'INR' : 'USD');
  const rate = CURRENCY_USD_RATES[effectiveCurrency] ?? 1;
  return {
    usd: Math.round(rawAmount * rate),
    quote: cleaned,
    isInr,
    rawAmount,
  };
}

function parseBudgetMicroThreshold(
  quote: string,
  isMultiPartOrLarge = false,
): { isMicro: boolean; quote: string } {
  const parsed = normalizeBudgetAmountUsd(quote);
  if (!parsed) {
    return { isMicro: false, quote: quote.trim() };
  }
  // Single-deliverable MVPs use a strict micro-budget floor (< ₹15,000 INR / < $250 USD);
  // multi-part or large-screen builds flag higher floors (< ₹25,000 INR / < $1,500 USD).
  const isMicro = parsed.isInr
    ? parsed.rawAmount < (isMultiPartOrLarge ? 25_000 : 15_000)
    : parsed.usd < (isMultiPartOrLarge ? 1_500 : 250);
  return { isMicro, quote: parsed.quote };
}

function parseScopePageCount(quote: string): number {
  const match = /\b(\d+)\s+(?:pages?|screens?|views?|sections?)\b/i.exec(quote);
  if (!match) {
    return 0;
  }
  const n = Number.parseInt(match[1]!, 10);
  return Number.isFinite(n) ? n : 0;
}

function parseRelativeTightDays(quote: string): number | null {
  const rel = /\b(?:in|within)\s+(\d+)\s+(days?|weeks?|months?)\b/i.exec(quote);
  if (rel) {
    const qty = Number.parseInt(rel[1]!, 10);
    const unit = rel[2]!.toLowerCase();
    if (!Number.isFinite(qty)) {
      return null;
    }
    if (unit.startsWith('day')) {
      return qty;
    }
    if (unit.startsWith('week')) {
      return qty * 7;
    }
    if (unit.startsWith('month')) {
      return qty * 30;
    }
  }
  if (/\bnext\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week)\b/i.test(quote)) {
    return 7;
  }
  return null;
}

/**
 * Relational cross-slot feasibility rules across Scope x Budget x Timeline x Content Ownership.
 */
export function checkFeasibilityMatrix(
  items: readonly VerifiedItem[],
  decisions: readonly KeyDecisionStatus[],
): FeasibilityWarning[] {
  const activeConfirmed = items.filter((i) => i.label === 'Confirmed' && !i.supersededBy);
  const decisionMap = new Map<KeyDecisionId, KeyDecisionStatus>(decisions.map((d) => [d.key, d]));
  const warnings: FeasibilityWarning[] = [];

  const deliverableItems = activeConfirmed.filter(
    (i) => i.category === 'deliverable' && i.decisionKey !== 'scope_pages',
  );
  const deliverableFamilies = new Set(
    deliverableItems.map((i) => deliverableFamily(i.quote ?? '')),
  );
  const hasComplexDeliverable = deliverableItems.some((i) =>
    /(?:e-?commerce|online store|mobile app|ios app|android app|saas platform|web portal|dashboard|rest api)/i.test(
      i.quote ?? i.summary,
    ),
  );

  const scopeItems = activeConfirmed.filter((i) => i.decisionKey === 'scope_pages');
  const maxPages = scopeItems.reduce(
    (max, item) => Math.max(max, parseScopePageCount(item.quote ?? item.summary)),
    0,
  );

  const isMultiPartOrLarge = deliverableFamilies.size >= 2 || maxPages >= 12;
  const budgetItems = activeConfirmed.filter((i) => i.decisionKey === 'budget');
  const microBudgetEntries = budgetItems
    .map((item) => ({
      item,
      threshold: parseBudgetMicroThreshold(item.quote ?? item.summary, isMultiPartOrLarge),
    }))
    .filter((entry) => entry.threshold.isMicro);

  // 1. Complex / multi-deliverable / large scope vs micro-budget
  if (microBudgetEntries.length > 0 && (isMultiPartOrLarge || hasComplexDeliverable)) {
    const scopeItemsMerged = [...deliverableItems, ...scopeItems];
    const scopeQuotes = scopeItemsMerged.map((i) => i.quote).filter((q): q is string => Boolean(q));
    const budgetQuotes = microBudgetEntries.map((b) => b.threshold.quote);
    const involvedIds = Array.from(
      new Set([...scopeItemsMerged.map((i) => i.id), ...microBudgetEntries.map((b) => b.item.id)]),
    );
    warnings.push({
      id: 'feas-scope-budget-mismatch',
      ruleId: 'scope-budget-mismatch',
      severity: 'high',
      title: 'Scope & budget mismatch risk',
      detail: `Complex or multi-part scope (${scopeQuotes.slice(0, 3).join(', ') || `${maxPages} pages`}) is paired with a constrained budget (${budgetQuotes.join(', ')}). Confirm phased MVP priorities or budget ceiling.`,
      involvedKeys: ['scope_pages', 'budget'],
      quotes: [...scopeQuotes.slice(0, 2), ...budgetQuotes.slice(0, 1)],
      itemIds: involvedIds,
    });
  }

  // 2 & 3. Tight timeline checks vs content_provider & scope
  const deadlineItems = activeConfirmed.filter((i) => i.decisionKey === 'deadline');
  const tightDaysList = deadlineItems
    .map((d) => ({ item: d, days: parseRelativeTightDays(d.quote ?? d.summary) }))
    .filter((x): x is { item: VerifiedItem; days: number } => x.days !== null && x.days <= 21);

  const contentStatus = decisionMap.get('content_provider')?.status;
  if (tightDaysList.length > 0 && (contentStatus === 'missing' || contentStatus === 'unclear')) {
    const dQuote = tightDaysList[0]!.item.quote ?? tightDaysList[0]!.item.summary;
    const contentIds = activeConfirmed
      .filter((i) => i.decisionKey === 'content_provider')
      .map((i) => i.id);
    warnings.push({
      id: 'feas-timeline-content',
      ruleId: 'timeline-without-content-owner',
      severity: 'high',
      title: 'Tight deadline without confirmed content owner',
      detail: `Target timeframe "${dQuote}" leaves <= 3 weeks, while Content & Asset Provider is ${contentStatus}. Confirm who supplies copy and media immediately.`,
      involvedKeys: ['deadline', 'content_provider'],
      quotes: [dQuote],
      itemIds: Array.from(new Set([tightDaysList[0]!.item.id, ...contentIds])),
    });
  }

  const veryTight = tightDaysList.filter((x) => x.days <= 14);
  if (
    veryTight.length > 0 &&
    (maxPages >= 8 || deliverableFamilies.size >= 2 || hasComplexDeliverable)
  ) {
    const dQuote = veryTight[0]!.item.quote ?? veryTight[0]!.item.summary;
    const scopeIds = [...deliverableItems, ...scopeItems].map((i) => i.id);
    const isSubWeek = veryTight.some((x) => x.days < 7);
    warnings.push({
      id: 'feas-timeline-scope',
      ruleId: 'timeline-scope-pressure',
      severity: isSubWeek ? 'high' : 'medium',
      title: 'Aggressive timeline for requested scope',
      detail: `Requested timeframe "${dQuote}" (${isSubWeek ? '< 1 week' : '<= 2 weeks'}) competes with multi-screen or application scope. Confirm launch MVP cutoffs.`,
      involvedKeys: ['deadline', 'scope_pages'],
      quotes: [dQuote],
      itemIds: Array.from(new Set([veryTight[0]!.item.id, ...scopeIds])),
    });
  }

  // 4. Static site-builder platform paired with mobile app or custom API/SaaS
  const platformItems = activeConfirmed.filter((i) => i.decisionKey === 'platform_tech');
  const staticSitePlatform = platformItems.find((i) =>
    /\b(?:wix|squarespace|webflow)\b/i.test(i.quote ?? i.summary),
  );
  const customBackendOrMobile = deliverableItems.find((i) =>
    /\b(?:mobile app|ios app|android app|rest api|saas platform)\b/i.test(i.quote ?? i.summary),
  );
  if (staticSitePlatform && customBackendOrMobile) {
    const pQuote = staticSitePlatform.quote ?? staticSitePlatform.summary;
    const dQuote = customBackendOrMobile.quote ?? customBackendOrMobile.summary;
    warnings.push({
      id: 'feas-platform-scope',
      ruleId: 'platform-scope-mismatch',
      severity: 'medium',
      title: 'Platform vs deliverable mismatch',
      detail: `Platform "${pQuote}" does not natively build "${dQuote}". Confirm separate stacks or revise platform choice.`,
      involvedKeys: ['platform_tech', 'scope_pages'],
      quotes: [pQuote, dQuote],
      itemIds: [staticSitePlatform.id, customBackendOrMobile.id],
    });
  }

  // 5. Large or complex scope missing BOTH revision rounds and definition of done
  // Skip when Budget, Target Deadline, and Core Features are all Confirmed without HIGH risks.
  const revisionStatus = decisionMap.get('revision_rounds')?.status;
  const doneStatus = decisionMap.get('definition_of_done')?.status;
  const hasConfirmedCorePillars =
    decisionMap.get('budget')?.status === 'confirmed' &&
    decisionMap.get('deadline')?.status === 'confirmed' &&
    decisionMap.get('core_features')?.status === 'confirmed' &&
    !warnings.some((w) => w.severity === 'high');
  if (
    !hasConfirmedCorePillars &&
    (maxPages >= 5 || deliverableFamilies.size >= 2 || hasComplexDeliverable) &&
    revisionStatus === 'missing' &&
    doneStatus === 'missing'
  ) {
    warnings.push({
      id: 'feas-unbounded-acceptance',
      ruleId: 'unbounded-acceptance-risk',
      severity: 'medium',
      title: 'Confirmed scope lacks revision cap & sign-off criteria',
      detail:
        'Multi-page or multi-deliverable scope is confirmed, but both Revision Rounds and Definition of Done remain Missing. Lock acceptance rules before quoting fixed-price.',
      involvedKeys: ['scope_pages', 'revision_rounds', 'definition_of_done'],
      quotes: scopeItems
        .map((s) => s.quote)
        .filter((q): q is string => Boolean(q))
        .slice(0, 2),
      itemIds: scopeItems.map((s) => s.id),
    });
  }

  return warnings;
}

/**
 * Checks all 10 mandatory key decisions against merged findings, resolves chronological
 * overrides across multi-turn chunks, applies contradiction & feasibility rules, and emits
 * Missing findings for any unsettled slot.
 */
export function checkGaps(
  mergedItems: readonly VerifiedItem[],
  chunks: readonly SourceChunk[] = [],
): GapCheckResult {
  const inferredItems: VerifiedItem[] = mergedItems.map((item) => {
    const inferred = inferDecisionKey(item);
    if (inferred && !item.decisionKey) {
      return { ...item, decisionKey: inferred };
    }
    return { ...item };
  });

  const { items, overrides } = resolveChronologicalOverrides(inferredItems, chunks);
  downgradeConflictingSlotItems(items);

  const decisions: KeyDecisionStatus[] = [];

  for (const spec of KEY_DECISIONS) {
    const matching = items.filter((item) => item.decisionKey === spec.key && !item.supersededBy);
    const confirmedItems = matching.filter((item) => item.label === 'Confirmed');
    const unclearItems = matching.filter((item) => item.label === 'Unclear');
    const missingItems = matching.filter((item) => item.label === 'Missing');

    if (confirmedItems.length > 0) {
      decisions.push({
        key: spec.key,
        label: spec.label,
        status: 'confirmed',
        summary: confirmedItems.map((i) => i.summary).join('; '),
      });
      continue;
    }

    if (missingItems.length === 0) {
      items.push({
        id: `gap-${spec.key}`,
        category: spec.key === 'deadline' ? 'date' : 'decision',
        label: 'Missing',
        summary: spec.missingSummary,
        quote: null,
        source: 'gap',
        decisionKey: spec.key,
      });
    }

    decisions.push({
      key: spec.key,
      label: spec.label,
      status: unclearItems.length > 0 ? 'unclear' : 'missing',
      summary:
        unclearItems.length > 0
          ? unclearItems.map((i) => i.summary).join('; ')
          : spec.missingSummary,
    });
  }

  const feasibilityWarnings = checkFeasibilityMatrix(items, decisions);

  return { items, decisions, overrides, feasibilityWarnings };
}
