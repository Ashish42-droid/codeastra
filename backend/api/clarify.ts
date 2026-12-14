import { attachOptionCharts, runAnalyzePipeline } from '../pipeline';
import { checkRateLimit, getClientIp } from '../rate-limit';
import {
  CreateClarifyRequestSchema,
  SubmitClarifyRequestSchema,
  type ClarifyAnswerInput,
  type ClarifySubmissionRecord,
} from '../schemas/brief';
import {
  deleteClarifySession,
  generateClarifyToken,
  getClarifySession,
  getClarifyTtlSeconds,
  saveClarifySession,
  toPublicClarifySession,
  withClarifyTokenLock,
  type StoredClarifySession,
} from '../clarify/store';

const MAX_CLARIFY_BODY_BYTES = 384 * 1024;
const CLIENT_CLARIFICATION_MARKER = '[Client Clarification]';
const FOLLOW_UP_MARKER = '[Follow-up Answers]';
const ORIGINAL_MARKER = '[Original Request]';

function securityHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
}

function errorJson(message: string, status: number, extra: Record<string, string> = {}) {
  return Response.json(
    { error: message },
    {
      status,
      headers: {
        ...securityHeaders(),
        ...extra,
      },
    },
  );
}

function extractBaseOriginal(text: string): string {
  let clean = text.trim();
  if (clean.startsWith(ORIGINAL_MARKER)) {
    clean = clean.slice(ORIGINAL_MARKER.length).trimStart();
  }
  const indices = [
    clean.indexOf(CLIENT_CLARIFICATION_MARKER),
    clean.indexOf(FOLLOW_UP_MARKER),
  ].filter((idx) => idx !== -1);
  if (indices.length === 0) {
    return clean;
  }
  return clean.slice(0, Math.min(...indices)).trim();
}

function buildClarificationRevisionText(
  originalText: string,
  allSubmissions: readonly ClarifySubmissionRecord[],
): string {
  const baseOriginal = extractBaseOriginal(originalText);
  const latestByLabel = new Map<string, ClarifyAnswerInput>();

  for (const sub of allSubmissions) {
    for (const ans of sub.answers) {
      const cleanAnswer = ans.answer.trim().replace(/\s+/g, ' ');
      if (!cleanAnswer) {
        continue;
      }
      const key =
        ans.label.toLowerCase() === 'clarification'
          ? `clarification:${ans.questionId}`
          : ans.label.toLowerCase();
      latestByLabel.set(key, {
        ...ans,
        answer: cleanAnswer,
      });
    }
  }

  const lines = Array.from(latestByLabel.values()).map(
    (item) => `- ${item.label.trim()}: ${item.answer}`,
  );
  if (lines.length === 0) {
    return baseOriginal;
  }

  return `${ORIGINAL_MARKER}\n${baseOriginal}\n\n${CLIENT_CLARIFICATION_MARKER}\n${lines.join('\n')}`;
}

function mergeUniqueStrings(...lists: ReadonlyArray<readonly string[]>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const clean = raw.trim();
      if (!clean) {
        continue;
      }
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
  }
  return result;
}

