import type { Category, ClientQuestion, KeyDecisionId, OptionChartSpec } from '../../schemas/brief';

export const KEY_DECISION_OPTION_CHARTS: Record<KeyDecisionId, OptionChartSpec> = {
  scope_pages: {
    chartKey: 'scope_pages',
    title: 'Choose project size or list exact pages',
    helperTip: 'Pick a preset or edit the template with exact page names.',
    customTemplate: '6 pages: Home, About, Services, Case Studies, Pricing, Contact',
    presets: [
      {
        id: 'scope-landing',
        label: '1-Page Landing (5 sections)',
        hint: 'Hero, value props, pricing, testimonials, lead form',
        templateText: '1 landing page with 5 sections: Hero, Benefits, Pricing, FAQ, Contact form',
      },
      {
        id: 'scope-marketing',
        label: '5-Page Marketing Site',
        hint: 'Home, About, Services, Pricing, Contact',
        templateText: '5 pages: Home, About, Services, Pricing, Contact',
      },
      {
        id: 'scope-webapp',
        label: '8-Screen Web App',
        hint: 'Auth, dashboard, core workflow, billing, settings',
        templateText:
          '8 screens: Sign Up, Login, Dashboard, Create Item, Detail View, Reports, Billing, Settings',
      },
      {
        id: 'scope-ecom',
        label: 'Storefront + Checkout (6 views)',
        hint: 'Catalog, product detail, cart, checkout, orders, account',
        templateText: '6 views: Home, Catalog, Product Detail, Cart, Checkout, Order History',
      },
      {
        id: 'scope-portfolio',
        label: 'Portfolio / Case-Study Site (4 pages)',
        hint: 'Home, Selected Work, Case Study Detail, Contact',
        templateText: '4 pages: Home, Case Studies, Work Detail, Contact',
      },
      {
        id: 'scope-mobile-mvp',
        label: 'Mobile App MVP (7 screens)',
        hint: 'Onboarding, login, home feed, item detail, create action, alerts, profile',
        templateText:
          '7 screens: Onboarding, Login, Home Feed, Item Detail, Create Action, Notifications, Profile',
      },
    ],
  },
  core_features: {
    chartKey: 'core_features',
    title: 'Select required user actions',
    helperTip: 'State concrete workflows users must complete on launch day.',
    customTemplate: 'Required actions: lead capture form, email notification, admin CSV export',
    presets: [
      {
        id: 'feat-lead',
        label: 'Lead Form + Email Alerts',
        hint: 'Contact/quote form with spam protection and email delivery',
        templateText: 'Contact and quote request form with email notifications and spam checks',
      },
      {
        id: 'feat-auth-dash',
        label: 'User Login + Dashboard',
        hint: 'Email/password auth, role access, and data table',
        templateText: 'Email login, role permissions, searchable data table, and profile settings',
      },
      {
        id: 'feat-booking',
        label: 'Appointment Booking',
        hint: 'Date/slot picker, confirmation emails, calendar sync',
        templateText: 'Calendar slot booking form with automated confirmation emails',
      },
      {
        id: 'feat-payments',
        label: 'Cart + Stripe Checkout',
        hint: 'Online payment processing and receipt emails',
        templateText: 'Shopping cart, Stripe card checkout, and order receipt emails',
      },
      {
        id: 'feat-cms-search',
        label: 'Search, Filters & CMS Blog',
        hint: 'Tag/category filters, keyword search bar, and CMS articles',
        templateText: 'Keyword search bar, category filters, and CMS blog article listing',
      },
      {
        id: 'feat-admin-csv',
        label: 'Admin CSV Export + Role Access',
        hint: 'Staff login roles, filtered table view, and one-click CSV export',
        templateText: 'Role-restricted admin view, status filters, and one-click CSV record export',
      },
    ],
  },
  content_provider: {
    chartKey: 'content_provider',
    title: 'Confirm who supplies copy, logo & photos',
    helperTip: 'Name the owner and handoff date so design work never stalls.',
    customTemplate: 'Client will provide all text copy, logo, and photos by 2026-07-10',
    presets: [
      {
        id: 'content-client',
        label: 'Client Supplies All Assets',
        hint: 'Client delivers final copy, logo, and photos',
        templateText: 'Client will provide all text copy, logo, and product photos before kickoff',
      },
      {
        id: 'content-hybrid',
        label: 'Hybrid (Client Facts + Builder Polish)',
        hint: 'Client shares bullet notes & brand kit; builder edits copy',
        templateText:
          'Client will provide brand assets and draft notes; builder will edit page copy',
      },
      {
        id: 'content-builder',
        label: 'Builder Creates Copy & Stock Media',
        hint: 'Builder drafts copy and sources licensed stock images',
        templateText:
          'Builder will write website copy and supply licensed stock photography as scoped',
      },
      {
        id: 'content-migrate',
        label: 'Client Migrates Existing Site Content',
        hint: 'Reuse current live website copy, PDFs, and verified photos',
        templateText:
          'Client will supply URLs and text exported from the existing site for migration',
      },
      {
        id: 'content-phased',
        label: 'Phased Content (Home Wk 1, Rest Wk 2)',
        hint: 'Split asset handoff across two kickoff checkpoints',
        templateText:
          'Client will provide Home page copy in week 1 and remaining page copy in week 2',
      },
    ],
  },
  deadline: {
    chartKey: 'deadline',
    title: 'Lock target launch date or window',
    helperTip: 'Use a calendar date (YYYY-MM-DD) or concrete week count.',
    customTemplate: 'Target launch date is 2026-08-15',
    presets: [
      {
        id: 'date-2w',
        label: 'Within 2 Weeks (Sprint)',
        hint: 'Best for 1-page landing or tight MVP',
        templateText: 'Target launch within 2 weeks from kickoff',
      },
      {
        id: 'date-4w',
        label: 'Within 4 Weeks',
        hint: 'Recommended for 5-page sites',
        templateText: 'Target launch within 4 weeks from kickoff with staging review in week 3',
      },
      {
        id: 'date-8w',
        label: 'Within 8 Weeks (Phased)',
        hint: 'Milestone release for web apps & stores',
        templateText: 'Phase 1 staging within 4 weeks and full production launch within 8 weeks',
      },
      {
        id: 'date-6w',
        label: 'Within 6 Weeks',
        hint: 'Balanced runway for portals, CMS builds, or booking flows',
        templateText: 'Target launch within 6 weeks from kickoff',
      },
      {
        id: 'date-fixed-event',
        label: 'Fixed Event Launch (2026-09-15)',
        hint: 'Hard calendar cutoff aligned to campaign or cohort date',
        templateText: 'Target launch date is 2026-09-15 with staging review 7 days prior',
      },
    ],
  },
  definition_of_done: {
    chartKey: 'definition_of_done',
    title: 'Define objective sign-off checks',
    helperTip: 'Choose measurable tests that prove the work is ready to ship.',
    customTemplate:
      'Done when all pages match approved Figma layouts, core forms work on staging, and Lighthouse scores >= 90',
    presets: [
      {
        id: 'done-figma-forms',
        label: 'Figma Parity + Working Forms',
        hint: 'Visual sign-off on desktop/mobile + verified form emails',
        templateText:
          'Done when all pages match approved Figma designs on mobile and desktop and form submissions deliver',
      },
      {
        id: 'done-lighthouse',
        label: 'Lighthouse >= 90 + Staging Sign-Off',
        hint: 'Accessibility, performance, and zero broken links on staging',
        templateText:
          'Done when staging passes Lighthouse accessibility >= 90, zero console errors, and client approval',
      },
      {
        id: 'done-e2e',
        label: 'Automated Flow Verification',
        hint: 'Auth, payments, and live domain SSL tested',
        templateText:
          'Done when signup, checkout, and admin workflows pass automated Playwright checks on the live domain',
      },
      {
        id: 'done-browser-seo',
        label: 'Cross-Browser Mobile + SEO Checklist',
        hint: 'Responsive layout checks, meta tags, Open Graph, and XML sitemap',
        templateText:
          'Done when all views pass cross-browser mobile verification, page meta tags, and XML sitemap checks',
      },
      {
        id: 'done-uat',
        label: 'Client UAT Sign-Off Walkthrough',
        hint: 'Live staging review covering every agreed screen and form',
        templateText:
          'Done when client team completes live user-acceptance walkthrough on staging and signs off in portal',
      },
    ],
  },
  budget: {
    chartKey: 'budget',
    title: 'Confirm allocated budget ceiling',
    helperTip: 'Pick a realistic range or enter an exact currency ceiling.',
    customTemplate: 'Budget is $3,500 fixed ceiling',
    presets: [
      {
        id: 'budget-micro',
        label: 'Micro-MVP ($800 – $1,500)',
        hint: 'Tight landing page, waitlist, or single-flow sprint',
        templateText: 'Budget is $1,200 fixed cap',
      },
      {
        id: 'budget-starter',
        label: '$1,500 – $2,500',
        hint: 'Landing page or small marketing site',
        templateText: 'Budget is $2,000 fixed cap',
      },
      {
        id: 'budget-growth',
        label: '$3,000 – $6,000',
        hint: 'Multi-page site + CMS or booking workflows',
        templateText: 'Budget is $4,500 fixed cap',
      },
      {
        id: 'budget-product',
        label: '$6,000 – $15,000',
        hint: 'Custom web app, auth, payments, or multi-role portal',
        templateText: 'Budget is $10,000 maximum ceiling',
      },
      {
        id: 'budget-enterprise',
        label: 'Enterprise / Multi-Phase ($15,000+)',
        hint: 'Multi-role product, mobile companion, or integrations roadmap',
        templateText: 'Budget is $18,000 multi-phase ceiling',
      },
      {
        id: 'budget-inr',
        label: 'INR Regional Tier (₹1,50,000)',
        hint: 'Fixed Indian Rupee delivery cap (~$1,800 USD)',
        templateText: 'Budget is ₹1,50,000 fixed cap',
      },
    ],
  },
  audience: {
    chartKey: 'audience',
    title: 'Specify primary target users',
    helperTip: 'Name who uses the product and their main goal.',
    customTemplate:
      'Primary audience: B2B operations managers booking team demos on desktop and mobile',
    presets: [
      {
        id: 'aud-b2b',
        label: 'B2B Decision Makers',
        hint: 'Founders, procurement, or clinic/agency buyers',
        templateText:
          'Target audience is B2B company buyers evaluating services and requesting demos',
      },
      {
        id: 'aud-b2c',
        label: 'B2C Retail Consumers',
        hint: 'Mobile-first shoppers or local service customers',
        templateText:
          'Target audience is B2C local customers browsing and ordering from smartphones',
      },
      {
        id: 'aud-internal',
        label: 'Internal Staff / Ops Team',
        hint: 'Employees managing daily records and reports',
        templateText:
          'Target audience is internal operations staff managing daily orders and reports',
      },
      {
        id: 'aud-students',
        label: 'Students / Course Learners',
        hint: 'Cohort participants registering and accessing lessons',
        templateText:
          'Target audience is enrolled course learners registering for cohorts on laptop and phone',
      },
      {
        id: 'aud-saas-trial',
        label: 'SaaS Self-Serve Trial Users',
        hint: 'Solo founders or teams signing up without sales calls',
        templateText:
          'Target audience is SaaS self-serve trial users onboarding directly in browser',
      },
    ],
  },
  platform_tech: {
    chartKey: 'platform_tech',
    title: 'Choose stack, CMS, or hosting',
    helperTip: 'Lock platform constraints early to prevent rebuilds.',
    customTemplate: 'Next.js frontend hosted on Vercel with PostgreSQL database',
    presets: [
      {
        id: 'tech-nextjs',
        label: 'Next.js + Vercel',
        hint: 'React/TypeScript stack with edge CDN',
        templateText: 'Build with Next.js and TypeScript hosted on Vercel',
      },
      {
        id: 'tech-webflow',
        label: 'Webflow / WordPress CMS',
        hint: 'Non-technical visual content editing',
        templateText: 'Build on WordPress CMS so marketing staff can edit pages directly',
      },
      {
        id: 'tech-shopify',
        label: 'Shopify Storefront',
        hint: 'Managed inventory, tax, and checkout',
        templateText: 'Build on Shopify with managed catalog and checkout hosting',
      },
      {
        id: 'tech-recommend',
        label: 'Builder Recommends Stack',
        hint: 'Builder proposes best stack within budget',
        templateText: 'Builder may select Next.js or Webflow based on the confirmed budget',
      },
      {
        id: 'tech-mobile',
        label: 'React Native / Flutter Mobile App',
        hint: 'Cross-platform iOS & Android binary builds',
        templateText: 'Build with React Native or Flutter for iOS and Android release builds',
      },
      {
        id: 'tech-static',
        label: 'Static HTML / Next.js Export',
        hint: 'Zero server maintenance on edge CDN or Cloudflare Pages',
        templateText:
          'Build as static HTML and Next.js export deployed on Vercel with zero backend server maintenance',
      },
    ],
  },
  revision_rounds: {
    chartKey: 'revision_rounds',
    title: 'Set included feedback & revision rounds',
    helperTip: 'Specify a clear round limit and how extra changes are billed.',
    customTemplate: '2 revision rounds included; extra changes billed at hourly rate',
    presets: [
      {
        id: 'rev-1',
        label: '1 Revision Round',
        hint: 'Single consolidated feedback pass',
        templateText: '1 revision round included after staging preview',
      },
      {
        id: 'rev-2',
        label: '2 Revision Rounds',
        hint: '1 design pass + 1 pre-launch polish pass',
        templateText: '2 revision rounds included; additional revisions billed separately',
      },
      {
        id: 'rev-3',
        label: '3 Revision Rounds',
        hint: 'Wireframe, visual design, and pre-launch checks',
        templateText: '3 revision rounds included across design and staging milestones',
      },
      {
        id: 'rev-milestone',
        label: 'Milestone-Based Sign-Off (1/Stage)',
        hint: 'Each phase locks once signed off before starting next stage',
        templateText:
          '1 consolidated revision round included per milestone before next phase starts',
      },
      {
        id: 'rev-loom-weekly',
        label: 'Weekly Async Loom + 2 Polish Rounds',
        hint: 'Weekly video demos plus 2 bundled refinement passes',
        templateText: 'Weekly Loom walkthroughs plus 2 bundled revision rounds before final launch',
      },
    ],
  },
  payment_ownership: {
    chartKey: 'payment_ownership',
    title: 'Agree payment milestones & IP transfer',
    helperTip: 'Confirm deposit split and who owns code, domain, and accounts.',
    customTemplate:
      '50% deposit upfront and 50% on launch, with full Git repo and domain ownership transferred to client',
    presets: [
      {
        id: 'pay-50-50',
        label: '50% Deposit / 50% Launch',
        hint: 'Full Git repo & domain ownership transferred on final payment',
        templateText:
          '50% deposit upfront and 50% on launch with full Git repo and domain ownership transferred to client',
      },
      {
        id: 'pay-40-30-30',
        label: '40% / 30% / 30% Milestones',
        hint: 'Kickoff, staging approval, production launch + full IP',
        templateText:
          '40% kickoff deposit, 30% staging sign-off, 30% launch with full IP ownership transfer',
      },
      {
        id: 'pay-net15',
        label: 'Net-15 Milestone Invoices',
        hint: 'Client holds all hosting & domain accounts directly',
        templateText:
          'Milestone invoices on Net-15 terms with client owning all hosting, domain, and Git accounts',
      },
      {
        id: 'pay-upfront',
        label: '100% Upfront (Small Sprint <= $1,500)',
        hint: 'Full prepayment for fixed micro-sprint + full repo ownership',
        templateText:
          '100% upfront payment for small sprint with full Git repo and domain ownership transferred to client',
      },
      {
        id: 'pay-thirds',
        label: '33% / 33% / 34% Weekly Splits',
        hint: 'Kickoff, mid-sprint staging, launch + full Git repo transfer',
        templateText:
          '33% kickoff, 33% mid-sprint staging, 34% launch splits with full Git repo transfer to client',
      },
    ],
  },
};

