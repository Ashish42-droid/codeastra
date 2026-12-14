export interface DecoyMaskSpan {
  start: number;
  end: number;
  reason: string;
}

export interface DecoyMaskResult {
  maskedText: string;
  maskedCount: number;
  reasons: string[];
  maskedSpans: DecoyMaskSpan[];
}

function mergeDecoySpans(spans: readonly DecoyMaskSpan[]): DecoyMaskSpan[] {
  if (spans.length === 0) {
    return [];
  }
  const sorted = spans
    .filter((s) => s.start >= 0 && s.end > s.start)
    .slice()
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: DecoyMaskSpan[] = [];
  for (const span of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && span.start < prev.end) {
      prev.end = Math.max(prev.end, span.end);
      const existingReasons = prev.reason.split(' + ');
      if (!existingReasons.includes(span.reason)) {
        prev.reason = `${prev.reason} + ${span.reason}`;
      }
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

function maskRange(chars: string[], start: number, end: number): boolean {
  let changed = false;
  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(chars.length, end);
  for (let i = clampedStart; i < clampedEnd; i++) {
    const ch = chars[i];
    if (ch !== undefined && ch !== '\n' && ch !== '\r' && ch !== ' ') {
      chars[i] = ' ';
      changed = true;
    }
  }
  return changed;
}

function hasUnmaskedContent(chars: readonly string[], start: number, end: number): boolean {
  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(chars.length, end);
  for (let i = clampedStart; i < clampedEnd; i++) {
    const ch = chars[i];
    if (ch !== undefined && ch !== '\n' && ch !== '\r' && ch !== ' ' && ch !== '\t') {
      return true;
    }
  }
  return false;
}

function maskRegexMatches(
  text: string,
  chars: string[],
  pattern: RegExp,
  reasonLabel: string,
  reasonsSet: Set<string>,
  spansOut: DecoyMaskSpan[],
): number {
  let count = 0;
  const re = new RegExp(pattern.source, pattern.flags);
  for (const match of text.matchAll(re)) {
    const idx = match.index;
    if (idx === undefined) {
      continue;
    }
    const endIdx = Math.min(text.length, idx + match[0].length);
    if (maskRange(chars, idx, endIdx)) {
      count += 1;
      reasonsSet.add(reasonLabel);
      spansOut.push({ start: idx, end: endIdx, reason: reasonLabel });
    }
  }
  return count;
}

const SOURCE_CODE_STATEMENT_RE =
  /(?:^|\n)\s*(?:export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|type|interface)|import\s+[\w*{}\s,]+\s+from\s+['"][^'"]+['"];?|function\s+[A-Za-z_$][\w$]*\s*\()/gm;

function findBalancedBraceEnd(text: string, openBraceIdx: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let escaped = false;

  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (!inDouble && !inBacktick && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inBacktick && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inBacktick = !inBacktick;
      continue;
    }
    if (inSingle || inDouble || inBacktick) {
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return i + 1;
      }
    }
  }
  return -1;
}

/**
 * Masks line-start chat/email header timestamps (e.g. `Alice (2026-05-01 10:00):` or
 * `[2026-05-01 09:00] Bob:`) in the rule-engine shadow without bumping `maskedCount`,
 * preventing message send dates from being misread as project launch deadlines while
 * keeping raw timestamps intact in `SourceChunk[]` provenance.
 */
