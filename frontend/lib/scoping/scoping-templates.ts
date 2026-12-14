import type { BriefField, ClientQuestion, KeyDecisionId } from '../api/brief-contract';
import { parseEstimatedWeeks, parseNormalizedBudgetsUsd } from './iron-triangle';

export interface StarterBlueprint {
  id:
    | 'marketing-website'
    | 'saas-mvp'
    | 'ecommerce-store'
    | 'booking-portal'
    | 'portfolio-showcase'
    | 'mobile-mvp'
    | 'internal-ops-portal'
    | 'course-event-launch';
  name: string;
  tagline: string;
  typicalPages: string;
  typicalTimeline: string;
  budgetFloor: string;
  restrictions: readonly string[];
  draftAnswers: Partial<Record<KeyDecisionId, string>>;
  styleClarification: string;
}

export interface ChatbotConflictTip {
  id: string;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
}

export interface DependencyAdjustment {
  id: string;
  decisionKey: KeyDecisionId;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  suggestedTemplate?: string;
}

export const EXCLUSIONS_DRAFT_KEY = '__v1_exclusions__';

export const STARTER_BLUEPRINTS: readonly StarterBlueprint[] = [
  {
    id: 'marketing-website',
    name: 'Marketing & Brand Website',
    tagline: 'Lead-gen site for services, clinics, or B2B teams.',
    typicalPages: '5 pages',
    typicalTimeline: 'Within 4 weeks',
    budgetFloor: '$2,500 – $4,500',
    restrictions: [
      'No user login accounts, customer portal, or online payments in v1.',
      'Client delivers final brand copy and photos before week 2.',
    ],
    draftAnswers: {
      scope_pages: '5 pages: Home, About, Services, Pricing, Contact',
      core_features: 'Contact and quote request form with email notifications and spam checks',
      content_provider:
        'Client will provide all text copy, logo, and product photos before kickoff',
      deadline: 'Target launch within 4 weeks from kickoff with staging review in week 3',
      definition_of_done:
        'Done when all pages match approved Figma designs on mobile and desktop and form submissions deliver',
      budget: 'Budget is $3,500 fixed cap',
      audience: 'Target audience is B2B company buyers evaluating services and requesting demos',
      platform_tech: 'Build with Next.js and TypeScript hosted on Vercel',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership: '50% deposit upfront, 50% on launch; full Git repo transferred on payment',
    },
    styleClarification:
      'Editorial layout aligned with https://stripe.com/docs and https://linear.app references, mobile-first',
  },
  {
    id: 'saas-mvp',
    name: 'SaaS Web App MVP',
    tagline: 'Authenticated web app with dashboard and billing.',
    typicalPages: '8 screens',
    typicalTimeline: 'Within 8 weeks',
    budgetFloor: '$6,000 – $12,000',
    restrictions: [
      'No native iOS/Android apps or multi-currency enterprise invoicing in v1.',
      'Single-organization role model only (Admin + Member).',
    ],
    draftAnswers: {
      scope_pages:
        '8 screens: Sign Up, Login, Dashboard, Create Item, Detail View, Reports, Billing, Settings',
      core_features: 'Email login, role permissions, searchable data table, and profile settings',
      content_provider:
        'Client will provide brand assets and draft notes; builder will edit page copy',
      deadline: 'Phase 1 staging within 4 weeks and full production launch within 8 weeks',
      definition_of_done:
        'Done when signup, checkout, and admin workflows pass automated Playwright checks on the live domain',
      budget: 'Budget is $10,000 maximum ceiling',
      audience: 'Target audience is B2B operations teams managing weekly records and reports',
      platform_tech: 'Build with Next.js and TypeScript hosted on Vercel with PostgreSQL database',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership:
        '40% upfront, 30% staging, 30% launch; client owns full code and domain on completion',
    },
    styleClarification:
      'High-contrast data table layout matching approved Figma components and WCAG AA contrast',
  },
  {
    id: 'ecommerce-store',
    name: 'E-Commerce Storefront',
    tagline: 'Product catalog, shopping cart, and card checkout.',
    typicalPages: '6 views',
    typicalTimeline: 'Within 6–8 weeks',
    budgetFloor: '$4,500 – $8,500',
    restrictions: [
      'No ERP/warehouse sync or multi-vendor marketplace payouts in v1.',
      'Up to 50 initial SKUs uploaded via CSV template.',
    ],
    draftAnswers: {
      scope_pages: '6 views: Home, Catalog, Product Detail, Cart, Checkout, Order History',
      core_features: 'Shopping cart, Stripe card checkout, and order receipt emails',
      content_provider: 'Client will provide product SKU CSV, pricing, and product photos',
      deadline: 'Phase 1 staging within 4 weeks and full production launch within 8 weeks',
      definition_of_done:
        'Done when catalog filters, Stripe test checkout, and order email receipts pass QA',
      budget: 'Budget is $5,500 fixed cap',
      audience: 'Target audience is B2C shoppers browsing and ordering on mobile devices',
      platform_tech: 'Build on Shopify with managed catalog and checkout hosting',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership: '50% deposit upfront, 50% on launch; full store ownership transferred',
    },
    styleClarification:
      'Product-focused grid using client brand kit with clear shipping and checkout states',
  },
  {
    id: 'booking-portal',
    name: 'Booking & Appointment Portal',
    tagline: 'Clinic, studio, or consultation slot scheduling.',
    typicalPages: '5 pages',
    typicalTimeline: 'Within 4–6 weeks',
    budgetFloor: '$3,500 – $6,000',
    restrictions: [
      'No HIPAA/EMR medical record storage or standalone SMS gateway in v1.',
      'Uses hosted calendar/booking embeds with automated email confirmations.',
    ],
    draftAnswers: {
      scope_pages: '5 pages: Home, Services, Practitioners, Book Slot, Contact',
      core_features: 'Calendar slot booking form with automated confirmation emails',
      content_provider: 'Client will provide service descriptions, availability rules, and photos',
      deadline: 'Target launch within 4 weeks from kickoff with staging review in week 3',
      definition_of_done:
        'Done when visitors can book slots on mobile and desktop and receive calendar confirmation emails',
      budget: 'Budget is $4,500 fixed cap',
      audience: 'Target audience is local patients and clients scheduling appointments online',
      platform_tech: 'Build with Next.js and TypeScript hosted on Vercel',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership:
        '50% deposit upfront, 50% on launch; full repository transferred on sign-off',
    },
    styleClarification:
      'Calm accessible contrast with clear 3-step appointment confirmation feedback',
  },
  {
    id: 'portfolio-showcase',
    name: 'Agency / Creator Portfolio',
    tagline: 'Editorial case-study showcase for studios, consultants, or creators.',
    typicalPages: '4 pages',
    typicalTimeline: 'Within 3 weeks',
    budgetFloor: '$1,800 – $3,000',
    restrictions: [
      'No user login accounts, gated paywalls, or e-commerce cart in v1.',
      'Client delivers project case-study writeups and imagery before week 2.',
    ],
    draftAnswers: {
      scope_pages: '4 pages: Home, Case Studies, Work Detail, Contact',
      core_features: 'Keyword search bar, category filters, and CMS blog article listing',
      content_provider:
        'Client will supply URLs and text exported from the existing site for migration',
      deadline: 'Target launch within 3 weeks from kickoff',
      definition_of_done:
        'Done when all views pass cross-browser mobile verification, page meta tags, and XML sitemap checks',
      budget: 'Budget is $2,400 fixed cap',
      audience: 'Target audience is B2B company buyers evaluating services and requesting demos',
      platform_tech: 'Build with Next.js and TypeScript hosted on Vercel',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership:
        '50% deposit upfront and 50% on launch with full Git repo and domain ownership transferred to client',
    },
    styleClarification:
      'Use high-contrast light background, dark navy headings, and 3-column card grid',
  },
  {
    id: 'mobile-mvp',
    name: 'Mobile App MVP (iOS / Android)',
    tagline: 'Focused mobile application release for Android and iOS devices.',
    typicalPages: '7 screens',
    typicalTimeline: 'Within 8 weeks',
    budgetFloor: '$8,000 – $15,000',
    restrictions: [
      'No separate desktop admin suite or offline local database sync in v1.',
      'Uses existing REST endpoints or hosted Supabase auth.',
    ],
    draftAnswers: {
      scope_pages:
        '7 screens: Onboarding, Login, Home Feed, Item Detail, Create Action, Notifications, Profile',
      core_features: 'Email login, role permissions, searchable data table, and profile settings',
      content_provider:
        'Client will provide brand assets and draft notes; builder will edit screen copy',
      deadline: 'Target launch within 8 weeks from kickoff',
      definition_of_done:
        'Done when client team completes live user-acceptance walkthrough on staging and signs off in portal',
      budget: 'Budget is $11,000 maximum ceiling',
      audience: 'Target audience is B2C local customers browsing and ordering from smartphones',
      platform_tech: 'Build with React Native or Flutter for iOS and Android release builds',
      revision_rounds:
        'Weekly Loom walkthroughs plus 2 bundled revision rounds before final launch',
      payment_ownership:
        '33% kickoff, 33% mid-sprint staging, 34% launch splits with full Git repo transfer to client',
    },
    styleClarification:
      'Use warm alabaster background, single-column mobile card stack, and high-contrast teal action buttons',
  },
  {
    id: 'internal-ops-portal',
    name: 'Internal Team Dashboard & CRM',
    tagline: 'Role-scoped operations workspace for staff records and CSV reporting.',
    typicalPages: '6 screens',
    typicalTimeline: 'Within 6 weeks',
    budgetFloor: '$5,000 – $9,000',
    restrictions: [
      'No public marketing pages or external Stripe customer checkout in v1.',
      'CSV import/export only; live SAP/ERP webhook sync deferred to Phase 2.',
    ],
    draftAnswers: {
      scope_pages: '6 screens: Login, Overview, Queue List, Record Detail, Audit Log, Settings',
      core_features: 'Role-restricted admin view, status filters, and one-click CSV record export',
      content_provider:
        'Client will provide field definitions and sample CSV records before kickoff',
      deadline: 'Target launch within 6 weeks from kickoff',
      definition_of_done:
        'Done when staging passes Lighthouse accessibility >= 90, zero console errors, and client approval',
      budget: 'Budget is $7,000 fixed cap',
      audience: 'Target audience is internal operations staff managing daily orders and reports',
      platform_tech: 'Build with Next.js and TypeScript hosted on Vercel',
      revision_rounds:
        '1 consolidated revision round included per milestone before next phase starts',
      payment_ownership:
        '40% kickoff deposit, 30% staging sign-off, 30% launch with full IP ownership transfer',
    },
    styleClarification:
      'Follow https://nextjs.org/docs navigation structure with dark slate typography and crisp 1px borders',
  },
  {
    id: 'course-event-launch',
    name: 'Event / Course Registration Site',
    tagline: 'Cohort landing page, speaker syllabus, and online seat registration.',
    typicalPages: '3 pages',
    typicalTimeline: 'Within 2 weeks',
    budgetFloor: '$1,200 – $2,200',
    restrictions: [
      'No hosted video streaming server or student community forum in v1.',
      'Uses hosted checkout or seat form with automated confirmation email.',
    ],
    draftAnswers: {
      scope_pages: '3 pages: Event Home, Syllabus, Seat Registration',
      core_features: 'Contact and quote request form with email notifications and spam checks',
      content_provider:
        'Client will provide Home page copy in week 1 and remaining page copy in week 2',
      deadline: 'Target launch within 2 weeks from kickoff',
      definition_of_done:
        'Done when all pages match approved Figma designs on mobile and desktop and form submissions deliver',
      budget: 'Budget is $1,800 fixed cap',
      audience:
        'Target audience is enrolled course learners registering for cohorts on laptop and phone',
      platform_tech:
        'Build as static HTML and Next.js export deployed on Vercel with zero backend server maintenance',
      revision_rounds: '2 revision rounds included; additional revisions billed separately',
      payment_ownership:
        '100% upfront payment for small sprint with full Git repo and domain ownership transferred to client',
    },
    styleClarification:
      'Visual direction should follow https://stripe.com and https://linear.app typography',
  },
];

