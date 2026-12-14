import crypto from 'node:crypto';
import { normalizeApiBaseUrl } from '@/lib/api/client';
import type { FeedbackCategory, FeedbackResponse } from '@/lib/api/brief-contract';

export const runtime = 'nodejs';

const DEFAULT_RECIPIENT = 'xyzmishra220@gmail.com';
const MAX_FEEDBACK_BODY_BYTES = 16 * 1024;
const VALID_CATEGORIES = new Set<FeedbackCategory>(['bug', 'ux', 'feature', 'other']);

function stripHeaderControlChars(value: string): string {
  return value.replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ').trim();
}

function resolveRecipient(): string {
  const configured = (process.env.FEEDBACK_TO_EMAIL ?? '').trim();
  return configured && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured)
    ? stripHeaderControlChars(configured)
    : DEFAULT_RECIPIENT;
}

function buildMailtoUrl(params: {
  recipient: string;
  ticketId: string;
  category: FeedbackCategory;
  message: string;
  replyEmail?: string | undefined;
  pageContext?: string | undefined;
}): string {
  const safeRecipient = stripHeaderControlChars(params.recipient);
  const safeCategory = stripHeaderControlChars(params.category).toUpperCase();
  const safeTicketId = stripHeaderControlChars(params.ticketId);
  const safeReply = params.replyEmail ? stripHeaderControlChars(params.replyEmail) : undefined;
  const safeContext = params.pageContext ? stripHeaderControlChars(params.pageContext) : undefined;
  const subject = `[BriefReady ${safeCategory}] Issue ${safeTicketId}`;
  const bodyLines = [
    `Ticket ID: ${safeTicketId}`,
    `Category: ${safeCategory.toLowerCase()}`,
    safeContext ? `Page: ${safeContext}` : null,
    safeReply ? `Reply Email: ${safeReply}` : null,
    '',
    params.message,
  ].filter((line): line is string => line !== null);

  return `mailto:${safeRecipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
}

async function handleLocalFeedbackFallback(bodyText: string): Promise<Response> {
  if (Buffer.byteLength(bodyText, 'utf8') > MAX_FEEDBACK_BODY_BYTES) {
    return Response.json({ error: 'Feedback payload exceeds 16 KB limit.' }, { status: 400 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return Response.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return Response.json({ error: 'Feedback payload must be an object.' }, { status: 400 });
  }

  const record = parsed as Record<string, unknown>;
  const category =
    typeof record.category === 'string' && VALID_CATEGORIES.has(record.category as FeedbackCategory)
      ? (record.category as FeedbackCategory)
      : null;
  const message = typeof record.message === 'string' ? record.message.trim() : '';
  const replyEmail =
    typeof record.replyEmail === 'string' && record.replyEmail.trim()
      ? record.replyEmail.trim()
      : undefined;
  const pageContext =
    typeof record.pageContext === 'string' && record.pageContext.trim()
      ? record.pageContext.trim().slice(0, 120)
      : undefined;

  if (!category) {
    return Response.json({ error: 'Invalid feedback category.' }, { status: 400 });
  }
  if (message.length < 10 || message.length > 1500) {
    return Response.json(
      { error: 'message: Feedback must be between 10 and 1500 characters.' },
      { status: 400 },
    );
  }
  if (replyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail)) {
    return Response.json({ error: 'replyEmail: Invalid email address.' }, { status: 400 });
  }

  const recipient = resolveRecipient();
  const ticketId = `fb_${crypto.randomBytes(4).toString('hex')}`;
  const resendKey = (process.env.RESEND_API_KEY ?? '').trim();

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
      if (res.ok) {
        const emailBody: FeedbackResponse = {
          ok: true,
          ticketId,
          mode: 'email',
          recipient,
        };
        return Response.json(emailBody, { status: 201, headers: { 'Cache-Control': 'no-store' } });
      }
    } catch {
      // Degrade honestly to mailto-fallback below
    }
  }

  const fallbackBody: FeedbackResponse = {
    ok: true,
    ticketId,
    mode: 'mailto-fallback',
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
  return Response.json(fallbackBody, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const bodyText = await request.text().catch(() => '');
  const backendBase = normalizeApiBaseUrl(
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL,
  );

  if (backendBase) {
    try {
      const upstream = await fetch(`${backendBase}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyText,
        cache: 'no-store',
      });
      // Use upstream response whenever Railway already has /api/feedback deployed
      if (upstream.status !== 404 && upstream.status < 500) {
        const text = await upstream.text();
        return new Response(text, {
          status: upstream.status,
          headers: {
            'Content-Type':
              upstream.headers.get('content-type') ?? 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
    } catch {
      // Fall through to Vercel Next.js server handler cleanly
    }
  }

  return handleLocalFeedbackFallback(bodyText);
}