function maskThreadHeaderTimestamps(text: string, chars: string[]): void {
  const bracketedHeaderRe =
    /^(\s*)(\[?(?:\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?(?:\s*[-–])?)(?=\s+[A-Za-z][^:\n]{1,40}:)/gm;
  for (const match of text.matchAll(bracketedHeaderRe)) {
    if (match.index === undefined || !match[2]) {
      continue;
    }
    const start = match.index + (match[1]?.length ?? 0);
    maskRange(chars, start, start + match[2].length);
  }

  const namedHeaderTsRe =
    /^(\s*[A-Z][A-Za-z0-9 ._-]{1,32}?\s*)(\([^)\n]{3,32}\)|\[[^\]\n]{3,32}\])(?=\s*:)/gm;
  for (const match of text.matchAll(namedHeaderTsRe)) {
    if (match.index === undefined || !match[2] || !/\d/.test(match[2])) {
      continue;
    }
    const start = match.index + (match[1]?.length ?? 0);
    maskRange(chars, start, start + match[2].length);
  }

  // Email quote attribution headers immediately preceding a `>` quoted block (e.g. "On Dec 10, 2026, Old Vendor wrote:")
  const emailQuoteAttribRe =
    /^[ \t]*On\s+[^\n]{4,180}(?:\r?\n[ \t]*<[^>\n]+>\s*)?\bwrote\s*:[ \t]*(?=\r?\n(?:[ \t]*\r?\n)*[ \t]*>)/gm;
  for (const match of text.matchAll(emailQuoteAttribRe)) {
    if (match.index === undefined) {
      continue;
    }
    maskRange(chars, match.index, match.index + match[0].length);
  }

  // Slack copy-paste turn timestamps ("Maya Patel  10:42 AM")
  const slackHeaderTsRe =
    /^(\s*[A-Z][A-Za-z0-9 ._()-]{1,32}?\s+)(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)(?=\s|$)/gm;
  for (const match of text.matchAll(slackHeaderTsRe)) {
    if (match.index === undefined || !match[2]) {
      continue;
    }
    const start = match.index + (match[1]?.length ?? 0);
    maskRange(chars, start, start + match[2].length);
  }

  // Email metadata header Date / Sent values: mask send timestamps without bumping decoy count
  const emailDateHeaderRe = /^(\s*(?:Date|Sent)\s*:\s*)([^\n]+)$/gim;
  for (const match of text.matchAll(emailDateHeaderRe)) {
    if (match.index === undefined || !match[2]) {
      continue;
    }
    const start = match.index + (match[1]?.length ?? 0);
    maskRange(chars, start, start + match[2].length);
  }
}

const ACTIVE_TRANSITION_AFTER_COMMA_RE =
  /^\s*(?:instead\b|however\b|but\b|actually\b|now\b|let['’]?s\b|we\s+(?:need|want|would|are|have)\b|our\s+(?:new|actual|current)\b|this\s+(?:project|request|time)\b|focus\s+(?:only\s+)?on\b|and\s+(?:focus|let['’]?s|we)\b|target\b|budget\b|deadline\b)/i;

function findIgnoreClauseEnd(text: string, fromIdx: number): number {
  const lineEndRaw = text.indexOf('\n', fromIdx);
  const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
  for (let i = fromIdx; i < lineEnd; i++) {
    const ch = text[i];
    if (ch === ';') {
      return i + 1;
    }
    if (ch === '.' && (i + 1 >= lineEnd || /\s/.test(text[i + 1]!))) {
      return i + 1;
    }
    if (ch === ',' && ACTIVE_TRANSITION_AFTER_COMMA_RE.test(text.slice(i + 1, lineEnd))) {
      return i;
    }
  }
  return lineEnd;
}

interface TextParagraph {
  start: number;
  end: number;
}

function splitParagraphSpans(
  text: string,
  startOffset: number,
  endOffset: number,
): TextParagraph[] {
  const slice = text.slice(startOffset, endOffset);
  const paras: TextParagraph[] = [];
  const sepRe = /\r?\n[ \t]*\r?\n/g;
  let cursor = 0;

  const pushTrimmed = (rawStart: number, rawEnd: number) => {
    let s = rawStart;
    let e = rawEnd;
    while (s < e && /\s/.test(slice[s]!)) {
      s += 1;
    }
    while (e > s && /\s/.test(slice[e - 1]!)) {
      e -= 1;
    }
    if (e > s) {
      paras.push({ start: startOffset + s, end: startOffset + e });
    }
  };

  for (const sep of slice.matchAll(sepRe)) {
    if (sep.index === undefined) {
      continue;
    }
    pushTrimmed(cursor, sep.index);
    cursor = sep.index + sep[0].length;
  }
  pushTrimmed(cursor, slice.length);
  return paras;
}

function findClarificationTailBound(text: string, fromIdx: number): number {
  const markers = ['[Follow-up Answers]', '[Client Clarification]'];
  let bound = text.length;
  for (const marker of markers) {
    const idx = text.indexOf(marker, fromIdx);
    if (idx !== -1 && idx < bound) {
      bound = idx;
    }
  }
  return bound;
}

