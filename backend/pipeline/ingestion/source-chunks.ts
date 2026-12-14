import type {
  ChronologicalOverride,
  KeyDecisionId,
  SourceChunk,
  SourceChunkInput,
  SourceType,
  VerifiedItem,
} from '../../schemas/brief';

const FOLLOW_UP_MARKER = '[Follow-up Answers]';
const CLIENT_CLARIFICATION_MARKER = '[Client Clarification]';
const ORIGINAL_MARKER = '[Original Request]';

const NON_SPEAKER_LABELS = new Set([
  'features',
  'feature',
  'budget',
  'timeline',
  'deadline',
  'scope',
  'deliverable',
  'deliverables',
  'notes',
  'note',
  'summary',
  'requirements',
  'requirement',
  'clarification',
  'original request',
  'follow-up answers',
  'http',
  'https',
  'mailto',
  'from',
  'sender',
  'to',
  'cc',
  'bcc',
  'subject',
  'date',
  'sent',
  'received',
  'reply-to',
  're',
  'fwd',
  'total',
  'cost',
  'price',
  'pricing',
  'milestone',
  'milestones',
  'status',
  'priority',
  'platform',
  'tech',
  'stack',
  'hosting',
  'audience',
  'users',
  'revisions',
  'revision',
  'payment',
  'ownership',
  'content',
  'assets',
  'acceptance',
  'criteria',
  'pages',
  'screens',
  'warning',
  'error',
  'update',
  'updates',
  'correction',
  'revision',
  'addendum',
]);

const FIELD_LABEL_PREFIX_RE =
  /^(?:budget|timeline|deadline|scope|feature|features|deliverable|deliverables|cost|price|pricing|payment|revision|revisions|content|platform|tech|hosting|audience|definition|acceptance|phase|step|option|question|answer|milestone|risk|status|note|item|total|summary|project|overview|requirements?|update|updates|correction|addendum)\b/i;

function isLikelyFieldLabel(candidate: string): boolean {
  const lower = candidate.trim().toLowerCase();
  if (!lower) {
    return true;
  }
  return NON_SPEAKER_LABELS.has(lower) || FIELD_LABEL_PREFIX_RE.test(lower);
}

interface ParsedTurnMatch {
  lineStart: number;
  lineEnd: number;
  speaker: string;
  timestamp?: string;
  body: string;
  hasExplicitTimestamp: boolean;
  inEmailHeaderBlock?: boolean;
}