/**
 * Merges multiple exclusion lists or semicolon/newline strings into a clean deduplicated list
 * while preserving original phrasing and casing of the first occurrence.
 */
export function mergeDeduplicatedExclusions(
  ...sources: Array<string | readonly string[] | undefined>
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const source of sources) {
    if (!source) {
      continue;
    }
    const items =
      typeof source === 'string'
        ? source
            .split(/[;\n]/)
            .map((entry) => entry.trim())
            .filter(Boolean)
        : source.map((entry) => entry.trim()).filter(Boolean);

    for (const item of items) {
      const norm = item.toLowerCase().replace(/[.;,\s]+$/g, '');
      if (!norm || seen.has(norm)) {
        continue;
      }
      seen.add(norm);
      merged.push(item);
    }
  }

  return merged;
}

/**
 * Maps a StarterBlueprint onto open ClientQuestions without overwriting already-confirmed
 * original decisions or (unless `overwriteExisting`) existing non-empty user drafts.
 */
export function applyBlueprintToQuestions(
  blueprint: StarterBlueprint,
  questions: readonly ClientQuestion[],
  existingDrafts: Readonly<Record<string, string>>,
  overwriteExisting = true,
  confirmedKeys?: ReadonlySet<KeyDecisionId>,
): Record<string, string> {
  const next: Record<string, string> = { ...existingDrafts };
  for (const question of questions) {
    if (question.decisionKey && confirmedKeys?.has(question.decisionKey)) {
      continue;
    }
    if (!overwriteExisting && (next[question.id] ?? '').trim().length > 0) {
      continue;
    }
    if (question.decisionKey && blueprint.draftAnswers[question.decisionKey]) {
      next[question.id] = blueprint.draftAnswers[question.decisionKey]!;
      continue;
    }
    if (question.sourceLabel === 'Unclear' && !question.decisionKey) {
      next[question.id] = blueprint.styleClarification;
    }
  }
  const mergedExclusions = mergeDeduplicatedExclusions(
    next[EXCLUSIONS_DRAFT_KEY],
    blueprint.restrictions,
  );
  if (mergedExclusions.length > 0) {
    next[EXCLUSIONS_DRAFT_KEY] = mergedExclusions.join('; ');
  }
  return next;
}

