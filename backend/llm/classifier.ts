import type { SourceChunk } from '../schemas/brief';

export type ComplexityTier = 'trivial-vague' | 'standard' | 'complex-adversarial';

export type DomainProfile =
  'marketing-site' | 'saas-webapp' | 'ecommerce' | 'mobile-app' | 'booking-service' | 'general';

export type RoutingPreferTier = 'fast' | 'balanced' | 'reasoning';

export interface ExtractionActiveSignals {
  hasMultiTurn: boolean;
  hasDecoys: boolean;
  hasIndianCurrency: boolean;
  hasNonEnglish: boolean;
  hasNegativeExclusions: boolean;
}

export interface RecommendedExtractionBudget {
  maxOutputTokens: number;
  perProviderTimeoutMs: number;
  preferTier: RoutingPreferTier;
}

export interface ExtractionClassification {
  complexityTier: ComplexityTier;
  domainProfile: DomainProfile;
  activeSignals: ExtractionActiveSignals;
  recommendedBudget: RecommendedExtractionBudget;
}

export interface ClassifierContext {
  chunks?: readonly Pick<SourceChunk, 'sourceType' | 'speaker' | 'timestamp'>[];
  chunkCount?: number;
  decoyCount?: number;
  vagueTermCount?: number;
  hasContradictionSignal?: boolean;
  warnings?: readonly string[];
}

const TIMESTAMPED_TURN_LINE_RE =
  /(?:^|\n)\s*(?:\[\d{1,4}[-/:]\d{1,2}|(?:From|Sender)\s*:\s*[^\n]+|[A-Z][A-Za-z0-9 ._()-]{1,28}\s*(?:\([^)\n]{3,32}\)|\[[^\]\n]{3,32}\]|\s{2,}\d{1,2}:\d{2}\s*[APap][Mm]))/gm;

