import crypto from 'node:crypto';
import { checkRateLimit, getClientIp } from '../rate-limit';
import {
  FeedbackRequestSchema,
  type FeedbackCategory,
  type FeedbackResponse,
} from '../schemas/brief';

const DEFAULT_FEEDBACK_TO_EMAIL = 'xyzmishra220@gmail.com';
const MAX_FEEDBACK_BODY_BYTES = 16 * 1024;
const MAX_RING_ITEMS = 50;

export interface StoredFeedbackTicket {
  ticketId: string;
  category: FeedbackCategory;
  messageLength: number;
  createdAt: string;
  mode: 'email' | 'mailto-fallback';
}

const recentFeedbackRing: StoredFeedbackTicket[] = [];

export function getRecentFeedbackTickets(): readonly StoredFeedbackTicket[] {
  return recentFeedbackRing;
}

export function resetFeedbackRingBuffer(): void {
  recentFeedbackRing.length = 0;
}

function recordFeedbackTicket(ticket: StoredFeedbackTicket): void {
  recentFeedbackRing.push(ticket);
  if (recentFeedbackRing.length > MAX_RING_ITEMS) {
    recentFeedbackRing.shift();
  }
}

function resolveRecipientEmail(): string {
  const configured = (process.env.FEEDBACK_TO_EMAIL ?? '').trim();
  if (configured && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured)) {
    return configured;
  }
  return DEFAULT_FEEDBACK_TO_EMAIL;
}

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

function buildMailtoUrl(params: {
  recipient: string;
  ticketId: string;
  category: FeedbackCategory;
  message: string;
  replyEmail?: string | undefined;
  pageContext?: string | undefined;
}): string {
  const subject = `[BriefReady ${params.category.toUpperCase()}] Issue ${params.ticketId}`;
  const bodyLines = [
    `Ticket ID: ${params.ticketId}`,
    `Category: ${params.category}`,
    params.pageContext ? `Page: ${params.pageContext}` : null,
    params.replyEmail ? `Reply Email: ${params.replyEmail}` : null,
    '',
    params.message,
  ].filter((line): line is string => line !== null);

  return `mailto:${params.recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
}

export async function POST_FEEDBACK(request: Request): Promise<Response> {
  const rl = await checkRateLimit(getClientIp(request));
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

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_FEEDBACK_BODY_BYTES) {
    return errorJson('Feedback payload exceeds 16 KB limit.', 400, rateHeaders);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return errorJson('Invalid JSON payload.', 400, rateHeaders);
  }

  if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
    return errorJson('Feedback payload must be a JSON object.', 400, rateHeaders);
  }

  const rawRecord = { ...(parsedJson as Record<string, unknown>) };
  if (typeof rawRecord.replyEmail === 'string' && rawRecord.replyEmail.trim() === '') {
    delete rawRecord.replyEmail;
  }
  if (typeof rawRecord.pageContext === 'string' && rawRecord.pageContext.trim() === '') {
    delete rawRecord.pageContext;
  }

  const validated = FeedbackRequestSchema.safeParse(rawRecord);
  if (!validated.success) {
    const issue = validated.error.issues[0];
    return errorJson(
      issue ? `${issue.path.join('.') || 'feedback'}: ${issue.message}` : 'Invalid feedback input.',
      400,
      rateHeaders,
    );
  }

  const { category, message, replyEmail, pageContext } = validated.data;
  const recipient = resolveRecipientEmail();
  const ticketId = `fb_${crypto.randomBytes(4).toString('hex')}`;
  const resendKey = (process.env.RESEND_API_KEY ?? '').trim();

  let deliveredByEmail = false;
  if (resendKey) {
    try {
      const fromAddress =
        (process.env.RESEND_FROM_EMAIL ?? '').trim() || 'BriefReady Issues <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipient],
          ...(replyEmail ? { reply_to: replyEmail } : {}),
          subject: `[BriefReady ${category.toUpperCase()}] Issue ${ticketId}`,
          text: [
            `Ticket ID: ${ticketId}`,
            `Category: ${category}`,
            pageContext ? `Context: ${pageContext}` : '',
            replyEmail ? `Reply-To: ${replyEmail}` : '',
            '',
            message,
          ]
            .filter(Boolean)
            .join('\n'),
        }),
      });
      deliveredByEmail = res.ok;
    } catch {
      deliveredByEmail = false;
    }
  }

  const mode: 'email' | 'mailto-fallback' = deliveredByEmail ? 'email' : 'mailto-fallback';

  recordFeedbackTicket({
    ticketId,
    category,
    messageLength: message.length,
    createdAt: new Date().toISOString(),
    mode,
  });

  // Sanitized server telemetry (never log message body or replyEmail PII)
  console.info('[briefready] feedback_recorded', { ticketId, category, mode });

  const responseBody: FeedbackResponse =
    mode === 'email'
      ? {
          ok: true,
          ticketId,
          mode,
          recipient,
        }
      : {
          ok: true,
          ticketId,
          mode,
          recipient,
          mailtoUrl: buildMailtoUrl({
            recipient,
            ticketId,
            category,
            message,
            replyEmail,
            pageContext,
          }),
        };

  return Response.json(responseBody, {
    status: 201,
    headers: {
      ...securityHeaders(),
      ...rateHeaders,
    },
  });
}
