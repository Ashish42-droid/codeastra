import type { KeyDecisionId, KeyDecisionStatus, VerifiedItem } from '@/backend/schemas/brief';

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
}

function downgradeConflictingSlotItems(items: VerifiedItem[]): void {
  const deadlineConfirmed = items.filter(
    (item) => item.decisionKey === 'deadline' && item.label === 'Confirmed',
  );
  const deadlineUnclear = items.filter(
    (item) => item.decisionKey === 'deadline' && item.label === 'Unclear',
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
    (item) => item.decisionKey === 'budget' && item.label === 'Confirmed',
  );
  const distinctBudgets = new Set(
    budgetConfirmed.map((i) => (i.quote ?? i.summary).toLowerCase().trim()),
  );
  const hasMilestoneCue = budgetConfirmed.some((i) =>
    /(?:deposit|milestone|phase|upfront)/i.test(`${i.summary} ${i.quote ?? ''}`),
  );
  if (distinctBudgets.size >= 2 && !hasMilestoneCue) {
    const listedBudgets = Array.from(distinctBudgets).slice(0, 4).join(', ');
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

/**
 * Checks all 10 mandatory key decisions against merged findings.
 * Anything not covered by a Confirmed item emits a Missing finding and marks the decision unconfirmed.
 */
export function checkGaps(mergedItems: readonly VerifiedItem[]): GapCheckResult {
  const items: VerifiedItem[] = mergedItems.map((item) => {
    const inferred = inferDecisionKey(item);
    if (inferred && !item.decisionKey) {
      return { ...item, decisionKey: inferred };
    }
    return { ...item };
  });

  downgradeConflictingSlotItems(items);

  const decisions: KeyDecisionStatus[] = [];

  for (const spec of KEY_DECISIONS) {
    const matching = items.filter((item) => item.decisionKey === spec.key);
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

  return { items, decisions };
}