export async function POST_CREATE_CLARIFY(request: Request): Promise<Response> {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(ip);
  const rateHeaders: Record<string, string> = {
    'X-RateLimit-Limit': String(rl.limit),
    'X-RateLimit-Remaining': String(rl.remaining),
  };

  if (!rl.allowed) {
    return errorJson('Rate limit exceeded. Maximum 20 requests per minute per IP.', 429, {
      ...rateHeaders,
      'Retry-After': String(Math.ceil(rl.resetMs / 1000)),
    });
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return errorJson('Unable to read request body.', 400, rateHeaders);
  }

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_CLARIFY_BODY_BYTES) {
    return errorJson('Clarification payload exceeds maximum allowed size.', 400, rateHeaders);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return errorJson('Malformed JSON request body.', 400, rateHeaders);
  }

  const parsed = CreateClarifyRequestSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return errorJson('Invalid clarification link payload.', 400, rateHeaders);
  }

  const now = Date.now();
  const ttlSeconds = getClarifyTtlSeconds();
  const token = generateClarifyToken();

  const session: StoredClarifySession = {
    token,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlSeconds * 1000).toISOString(),
    ttlSeconds,
    revoked: false,
    version: 1,
    originalText: parsed.data.originalText,
    ...(parsed.data.chunks ? { chunks: parsed.data.chunks } : {}),
    briefTitle: parsed.data.briefTitle,
    confirmedContext: parsed.data.confirmedContext,
    outOfScope: mergeUniqueStrings(
      parsed.data.outOfScope ?? [],
      parsed.data.latestAnalysis?.outOfScope ?? [],
    ),
    openQuestions: attachOptionCharts(parsed.data.openQuestions),
    clarity: parsed.data.clarity,
    ...(parsed.data.latestAnalysis ? { latestAnalysis: parsed.data.latestAnalysis } : {}),
    submissions: [],
    ...(parsed.data.rulesOnly !== undefined ? { rulesOnly: parsed.data.rulesOnly } : {}),
  };

  await saveClarifySession(session);

  return Response.json(toPublicClarifySession(session), {
    status: 201,
    headers: {
      ...securityHeaders(),
      ...rateHeaders,
    },
  });
}

export async function GET_CLARIFY(token: string): Promise<Response> {
  const session = await getClarifySession(token);
  if (!session) {
    return errorJson('Clarification link not found, expired, or has been revoked.', 404);
  }
  return Response.json(toPublicClarifySession(session), {
    status: 200,
    headers: securityHeaders(),
  });
}

export async function DELETE_CLARIFY(token: string): Promise<Response> {
  return withClarifyTokenLock(token, async () => {
    const deleted = await deleteClarifySession(token);
    if (!deleted) {
      return errorJson('Clarification link not found or already revoked.', 404);
    }
    return Response.json(
      { revoked: true, token },
      {
        status: 200,
        headers: securityHeaders(),
      },
    );
  });
}

