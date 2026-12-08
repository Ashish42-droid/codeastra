export interface RedactionResult {
  text: string;
  emailsRedacted: number;
  phonesRedacted: number;
}

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches common international/local phone sequences while avoiding dates and prices in the validator below.
const PHONE_CANDIDATE_PATTERN = /(?<![$\u20AC\u00A3\u20B9\w])(?:\+?\d[\d\s().-]{5,}\d)/g;

const ISO_DATE_PATTERN = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/;
const DMY_DATE_PATTERN = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/;
const DECIMAL_VERSION_PATTERN = /^\d+(?:\.\d+){1,3}$/;

function isLikelyPhoneNumber(candidate: string, fullText: string, offset: number): boolean {
  const trimmed = candidate.trim();
  if (
    ISO_DATE_PATTERN.test(trimmed) ||
    DMY_DATE_PATTERN.test(trimmed) ||
    DECIMAL_VERSION_PATTERN.test(trimmed)
  ) {
    return false;
  }

  // Skip currency values like "Rs. 15,000" or "INR 20,000"
  const prefixSlice = fullText.slice(Math.max(0, offset - 8), offset).toLowerCase();
  if (/(?:rs\.?|inr|usd|eur|gbp|budget)\s*$/i.test(prefixSlice)) {
    return false;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return false;
  }

  const hasCountryOrParens = trimmed.startsWith('+') || /[()]/.test(trimmed);
  const separatorGroups = trimmed.split(/[\s().-]+/).filter(Boolean).length;

  if (hasCountryOrParens) {
    return digits.length >= 7;
  }
  if (separatorGroups >= 3) {
    return digits.length >= 7;
  }
  if (separatorGroups === 2 && digits.length >= 9) {
    return true;
  }
  return digits.length >= 10 && digits.length <= 13;
}

/**
 * Redacts email addresses and phone numbers client-side before sending text to /api/analyze.
 * Preserves dates, budgets, page counts, and reference URLs intact.
 */
export function redactSensitiveInfo(input: string): RedactionResult {
  let emailsRedacted = 0;
  let phonesRedacted = 0;

  const afterEmails = input.replace(EMAIL_PATTERN, () => {
    emailsRedacted += 1;
    return '[REDACTED_EMAIL]';
  });

  const afterPhones = afterEmails.replace(PHONE_CANDIDATE_PATTERN, (match, offset: number) => {
    if (!isLikelyPhoneNumber(match, afterEmails, offset)) {
      return match;
    }
    phonesRedacted += 1;
    return '[REDACTED_PHONE]';
  });

  return {
    text: afterPhones,
    emailsRedacted,
    phonesRedacted,
  };
}
