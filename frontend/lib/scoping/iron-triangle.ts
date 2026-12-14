import type {
  AnalyzeResponse,
  BriefField,
  ClientQuestion,
  FeasibilityWarning,
  KeyDecisionId,
  VerifiedItem,
} from '../api/brief-contract';
import { evaluateChatbotConflicts, type ChatbotConflictTip } from './scoping-templates';

export type TriangleHealth = 'balanced' | 'tight' | 'impossible';
export type TriangleAxisState = 'stable' | 'stretched' | 'overloaded';
export type ScopeWhatIfMode = 'lean' | 'balanced' | 'phased';
export type SupportedCurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR';

export interface ScopeModePresetPatch {
  decisionKey: KeyDecisionId;
  templateText: string;
}

export interface SimulatedIronTriangleResult extends IronTriangleAssessment {
  mode: ScopeWhatIfMode;
  modeTitle: string;
  modeSummary: string;
  recommendedActions: string[];
  presetPatches: ScopeModePresetPatch[];
  outOfScopeSuggestions: string[];
}

export interface RecommendedLever {
  id: string;
  label: string;
  detail: string;
  decisionKey?: KeyDecisionId;
  templateText?: string;
}

export interface IronTriangleMetrics {
  scopePoints: number;
  scopeLoad: number;
  timePressure: number;
  budgetPressure: number;
  estimatedWeeks: number | null;
  budgetUsdMin: number | null;
  budgetUsdMax: number | null;
  currency?: SupportedCurrencyCode;
  budgetLocalMin?: number | null;
  budgetLocalMax?: number | null;
}

export interface IronTriangleAssessment {
  health: TriangleHealth;
  headline: string;
  summary: string;
  tiltDeg: number;
  axes: {
    scope: TriangleAxisState;
    timeline: TriangleAxisState;
    budget: TriangleAxisState;
  };
  metrics: IronTriangleMetrics;
  levers: RecommendedLever[];
  tradeoffs: string[];
  activeSignalsCount: number;
}