const WHATSAPP_TURN_RE =
  /^\[?(\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?(?:\s*[-–]\s*|\s+)([^:\n]{1,40}):\s*(.+)$/;
const ISO_OR_SLACK_TURN_RE =
  /^\[?(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?|\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?\s+([A-Za-z][^:\n]{1,40}):\s*(.+)$/;
const SLACK_COPY_TURN_RE =
  /^([A-Z][A-Za-z0-9 ._()-]{1,32}?)\s{2,}(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)(?:\s+(.+))?$/;
const SLACK_HEADER_ONLY_RE =
  /^([A-Z][A-Za-z0-9._-]+(?:\s+[A-Z][A-Za-z0-9._-]+){0,2})\s+(\d{1,2}:\d{2}(?::\d{2})?\s*[APap][Mm])$/;
const NAMED_TURN_RE =
  /^([A-Z][A-Za-z0-9 ._()-]{1,32}?)(?:\s*(?:\(([^)\n]{3,32})\)|\[([^\]\n]{3,32})]))?\s*:\s+(.+)$/;
const EMAIL_FROM_RE = /^(?:From|Sender)\s*:\s*(.+)$/i;
const EMAIL_DATE_RE = /^(?:Date|Sent)\s*:\s*(.+)$/i;
const EMAIL_META_HEADER_RE = /^(?:To|Cc|Bcc|Subject|Reply-To)\s*:\s*.*$/i;

function normalizeEmailSender(raw: string): string {
  const withoutBrackets = raw
    .replace(/<[^>]+>/g, '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();
  if (withoutBrackets.length > 0) {
    return withoutBrackets.slice(0, 48);
  }
  const emailMatch = /<([^>\s]+)>/.exec(raw);
  return (emailMatch?.[1] ?? raw.trim()).slice(0, 48);
}

function matchThreadHeaderLine(line: string): {
  speaker: string;
  timestamp?: string;
  body: string;
  hasExplicitTimestamp: boolean;
} | null {
  const wa = WHATSAPP_TURN_RE.exec(line);
  if (wa) {
    const speaker = wa[2]?.trim() ?? '';
    const timestamp = wa[1]?.trim();
    const body = wa[3]?.trim() ?? '';
    if (speaker && body && !isLikelyFieldLabel(speaker)) {
      return {
        speaker,
        ...(timestamp ? { timestamp } : {}),
        body,
        hasExplicitTimestamp: true,
      };
    }
  }

  const iso = ISO_OR_SLACK_TURN_RE.exec(line);
  if (iso) {
    const timestamp = iso[1]?.trim();
    const speaker = iso[2]?.trim() ?? '';
    const body = iso[3]?.trim() ?? '';
    if (speaker && body && !isLikelyFieldLabel(speaker)) {
      return {
        speaker,
        ...(timestamp ? { timestamp } : {}),
        body,
        hasExplicitTimestamp: true,
      };
    }
  }

  const slackCopy = SLACK_COPY_TURN_RE.exec(line);
  if (slackCopy) {
    const speaker = slackCopy[1]?.trim() ?? '';
    const timestamp = slackCopy[2]?.trim();
    const body = (slackCopy[3] ?? '').trim();
    if (speaker && !isLikelyFieldLabel(speaker)) {
      return {
        speaker,
        ...(timestamp ? { timestamp } : {}),
        body,
        hasExplicitTimestamp: true,
      };
    }
  }

  const slackHeaderOnly = SLACK_HEADER_ONLY_RE.exec(line);
  if (slackHeaderOnly) {
    const speaker = slackHeaderOnly[1]?.trim() ?? '';
    const timestamp = slackHeaderOnly[2]?.trim();
    if (speaker && !isLikelyFieldLabel(speaker)) {
      return {
        speaker,
        ...(timestamp ? { timestamp } : {}),
        body: '',
        hasExplicitTimestamp: true,
      };
    }
  }

  const named = NAMED_TURN_RE.exec(line);
  if (named) {
    const speaker = named[1]?.trim() ?? '';
    const rawTs = (named[2] ?? named[3])?.trim();
    const body = named[4]?.trim() ?? '';
    if (speaker && body && !isLikelyFieldLabel(speaker) && !/^\d/.test(speaker)) {
      const hasTs = Boolean(
        rawTs &&
        /\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(
          rawTs,
        ),
      );
      return {
        speaker,
        ...(rawTs ? { timestamp: rawTs } : {}),
        body,
        hasExplicitTimestamp: hasTs,
      };
    }
  }

  return null;
}

/**
 * Detects multi-turn chat/email lines inside a text segment and returns chunks
 * whose globalStart/globalEnd point into the full parent string.
 */
function parseThreadTurnsInSlice(
  fullText: string,
  sliceStart: number,
  sliceEnd: number,
  sourceName: string,
  fallbackType: SourceType,
  startOrder: number,
  pageOrSection?: string,
): SourceChunk[] | null {
  const segment = fullText.slice(sliceStart, sliceEnd);
  const lines = segment.split('\n');
  const rawTurns: ParsedTurnMatch[] = [];

  let cursor = sliceStart;
  for (const line of lines) {
    const lineStart = cursor;
    const lineEnd = cursor + line.length;
    cursor = lineEnd + 1;

    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const emailFrom = EMAIL_FROM_RE.exec(trimmed);
    if (emailFrom && emailFrom[1]!.trim()) {
      const speaker = normalizeEmailSender(emailFrom[1]!);
      if (speaker && !isLikelyFieldLabel(speaker)) {
        rawTurns.push({
          lineStart,
          lineEnd,
          speaker,
          body: '',
          hasExplicitTimestamp: false,
          inEmailHeaderBlock: true,
        });
        continue;
      }
    }

    const activeTurn = rawTurns[rawTurns.length - 1];
    if (activeTurn?.inEmailHeaderBlock && activeTurn.body === '') {
      const emailDate = EMAIL_DATE_RE.exec(trimmed);
      if (emailDate && emailDate[1]!.trim()) {
        activeTurn.timestamp = emailDate[1]!.trim();
        activeTurn.hasExplicitTimestamp = true;
        activeTurn.lineEnd = lineEnd;
        continue;
      }
      if (EMAIL_META_HEADER_RE.test(trimmed)) {
        activeTurn.lineEnd = lineEnd;
        continue;
      }
      activeTurn.inEmailHeaderBlock = false;
    }

    const header = matchThreadHeaderLine(trimmed);
    if (header) {
      rawTurns.push({
        lineStart,
        lineEnd,
        speaker: header.speaker,
        ...(header.timestamp ? { timestamp: header.timestamp } : {}),
        body: header.body,
        hasExplicitTimestamp: header.hasExplicitTimestamp,
      });
    } else if (rawTurns.length > 0) {
      const prev = rawTurns[rawTurns.length - 1]!;
      prev.lineEnd = lineEnd;
      prev.body = prev.body ? `${prev.body}\n${trimmed}` : trimmed;
    }
  }

  const nonEmptyTurns = rawTurns.filter((turn) => turn.body.trim().length > 0);
  // Require >= 2 turns (and non-empty bodies)
  if (nonEmptyTurns.length < 2) {
    return null;
  }

  return nonEmptyTurns.map((turn, idx) => ({
    id: `chunk-thread-${startOrder + idx + 1}`,
    sourceName,
    sourceType: fallbackType === 'paste' ? 'thread' : fallbackType,
    ...(pageOrSection ? { pageOrSection } : { pageOrSection: `Turn ${idx + 1}` }),
    speaker: turn.speaker,
    ...(turn.timestamp ? { timestamp: turn.timestamp } : {}),
    order: startOrder + idx,
    globalStart: turn.lineStart,
    globalEnd: turn.lineEnd,
    text: fullText.slice(turn.lineStart, turn.lineEnd),
  }));
}

function findClarificationTailIndex(
  cleanedText: string,
): { index: number; isClientPortal: boolean } | null {
  const followIdx = cleanedText.indexOf(FOLLOW_UP_MARKER);
  const portalIdx = cleanedText.indexOf(CLIENT_CLARIFICATION_MARKER);
  if (followIdx === -1 && portalIdx === -1) {
    return null;
  }
  if (portalIdx !== -1 && (followIdx === -1 || portalIdx < followIdx)) {
    return { index: portalIdx, isClientPortal: true };
  }
  return { index: followIdx, isClientPortal: false };
}

function splitOriginalAndFollowUp(cleanedText: string): {
  originalStart: number;
  originalEnd: number;
  followUpStart: number | null;
  followUpEnd: number | null;
  isClientPortal: boolean;
} {
  const tail = findClarificationTailIndex(cleanedText);
  const followIdx = tail?.index ?? -1;
  let originalStart = 0;
  if (cleanedText.startsWith(ORIGINAL_MARKER)) {
    originalStart = ORIGINAL_MARKER.length;
    while (originalStart < cleanedText.length && /\s/.test(cleanedText[originalStart]!)) {
      originalStart += 1;
    }
  }

  if (followIdx === -1) {
    return {
      originalStart,
      originalEnd: cleanedText.length,
      followUpStart: null,
      followUpEnd: null,
      isClientPortal: false,
    };
  }

  let originalEnd = followIdx;
  while (originalEnd > originalStart && /\s/.test(cleanedText[originalEnd - 1]!)) {
    originalEnd -= 1;
  }

  return {
    originalStart,
    originalEnd,
    followUpStart: followIdx,
    followUpEnd: cleanedText.length,
    isClientPortal: tail?.isClientPortal ?? false,
  };
}

/**
 * Builds canonical SourceChunk[] with exact globalStart/globalEnd offsets into the assembled cleanedText.
 * When chunks are provided by multi-document/thread import, preserves their provenance metadata;
 * otherwise parses thread turns and [Follow-up Answers] directly from cleanedText.
 */
export function buildCanonicalChunks(
  cleanedText: string,
  providedChunks?: readonly SourceChunkInput[],
): { text: string; chunks: SourceChunk[] } {
  if (providedChunks && providedChunks.length > 0) {
    const sorted = [...providedChunks]
      .filter((c) => c.text.trim().length > 0)
      .sort((a, b) => a.order - b.order);

    const chunks: SourceChunk[] = [];
    const parts: string[] = [];
    let cursor = 0;

    for (let i = 0; i < sorted.length; i++) {
      const inputChunk = sorted[i]!;
      const normalizedBody = inputChunk.text
        .normalize('NFC')
        .replace(/\r\n?/g, '\n')
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        .trim();
      if (!normalizedBody) {
        continue;
      }
      if (parts.length > 0) {
        cursor += 2; // '\n\n'
      }
      const globalStart = cursor;
      const globalEnd = globalStart + normalizedBody.length;
      parts.push(normalizedBody);
      cursor = globalEnd;

      chunks.push({
        id: inputChunk.id,
        sourceName: inputChunk.sourceName,
        sourceType: inputChunk.sourceType,
        ...(inputChunk.pageOrSection ? { pageOrSection: inputChunk.pageOrSection } : {}),
        ...(inputChunk.speaker ? { speaker: inputChunk.speaker } : {}),
        ...(inputChunk.timestamp ? { timestamp: inputChunk.timestamp } : {}),
        order: i,
        globalStart,
        globalEnd,
        text: normalizedBody,
      });
    }

    const assembled = parts.join('\n\n');
    // Also preserve any trailing [Follow-up Answers] / [Client Clarification] appended onto cleanedText
    const tail = findClarificationTailIndex(cleanedText);
    const hasFollowChunk = chunks.some((c) => c.sourceType === 'follow_up');
    if (tail !== null && !hasFollowChunk) {
      const followSlice = cleanedText.slice(tail.index).trim();
      if (followSlice.length > 0) {
        const globalStart = assembled.length > 0 ? assembled.length + 2 : 0;
        const globalEnd = globalStart + followSlice.length;
        chunks.push({
          id: `chunk-followup-${chunks.length + 1}`,
          sourceName: tail.isClientPortal ? 'Client Clarification' : 'Follow-up Answers',
          sourceType: 'follow_up',
          pageOrSection: tail.isClientPortal ? 'Share Portal Reply' : 'Client Clarification',
          speaker: 'Client',
          order: chunks.length,
          globalStart,
          globalEnd,
          text: followSlice,
        });
        return {
          text: assembled.length > 0 ? `${assembled}\n\n${followSlice}` : followSlice,
          chunks,
        };
      }
    }

    return { text: assembled, chunks };
  }

  const { originalStart, originalEnd, followUpStart, followUpEnd, isClientPortal } =
    splitOriginalAndFollowUp(cleanedText);

  const chunks: SourceChunk[] = [];

  if (originalEnd > originalStart) {
    const parsedTurns = parseThreadTurnsInSlice(
      cleanedText,
      originalStart,
      originalEnd,
      'Pasted Thread',
      'paste',
      0,
    );
    if (parsedTurns && parsedTurns.length >= 2) {
      chunks.push(...parsedTurns);
    } else {
      chunks.push({
        id: 'chunk-main-1',
        sourceName: 'Original Request',
        sourceType: 'paste',
        order: 0,
        globalStart: originalStart,
        globalEnd: originalEnd,
        text: cleanedText.slice(originalStart, originalEnd),
      });
    }
  }

  if (followUpStart !== null && followUpEnd !== null && followUpEnd > followUpStart) {
    chunks.push({
      id: `chunk-followup-${chunks.length + 1}`,
      sourceName: isClientPortal ? 'Client Clarification' : 'Follow-up Answers',
      sourceType: 'follow_up',
      pageOrSection: isClientPortal ? 'Share Portal Reply' : 'Client Clarification',
      speaker: 'Client',
      order: chunks.length,
      globalStart: followUpStart,
      globalEnd: followUpEnd,
      text: cleanedText.slice(followUpStart, followUpEnd),
    });
  }

  return { text: cleanedText, chunks };
}

/**
 * Resolves which SourceChunk contains [start, end) and attaches local offsets and provenance fields.
 */
export function attachChunkProvenance(
  item: VerifiedItem,
  chunks: readonly SourceChunk[],
): VerifiedItem {
  if (
    item.start === undefined ||
    item.end === undefined ||
    chunks.length === 0 ||
    item.source === 'gap'
  ) {
    return item;
  }

  const start = item.start;
  const end = item.end;

  let matched = chunks.find((c) => c.globalStart <= start && end <= c.globalEnd);
  if (!matched) {
    // Fallback to maximum overlap chunk
    let bestOverlap = 0;
    for (const c of chunks) {
      const overlap = Math.min(c.globalEnd, end) - Math.max(c.globalStart, start);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        matched = c;
      }
    }
  }

  if (!matched) {
    return item;
  }

  const localStart = Math.max(0, start - matched.globalStart);
  const localEnd = Math.min(matched.text.length, end - matched.globalStart);

  return {
    ...item,
    sourceId: matched.id,
    sourceName: matched.sourceName,
    ...(matched.pageOrSection ? { pageOrSection: matched.pageOrSection } : {}),
    ...(matched.speaker ? { speaker: matched.speaker } : {}),
    ...(matched.timestamp ? { timestamp: matched.timestamp } : {}),
    localStart,
    localEnd,
  };
}

const SCALAR_OVERRIDE_KEYS = new Set<KeyDecisionId>([
  'deadline',
  'budget',
  'scope_pages',
  'revision_rounds',
  'payment_ownership',
  'content_provider',
  'platform_tech',
  'definition_of_done',
  'audience',
]);

function parseTimestampMs(raw: string | undefined): number | null {
  if (!raw) {
    return null;
  }
  const isoTry = Date.parse(raw);
  if (Number.isFinite(isoTry)) {
    return isoTry;
  }
  const timeOnly = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([APap][Mm])?$/.exec(raw.trim());
  if (timeOnly) {
    let hours = Number.parseInt(timeOnly[1]!, 10);
    const mins = Number.parseInt(timeOnly[2]!, 10);
    const secs = timeOnly[3] ? Number.parseInt(timeOnly[3], 10) : 0;
    const ampm = timeOnly[4]?.toLowerCase();
    if (ampm === 'pm' && hours < 12) {
      hours += 12;
    } else if (ampm === 'am' && hours === 12) {
      hours = 0;
    }
    return ((hours * 60 + mins) * 60 + secs) * 1000;
  }
  return null;
}

function compareChronology(
  a: VerifiedItem,
  b: VerifiedItem,
  chunkById: Map<string, SourceChunk>,
): number {
  const cA = a.sourceId ? chunkById.get(a.sourceId) : undefined;
  const cB = b.sourceId ? chunkById.get(b.sourceId) : undefined;

  // Follow-up answers always represent the newest chronological client clarification
  if (cA?.sourceType === 'follow_up' && cB?.sourceType !== 'follow_up') {
    return 1;
  }
  if (cB?.sourceType === 'follow_up' && cA?.sourceType !== 'follow_up') {
    return -1;
  }

  const tA = parseTimestampMs(a.timestamp ?? cA?.timestamp);
  const tB = parseTimestampMs(b.timestamp ?? cB?.timestamp);
  if (tA !== null && tB !== null && tA !== tB) {
    return tA - tB;
  }

  const orderA = cA?.order ?? 0;
  const orderB = cB?.order ?? 0;
  if (orderA !== orderB) {
    return orderA - orderB;
  }

  return (a.start ?? 0) - (b.start ?? 0);
}

type SpeakerRole = 'client' | 'non_client' | 'neutral';

const NON_CLIENT_SPEAKER_RE =
  /\b(?:junior\s+dev|senior\s+dev|dev(?:eloper)?|engineer|programmer|coder|designer|architect|tech\s+lead|agency|vendor|contractor|freelancer|builder|consultant|estimator|sales|support|qa|tester|scrum\s+master)\b/i;

const CLIENT_SPEAKER_RE =
  /\b(?:client|customer|founder|co-?founder|owner|ceo|cto|coo|cfo|buyer|stakeholder|sponsor|product\s+owner)\b/i;

function classifySpeakerRole(chunk: SourceChunk | undefined): SpeakerRole {
  if (!chunk) {
    return 'neutral';
  }
  if (chunk.sourceType === 'follow_up') {
    return 'client';
  }
  const speaker = chunk.speaker?.trim();
  if (!speaker) {
    return 'neutral';
  }
  if (NON_CLIENT_SPEAKER_RE.test(speaker)) {
    return 'non_client';
  }
  if (CLIENT_SPEAKER_RE.test(speaker)) {
    return 'client';
  }
  return 'neutral';
}

/**
 * Resolves chronological overrides across distinct chunks/turns so newer confirmed decisions
 * supersede older claims on scalar decision keys instead of causing false contradiction penalties.
 * Non-client speaker proposals (e.g. Junior Dev / Developer / Agency estimates) never override
 * confirmed Client decisions.
 */
export function resolveChronologicalOverrides(
  items: VerifiedItem[],
  chunks: readonly SourceChunk[],
): { items: VerifiedItem[]; overrides: ChronologicalOverride[] } {
  if (chunks.length <= 1) {
    return { items, overrides: [] };
  }

  const chunkById = new Map<string, SourceChunk>(chunks.map((c) => [c.id, c]));
  const overrides: ChronologicalOverride[] = [];

  for (const decisionKey of SCALAR_OVERRIDE_KEYS) {
    const slotConfirmed = items.filter(
      (i) => i.decisionKey === decisionKey && i.label === 'Confirmed' && !i.supersededBy,
    );
    if (slotConfirmed.length < 2) {
      continue;
    }

    const clientConfirmed = slotConfirmed.filter(
      (i) => classifySpeakerRole(i.sourceId ? chunkById.get(i.sourceId) : undefined) === 'client',
    );
    const nonClientConfirmed = slotConfirmed.filter(
      (i) =>
        classifySpeakerRole(i.sourceId ? chunkById.get(i.sourceId) : undefined) === 'non_client',
    );

    let activePool = slotConfirmed;
    if (clientConfirmed.length > 0 && nonClientConfirmed.length > 0) {
      const sortedClient = [...clientConfirmed].sort((a, b) => compareChronology(a, b, chunkById));
      const latestClient = sortedClient[sortedClient.length - 1]!;
      for (const devItem of nonClientConfirmed) {
        devItem.supersededBy = latestClient.id;
        devItem.verifier_note = `Non-client estimate "${devItem.quote ?? devItem.summary}" did not override confirmed client decision "${latestClient.quote ?? latestClient.summary}".`;
      }
      activePool = slotConfirmed.filter((i) => !i.supersededBy);
    }

    if (activePool.length < 2) {
      continue;
    }

    const distinctSourceIds = new Set(
      activePool.map((i) => i.sourceId).filter((s): s is string => Boolean(s)),
    );
    if (distinctSourceIds.size < 2) {
      continue;
    }

    const sorted = [...activePool].sort((a, b) => compareChronology(a, b, chunkById));
    const latest = sorted[sorted.length - 1]!;
    const latestChunk = latest.sourceId ? chunkById.get(latest.sourceId) : undefined;

    for (let idx = 0; idx < sorted.length - 1; idx++) {
      const earlier = sorted[idx]!;
      const earlierChunk = earlier.sourceId ? chunkById.get(earlier.sourceId) : undefined;
      if (!earlierChunk || !latestChunk || earlierChunk.id === latestChunk.id) {
        continue;
      }

      const prevNorm = (earlier.quote ?? earlier.summary).trim().toLowerCase();
      const nextNorm = (latest.quote ?? latest.summary).trim().toLowerCase();
      if (prevNorm === nextNorm) {
        continue;
      }

      // Only supersede when the newer item truly comes from a later chronological chunk
      const isLaterChunk =
        latestChunk.sourceType === 'follow_up' ||
        latestChunk.order > earlierChunk.order ||
        compareChronology(latest, earlier, chunkById) > 0;
      if (!isLaterChunk) {
        continue;
      }

      earlier.supersededBy = latest.id;
      const existingSupersedes = latest.supersedes ?? [];
      if (!existingSupersedes.includes(earlier.id)) {
        latest.supersedes = [...existingSupersedes, earlier.id];
      }

      const timeNote =
        latest.timestamp || earlier.timestamp
          ? ` (${earlier.timestamp ?? earlierChunk.sourceName} → ${latest.timestamp ?? latestChunk.sourceName})`
          : ` (${earlierChunk.sourceName} → ${latestChunk.sourceName})`;

      earlier.verifier_note = `Superseded by newer confirmation "${latest.quote ?? latest.summary}"${timeNote}.`;

      overrides.push({
        id: `override-${decisionKey}-${overrides.length + 1}`,
        decisionKey,
        previousItemId: earlier.id,
        replacementItemId: latest.id,
        previousQuote: earlier.quote ?? earlier.summary,
        replacementQuote: latest.quote ?? latest.summary,
        ...(earlier.speaker ? { previousSpeaker: earlier.speaker } : {}),
        ...(latest.speaker ? { replacementSpeaker: latest.speaker } : {}),
        ...(earlier.timestamp ? { previousTimestamp: earlier.timestamp } : {}),
        ...(latest.timestamp ? { replacementTimestamp: latest.timestamp } : {}),
        reason: `Newer ${latestChunk.sourceType === 'follow_up' ? 'follow-up answer' : 'message/document chunk'} updated ${decisionKey.replace(/_/g, ' ')}${timeNote}.`,
      });
    }

    // Also mark any earlier Unclear item on that same decisionKey as superseded if a later Confirmed turn resolved it
    const earlierUnclear = items.filter(
      (i) =>
        i.decisionKey === decisionKey &&
        i.label === 'Unclear' &&
        !i.supersededBy &&
        i.sourceId &&
        i.sourceId !== latest.sourceId &&
        compareChronology(latest, i, chunkById) > 0,
    );
    for (const u of earlierUnclear) {
      u.supersededBy = latest.id;
      u.verifier_note = `Resolved by later confirmation "${latest.quote ?? latest.summary}".`;
    }
  }

  return { items, overrides };
}