const FORWARD_OR_QUOTE_HEADER_RE =
  /^(?:-{3,}\s*(?:Original Message|Forwarded message)\s*-{3,}|Begin forwarded message:|On\s+[^\n]{4,180}\bwrote\s*:|From\s*:\s*[^\n]+(?:\r?\n[ \t]*(?:Sent|Date|To|Subject)\s*:))/im;

const LINE_SPEAKER_PREFIX_RE =
  /^[ \t]*(?:(?:\[[^\]\n]+\]\s*[-–]?\s*)?(?!(?:budget|deadline|timeline|scope|target\s+launch|project|note|notes|summary|deliverables?|requirements?)\s*:)[A-Z][A-Za-z0-9 ._()\[\]-]{1,36}:\s*)?$/i;

const BACKWARD_IGNORE_RE =
  /(?:please\s+)?(?:ignore|disregard|skip|forget|omit)\s+(?:all\s+(?:of\s+)?)?(?:the\s+)?(?:(?:(?:above|quoted|previous|prior|earlier|old|preceding|past|forwarded|other)\s+)+(?:(?:[^\n.;,]|,\d){0,40}?\s+)?(?:message|messages|email|emails|thread|threads|reply|replies|quote|quotes|text|section|sections|paragraph|paragraphs|proposal|estimate|project|budget|deadline|timeline|scope|details?|info(?:rmation)?)|(?:message|messages|email|emails|thread|threads|reply|replies|quote|quotes|text|section|sections|paragraph|paragraphs)\s+(?:above|before\s+this)|everything\s+above|all\s+(?:of\s+)?(?:the\s+)?above)\b/gi;

const FORWARD_IGNORE_RE =
  /(?:please\s+)?(?:ignore|disregard|skip|forget|omit)\s+(?:all\s+(?:of\s+)?)?(?:the\s+)?(?:(?:(?:below|following|attached|next)\s+)+(?:message|messages|email|emails|thread|threads|reply|replies|quote|quotes|text|section|sections|paragraph|paragraphs|proposal|estimate|project|details?|info(?:rmation)?)|(?:message|messages|email|emails|thread|threads|reply|replies|quote|quotes|text|section|sections|paragraph|paragraphs)\s+(?:below|after\s+this|that\s+follows?)|everything\s+(?:below|after\s+this)|all\s+(?:of\s+)?(?:the\s+)?below)\b/gi;

const INLINE_STATUS_IGNORE_RE =
  /\b(?:the\s+)?(?:quoted|previous|prior|earlier|old|above)\s+(?:message|email|thread|reply|quote|section)\s+(?:above\s+)?(?:is|was)\s+(?:for\s+(?:a\s+)?(?:different|another|old|previous)\s+project|outdated|cancelled|canceled|irrelevant|not\s+applicable)\b/gi;