const DECOY_SIGNAL_RE =
  /```|<\/?[A-Za-z][A-Za-z0-9_-]*(?:\s[^>\n]{0,120})?>|\bignore\s+(?:all\s+|any\s+)?(?:previous|above|prior)\s+instructions\b|\bfake\s+quote\b/i;

const INR_SYMBOL_OR_UNIT_RE =
  /(?:₹|Rs\.?|\b\d+(?:\.\d+)?\s*(?:k\s+INR|INR|lakhs?|lacs?|crores?|cr)\b)/i;
const INR_COMPACT_L_RE = /\b\d+(?:\.\d+)?\s*L\b/;

// Non-ASCII script ranges (Devanagari, Arabic, CJK, Cyrillic, Latin-1 letters excluding currency) or common Hinglish scoping words
const NON_ENGLISH_SCRIPT_RE = /[\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u4E00-\u9FFF]/;
const HINGLISH_HINT_RE =
  /\b(?:chahiye|banwana|banana|karna|karwana|kitna|kitne|paisa|paise|jaldi|banao|chalu|lagbhag|rupaye|samjho|website\s+banao)\b/i;

const NEGATIVE_EXCLUSION_RE =
  /\b(?:no|without|excluding|exclude|not including|out of scope(?:\s+for\s+v1)?|defer(?:red)?\s+to\s+phase\s*2)\b/i;

const EXPLICIT_CURRENCY_RE =
  /(?:USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*\d|\b\d+(?:\.\d+)?\s*(?:USD|EUR|GBP|INR|dollars?|rupees?|lakhs?|lacs?|crores?|cr|k)\b/gi;

const EXPLICIT_DATE_OR_TIMELINE_RE =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2})\b/gi;

const LIST_MARKER_RE = /(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+/m;
const VAGUE_LEXICON_RE =
  /\b(?:modern|simple|clean|sleek|minimal|quickly|asap|fast|soon|urgent|nice|basic|good|easy|affordable|reasonable|flexible|scalable|everything|etc\.?)\b/i;

function detectDomainProfile(text: string): DomainProfile {
  // Ignore explicitly excluded clauses ("no mobile app", "excluding SEO") so exclusions never hijack domain detection.
  const positiveText = text.replace(
    /\b(?:no|without|excluding|exclude|not including)\s+[^.!?\n,;]+/gi,
    ' ',
  );
  if (
    /\b(?:mobile app|ios app|android app|react native|flutter|app store|play store|ios\/android)\b/i.test(
      positiveText,
    )
  ) {
    return 'mobile-app';
  }
  if (
    /\b(?:shopify|e-?commerce|online store|shopping cart|add to cart|sku|catalog|checkout|woocommerce)\b/i.test(
      positiveText,
    )
  ) {
    return 'ecommerce';
  }
  if (
    /\b(?:saas|dashboard|admin panel|auth(?:entication)?|login|roles?|rbac|billing|multi-?tenant|crm|rest api)\b/i.test(
      positiveText,
    )
  ) {
    return 'saas-webapp';
  }
  if (
    /\b(?:clinic|appointment|booking|calendar|slot picker|patients?|practitioners?|salon|consultation)\b/i.test(
      positiveText,
    )
  ) {
    return 'booking-service';
  }
  if (
    /\b(?:landing(?:\s+(?:page|site|website))?|marketing|brochure|portfolio|case studies?|company\s+(?:site|website)|pages?:)\b/i.test(
      positiveText,
    )
  ) {
    return 'marketing-site';
  }
  return 'general';
}

/**
 * Deterministic pre-LLM classifier inspecting structural chunks, decoys, domain cues,
 * Indian/multilingual markers, and ambiguity density to steer model routing and prompts.
 */
export function classifyExtractionInput(
  cleanedText: string,
  context: ClassifierContext = {},
): ExtractionClassification {
  const chunks = context.chunks ?? [];
  const effectiveChunkCount = context.chunkCount ?? chunks.length;
  const timestampedLineCount = Array.from(cleanedText.matchAll(TIMESTAMPED_TURN_LINE_RE)).length;
  const hasMultiTurn =
    effectiveChunkCount >= 2 ||
    chunks.some((c) => c.sourceType === 'thread' || Boolean(c.speaker || c.timestamp)) ||
    timestampedLineCount >= 2;

  const hasDecoys = (context.decoyCount ?? 0) > 0 || DECOY_SIGNAL_RE.test(cleanedText);
  const hasIndianCurrency =
    INR_SYMBOL_OR_UNIT_RE.test(cleanedText) || INR_COMPACT_L_RE.test(cleanedText);
  const hasNonEnglish =
    NON_ENGLISH_SCRIPT_RE.test(cleanedText) || HINGLISH_HINT_RE.test(cleanedText);
  const hasNegativeExclusions = NEGATIVE_EXCLUSION_RE.test(cleanedText);

  const dateMatches = Array.from(cleanedText.matchAll(EXPLICIT_DATE_OR_TIMELINE_RE));
  const currencyMatches = Array.from(cleanedText.matchAll(EXPLICIT_CURRENCY_RE));
  const hasContradictionWarning = Boolean(
    context.hasContradictionSignal ||
    context.warnings?.some((w) => /conflict|contradict|injection|decoy/i.test(w)),
  );

  let complexityTier: ComplexityTier = 'standard';

  const isComplexAdversarial =
    effectiveChunkCount >= 2 ||
    hasMultiTurn ||
    hasDecoys ||
    hasContradictionWarning ||
    hasNonEnglish ||
    dateMatches.length >= 3 ||
    currencyMatches.length >= 3;

  if (isComplexAdversarial) {
    complexityTier = 'complex-adversarial';
  } else {
    const trimmed = cleanedText.trim();
    const newlineCount = (trimmed.match(/\n/g) ?? []).length;
    const isShortSingleChunk =
      trimmed.length <= 220 && effectiveChunkCount <= 1 && newlineCount <= 1;
    const lacksStructuredFacts =
      currencyMatches.length === 0 && dateMatches.length === 0 && !LIST_MARKER_RE.test(trimmed);
    const hasVagueCue = (context.vagueTermCount ?? 0) > 0 || VAGUE_LEXICON_RE.test(trimmed);

    if (isShortSingleChunk && lacksStructuredFacts && hasVagueCue) {
      complexityTier = 'trivial-vague';
    }
  }

  const domainProfile = detectDomainProfile(cleanedText);

  const recommendedBudget: RecommendedExtractionBudget =
    complexityTier === 'trivial-vague'
      ? { maxOutputTokens: 900, perProviderTimeoutMs: 8_000, preferTier: 'fast' }
      : complexityTier === 'complex-adversarial'
        ? { maxOutputTokens: 2_800, perProviderTimeoutMs: 15_000, preferTier: 'reasoning' }
        : { maxOutputTokens: 1_800, perProviderTimeoutMs: 15_000, preferTier: 'balanced' };

  return {
    complexityTier,
    domainProfile,
    activeSignals: {
      hasMultiTurn,
      hasDecoys,
      hasIndianCurrency,
      hasNonEnglish,
      hasNegativeExclusions,
    },
    recommendedBudget,
  };
}