function getCombinedDecisionDraft(
  questions: readonly ClientQuestion[],
  drafts: Readonly<Record<string, string>>,
  decisionKey: KeyDecisionId,
): string {
  return questions
    .filter((q) => q.decisionKey === decisionKey)
    .map((q) => drafts[q.id] ?? '')
    .filter((v) => v.trim().length > 0)
    .join(' ');
}

/**
 * Computes live restriction & feasibility warnings from selections already made
 * during the step-by-step guided scoping chatbot using unified Iron Triangle parsers.
 */
export function evaluateChatbotConflicts(
  questions: readonly ClientQuestion[],
  drafts: Readonly<Record<string, string>>,
): ChatbotConflictTip[] {
  const tips: ChatbotConflictTip[] = [];
  const scopeText = getCombinedDecisionDraft(questions, drafts, 'scope_pages');
  const featuresText = getCombinedDecisionDraft(questions, drafts, 'core_features');
  const deadlineText = getCombinedDecisionDraft(questions, drafts, 'deadline');
  const budgetText = getCombinedDecisionDraft(questions, drafts, 'budget');
  const contentText = getCombinedDecisionDraft(questions, drafts, 'content_provider');
  const revisionsText = getCombinedDecisionDraft(questions, drafts, 'revision_rounds');

  const combinedScope = `${scopeText} ${featuresText}`.toLowerCase();
  const isComplexScope =
    /\b(8\s*screens?|saas|dashboard|auth|login|stripe|checkout|e-?commerce|booking|marketplace)\b/i.test(
      combinedScope,
    );

  const estimatedWeeks = parseEstimatedWeeks(deadlineText);
  if (isComplexScope && estimatedWeeks !== null && estimatedWeeks <= 2) {
    tips.push({
      id: 'conflict-scope-timeline',
      severity: 'high',
      title: 'Timeline vs. Scope Clash',
      detail:
        'Multi-screen workflows, auth, or payments within <= 2 weeks carries high delivery risk. Expand deadline to 4–8 weeks or trim v1 screens.',
    });
  }

  const parsedBudget = parseNormalizedBudgetsUsd(budgetText);
  const ceilingUsd = parsedBudget.maxUsd ?? parsedBudget.minUsd;
  if (isComplexScope && ceilingUsd !== null && ceilingUsd <= 2500) {
    tips.push({
      id: 'conflict-scope-budget',
      severity: 'high',
      title: 'Budget vs. Scope Mismatch',
      detail: `Selected complex features paired with ~$${ceilingUsd.toLocaleString('en-US')} USD ceiling require cutting custom workflows or increasing budget.`,
    });
  }

  if (
    estimatedWeeks !== null &&
    estimatedWeeks <= 4 &&
    /\b(builder will write|agency|tbd|not ready)\b/i.test(contentText)
  ) {
    tips.push({
      id: 'conflict-content-handoff',
      severity: 'medium',
      title: 'Content Handoff Restriction',
      detail:
        'Builder-written copy inside a <= 4 week timeline often delays launch. Lock draft notes in Week 1.',
    });
  }

  if (/\bunlimited\b/i.test(revisionsText)) {
    tips.push({
      id: 'conflict-unlimited-revisions',
      severity: 'medium',
      title: 'Uncapped Revisions Risk',
      detail:
        'Unlimited revisions leave fixed-price budgets exposed. Cap v1 at 2–3 rounds with paid change requests after.',
    });
  }

  return tips;
}

