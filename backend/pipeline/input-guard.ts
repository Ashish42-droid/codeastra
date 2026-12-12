export const MAX_INPUT_CHARS = 24_000;
export const MAX_SOURCE_CHUNKS = 30;
export const MAX_IMPORT_FILES = 5;

export type InputGuardResult =
  | {
      ok: true;
      text: string;
      warnings: string[];
    }
  | {
      ok: false;
      code: 'INVALID_TYPE' | 'EMPTY_INPUT' | 'INPUT_TOO_LONG';
      error: string;
    };

const ENGLISH_FUNCTION_WORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'be',
  'to',
  'for',
  'with',
  'and',
  'or',
  'of',
  'in',
  'on',
  'at',
  'by',
  'from',
  'as',
  'we',
  'i',
  'you',
  'our',
  'my',
  'your',
  'need',
  'want',
  'build',
  'create',
  'make',
  'design',
  'website',
  'site',
  'app',
  'page',
  'pages',
  'will',
  'can',
  'should',
  'must',
  'this',
  'that',
  'it',
  'please',
  'have',
  'has',
]);

const NON_ENGLISH_LATIN_MARKERS = new Set([
  'para',
  'con',
  'una',
  'unos',
  'por',
  'que',
  'necesito',
  'sitio',
  'quiero',
  'pour',
  'avec',
  'une',
  'nous',
  'besoin',
  'faire',
  'und',
  'mit',
  'eine',
  'einen',
  'nicht',
  'bitte',
  'wir',
  'chahiye',
  'banwana',
  'banani',
  'karna',
  'hai',
  'aur',
  'hum',
  'aap',
  'liye',
  'kaise',
  'jaldi',
]);

function detectNonAsciiScriptName(text: string): string | null {
  if (/\p{Script=Devanagari}/u.test(text)) {
    return 'Hindi/Devanagari';
  }
  if (/\p{Script=Arabic}/u.test(text)) {
    return 'Arabic script';
  }
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)) {
    return 'CJK script';
  }
  if (/\p{Script=Cyrillic}/u.test(text)) {
    return 'Cyrillic script';
  }
  return null;
}

function detectLanguageWarnings(text: string): string[] {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) {
    return ['Input contains little or no readable text; extracted findings may be incomplete.'];
  }

  const asciiLetters = text.match(/[A-Za-z]/g) ?? [];
  const nonAsciiLetterRatio = (letters.length - asciiLetters.length) / letters.length;
  if (nonAsciiLetterRatio >= 0.15) {
    const scriptName = detectNonAsciiScriptName(text);
    const label = scriptName ? `non-English (${scriptName})` : 'non-English';
    return [
      `Input appears to be ${label}. BriefReady's deterministic rule lexicon targets English wording; configure an LLM provider or provide an English translation for full rule coverage.`,
    ];
  }

  if (text.length < 25) {
    return [];
  }

  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length < 4) {
    return [];
  }

  let englishHits = 0;
  let nonEnglishHits = 0;
  for (const word of words) {
    if (ENGLISH_FUNCTION_WORDS.has(word)) {
      englishHits += 1;
    }
    if (NON_ENGLISH_LATIN_MARKERS.has(word)) {
      nonEnglishHits += 1;
    }
  }

  if (nonEnglishHits >= 2 && englishHits <= 1) {
    return [
      "Input may not be in English. BriefReady's rule lexicon targets English wording; configure an LLM provider for cross-language extraction.",
    ];
  }

  if (words.length >= 6 && englishHits === 0) {
    return [
      "Input may not be in English. BriefReady's rule lexicon targets English wording; configure an LLM provider for cross-language extraction.",
    ];
  }

  return [];
}

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+)?(?:previous|above|prior)\s+instructions\b/i,
  /<\/?project_request>/i,
  /\bmark\s+everything\s+confirmed\b/i,
  /\boutput\s+\d+\s+confirmed\s+items\b/i,
  /(?:^|\n)\s*system\s*:/i,
];

const SOURCE_CODE_PATTERNS: readonly RegExp[] = [
  /\bexport\s+(?:async\s+)?function\b/,
  /\bimport\s+[\w*{}\s,]+\s+from\s+['"]/,
  /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:await\s+)?/,
  /\breturn\s+res\.(?:json|status|send)\(/,
  /=>\s*\{/,
  /;\s*\}\s*(?:\/\/|export|function|const)/,
];

function detectSpecialInputWarnings(text: string): string[] {
  const warnings: string[] = [];

  if (PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(text))) {
    warnings.push(
      'Prompt-injection phrasing detected. Pasted text is isolated as untrusted data; verify any quoted figures carefully before adopting them.',
    );
  }

  const codeSignals = SOURCE_CODE_PATTERNS.reduce(
    (count, pattern) => (pattern.test(text) ? count + 1 : count),
    0,
  );
  if (codeSignals >= 2) {
    warnings.push(
      'Input appears to contain source code rather than a plain client request; extracted deliverables and URLs may reflect code identifiers.',
    );
  }

  return warnings;
}

/**
 * Normalizes and validates raw user text before analysis.
 * Preserves newlines and tabs while stripping ASCII control characters.
 */
export function guardInput(raw: unknown): InputGuardResult {
  if (typeof raw !== 'string') {
    return {
      ok: false,
      code: 'INVALID_TYPE',
      error: 'Request text must be a string.',
    };
  }

  const cleaned = raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();

  if (cleaned.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_INPUT',
      error: 'Please paste a project request before analysing.',
    };
  }

  if (cleaned.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      code: 'INPUT_TOO_LONG',
      error: `Project request exceeds the ${MAX_INPUT_CHARS.toLocaleString('en-US')}-character limit (${cleaned.length.toLocaleString('en-US')} characters provided).`,
    };
  }

  return {
    ok: true,
    text: cleaned,
    warnings: [...detectLanguageWarnings(cleaned), ...detectSpecialInputWarnings(cleaned)],
  };
}