export async function POST_SUBMIT_CLARIFY(token: string, request: Request): Promise<Response> {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(ip);
  const rateHeaders: Record<string, string> = {
    'X-RateLimit-Limit': String(rl.limit),
    'X-RateLimit-Remaining': String(rl.remaining),
  };

  if (!rl.allowed) {
    return errorJson('Rate limit exceeded. Maximum 20 requests per minute per IP.', 429, {
      ...rateHeaders,
      'Retry-After': String(Math.ceil(rl.resetMs / 1000)),
    });
  }

  const preflightSession = await getClarifySession(token);
  if (!preflightSession) {
    return errorJson(
      'Clarification link not found, expired, or has been revoked.',
      404,
      rateHeaders,
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return errorJson('Unable to read request body.', 400, rateHeaders);
  }

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_CLARIFY_BODY_BYTES) {
    return errorJson('Submission payload exceeds maximum allowed size.', 400, rateHeaders);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return errorJson('Malformed JSON request body.', 400, rateHeaders);
  }

  const parsed = SubmitClarifyRequestSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return errorJson('Invalid clarification submission payload.', 400, rateHeaders);
  }

  const cleanAnswers = parsed.data.answers
    .map((a) => ({
      ...a,
      answer: a.answer.trim().replace(/\s+/g, ' '),
    }))
    .filter((a) => a.answer.length > 0);

  const isSignOff = Boolean(parsed.data.signOff);
  if (cleanAnswers.length === 0 && !isSignOff) {
    return errorJson(
      'Please answer at least one open question or confirm sign-off before submitting.',
      400,
      rateHeaders,
    );
  }

  return withClarifyTokenLock(token, async () => {
    const session = await getClarifySession(token);
    if (!session) {
      return errorJson(
        'Clarification link not found, expired, or has been revoked.',
        404,
        rateHeaders,
      );
    }

    const nowIso = new Date().toISOString();
    const cleanName = parsed.data.clientName?.trim();
    const cleanNote = parsed.data.signOffNote?.trim();

    // Reject duplicate no-op re-submissions that add neither new answers nor sign-off changes
    const prevSubmission = session.submissions[session.submissions.length - 1];
    const cleanSubmittedOutOfScope = (parsed.data.outOfScope ?? [])
      .map((s) => s.trim())
      .filter(Boolean);
    const hasNewOutOfScope = cleanSubmittedOutOfScope.some(
      (entry) => !(session.outOfScope ?? []).some((e) => e.toLowerCase() === entry.toLowerCase()),
    );
    const isExactDuplicateSignOffOnly =
      cleanAnswers.length === 0 &&
      !hasNewOutOfScope &&
      isSignOff &&
      Boolean(session.signOff) &&
      session.signOff?.signedBy === (cleanName || 'Client') &&
      (session.signOff?.note ?? '') === (cleanNote ?? '');
    const isExactDuplicateAnswers =
      prevSubmission !== undefined &&
      !hasNewOutOfScope &&
      cleanAnswers.length > 0 &&
      prevSubmission.answers.length === cleanAnswers.length &&
      prevSubmission.signedOff === isSignOff &&
      prevSubmission.answers.every(
        (prev, idx) =>
          prev.questionId === cleanAnswers[idx]?.questionId &&
          prev.answer === cleanAnswers[idx]?.answer,
      );

    if (isExactDuplicateSignOffOnly || isExactDuplicateAnswers) {
      return errorJson(
        'Duplicate submission ignored: no new answers or sign-off changes detected.',
        409,
        rateHeaders,
      );
    }

    const tempRecord: ClarifySubmissionRecord = {
      id: `sub-${session.submissions.length + 1}`,
      submittedAt: nowIso,
      ...(cleanName ? { clientName: cleanName } : {}),
      answers: cleanAnswers,
      signedOff: isSignOff,
      clarityConfirmed: session.clarity.confirmed,
    };

    const nextSubmissions = [...session.submissions, tempRecord];
    const combinedText = buildClarificationRevisionText(session.originalText, nextSubmissions);
    const baseChunks = session.chunks?.filter((c) => c.sourceType !== 'follow_up');

    const outcome = await runAnalyzePipeline(combinedText, {
      ...(baseChunks && baseChunks.length > 0 ? { chunks: baseChunks } : {}),
      ...((parsed.data.rulesOnly ?? session.rulesOnly) ? { rulesOnly: true } : {}),
      previousSnapshot: {
        version: session.version,
        clarity: session.clarity,
        ...(session.latestAnalysis
          ? {
              feasibilityCount: session.latestAnalysis.feasibilityWarnings.length,
              questionCount: session.latestAnalysis.questions.length,
            }
          : {}),
      },
    });

    if (!outcome.ok) {
      return errorJson(outcome.error, 400, rateHeaders);
    }

    tempRecord.clarityConfirmed = outcome.response.clarity.confirmed;

    // Re-read latest stored state before persisting so monotonic version & outOfScope never regress
    const latestSession = (await getClarifySession(token)) ?? session;
    const mergedOutOfScope = mergeUniqueStrings(
      latestSession.outOfScope ?? [],
      parsed.data.outOfScope ?? [],
      outcome.response.outOfScope ?? [],
    );

    const responseWithOutOfScope = {
      ...outcome.response,
      outOfScope: mergedOutOfScope,
    };

    const nextVersion = Math.max(session.version, latestSession.version) + 1;
    const updatedSession: StoredClarifySession = {
      ...latestSession,
      version: nextVersion,
      briefTitle: outcome.response.brief.title,
      confirmedContext: outcome.response.brief.fields,
      outOfScope: mergedOutOfScope,
      openQuestions: outcome.response.questions,
      clarity: outcome.response.clarity,
      ...(outcome.response.revisionDiff ? { revisionDiff: outcome.response.revisionDiff } : {}),
      latestAnalysis: responseWithOutOfScope,
      analyzedText: outcome.cleanedText,
      submissions: nextSubmissions,
      ...(isSignOff
        ? {
            signOff: {
              signedBy: cleanName || 'Client',
              signedAt: nowIso,
              ...(cleanNote ? { note: cleanNote } : {}),
            },
          }
        : latestSession.signOff
          ? { signOff: latestSession.signOff }
          : {}),
    };

    await saveClarifySession(updatedSession);

    return Response.json(toPublicClarifySession(updatedSession), {
      status: 200,
      headers: {
        ...securityHeaders(),
        ...rateHeaders,
      },
    });
  });
}