function getContextFallbackText(
  confirmedContext: readonly BriefField[],
  matchKeys: readonly BriefField['key'][],
): string {
  return confirmedContext
    .filter((f) => f.status === 'confirmed' && matchKeys.includes(f.key))
    .map((f) => f.value)
    .join(' ');
}

/**
 * Evaluates cross-slot dependencies across platform choice, custom features, content ownership,
 * budget, and timeline so the guided assistant adapts suggestions to earlier client selections.
 */
export function computeDependencyAdjustments(
  questions: readonly ClientQuestion[],
  drafts: Readonly<Record<string, string>>,
  confirmedContext: readonly BriefField[] = [],
): DependencyAdjustment[] {
  const adjustments: DependencyAdjustment[] = [];

  const platformText =
    getCombinedDecisionDraft(questions, drafts, 'platform_tech') ||
    getContextFallbackText(confirmedContext, ['platform_tech', 'deliverable']);
  const featuresText =
    getCombinedDecisionDraft(questions, drafts, 'core_features') ||
    getContextFallbackText(confirmedContext, ['core_features', 'deliverable']);
  const scopeText =
    getCombinedDecisionDraft(questions, drafts, 'scope_pages') ||
    getContextFallbackText(confirmedContext, ['scope_pages', 'deliverable']);
  const contentText =
    getCombinedDecisionDraft(questions, drafts, 'content_provider') ||
    getContextFallbackText(confirmedContext, ['content_provider']);
  const budgetText =
    getCombinedDecisionDraft(questions, drafts, 'budget') ||
    getContextFallbackText(confirmedContext, ['budget']);
  const deadlineText =
    getCombinedDecisionDraft(questions, drafts, 'deadline') ||
    getContextFallbackText(confirmedContext, ['deadline']);

  const managedCmsMatch = /\b(shopify|wordpress|wix|webflow|squarespace)\b/i.exec(platformText);
  const customStackRequested =
    /\b(custom\s+react|next\.?js|graphql|microservice|custom\s+api|native\s+(?:ios|android)|react\s+native|flutter)\b/i.test(
      `${featuresText} ${scopeText}`,
    );

  if (managedCmsMatch && customStackRequested) {
    const cmsName = managedCmsMatch[1] ?? 'Managed CMS';
    adjustments.push({
      id: 'dep-cms-vs-custom-stack',
      decisionKey: 'core_features',
      severity: 'high',
      title: `${cmsName} Constraint vs. Custom Engineering`,
      detail: `${cmsName} themes cover standard pages and checkout cleanly, whereas custom React/API or native mobile apps typically require switching platform to Next.js/custom backend or dropping custom endpoints in v1.`,
      suggestedTemplate:
        'Use native managed CMS checkout, catalog filters, and contact forms without custom APIs in v1',
    });
  }

  if (managedCmsMatch && contentText.trim().length === 0) {
    const cmsName = managedCmsMatch[1] ?? 'CMS';
    adjustments.push({
      id: 'dep-cms-content-pack',
      decisionKey: 'content_provider',
      severity: 'info',
      title: `Recommended ${cmsName} Content Handoff`,
      detail: `${cmsName} launches fastest when the client supplies structured CSV/brand content before theme configuration.`,
      suggestedTemplate:
        'Client will provide product SKU CSV, pricing, and brand photos before Week 2',
    });
  }

  const builderWritesCopy =
    /\b(builder\s+will\s+write|builder\s+creates?\s+copy|agency\s+writes?)\b/i.test(contentText);
  const parsedBudget = parseNormalizedBudgetsUsd(budgetText);
  const minBudget = parsedBudget.minUsd;
  const maxWeeks = parseEstimatedWeeks(deadlineText);

  if (
    builderWritesCopy &&
    ((minBudget !== null && minBudget <= 2500) || (maxWeeks !== null && maxWeeks <= 2))
  ) {
    adjustments.push({
      id: 'dep-builder-copy-guardrail',
      decisionKey: 'content_provider',
      severity: 'high',
      title: 'Copywriting Ownership Guardrail',
      detail:
        'Builder-created copy inside a <= $2,500 budget or <= 2 week deadline consumes build capacity. Switch to client-supplied copy or extend timeline to >= 4 weeks.',
      suggestedTemplate: 'Client will provide all text copy, logo, and photos before kickoff',
    });
  }

  return adjustments;
}