const CURRENCY_TO_USD: Record<string, number> = {
  USD: 1,
  $: 1,
  DOLLAR: 1,
  DOLLARS: 1,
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

function currencyRate(rawToken: string): number {
  const clean = rawToken.replace(/\./g, '').trim().toUpperCase();
  return CURRENCY_TO_USD[clean] ?? 1;
}

function suffixScale(rawSuffix: string | undefined): number {
  if (!rawSuffix) return 1;
  const s = rawSuffix.toLowerCase();
  if (s === 'k') return 1_000;
  if (s === 'm') return 1_000_000;
  if (s === 'l' || s.startsWith('lakh') || s.startsWith('lac')) return 100_000;
  if (s === 'cr' || s.startsWith('crore')) return 10_000_000;
  return 1;
}

function currencyCodeFromToken(rawToken: string): SupportedCurrencyCode {
  const clean = rawToken.replace(/\./g, '').trim().toUpperCase();
  if (
    clean === 'INR' ||
    clean === 'RS' ||
    clean === '₹' ||
    clean === 'RUPEE' ||
    clean === 'RUPEES'
  ) {
    return 'INR';
  }
  if (clean === 'EUR' || clean === '€') {
    return 'EUR';
  }
  if (clean === 'GBP' || clean === '£') {
    return 'GBP';
  }
  return 'USD';
}

export function formatBudgetAmount(amount: number, currency: SupportedCurrencyCode): string {
  const rounded = Math.round(amount);
  switch (currency) {
    case 'INR':
      return `₹${rounded.toLocaleString('en-IN')}`;
    case 'EUR':
      return `€${rounded.toLocaleString('en-US')}`;
    case 'GBP':
      return `£${rounded.toLocaleString('en-US')}`;
    default:
      return `$${rounded.toLocaleString('en-US')}`;
  }
}

export interface ParsedBudgetBounds {
  currency: SupportedCurrencyCode;
  minLocal: number | null;
  maxLocal: number | null;
  minUsd: number | null;
  maxUsd: number | null;
}

/**
 * Parses single amounts and ranges across USD, EUR, GBP, and INR (with k/L/lakh/cr/m suffixes)
 * into both native currency bounds and normalized USD bounds while ignoring percentages like `50%`.
 */
export function parseNormalizedBudgets(text: string): ParsedBudgetBounds {
  if (!text.trim()) {
    return { currency: 'USD', minLocal: null, maxLocal: null, minUsd: null, maxUsd: null };
  }

  let minUsd: number | null = null;
  let maxUsd: number | null = null;
  const entries: Array<{ currency: SupportedCurrencyCode; local: number; usd: number }> = [];

  const pushEntry = (currency: SupportedCurrencyCode, local: number, usd: number) => {
    if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(local) || local <= 0) return;
    entries.push({ currency, local, usd });
    minUsd = minUsd === null ? usd : Math.min(minUsd, usd);
    maxUsd = maxUsd === null ? usd : Math.max(maxUsd, usd);
  };

  // Currency range (e.g. "$2,000 - $4,500", "Rs. 1.5L - 2.5L", "€2k–€4k")
  const rangePattern =
    /(USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m|lakh?s?|lacs?|crores?|cr|l)?\s*(?:-|–|—|to)\s*(?:USD|EUR|GBP|INR|Rs\.?|[$€£₹])?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m|lakh?s?|lacs?|crores?|cr|l)?/gi;

  const occupiedSpans: Array<{ start: number; end: number }> = [];

  for (const match of text.matchAll(rangePattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const token = match[1] ?? '$';
    const curr = currencyCodeFromToken(token);
    const rate = currencyRate(token);
    const firstNum = Number.parseFloat((match[2] ?? '').replace(/,/g, ''));
    const secondNum = Number.parseFloat((match[4] ?? '').replace(/,/g, ''));
    const scale1 = suffixScale(match[3]);
    const scale2 = suffixScale(match[5] ?? match[3]);

    // If first part omitted suffix while second specified "2-4k"
    const effectiveScale1 = !match[3] && match[5] ? scale2 : scale1;
    const local1 = Math.round(firstNum * effectiveScale1);
    const local2 = Math.round(secondNum * scale2);
    pushEntry(curr, local1, Math.round(local1 * rate));
    pushEntry(curr, local2, Math.round(local2 * rate));
    occupiedSpans.push({ start, end });
  }

  const singlePrefixPattern =
    /(USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m|lakh?s?|lacs?|crores?|cr|l)?\b/gi;
  for (const match of text.matchAll(singlePrefixPattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (occupiedSpans.some((s) => start < s.end && s.start < end)) continue;
    const token = match[1] ?? '$';
    const curr = currencyCodeFromToken(token);
    const num = Number.parseFloat((match[2] ?? '').replace(/,/g, ''));
    const local = Math.round(num * suffixScale(match[3]));
    pushEntry(curr, local, Math.round(local * currencyRate(token)));
    occupiedSpans.push({ start, end });
  }

  const singleSuffixPattern =
    /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(k|m|lakh?s?|lacs?|crores?|cr|l)?\s*(USD|EUR|GBP|INR|dollars?|rupees?|bucks)\b/gi;
  for (const match of text.matchAll(singleSuffixPattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (occupiedSpans.some((s) => start < s.end && s.start < end)) continue;
    // Ensure not attached directly to "%" (e.g. 50% deposit)
    if (text[start + (match[1]?.length ?? 0)] === '%') continue;
    const token = match[3] ?? 'USD';
    const curr = currencyCodeFromToken(token);
    const num = Number.parseFloat((match[1] ?? '').replace(/,/g, ''));
    const local = Math.round(num * suffixScale(match[2]));
    pushEntry(curr, local, Math.round(local * currencyRate(token)));
    occupiedSpans.push({ start, end });
  }

  // Standalone Indian magnitude suffixes without currency symbol/code (e.g. "2.5 Lakhs", "1.5 Cr")
  const standaloneIndianSuffixPattern =
    /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(lakhs?|lacs?|crores?|cr)\b/gi;
  for (const match of text.matchAll(standaloneIndianSuffixPattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (occupiedSpans.some((s) => start < s.end && s.start < end)) continue;
    const after = text.slice(end, Math.min(text.length, end + 24));
    if (/^\s*(?:users?|visitors?|customers?|views?|requests?|followers?)\b/i.test(after)) continue;
    const num = Number.parseFloat((match[1] ?? '').replace(/,/g, ''));
    const local = Math.round(num * suffixScale(match[2]));
    pushEntry('INR', local, Math.round(local * currencyRate('INR')));
    occupiedSpans.push({ start, end });
  }

  const currency: SupportedCurrencyCode = entries[0]?.currency ?? 'USD';
  const sameCurrency = entries.filter((e) => e.currency === currency);
  const minLocal = sameCurrency.length > 0 ? Math.min(...sameCurrency.map((e) => e.local)) : minUsd;
  const maxLocal = sameCurrency.length > 0 ? Math.max(...sameCurrency.map((e) => e.local)) : maxUsd;

  return { currency, minLocal, maxLocal, minUsd, maxUsd };
}

/**
 * Parses single amounts and ranges across USD, EUR, GBP, and INR (with k/L/lakh/cr/m suffixes)
 * into normalized USD lower/upper bounds while ignoring percentage milestone splits like `50%`.
 */
export function parseNormalizedBudgetsUsd(text: string): {
  minUsd: number | null;
  maxUsd: number | null;
} {
  const { minUsd, maxUsd } = parseNormalizedBudgets(text);
  return { minUsd, maxUsd };
}

/**
 * Parses days, weeks, months, or calendar dates relative to referenceDate into estimated weeks.
 */
export function parseEstimatedWeeks(text: string, referenceDate = new Date()): number | null {
  if (!text.trim()) return null;

  let minWeeks: number | null = null;
  const pushWeeks = (w: number) => {
    if (!Number.isFinite(w) || w <= 0) return;
    const rounded = Math.round(w * 10) / 10;
    minWeeks = minWeeks === null ? rounded : Math.min(minWeeks, rounded);
  };

  for (const m of text.matchAll(/\b(\d{1,3})\s*(days?|weeks?|months?)\b/gi)) {
    const qty = Number.parseInt(m[1] ?? '', 10);
    const unit = (m[2] ?? '').toLowerCase();
    if (!Number.isFinite(qty)) continue;
    if (unit.startsWith('day')) pushWeeks(qty / 7);
    else if (unit.startsWith('week')) pushWeeks(qty);
    else if (unit.startsWith('month')) pushWeeks(qty * 4.33);
  }

  if (/\bnext\s+week\b/i.test(text)) {
    pushWeeks(1);
  }

  const isoMatches = Array.from(text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g));
  for (const m of isoMatches) {
    const targetMs = Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
    if (Number.isFinite(targetMs)) {
      const diffWeeks = Math.max(0.5, (targetMs - referenceDate.getTime()) / (7 * 86_400_000));
      pushWeeks(diffWeeks);
    }
  }

  const naturalMonthRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/gi;
  for (const m of text.matchAll(naturalMonthRe)) {
    const year = m[3] ? Number.parseInt(m[3], 10) : referenceDate.getUTCFullYear();
    const parsed = Date.parse(`${m[1]} ${m[2]}, ${year} UTC`);
    if (Number.isFinite(parsed)) {
      let targetMs = parsed;
      if (!m[3] && targetMs < referenceDate.getTime() - 14 * 86_400_000) {
        targetMs = Date.parse(`${m[1]} ${m[2]}, ${year + 1} UTC`);
      }
      const diffWeeks = Math.max(0.5, (targetMs - referenceDate.getTime()) / (7 * 86_400_000));
      pushWeeks(diffWeeks);
    }
  }

  return minWeeks;
}

/**
 * Weighted scope complexity model factoring deliverables, page count, and feature multipliers.
 */
export function computeScopeComplexity(
  scopeText: string,
  platformText = '',
): {
  scopePoints: number;
  scopeLoad: number;
  multiPlatform: boolean;
} {
  const combined = `${scopeText} ${platformText}`.toLowerCase();
  if (!combined.trim()) {
    return { scopePoints: 10, scopeLoad: 15, multiPlatform: false };
  }

  let points = 0;
  const families = new Set<string>();

  if (/\b(?:website|landing page|portfolio|blog|marketing)\b/i.test(combined)) {
    families.add('web-site');
    points += 12;
  }
  if (/\b(?:e-?commerce|online store|shopify|catalog)\b/i.test(combined)) {
    families.add('ecommerce');
    points += 26;
  }
  if (/\b(?:saas|web app|web portal)\b/i.test(combined)) {
    families.add('webapp');
    points += 28;
  }
  if (/\b(?:mobile app|ios app|android app|react native|flutter)\b/i.test(combined)) {
    families.add('mobile');
    points += 32;
  }
  if (/\b(?:dashboard|admin panel)\b/i.test(combined)) {
    families.add('dashboard');
    points += 18;
  }
  if (/\b(?:rest api|graphql api|backend api)\b/i.test(combined)) {
    families.add('api');
    points += 20;
  }

  if (families.size >= 2) {
    points += (families.size - 1) * 18;
  }

  let maxPages = 0;
  for (const m of combined.matchAll(/\b(\d{1,3})\s+(?:pages?|screens?|views?|sections?)\b/gi)) {
    maxPages = Math.max(maxPages, Number.parseInt(m[1] ?? '0', 10));
  }
  points += Math.min(40, Math.round(maxPages * 2.5));

  if (/\b(?:auth|login|sign up|roles?|rbac)\b/i.test(combined)) points += 14;
  if (/\b(?:payment|stripe|checkout|billing|invoice)\b/i.test(combined)) points += 16;
  if (/\b(?:booking|appointment|calendar|slot)\b/i.test(combined)) points += 12;
  if (/\b(?:webhook|integration|crm|erp|sync)\b/i.test(combined)) points += 14;
  if (/\b(?:cms|analytics|reporting|export)\b/i.test(combined)) points += 10;
  if (/\b(?:multi-?language|i18n|localization)\b/i.test(combined)) points += 10;

  if (points === 0) {
    points = 12;
  }

  const scopeLoad = Math.min(100, Math.round((points / 110) * 100));
  return {
    scopePoints: points,
    scopeLoad,
    multiPlatform: families.size >= 2 || families.has('mobile'),
  };
}

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

function classifyAxisLoad(load: number, isScope = false): TriangleAxisState {
  if (load >= (isScope ? 70 : 72)) {
    return 'overloaded';
  }
  if (load >= (isScope ? 45 : 48)) {
    return 'stretched';
  }
  return 'stable';
}

function classifyHealthAndTilt(params: {
  scopeLoad: number;
  timePressure: number;
  budgetPressure: number;
  feasibilityWarningsCount: number;
  hasUnlimitedRevisions?: boolean;
  hasBuilderCopyShortWindow?: boolean;
  defaultNonZeroTilt?: number;
}): {
  health: TriangleHealth;
  tiltDeg: number;
  axes: IronTriangleAssessment['axes'];
} {
  const {
    scopeLoad,
    timePressure,
    budgetPressure,
    feasibilityWarningsCount,
    hasUnlimitedRevisions = false,
    hasBuilderCopyShortWindow = false,
    defaultNonZeroTilt = 6,
  } = params;

  const overloadedAxes =
    (scopeLoad >= 70 ? 1 : 0) + (timePressure >= 72 ? 1 : 0) + (budgetPressure >= 72 ? 1 : 0);

  const health: TriangleHealth =
    budgetPressure >= 78 ||
    timePressure >= 82 ||
    overloadedAxes >= 2 ||
    (feasibilityWarningsCount > 0 && (budgetPressure >= 68 || timePressure >= 68))
      ? 'impossible'
      : scopeLoad >= 52 ||
          timePressure >= 50 ||
          budgetPressure >= 50 ||
          feasibilityWarningsCount > 0 ||
          hasUnlimitedRevisions ||
          hasBuilderCopyShortWindow
        ? 'tight'
        : 'balanced';

  const pressureDelta = Math.round(((budgetPressure - timePressure) / 100) * 12);
  const tiltDeg =
    health === 'balanced'
      ? 0
      : clamp(
          pressureDelta === 0
            ? budgetPressure >= timePressure
              ? -defaultNonZeroTilt
              : defaultNonZeroTilt
            : -pressureDelta,
          -12,
          12,
        );

  return {
    health,
    tiltDeg,
    axes: {
      scope: classifyAxisLoad(scopeLoad, true),
      timeline: classifyAxisLoad(timePressure),
      budget: classifyAxisLoad(budgetPressure),
    },
  };
}

function buildQuantitativeAssessment(params: {
  scopePoints: number;
  scopeLoad: number;
  multiPlatform: boolean;
  estimatedWeeks: number | null;
  currency: SupportedCurrencyCode;
  budgetLocalMin: number | null;
  budgetLocalMax: number | null;
  budgetUsdMin: number | null;
  budgetUsdMax: number | null;
  hasTimelineConflict: boolean;
  hasUnlimitedRevisions: boolean;
  hasBuilderCopyShortWindow: boolean;
  feasibilityWarningsCount: number;
  unboundedAcceptanceRisk: boolean;
  isDraftMode: boolean;
  confirmedCount?: number;
  extraTradeoffs?: string[];
}): IronTriangleAssessment {
  const {
    scopePoints,
    scopeLoad,
    multiPlatform,
    estimatedWeeks,
    currency,
    budgetLocalMin,
    budgetLocalMax,
    budgetUsdMin,
    budgetUsdMax,
    hasTimelineConflict,
    hasUnlimitedRevisions,
    hasBuilderCopyShortWindow,
    feasibilityWarningsCount,
    unboundedAcceptanceRisk,
    isDraftMode,
    confirmedCount = 0,
    extraTradeoffs = [],
  } = params;

  const requiredWeeks = Math.max(1.5, scopePoints / 12);
  const recommendedBudgetUsd = Math.max(800, scopePoints * 55);
  const recommendedBudgetLocal =
    currency === 'INR'
      ? Math.max(20_000, scopePoints * 1_100)
      : Math.round(recommendedBudgetUsd / currencyRate(currency));

  let timePressure = 18;
  if (estimatedWeeks !== null) {
    const ratio = requiredWeeks / Math.max(0.5, estimatedWeeks);
    timePressure = clamp(Math.round(ratio * 42), 10, 100);
  }
  if (hasTimelineConflict) {
    timePressure = Math.max(timePressure, 78);
  }
  if (hasBuilderCopyShortWindow) {
    timePressure = Math.min(100, timePressure + 20);
  }

  let budgetPressure = 18;
  if (currency === 'INR' && budgetLocalMin !== null) {
    const ratio = recommendedBudgetLocal / Math.max(5_000, budgetLocalMin);
    budgetPressure = clamp(Math.round(ratio * 42), 10, 100);
  } else if (budgetUsdMin !== null) {
    const ratio = recommendedBudgetUsd / Math.max(250, budgetUsdMin);
    budgetPressure = clamp(Math.round(ratio * 42), 10, 100);
  }
  if (hasUnlimitedRevisions) {
    budgetPressure = Math.min(100, budgetPressure + 28);
  }

  const { health, tiltDeg, axes } = classifyHealthAndTilt({
    scopeLoad,
    timePressure,
    budgetPressure,
    feasibilityWarningsCount,
    hasUnlimitedRevisions,
    hasBuilderCopyShortWindow,
  });

  const levers: RecommendedLever[] = [];

  if (scopeLoad >= 55 || multiPlatform) {
    const dropPct = Math.min(45, Math.max(20, Math.round(scopeLoad * 0.45)));
    levers.push({
      id: 'lever-trim-scope',
      label: `Trim to 1–5 Core Pages (-${dropPct} scopeLoad)`,
      detail: 'Defer secondary apps/dashboards to Phase 2 Out-of-Scope to fit timeline & budget.',
      decisionKey: 'scope_pages',
      templateText: '5 pages: Home, About, Services, Pricing, Contact',
    });
  }

  if (timePressure >= 55 || hasTimelineConflict) {
    const dropPct = Math.min(50, Math.max(25, Math.round(timePressure * 0.45)));
    levers.push({
      id: 'lever-extend-time',
      label: `Extend Launch to 6–8 Weeks (-${dropPct} timePressure)`,
      detail: 'Replaces rush timing with phased milestone QA and client asset buffers.',
      decisionKey: 'deadline',
      templateText: 'Target launch within 8 weeks (fixed milestone).',
    });
  }

  if (budgetPressure >= 55 && budgetLocalMin !== null) {
    const step = currency === 'INR' ? 5000 : 500;
    const targetFloor = Math.ceil(recommendedBudgetLocal / step) * step;
    const minCap = currency === 'INR' ? 30_000 : 3500;
    const targetText = formatBudgetAmount(targetFloor, currency);
    const currentText = formatBudgetAmount(budgetLocalMin, currency);
    const templateTextAmount = formatBudgetAmount(Math.max(minCap, targetFloor), currency);
    levers.push({
      id: 'lever-raise-budget',
      label: `Raise Cap to >= ${targetText} ${currency}`,
      detail: `Matches ~${scopePoints} complexity points cleanly (current floor ~${currentText}).`,
      decisionKey: 'budget',
      templateText: `Budget is ${templateTextAmount} fixed cap`,
    });
  }

  if (hasUnlimitedRevisions) {
    levers.push({
      id: 'lever-cap-revisions',
      label: 'Cap at 2 Revision Rounds',
      detail: 'Protects fixed-price delivery from open-ended feedback cycles.',
      decisionKey: 'revision_rounds',
      templateText: '2 revision rounds included; extra changes billed separately',
    });
  }

  if (levers.length === 0 && !unboundedAcceptanceRisk) {
    levers.push({
      id: 'lever-keep-balanced',
      label: 'Current Scope × Time × Budget Balance Healthy',
      detail: isDraftMode
        ? 'Selected draft answers stay within realistic delivery tolerances.'
        : confirmedCount >= 5
          ? 'Verified requirements show zero contradictory cost/schedule pressures.'
          : 'Confirm remaining open slots to verify full-sprint capacity.',
    });
  }

  const tradeoffs = Array.from(
    new Set([...levers.map((l) => `${l.label}: ${l.detail}`), ...extraTradeoffs]),
  ).slice(0, 3);

  const activeSignalsCount =
    feasibilityWarningsCount +
    (hasTimelineConflict ? 1 : 0) +
    (budgetPressure >= 65 ? 1 : 0) +
    (timePressure >= 65 ? 1 : 0);

  return {
    health,
    headline:
      health === 'impossible'
        ? isDraftMode
          ? 'Impossible Triangle (Pre-Submit Warning)'
          : 'Impossible Triangle Detected'
        : health === 'tight'
          ? 'Tight Delivery Trade-off'
          : isDraftMode
            ? 'Balanced Draft Selection'
            : confirmedCount >= 5
              ? 'Balanced Scope Triangle'
              : 'Awaiting Core Pillars',
    summary:
      health === 'impossible'
        ? `Scope load (${scopeLoad}/100) conflicts with ${budgetLocalMin ? `${formatBudgetAmount(budgetLocalMin, currency)} ${currency} budget` : 'timeline'} and ${estimatedWeeks ? `${estimatedWeeks}w schedule` : 'capacity'} — apply a lever.`
        : health === 'tight'
          ? `Scope load ${scopeLoad}/100 with moderate schedule/cost pressure — lock exclusions & revision caps.`
          : 'Scope, schedule, and budget signals stay balanced.',
    tiltDeg,
    axes,
    metrics: {
      scopePoints,
      scopeLoad,
      timePressure,
      budgetPressure,
      estimatedWeeks,
      budgetUsdMin,
      budgetUsdMax,
      currency,
      budgetLocalMin,
      budgetLocalMax,
    },
    levers: levers.slice(0, 3),
    tradeoffs,
    activeSignalsCount,
  };
}

interface NormalizedTriangleSource {
  scopeText: string;
  platformText: string;
  budgetText: string;
  deadlineText: string;
  contentText: string;
  revisionText: string;
  hasTimelineConflict: boolean;
  feasibilityWarningsCount: number;
  unboundedAcceptanceRisk: boolean;
  isDraftMode: boolean;
  confirmedCount: number;
  extraTradeoffs: string[];
  copyMissingRegex: RegExp;
}

function evaluateNormalizedIronTriangleInput(
  input: NormalizedTriangleSource,
  referenceDate: Date,
): IronTriangleAssessment {
  const { scopePoints, scopeLoad, multiPlatform } = computeScopeComplexity(
    input.scopeText,
    input.platformText,
  );
  const { currency, minLocal, maxLocal, minUsd, maxUsd } = parseNormalizedBudgets(input.budgetText);
  const estimatedWeeks = parseEstimatedWeeks(input.deadlineText, referenceDate);

  const hasUnlimitedRevisions = /\bunlimited\b/i.test(input.revisionText);
  const hasBuilderCopyShortWindow =
    estimatedWeeks !== null &&
    estimatedWeeks <= 4 &&
    input.copyMissingRegex.test(input.contentText);

  return buildQuantitativeAssessment({
    scopePoints,
    scopeLoad,
    multiPlatform,
    estimatedWeeks,
    currency,
    budgetLocalMin: minLocal,
    budgetLocalMax: maxLocal,
    budgetUsdMin: minUsd,
    budgetUsdMax: maxUsd,
    hasTimelineConflict: input.hasTimelineConflict,
    hasUnlimitedRevisions,
    hasBuilderCopyShortWindow,
    feasibilityWarningsCount: input.feasibilityWarningsCount,
    unboundedAcceptanceRisk: input.unboundedAcceptanceRisk,
    isDraftMode: input.isDraftMode,
    confirmedCount: input.confirmedCount,
    extraTradeoffs: input.extraTradeoffs,
  });
}

/**
 * Evaluates quantitative Scope x Time x Budget physics from verified backend findings.
 */
export function evaluateAnalysisIronTriangle(
  analysis: AnalyzeResponse,
  referenceDate = new Date(),
): IronTriangleAssessment {
  const warnings: readonly FeasibilityWarning[] = analysis.feasibilityWarnings;
  const activeItems = analysis.items.filter((i: VerifiedItem) => !i.supersededBy);

  const textForCategory = (
    keys: readonly KeyDecisionId[],
    categories: readonly VerifiedItem['category'][] = [],
  ) =>
    activeItems
      .filter(
        (i) =>
          (i.decisionKey !== undefined && keys.includes(i.decisionKey)) ||
          categories.includes(i.category),
      )
      .map((i) => i.quote ?? i.summary)
      .join(' ');

  return evaluateNormalizedIronTriangleInput(
    {
      scopeText: textForCategory(['scope_pages', 'core_features'], ['deliverable', 'feature']),
      platformText: textForCategory(['platform_tech']),
      budgetText: textForCategory(['budget']),
      deadlineText: textForCategory(['deadline']),
      contentText: textForCategory(['content_provider']),
      revisionText: textForCategory(['revision_rounds']),
      hasTimelineConflict: activeItems.some(
        (i) =>
          i.label === 'Unclear' &&
          (i.decisionKey === 'deadline' ||
            /conflict|contradict|asap|rush/i.test(`${i.summary} ${i.quote ?? ''}`)),
      ),
      feasibilityWarningsCount: warnings.length,
      unboundedAcceptanceRisk: warnings.some((w) => w.ruleId === 'unbounded-acceptance-risk'),
      isDraftMode: false,
      confirmedCount: analysis.clarity.confirmed,
      extraTradeoffs: warnings.map((w) => w.detail),
      copyMissingRegex: /\b(builder will write|agency|copywriter)\b/i,
    },
    referenceDate,
  );
}

/**
 * Evaluates live Scope x Time x Budget physics inside the Guided Chatbot or Client Portal
 * as users toggle Blueprints, Option Charts, or Levers before submitting.
 */
export function evaluateDraftIronTriangle(
  questions: readonly ClientQuestion[],
  drafts: Readonly<Record<string, string>>,
  confirmedContext: readonly BriefField[] = [],
  referenceDate = new Date(),
): IronTriangleAssessment {
  const conflicts: ChatbotConflictTip[] = evaluateChatbotConflicts(questions, drafts);
  const contextByKey = new Map(
    confirmedContext.map((f) => [f.key, f.status === 'confirmed' ? f.value : '']),
  );

  const textFor = (key: KeyDecisionId): string => {
    const drafted = questions
      .filter((q) => q.decisionKey === key)
      .map((q) => drafts[q.id] ?? '')
      .filter((v) => v.trim().length > 0)
      .join(' ');
    return `${drafted} ${contextByKey.get(key) ?? ''}`.trim();
  };

  return evaluateNormalizedIronTriangleInput(
    {
      scopeText: `${textFor('scope_pages')} ${textFor('core_features')} ${contextByKey.get('deliverable') ?? ''}`,
      platformText: textFor('platform_tech'),
      budgetText: textFor('budget'),
      deadlineText: textFor('deadline'),
      contentText: textFor('content_provider'),
      revisionText: textFor('revision_rounds'),
      hasTimelineConflict: conflicts.some((c) => c.id === 'conflict-scope-timeline'),
      feasibilityWarningsCount: conflicts.length,
      unboundedAcceptanceRisk: false,
      isDraftMode: true,
      confirmedCount: confirmedContext.filter((f) => f.status === 'confirmed').length,
      extraTradeoffs: conflicts.map((c) => `${c.title}: ${c.detail}`),
      copyMissingRegex: /\b(builder will write|agency|tbd|not ready)\b/i,
    },
    referenceDate,
  );
}

/**
 * Simulates real-time "What-If" trade-offs across Lean v1 MVP, Balanced Build, and Phased Roadmap
 * without mutating backend findings until the user or client explicitly applies presets.
 */
export function simulateIronTriangleMode(
  base: IronTriangleAssessment,
  mode: ScopeWhatIfMode,
  context?: { outOfScopeCount?: number },
): SimulatedIronTriangleResult {
  if (mode === 'balanced') {
    return {
      ...base,
      mode: 'balanced',
      modeTitle: 'Balanced Build (Current Trajectory)',
      modeSummary: base.summary,
      recommendedActions: base.levers.map((l) => `${l.label} — ${l.detail}`),
      presetPatches: [],
      outOfScopeSuggestions: [],
    };
  }

  if (mode === 'lean') {
    const scopeLoad = clamp(base.metrics.scopeLoad - 35, 10, 100);
    const timePressure = clamp(base.metrics.timePressure - 25, 10, 100);
    const budgetPressure = clamp(base.metrics.budgetPressure - 30, 10, 100);
    const scopePoints = Math.max(10, Math.round(base.metrics.scopePoints * 0.6));
    const { health, tiltDeg, axes } = classifyHealthAndTilt({
      scopeLoad,
      timePressure,
      budgetPressure,
      feasibilityWarningsCount: 0,
      defaultNonZeroTilt: 4,
    });
    const existingExclusions = context?.outOfScopeCount ?? 0;

    return {
      ...base,
      health,
      headline:
        health === 'balanced' ? 'Lean v1 MVP Restores Balance' : 'Lean v1 MVP Cuts Delivery Risk',
      summary: `Trimming secondary screens into Out-of-Scope drops Scope Load by ${base.metrics.scopeLoad - scopeLoad} pts and lowers budget pressure cleanly.`,
      tiltDeg,
      axes,
      metrics: {
        ...base.metrics,
        scopePoints,
        scopeLoad,
        timePressure,
        budgetPressure,
      },
      mode: 'lean',
      modeTitle: 'Lean v1 MVP Simulation',
      modeSummary: `Locks v1 to essentials (${scopePoints} complexity pts)${existingExclusions > 0 ? ` alongside ${existingExclusions} active exclusion(s)` : ''}.`,
      recommendedActions: [
        'Keep v1 to 1–3 core screens plus primary intake/conversion flow.',
        'Move secondary dashboards, admin automation, and native mobile apps into Protected Out-of-Scope.',
      ],
      presetPatches: [
        {
          decisionKey: 'scope_pages',
          templateText: '1-page landing with core lead form (Lean v1 MVP)',
        },
        {
          decisionKey: 'deadline',
          templateText: 'Within 2 weeks for Lean v1 launch',
        },
      ],
      outOfScopeSuggestions: [
        'Deferred secondary pages, admin portal, and native mobile apps beyond Lean v1 MVP',
      ],
    };
  }

  // 'phased'
  const scopeLoad = clamp(base.metrics.scopeLoad - 10, 12, 100);
  const timePressure = clamp(base.metrics.timePressure - 30, 10, 100);
  const budgetPressure = clamp(base.metrics.budgetPressure - 20, 10, 100);
  const estimatedWeeks =
    base.metrics.estimatedWeeks !== null
      ? Math.max(6, Math.round(base.metrics.estimatedWeeks + 4))
      : 8;
  const { health, tiltDeg, axes } = classifyHealthAndTilt({
    scopeLoad,
    timePressure,
    budgetPressure,
    feasibilityWarningsCount: 0,
    defaultNonZeroTilt: 4,
  });

  return {
    ...base,
    health,
    headline:
      health === 'balanced'
        ? 'Phased Roadmap Stabilizes Delivery'
        : 'Phased Delivery Reduces Crunch',
    summary: `Splitting delivery into Phase 1 (Core Launch) and Phase 2 (Add-ons) eases timeline pressure by ${base.metrics.timePressure - timePressure} pts.`,
    tiltDeg,
    axes,
    metrics: {
      ...base.metrics,
      scopeLoad,
      timePressure,
      budgetPressure,
      estimatedWeeks,
    },
    mode: 'phased',
    modeTitle: 'Phased Roadmap Simulation (Phase 1 + Phase 2)',
    modeSummary: `Stages delivery across ~${estimatedWeeks} weeks with milestone billing gates between Phase 1 launch and Phase 2 extensions.`,
    recommendedActions: [
      'Phase 1 (Weeks 1–4): Ship core workflows, public views, and verified acceptance suite.',
      'Phase 2 (Weeks 5–8): Unlock secondary integrations, analytics dashboards, and add-ons.',
    ],
    presetPatches: [
      {
        decisionKey: 'deadline',
        templateText: 'Phase 1 launch within 4 weeks; Phase 2 within 8 weeks (Phased)',
      },
      {
        decisionKey: 'revision_rounds',
        templateText: '2 revision rounds per phase; additional rounds scoped per milestone',
      },
    ],
    outOfScopeSuggestions: ['Phase 2 add-on modules deferred until Phase 1 production sign-off'],
  };
}
