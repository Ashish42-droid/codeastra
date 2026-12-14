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
  summarize: (match: string) => string;
  decideKey?: (match: string) => KeyDecisionId | undefined;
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
      /(?:(?:USD|EUR|GBP|INR|Rs\.?|[$€£₹])\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*[kKmM])?\b|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:USD|EUR|GBP|INR|dollars?|rupees?|bucks)\b)/gi,
    category: 'constraint',
    decisionKey: 'budget',
    summarize: (m) => `Budget figure mentioned: ${m}`,
  },
  {
    regex:
      /\b(?:(?:by|before|due|on|launch(?:ing)?(?:\s+on)?|deadline(?:\s+is)?)\s+(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?))|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?)\b/gi,
    category: 'date',
    decisionKey: 'deadline',
    summarize: (m) => `Target date or timeframe stated: ${m}`,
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
      occupiedConfirmedSpans.push({ start, end });
      const resolvedKey = spec.decideKey ? spec.decideKey(quote) : spec.decisionKey;

      const dedupKey = `Confirmed:${spec.category}:${quote.toLowerCase().trim()}`;
      const existing = seenRuleByKey.get(dedupKey);
      if (existing) {
        existing.occurrenceCount = (existing.occurrenceCount ?? 1) + 1;
        continue;
      }

      const item: VerifiedItem = {
        id: `rule-confirmed-${confirmedIdx++}`,
        category: spec.category,
        label: 'Confirmed',
        summary: spec.summarize(quote),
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
