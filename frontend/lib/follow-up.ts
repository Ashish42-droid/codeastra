export interface FollowUpAnswer {
  id: string;
  label: string;
  question: string;
  answer: string;
}

export const ORIGINAL_REQUEST_MARKER = '[Original Request]';
export const FOLLOW_UP_MARKER = '[Follow-up Answers]';

/**
 * Strips previously appended follow-up sections so the client's original request
 * always stays separate and unmodified when re-analysing with new answers.
 */
export function extractOriginalRequest(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith(ORIGINAL_REQUEST_MARKER)) {
    return trimmed;
  }
  const withoutHeader = trimmed.slice(ORIGINAL_REQUEST_MARKER.length).trimStart();
  const followUpIdx = withoutHeader.indexOf(FOLLOW_UP_MARKER);
  if (followUpIdx === -1) {
    return withoutHeader.trim();
  }
  return withoutHeader.slice(0, followUpIdx).trim();
}

/**
 * Combines the untouched original request and verified client follow-up answers
 * into a structured analysis payload while preserving provenance.
 */
export function buildCombinedFollowUpRequest(
  originalRequest: string,
  answers: readonly FollowUpAnswer[],
): string {
  const cleanOriginal = extractOriginalRequest(originalRequest);
  const validAnswers = answers.filter((item) => item.answer.trim().length > 0);
  if (validAnswers.length === 0) {
    return cleanOriginal;
  }

  const lines = validAnswers.map(
    (item) => `- ${item.label.trim()}: ${item.answer.trim().replace(/\s+/g, ' ')}`,
  );

  return `${ORIGINAL_REQUEST_MARKER}\n${cleanOriginal}\n\n${FOLLOW_UP_MARKER}\n${lines.join('\n')}`;
}