export const VAGUE_STYLE_OPTION_CHART: OptionChartSpec = {
  chartKey: 'vague_style',
  title: 'Replace subjective design wording with concrete references',
  helperTip: 'Share reference URLs, brand colors, or layout structure.',
  customTemplate:
    'Reference style: https://example.com with light canvas, navy headings, and 2-column feature grid',
  presets: [
    {
      id: 'style-refs',
      label: 'Match 2 Reference URLs',
      hint: 'Cite exact sites to align visual expectations',
      templateText:
        'Visual direction should follow https://stripe.com and https://linear.app typography',
    },
    {
      id: 'style-brandkit',
      label: 'Follow Existing Brand Kit',
      hint: 'Use client Figma, logo palette, and font guidelines',
      templateText: 'Follow client brand guidelines PDF for exact colors, fonts, and spacing',
    },
    {
      id: 'style-wireframe',
      label: 'High-Contrast Editorial Layout',
      hint: 'Light background, dark slate headings, card grid',
      templateText:
        'Use high-contrast light background, dark navy headings, and 3-column card grid',
    },
    {
      id: 'style-docs',
      label: 'Structured Documentation Grid',
      hint: 'Crisp borders, monospace labels, left navigation sidebar',
      templateText:
        'Follow https://nextjs.org/docs navigation structure with dark slate typography and crisp 1px borders',
    },
    {
      id: 'style-mobile-card',
      label: 'Single-Column Mobile Cards',
      hint: 'Large tap targets, stacked CTAs, neutral warm canvas',
      templateText:
        'Use warm alabaster background, single-column mobile card stack, and high-contrast teal action buttons',
    },
  ],
};