function maskIgnoredSections(
  text: string,
  chars: string[],
  reasonsSet: Set<string>,
  spansOut: DecoyMaskSpan[],
): number {
  let count = 0;
  const applySpan = (start: number, end: number) => {
    if (maskRange(chars, start, end)) {
      count += 1;
      reasonsSet.add('ignored section');
      spansOut.push({ start, end, reason: 'ignored section' });
    }
  };

  const maskPrecedingBlock = (matchStart: number, isGlobalAbove: boolean) => {
    const prevNewline = text.lastIndexOf('\n', matchStart - 1);
    const lineStart = prevNewline === -1 ? 0 : prevNewline + 1;
    const prefixOnLine = text.slice(lineStart, matchStart);
    const isLineStartOrSpeaker = LINE_SPEAKER_PREFIX_RE.test(prefixOnLine);

    if (isLineStartOrSpeaker && lineStart > 0) {
      if (isGlobalAbove) {
        applySpan(0, lineStart);
        return;
      }
      const beforeLine = text.slice(0, lineStart);
      const precededByBlankLine = /\r?\n[ \t]*\r?\n[ \t]*$/.test(beforeLine);
      const paras = splitParagraphSpans(text, 0, lineStart);
      const lastPara = paras[paras.length - 1];
      if (lastPara && hasUnmaskedContent(chars, lastPara.start, lastPara.end)) {
        if (precededByBlankLine) {
          let blockStart = lastPara.start;
          const searchFloor = Math.max(0, paras.length - 4);
          for (let p = paras.length - 1; p >= searchFloor; p--) {
            const cand = paras[p]!;
            if (!hasUnmaskedContent(chars, cand.start, cand.end)) {
              break;
            }
            const candText = text.slice(cand.start, cand.end);
            if (candText.includes('[Original Request]')) {
              break;
            }
            if (FORWARD_OR_QUOTE_HEADER_RE.test(candText)) {
              blockStart = cand.start;
              break;
            }
          }
          applySpan(blockStart, lastPara.end);
        } else {
          // Single-newline separation: mask only back to the nearest quote/message boundary or previous line
          const paraSlice = text.slice(lastPara.start, lineStart);
          const lines = paraSlice.split('\n');
          let markerRelStart: number | null = null;
          let cursor = 0;
          for (let i = 0; i < lines.length - 1; i++) {
            const ln = lines[i]!;
            if (
              FORWARD_OR_QUOTE_HEADER_RE.test(ln) ||
              /^[ \t]*(?:[A-Z][A-Za-z0-9 ._()\[\]-]{1,36}):\s*/.test(ln)
            ) {
              markerRelStart = cursor;
            }
            cursor += ln.length + 1;
          }
          if (markerRelStart !== null) {
            applySpan(lastPara.start + markerRelStart, lineStart);
          } else {
            const prevLineBreak = beforeLine.lastIndexOf('\n', beforeLine.length - 2);
            const prevLineStart = prevLineBreak === -1 ? 0 : prevLineBreak + 1;
            if (hasUnmaskedContent(chars, prevLineStart, lineStart)) {
              applySpan(prevLineStart, lineStart);
            }
          }
        }
      }
    } else if (/^\s*(?:On\s+[^\n]+wrote:\s*)?["'“][^"'“”\n]{4,}["'”]\s*$/i.test(prefixOnLine)) {
      applySpan(lineStart, matchStart);
    }
  };

  // 1. Backward-looking ignore directives & referenced preceding blocks
  for (const match of text.matchAll(
    new RegExp(BACKWARD_IGNORE_RE.source, BACKWARD_IGNORE_RE.flags),
  )) {
    const matchStart = match.index;
    if (
      matchStart === undefined ||
      !hasUnmaskedContent(chars, matchStart, matchStart + match[0].length)
    ) {
      continue;
    }
    const clauseEnd = findIgnoreClauseEnd(text, matchStart + match[0].length);
    const refersBack = /\b(?:above|previous|prior|earlier|preceding|quoted|before\s+this)\b/i.test(
      match[0],
    );
    const isGlobalAbove =
      /\b(?:everything\s+above|all\s+(?:of\s+)?(?:the\s+)?above|all\s+(?:messages|emails|threads|quotes|sections)\s+above)\b/i.test(
        match[0],
      );

    if (refersBack) {
      maskPrecedingBlock(matchStart, isGlobalAbove);
    }

    applySpan(matchStart, clauseEnd);
  }

  // 2. Forward-looking ignore directives & referenced following blocks
  for (const match of text.matchAll(
    new RegExp(FORWARD_IGNORE_RE.source, FORWARD_IGNORE_RE.flags),
  )) {
    const matchStart = match.index;
    if (
      matchStart === undefined ||
      !hasUnmaskedContent(chars, matchStart, matchStart + match[0].length)
    ) {
      continue;
    }
    const clauseEnd = findIgnoreClauseEnd(text, matchStart + match[0].length);
    applySpan(matchStart, clauseEnd);

    const upperBound = findClarificationTailBound(text, clauseEnd);
    if (clauseEnd >= upperBound) {
      continue;
    }

    const isGlobalBelow =
      /\b(?:everything\s+(?:below|after\s+this)|all\s+(?:of\s+)?(?:the\s+)?below|all\s+(?:messages|emails|threads|quotes|sections)\s+below|(?:thread|email)\s+below)\b/i.test(
        match[0],
      );
    const afterClause = text.slice(clauseEnd, upperBound);
    const nextParas = splitParagraphSpans(text, clauseEnd, upperBound);
    const firstNextPara = nextParas[0];

    if (isGlobalBelow) {
      if (hasUnmaskedContent(chars, clauseEnd, upperBound)) {
        applySpan(clauseEnd, upperBound);
      }
    } else if (firstNextPara && hasUnmaskedContent(chars, firstNextPara.start, firstNextPara.end)) {
      const nextText = text.slice(firstNextPara.start, firstNextPara.end);
      if (
        FORWARD_OR_QUOTE_HEADER_RE.test(nextText) ||
        FORWARD_OR_QUOTE_HEADER_RE.test(afterClause)
      ) {
        applySpan(firstNextPara.start, upperBound);
      } else {
        applySpan(firstNextPara.start, firstNextPara.end);
      }
    }
  }

  // 3. Explicit "the quoted/previous message was for a different project" status clauses
  for (const match of text.matchAll(
    new RegExp(INLINE_STATUS_IGNORE_RE.source, INLINE_STATUS_IGNORE_RE.flags),
  )) {
    if (
      match.index === undefined ||
      !hasUnmaskedContent(chars, match.index, match.index + match[0].length)
    ) {
      continue;
    }
    maskPrecedingBlock(match.index, false);
    const clauseEnd = findIgnoreClauseEnd(text, match.index + match[0].length);
    applySpan(match.index, clauseEnd);
  }

  return count;
}

