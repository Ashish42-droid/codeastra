import { z } from 'zod';
import rawLexicon from '../../data/lexicon.json';
import type {
  Category,
  KeyDecisionId,
  LexiconEntry,
  SourceChunk,
  VagueTermHit,
  VerifiedItem,
} from '../../schemas/brief';
import { buildDecoyMaskedText, type DecoyMaskSpan } from '../ingestion/decoy-mask';
import { attachChunkProvenance } from '../ingestion/source-chunks';

import { LexiconEntrySchema } from '../../schemas/brief';

const LEXICON: LexiconEntry[] = z
  .array(LexiconEntrySchema)
  .parse(rawLexicon)
  .sort((a, b) => b.term.length - a.term.length);

export interface RuleEngineResult {
  vagueTerms: VagueTermHit[];
  ruleItems: VerifiedItem[];
  decoyMaskCount: number;
  decoyReasons: string[];
  decoySpans: DecoyMaskSpan[];
  maskedText: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function overlapsAny(
  start: number,
  end: number,
  spans: Array<{ start: number; end: number }>,
): boolean {
  return spans.some((span) => start < span.end && span.start < end);
}

function buildLexiconPattern(term: string): RegExp {
  const escaped = escapeRegex(term);
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');
}

interface PatternSpec {
  regex: RegExp;
  category: Category;
  decisionKey?: KeyDecisionId;
  summarize: (match: string, context?: { text: string; start: number; end: number }) => string;
  decideKey?: (match: string) => KeyDecisionId | undefined;
  isValidMatch?: (text: string, start: number, end: number, matchText: string) => boolean;
}

const CLAUSE_BREAK_CHARS = new Set(['\n', ';', '!', '?', '\u2014']);

function isSentencePeriod(text: string, dotIdx: number): boolean {
  const prev = dotIdx > 0 ? text[dotIdx - 1] : '';
  const next = dotIdx + 1 < text.length ? text[dotIdx + 1] : '';
  // Never treat decimal points (2.5) or "Rs." as a sentence boundary
  if (/\d/.test(prev ?? '') && /\d/.test(next ?? '')) {
    return false;
  }
  const preWord = text.slice(Math.max(0, dotIdx - 3), dotIdx + 1).toLowerCase();
  if (preWord === 'rs.' || preWord.endsWith('e.g.') || preWord.endsWith('i.e.')) {
    return false;
  }
  return dotIdx + 1 >= text.length || /\s/.test(next ?? '');
}

function findLocalClauseStart(text: string, pos: number): number {
  let start = 0;
  for (let i = pos - 1; i >= 0; i--) {
    const ch = text[i]!;
    if (CLAUSE_BREAK_CHARS.has(ch) || (ch === '.' && isSentencePeriod(text, i))) {
      start = i + 1;
      break;
    }
    if (ch === ':') {
      const prev = i > 0 ? text[i - 1] : '';
      const next = i + 1 < text.length ? text[i + 1] : '';
      if (!(/\d/.test(prev ?? '') && /\d/.test(next ?? ''))) {
        start = i + 1;
        break;
      }
    }
  }
  const segment = text.slice(start, pos);
  let bestPivotOffset = 0;
  const pivotRe =
    /(?:,\s*(?:but|instead|however|so|rather)\b|\b(?:but|instead|however|so)\s+(?:we\s+)?(?:stick|keep|use|go\s+with|budget|target|deadline)\b)/gi;
  for (const m of segment.matchAll(pivotRe)) {
    if (m.index !== undefined) {
      bestPivotOffset = m.index + m[0].length;
    }
  }
  return start + bestPivotOffset;
}

function findLocalClauseEnd(text: string, pos: number): number {
  let end = text.length;
  for (let i = pos; i < text.length; i++) {
    const ch = text[i]!;
    if (CLAUSE_BREAK_CHARS.has(ch) || (ch === '.' && isSentencePeriod(text, i))) {
      end = i;
      break;
    }
  }
  const segment = text.slice(pos, end);
  const pivotMatch = /,\s*(?:but|however|instead|so|and\s+(?:stick|use|keep))\b/i.exec(segment);
  if (pivotMatch && pivotMatch.index !== undefined) {
    return pos + pivotMatch.index;
  }
  return end;
}

const PRE_NEGATION_RE =
  /\b(?:(?:cannot|can't|couldn't|unable\s+to|won't|will\s+not|wouldn't|would\s+not|don't|do\s+not|didn't|did\s+not)\s+(?:afford|pay|spend|approve|accept|meet|hit|wait|stretch|go\s+(?:up\s+)?to|exceed|do)|reject(?:ed|ing)?|declin(?:e|ed|ing)|refus(?:e|ed|ing)|rul(?:e|ed|ing)\s+out|drop(?:ped|ping)?|cancel(?:led|ed|ing)?|veto(?:ed)?|nix(?:ed)?|instead\s+of|rather\s+than|other\s+than|out\s+of\s+the\s+question|(?:not|never)\s+(?:by|on|until|till|before|for|at|around|above|over|₹|\$|€|£|\d|[A-Z][a-z]+\s+\d)|no\s+way\s+(?:we\s+can|to)\s+(?:afford|pay|meet|wait))\b/gi;

const AFFIRMATION_AFTER_NEGATION_RE =
  /\b(?:stick(?:ing)?\s+to|keep(?:ing)?\s+to|go(?:ing)?\s+with|confirm(?:ed|ing)?|approv(?:e|ed))\b/i;

const POST_REJECTION_RE =
  /^\s*(?:is|are|was|seems?|sounds?|looks?)?\s*(?:rejected|declined|ruled\s+out|too\s+(?:high|expensive|much|costly|late|slow)|out\s+of\s+budget|over\s+budget|not\s+possible|not\s+affordable|unaffordable|won't\s+work|doesn't\s+work|cannot\s+work|can't\s+afford)\b/i;

const SPECULATIVE_SENTENCE_RE =
  /\b(?:thinking\s+out\s+loud|just\s+thinking|hypothetically|what\s+if|suppose|imagine\s+if|for\s+instance|rough\s+(?:guess|ballpark)|wild\s+guess)\b/i;

const SPECULATIVE_MODAL_RE =
  /\b(?:might|could|may)\s+(?:take|cost|be|need|require|reach|push|run|stretch|slip|delay|end\s+up)\b/i;

const CONDITIONAL_SPECULATION_RE =
  /\bif\s+(?:we|you|they)\s+(?:build|built|choose|chose|go\s+with|add|added|use|used|want|wanted|include|included|do|did)\b[^.!?\n]*\b(?:might|could|would|may)\b/i;

/**
 * Returns true if a budget or deadline span sits inside a negated/rejected clause
 * (e.g. "cannot afford ₹6,00,000") or a hypothetical/speculative estimate (e.g. "thinking out loud... might cost ₹6,00,000").
 */
export function isNegatedOrSpeculativeDecisionSpan(
  text: string,
  start: number,
  end: number,
): boolean {
  const clauseStart = findLocalClauseStart(text, start);
  const clauseEnd = findLocalClauseEnd(text, end);
  const preClause = text.slice(clauseStart, start);
  const postClause = text.slice(end, Math.min(clauseEnd, end + 60));

  let lastNegationEnd = -1;
  for (const m of preClause.matchAll(new RegExp(PRE_NEGATION_RE.source, PRE_NEGATION_RE.flags))) {
    if (m.index !== undefined) {
      lastNegationEnd = m.index + m[0].length;
    }
  }
  if (lastNegationEnd !== -1) {
    const afterNegation = preClause.slice(lastNegationEnd);
    if (!AFFIRMATION_AFTER_NEGATION_RE.test(afterNegation)) {
      return true;
    }
  }

  if (POST_REJECTION_RE.test(postClause)) {
    return true;
  }

  if (SPECULATIVE_MODAL_RE.test(preClause) || CONDITIONAL_SPECULATION_RE.test(preClause)) {
    return true;
  }

  const lastSentenceBreak = Math.max(
    text.lastIndexOf('\n', start - 1),
    text.lastIndexOf('.', start - 1),
    text.lastIndexOf('!', start - 1),
    text.lastIndexOf('?', start - 1),
  );
  const sentenceStart = lastSentenceBreak === -1 ? 0 : lastSentenceBreak + 1;
  const sentencePre = text.slice(sentenceStart, start);
  if (SPECULATIVE_SENTENCE_RE.test(sentencePre)) {
    return true;
  }

  return false;
}

const EXPLICIT_CURRENCY_MARKER_RE = /(?:USD|EUR|GBP|INR|Rs\.?|[$€£₹]|dollars?|rupees?|bucks)/i;

const BUDGET_CONTEXT_CUE_RE =
  /\b(?:budget|budgets|cost|costing|costs|price|pricing|fee|fees|spend|spending|cap|ceiling|allocated|allocate|allocation|quote|quoted|estimate|estimated|rate|charge|charges|pay|payment|paying|investment|retainer)\b/i;

const NON_BUDGET_UNIT_AFTER_RE =
  /^\s*(?:users?|visitors?|customers?|subscribers?|members?|downloads?|views?|clicks?|requests?|events?|rows?|records?|items?|products?|orders?|pages?|screens?|followers?|employees?|students?|patients?|meters?|km|gb|mb|kb|tb|liters?|litres?|kg|hrs?|hours?|lines?)\b/i;

const PHASED_BUDGET_CONTEXT_RE =
  /\b(?:phase\s*\d+|mvp|milestone|deposit|upfront|stage\s*\d+|tranche)\b/i;

function isValidBudgetMatch(text: string, start: number, end: number, matchText: string): boolean {
  if (isNegatedOrSpeculativeDecisionSpan(text, start, end)) {
    return false;
  }
  if (EXPLICIT_CURRENCY_MARKER_RE.test(matchText)) {
    return true;
  }
  const postSlice = text.slice(end, Math.min(text.length, end + 30));
  if (NON_BUDGET_UNIT_AFTER_RE.test(postSlice)) {
    return false;
  }
  const clauseStart = findLocalClauseStart(text, start);
  const preContext = text.slice(Math.max(clauseStart, start - 75), start);
  return (
    BUDGET_CONTEXT_CUE_RE.test(preContext) ||
    /^\s*(?:budget|total|cap|max|ceiling)\b/i.test(postSlice)
  );
}

const CONFIRMED_PATTERNS: PatternSpec[] = [
  {
    regex: /\b\d+\s+(?:pages?|screens?|views?|sections?|landing pages?)\b/gi,
    category: 'deliverable',
    decisionKey: 'scope_pages',
    summarize: (m) => `Explicit scope size stated: ${m}`,
  },
  {
    regex: /\b\d+\s+(?:revisions?|revision rounds?|rounds? of revisions?|iterations?)\b/gi,
    category: 'constraint',
    decisionKey: 'revision_rounds',
    summarize: (m) => `Revision limit stated: ${m}`,
  },
  {
    regex:
      /(?:(?:USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:k|m|million|lakhs?|lacs?|crores?|cr|l))?\b|\b\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:k|m|million|lakhs?|lacs?|crores?|cr|l))?\s*(?:USD|EUR|GBP|INR|Rs\.?|dollars?|rupees?|bucks)\b|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:lakhs?|lacs?|crores?|cr|million|[kmL])\b)/gi,
    category: 'constraint',
    decisionKey: 'budget',
    summarize: (m, ctx) => {
      if (ctx) {
        const clauseStart = findLocalClauseStart(ctx.text, ctx.start);
        const clausePre = ctx.text.slice(Math.max(clauseStart, ctx.start - 70), ctx.start);
        const clausePost = ctx.text.slice(ctx.end, Math.min(ctx.text.length, ctx.end + 40));
        if (PHASED_BUDGET_CONTEXT_RE.test(`${clausePre} ${m} ${clausePost}`)) {
          return `Budget phase/milestone figure mentioned: ${m}`;
        }
      }
      return `Budget figure mentioned: ${m}`;
    },
    isValidMatch: isValidBudgetMatch,
  },
  {
    regex:
      /\b(?:(?:by|before|due|on|launch(?:ing)?(?:\s+on)?|deadline(?:\s+is)?\s*:?|due\s*:)\s+(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?))|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?)\b/gi,
    category: 'date',
    decisionKey: 'deadline',
    summarize: (m) => `Target date or timeframe stated: ${m}`,
    isValidMatch: (text, start, end) => !isNegatedOrSpeculativeDecisionSpan(text, start, end),
  },
  {
    regex: /\b(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)\b/gi,
    category: 'constraint',
    summarize: (m) => `Reference URL shared: ${m}`,
  },
  {
    regex:
      /\b(?:(?:client|you|we|i|our team|your team)\s+(?:will|shall|'ll)\s+(?:provide|supply|send|share|write|prepare|handle|manage|deliver|upload|own)\s+(?:(?!\s+(?:by|before|due)\b)[^.!?\n,;]){3,55}|(?:content|copy|text|images?|photos?|logo|assets?|hosting)\s+(?:will be|to be)\s+(?:provided|supplied|handled|managed)\s+by\s+[A-Za-z\s]{2,30})\b/gi,
    category: 'responsibility',
    summarize: (m) => `Responsibility stated: ${m}`,
    decideKey: (m) =>
      /\b(?:content|copy|text|images?|photos?|logo|assets?|branding|media|videos?)\b/i.test(m)
        ? 'content_provider'
        : undefined,
  },
  {
    regex:
      /\b(?:Next\.js|React Native|React|TypeScript|WordPress|Webflow|Shopify|Wix|Squarespace|Vercel|Netlify|AWS|Firebase|Supabase|PostgreSQL|Flutter|Node\.js)\b/gi,
    category: 'constraint',
    decisionKey: 'platform_tech',
    summarize: (m) => `Platform or technology specified: ${m}`,
  },
  {
    regex:
      /\b(?:e-?commerce store|online store|landing page|web app|mobile app|ios app|android app|saas platform|web portal|website|dashboard|portfolio|blog|rest api)\b/gi,
    category: 'deliverable',
    summarize: (m) => `Deliverable type requested: ${m}`,
    decideKey: (m) => (/^(?:ios|android)\s+app$/i.test(m) ? 'platform_tech' : undefined),
  },
];

const NON_EXCLUSION_META_RE =
  /\b(?:not sure|no idea|no budget|no deadline|no timeline|no rush|no problem|no clear|no response|no longer|no guarantees|without clear|without exact)\b/i;

const NEGATIVE_BOUNDARY_PATTERNS: readonly RegExp[] = [
  /\b(?:excluding|exclude|not including|out of scope(?:\s+for\s+v1)?(?:\s*:)?|defer(?:red)?\s+to\s+phase\s*2)\s+[^.!?\n;]{3,68}/gi,
  /\b(?:no|without)\s+(?:(?:native|mobile|ios|android|custom)\s+)?(?:mobile apps?|ios\/?android apps?|ios apps?|android apps?|login(?:\s+accounts?)?|auth(?:entication)?|user accounts?|customer portal|payments?|checkout|seo|copywriting|blog|dashboard|crm|erp|migrations?|ecommerce|e-?commerce|cms|booking|chat|dark mode|multi-?language|localization|video|analytics|integrations?)(?:\s+(?:or|and|,)\s+(?!(?:excluding|exclude|not\s+including|out\s+of\s+scope|no|without)\b)[^.!?\n;,]{2,40})*(?:\s+in\s+v1)?/gi,
  /\b[A-Za-z0-9/&\s-]{3,45}\s+(?:is|are)?\s*(?:excluded|out of scope|phase\s*2\s*only|deferred to phase\s*2|not included(?:\s+in\s+v1)?)\b/gi,
];

function extractNegativeBoundaryFindings(
  scanText: string,
  originalText: string,
  occupiedVagueSpans: Array<{ start: number; end: number }>,
  occupiedConfirmedSpans: Array<{ start: number; end: number }>,
  seenRuleByKey: Map<string, VerifiedItem>,
  ruleItems: VerifiedItem[],
  startCounter: number,
): number {
  let confirmedIdx = startCounter;
  for (const basePattern of NEGATIVE_BOUNDARY_PATTERNS) {
    const pattern = new RegExp(basePattern.source, basePattern.flags);
    for (const match of scanText.matchAll(pattern)) {
      const rawIdx = match.index;
      if (rawIdx === undefined) {
        continue;
      }
      const rawSlice = originalText.slice(rawIdx, rawIdx + match[0].length);
      const leadingTrim = rawSlice.length - rawSlice.trimStart().length;
      const quote = rawSlice.trim();
      if (quote.length < 4 || NON_EXCLUSION_META_RE.test(quote)) {
        continue;
      }
      const start = rawIdx + leadingTrim;
      const end = start + quote.length;
      if (
        overlapsAny(start, end, occupiedVagueSpans) ||
        overlapsAny(start, end, occupiedConfirmedSpans)
      ) {
        continue;
      }
      occupiedConfirmedSpans.push({ start, end });
      const dedupKey = `Confirmed:constraint:exclusion:${quote.toLowerCase()}`;
      if (seenRuleByKey.has(dedupKey)) {
        continue;
      }
      const item: VerifiedItem = {
        id: `rule-exclusion-${confirmedIdx++}`,
        category: 'constraint',
        label: 'Confirmed',
        summary: `Out of scope confirmed: ${quote}`,
        quote,
        start,
        end,
        source: 'rule',
      };
      seenRuleByKey.set(dedupKey, item);
      ruleItems.push(item);
    }
  }
  return confirmedIdx;
}

export function getLexiconEntries(): readonly LexiconEntry[] {
  return LEXICON;
}

const FOLLOW_UP_LABEL_TO_KEY: Record<string, { key: KeyDecisionId; category: Category }> = {
  'scope & page count': { key: 'scope_pages', category: 'deliverable' },
  'core features & user actions': { key: 'core_features', category: 'feature' },
  'content & asset provider': { key: 'content_provider', category: 'responsibility' },
  'target deadline': { key: 'deadline', category: 'date' },
  'definition of done': { key: 'definition_of_done', category: 'decision' },
  'budget & constraints': { key: 'budget', category: 'constraint' },
  'target audience': { key: 'audience', category: 'decision' },
  'platform, tech & hosting': { key: 'platform_tech', category: 'constraint' },
  'revision rounds': { key: 'revision_rounds', category: 'constraint' },
  'payment & ownership': { key: 'payment_ownership', category: 'constraint' },
};

const NON_COMMITTAL_ANSWER =
  /^(?:tbd|to be confirmed|to be decided|not sure|unsure|unknown|pending|n\/a|none|\?+)$/i;

function findEarliestFollowUpBlock(text: string): { marker: string; index: number } | null {
  const markers = ['[Follow-up Answers]', '[Client Clarification]'];
  let best: { marker: string; index: number } | null = null;
  for (const marker of markers) {
    const idx = text.indexOf(marker);
    if (idx !== -1 && (best === null || idx < best.index)) {
      best = { marker, index: idx };
    }
  }
  return best;
}

function extractFollowUpBlockFindings(
  text: string,
  occupiedVagueSpans: Array<{ start: number; end: number }>,
  occupiedConfirmedSpans: Array<{ start: number; end: number }>,
  seenRuleByKey: Map<string, VerifiedItem>,
  ruleItems: VerifiedItem[],
  startCounter: number,
): number {
  const found = findEarliestFollowUpBlock(text);
  if (!found) {
    return startCounter;
  }

  let confirmedIdx = startCounter;
  const sectionStart = found.index + found.marker.length;
  const afterHeader = text.slice(sectionStart);
  const linePattern = /^-\s*([^:\n]+?)\s*:\s*(.+)$/gm;

  for (const match of afterHeader.matchAll(linePattern)) {
    const rawLabel = match[1]?.trim() ?? '';
    const rawAnswer = match[2]?.trim() ?? '';
    const mapping = FOLLOW_UP_LABEL_TO_KEY[rawLabel.toLowerCase()];
    const isExclusionClarification =
      /^(?:v1\s+)?scope\s+(?:exclusions|restrictions)$|^out\s+of\s+scope$/i.test(rawLabel);
    const isGeneralClarification =
      rawLabel.toLowerCase().startsWith('clarification') || isExclusionClarification;
    if ((!mapping && !isGeneralClarification) || rawAnswer.length < 2) {
      continue;
    }
    if (NON_COMMITTAL_ANSWER.test(rawAnswer)) {
      continue;
    }

    const matchOffset = match.index ?? 0;
    const answerRelIdx = match[0].indexOf(rawAnswer);
    if (answerRelIdx === -1) {
      continue;
    }
    const start = sectionStart + matchOffset + answerRelIdx;
    const end = start + rawAnswer.length;

    if (overlapsAny(start, end, occupiedVagueSpans) && !isExclusionClarification) {
      if (mapping) {
        const overlappingRuleVague = ruleItems.find(
          (item) =>
            item.label === 'Unclear' &&
            item.start !== undefined &&
            item.end !== undefined &&
            item.start < end &&
            start < item.end,
        );
        if (overlappingRuleVague) {
          overlappingRuleVague.decisionKey = mapping.key;
        } else {
          ruleItems.push({
            id: `rule-followup-unclear-${confirmedIdx++}`,
            category: mapping.category,
            label: 'Unclear',
            summary: `${rawLabel} answer "${rawAnswer}" still contains vague wording`,
            quote: rawAnswer,
            start,
            end,
            source: 'rule',
            decisionKey: mapping.key,
            why_vague:
              'Follow-up answer uses subjective or vague wording instead of concrete terms.',
            what_to_ask: `Could you clarify ${rawLabel.toLowerCase()} without vague phrasing like "${rawAnswer}"?`,
          });
        }
      }
      continue;
    }

    if (overlapsAny(start, end, occupiedConfirmedSpans)) {
      continue;
    }

    occupiedConfirmedSpans.push({ start, end });
    const category: Category = mapping
      ? mapping.category
      : isExclusionClarification
        ? 'constraint'
        : 'decision';
    const dedupKey = `Confirmed:${category}:${rawAnswer.toLowerCase()}`;
    if (seenRuleByKey.has(dedupKey)) {
      continue;
    }

    const item: VerifiedItem = {
      id: `rule-followup-${confirmedIdx++}`,
      category,
      label: 'Confirmed',
      summary: `${rawLabel} confirmed: ${rawAnswer}`,
      quote: rawAnswer,
      start,
      end,
      source: 'rule',
      ...(mapping ? { decisionKey: mapping.key } : {}),
    };
    seenRuleByKey.set(dedupKey, item);
    ruleItems.push(item);
  }

  return confirmedIdx;
}

/**
 * Deterministic rule scan: applies an index-preserving decoy mask, then detects lexicon vague terms,
 * structured follow-up answers, and explicit regex signals with exact character offsets and chunk provenance.
 */
export function runRuleEngine(text: string, chunks: readonly SourceChunk[] = []): RuleEngineResult {
  const {
    maskedText: scanText,
    maskedCount: decoyMaskCount,
    reasons: decoyReasons,
    maskedSpans: decoySpans,
  } = buildDecoyMaskedText(text);
  const vagueTerms: VagueTermHit[] = [];
  const ruleItems: VerifiedItem[] = [];
  const occupiedVagueSpans: Array<{ start: number; end: number }> = [];
  const occupiedConfirmedSpans: Array<{ start: number; end: number }> = [];

  const seenRuleByKey = new Map<string, VerifiedItem>();

  let vagueIdx = 1;
  for (const entry of LEXICON) {
    const pattern = buildLexiconPattern(entry.term);
    for (const match of scanText.matchAll(pattern)) {
      const start = match.index;
      if (start === undefined) {
        continue;
      }
      const quote = text.slice(start, start + match[0].length);
      const end = start + quote.length;
      if (overlapsAny(start, end, occupiedVagueSpans)) {
        continue;
      }
      occupiedVagueSpans.push({ start, end });
      const id = `rule-vague-${vagueIdx++}`;
      vagueTerms.push({
        id,
        term: entry.term,
        quote,
        start,
        end,
        category: entry.category,
        why_vague: entry.why_vague,
        what_to_ask: entry.what_to_ask,
      });

      const dedupKey = `Unclear:${entry.category}:${quote.toLowerCase().trim()}`;
      const existing = seenRuleByKey.get(dedupKey);
      if (existing) {
        existing.occurrenceCount = (existing.occurrenceCount ?? 1) + 1;
        continue;
      }

      const item: VerifiedItem = {
        id,
        category: entry.category,
        label: 'Unclear',
        summary: `Vague wording "${quote}" needs concrete definition`,
        quote,
        start,
        end,
        source: 'rule',
        why_vague: entry.why_vague,
        what_to_ask: entry.what_to_ask,
        ...(entry.category === 'date' ? { decisionKey: 'deadline' as const } : {}),
      };
      const withProv = chunks.length > 0 ? attachChunkProvenance(item, chunks) : item;
      seenRuleByKey.set(dedupKey, withProv);
      ruleItems.push(withProv);
    }
  }

  let confirmedIdx = 1;
  confirmedIdx = extractFollowUpBlockFindings(
    scanText,
    occupiedVagueSpans,
    occupiedConfirmedSpans,
    seenRuleByKey,
    ruleItems,
    confirmedIdx,
  );
  confirmedIdx = extractNegativeBoundaryFindings(
    scanText,
    text,
    occupiedVagueSpans,
    occupiedConfirmedSpans,
    seenRuleByKey,
    ruleItems,
    confirmedIdx,
  );

  for (const spec of CONFIRMED_PATTERNS) {
    const regex = new RegExp(spec.regex.source, spec.regex.flags);
    for (const match of scanText.matchAll(regex)) {
      const start = match.index;
      if (start === undefined) {
        continue;
      }
      const quote = text.slice(start, start + match[0].length);
      const end = start + quote.length;
      if (overlapsAny(start, end, occupiedVagueSpans)) {
        continue;
      }
      if (overlapsAny(start, end, occupiedConfirmedSpans)) {
        continue;
      }
      if (spec.isValidMatch && !spec.isValidMatch(text, start, end, quote)) {
        continue;
      }
      occupiedConfirmedSpans.push({ start, end });
      const resolvedKey = spec.decideKey ? spec.decideKey(quote) : spec.decisionKey;

      const matchingChunk =
        chunks.length > 1
          ? chunks.find((c) => c.globalStart <= start && end <= c.globalEnd)
          : undefined;
      const chunkScopePrefix =
        matchingChunk &&
        (matchingChunk.sourceType === 'thread' || matchingChunk.sourceType === 'follow_up')
          ? `${matchingChunk.id}:`
          : '';
      const dedupKey = `${chunkScopePrefix}Confirmed:${spec.category}:${quote.toLowerCase().trim()}`;
      const existing = seenRuleByKey.get(dedupKey);
      if (existing) {
        existing.occurrenceCount = (existing.occurrenceCount ?? 1) + 1;
        continue;
      }

      const item: VerifiedItem = {
        id: `rule-confirmed-${confirmedIdx++}`,
        category: spec.category,
        label: 'Confirmed',
        summary: spec.summarize(quote, { text, start, end }),
        quote,
        start,
        end,
        source: 'rule',
        ...(resolvedKey ? { decisionKey: resolvedKey } : {}),
      };
      const withProv = chunks.length > 0 ? attachChunkProvenance(item, chunks) : item;
      seenRuleByKey.set(dedupKey, withProv);
      ruleItems.push(withProv);
    }
  }

  if (chunks.length > 0) {
    for (let idx = 0; idx < ruleItems.length; idx++) {
      const curr = ruleItems[idx]!;
      if (!curr.sourceId && curr.start !== undefined && curr.end !== undefined) {
        ruleItems[idx] = attachChunkProvenance(curr, chunks);
      }
    }
  }

  vagueTerms.sort((a, b) => a.start - b.start);
  ruleItems.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));

  return { vagueTerms, ruleItems, decoyMaskCount, decoyReasons, decoySpans, maskedText: scanText };
}