export function resolveOptionChartForQuestion(question: {
  decisionKey?: KeyDecisionId | undefined;
  quote?: string | undefined;
  question: string;
}): OptionChartSpec {
  if (question.decisionKey && KEY_DECISION_OPTION_CHARTS[question.decisionKey]) {
    return KEY_DECISION_OPTION_CHARTS[question.decisionKey];
  }

  const combined = `${question.quote ?? ''} ${question.question}`.toLowerCase();
  if (
    /\b(modern|clean|sleek|minimal|aesthetic|attractive|beautiful|pretty|fresh|professional|style|design)\b/.test(
      combined,
    )
  ) {
    return VAGUE_STYLE_OPTION_CHART;
  }
  if (/\b(quick|fast|asap|soon|urgent|date|deadline|when|schedule)\b/.test(combined)) {
    return KEY_DECISION_OPTION_CHARTS.deadline;
  }
  if (/\b(budget|cost|price|cheap|affordable|reasonable)\b/.test(combined)) {
    return KEY_DECISION_OPTION_CHARTS.budget;
  }
  if (/\b(pages?|screens?|simple|everything|etc|deliverables?)\b/.test(combined)) {
    return KEY_DECISION_OPTION_CHARTS.scope_pages;
  }

  return KEY_DECISION_OPTION_CHARTS.core_features;
}

export function resolveOptionChartForItem(item: {
  decisionKey?: KeyDecisionId | undefined;
  category: Category;
  quote?: string | null | undefined;
  summary: string;
}): OptionChartSpec {
  if (item.decisionKey && KEY_DECISION_OPTION_CHARTS[item.decisionKey]) {
    return KEY_DECISION_OPTION_CHARTS[item.decisionKey];
  }
  return resolveOptionChartForQuestion({
    ...(item.decisionKey ? { decisionKey: item.decisionKey } : {}),
    ...(item.quote ? { quote: item.quote } : {}),
    question: item.summary,
  });
}

export function attachOptionCharts(questions: readonly ClientQuestion[]): ClientQuestion[] {
  return questions.map((q) => ({
    ...q,
    optionChart: q.optionChart ?? resolveOptionChartForQuestion(q),
  }));
}