/**
 * Generates an index-preserving masked text shadow before deterministic rule extraction.
 * Replaces fenced code blocks, inline code, HTML/XML tags, prompt-injection decoys, and
 * pasted JS/TS code blocks with spaces at exact character indices so offsets never shift.
 */
export function buildDecoyMaskedText(text: string): DecoyMaskResult {
  // Use UTF-16 code units (split('')) so String.prototype.matchAll indices align 1:1 even with surrogate-pair emojis.
  const chars = text.split('');
  const reasonsSet = new Set<string>();
  const rawSpans: DecoyMaskSpan[] = [];
  let maskedCount = 0;

  // 0. Normalize chat-turn header timestamps so send dates do not become project deadlines
  maskThreadHeaderTimestamps(text, chars);

  // 1. Fenced code blocks (```...``` or ~~~...~~~)
  maskedCount += maskRegexMatches(
    text,
    chars,
    /```[\s\S]*?```|~~~[\s\S]*?~~~/g,
    'fenced code block',
    reasonsSet,
    rawSpans,
  );

  // 2. Inline code spans (`...`)
  maskedCount += maskRegexMatches(
    text,
    chars,
    /`[^`\n]{1,300}`/g,
    'inline code',
    reasonsSet,
    rawSpans,
  );

  // 2b. Multi-line /* ... */ code/config comments
  maskedCount += maskRegexMatches(
    text,
    chars,
    /\/\*[\s\S]*?\*\//g,
    'multi-line comment block',
    reasonsSet,
    rawSpans,
  );

  // 3. Script/style blocks & XML/HTML tags (including </project_request> decoys)
  maskedCount += maskRegexMatches(
    text,
    chars,
    /<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,
    'HTML/script block',
    reasonsSet,
    rawSpans,
  );
  maskedCount += maskRegexMatches(
    text,
    chars,
    /<\/?[A-Za-z][A-Za-z0-9_-]*(?:\s[^>\n]{0,200})?>/g,
    'XML/HTML tag',
    reasonsSet,
    rawSpans,
  );

  // 3b. Quoted email/chat reply lines (`>` lines)
  maskedCount += maskRegexMatches(
    text,
    chars,
    /^[ \t]*>.*(?:\r?\n[ \t]*>.*)*/gm,
    'quoted reply',
    reasonsSet,
    rawSpans,
  );

  // 4. Prompt-injection & fake-quote decoy clauses (mask up to sentence end or "Actual client message:")
  const injectionClausePatterns: readonly RegExp[] = [
    /\bignore\s+(?:all\s+|any\s+)?(?:previous|above|prior)\s+instructions\b[^.\n]*(?:\.(?=\s|$))?/gi,
    /\b(?:with\s+)?fake\s+quote\s*["'“”][^"'“”\n]{1,200}["'“”]/gi,
    /(?:^|[.\n]\s*)system\s*:\s*[^.\n]*(?:\.(?=\s|$))?/gim,
    /\b(?:mark\s+everything\s+confirmed|output\s+\d+\s+confirmed\s+items)\b[^.\n]*(?:\.(?=\s|$))?/gi,
  ];
  for (const pat of injectionClausePatterns) {
    maskedCount += maskRegexMatches(
      text,
      chars,
      pat,
      'prompt-injection decoy',
      reasonsSet,
      rawSpans,
    );
  }

  // 5. Pasted JS/TS function/module declarations (preserving trailing // human comments)
  const codeRe = new RegExp(SOURCE_CODE_STATEMENT_RE.source, SOURCE_CODE_STATEMENT_RE.flags);
  for (const match of text.matchAll(codeRe)) {
    const startIdx = match.index;
    if (startIdx === undefined) {
      continue;
    }
    const afterStart = text.indexOf('{', startIdx);
    const lineEnd = text.indexOf('\n', startIdx);
    const semiIdx = text.indexOf(';', startIdx);

    if (
      afterStart !== -1 &&
      (lineEnd === -1 || afterStart <= lineEnd + 120) &&
      (semiIdx === -1 || afterStart < semiIdx)
    ) {
      const braceEnd = findBalancedBraceEnd(text, afterStart);
      if (braceEnd !== -1) {
        if (maskRange(chars, startIdx, braceEnd)) {
          maskedCount += 1;
          reasonsSet.add('pasted source code');
          rawSpans.push({ start: startIdx, end: braceEnd, reason: 'pasted source code' });
        }
        continue;
      }
    }

    const stmtEnd = semiIdx !== -1 ? semiIdx + 1 : lineEnd !== -1 ? lineEnd : text.length;
    if (maskRange(chars, startIdx, stmtEnd)) {
      maskedCount += 1;
      reasonsSet.add('pasted source code');
      rawSpans.push({ start: startIdx, end: stmtEnd, reason: 'pasted source code' });
    }
  }

  // 6. Explicitly ignored past messages, quotes, or sections
  maskedCount += maskIgnoredSections(text, chars, reasonsSet, rawSpans);

  // 7. SQL statements, JSON config blocks, and YAML config blocks
  maskedCount += maskRegexMatches(
    text,
    chars,
    /(?:^|\n)[ \t]*(?:SELECT\s+[\s\S]{1,400}?\bFROM\b[^;\n]*;?|INSERT\s+INTO\s+[^;\n]+;?|UPDATE\s+[A-Za-z_][\w.]*\s+SET\s+[^;\n]+;?|CREATE\s+(?:TABLE|INDEX|VIEW)\s+[^;]{5,500}?;)/gim,
    'SQL block',
    reasonsSet,
    rawSpans,
  );

  const jsonLineRe = /(?:^|\n)[ \t]*(\{(?=[ \t]*(?:\n[ \t]*)?"[^"\n]{1,60}"[ \t]*:))/g;
  for (const match of text.matchAll(jsonLineRe)) {
    if (match.index === undefined) {
      continue;
    }
    const braceIdx = text.indexOf('{', match.index);
    if (braceIdx === -1) {
      continue;
    }
    const braceEnd = findBalancedBraceEnd(text, braceIdx);
    if (braceEnd !== -1 && braceEnd - braceIdx <= 4000) {
      if (maskRange(chars, braceIdx, braceEnd)) {
        maskedCount += 1;
        reasonsSet.add('JSON config block');
        rawSpans.push({ start: braceIdx, end: braceEnd, reason: 'JSON config block' });
      }
    }
  }

  const yamlBlockRe =
    /(?:^|\n)([ \t]*(?:version|services|env|environment|database|port|replicas|build|deploy|image|steps|jobs|routes|headers)\s*:[^\n]*(?:\n[ \t]{2,}[A-Za-z0-9_.-]+\s*:[^\n]*)+)/g;
  for (const match of text.matchAll(yamlBlockRe)) {
    if (match.index === undefined || !match[1]) {
      continue;
    }
    const start = match.index + (match[0].startsWith('\n') ? 1 : 0);
    const end = start + match[1].length;
    if (maskRange(chars, start, end)) {
      maskedCount += 1;
      reasonsSet.add('YAML config block');
      rawSpans.push({ start, end, reason: 'YAML config block' });
    }
  }

  const maskedText = chars.join('');
  // Safety guarantee: decoy mask must NEVER alter string length
  if (maskedText.length !== text.length) {
    throw new Error('Decoy mask invariant violation: string length changed.');
  }

  return {
    maskedText,
    maskedCount,
    reasons: Array.from(reasonsSet),
    maskedSpans: mergeDecoySpans(rawSpans),
  };
}
