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
