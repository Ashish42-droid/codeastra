import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyzeResponseSchema } from '@/backend/schemas/brief';
import { resetInMemoryRateLimit } from '@/backend/rate-limit';
import { resetProviderPoolsForTest } from '@/backend/llm';
import * as llmExtract from '@/backend/llm/extract';
import { GET as getHealth } from '@/backend/api/health';
import { POST as postAnalyze } from '@/backend/api/analyze';
import {
  getRecentFeedbackTickets,
  POST_FEEDBACK,
  resetFeedbackRingBuffer,
} from '@/backend/api/feedback';
import { createBackendServer } from '@/backend/server';

function makeAnalyzeRequest(body: string, options: { ip?: string; accept?: string } = {}): Request {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': options.ip ?? '203.0.113.10',
  };
  if (options.accept) {
    headers.accept = options.accept;
  }
  return new Request('http://localhost:3000/api/analyze', {
    method: 'POST',
    headers,
    body,
  });
}

describe('API route handlers (/api/health and /api/analyze)', () => {
  beforeEach(() => {
    resetInMemoryRateLimit();
    resetFeedbackRingBuffer();
    resetProviderPoolsForTest();
    vi.restoreAllMocks();
    for (const envKey of [
      'LLM_PROVIDER',
      'LLM_PROVIDER_ORDER',
      'LLM_MODEL',
      'LLM_MODELS',
      'LLM_API_KEY',
      'LLM_API_KEYS',
      'LLM_TIMEOUT_MS',
      'GROQ_API_KEY',
      'GROQ_API_KEYS',
      'GROQ_MODEL',
      'GROQ_MODELS',
      'OPENROUTER_API_KEY',
      'OPENROUTER_API_KEYS',
      'OPENROUTER_MODEL',
      'OPENROUTER_MODELS',
      'ANTHROPIC_API_KEY',
      'ANTHROPIC_API_KEYS',
      'ANTHROPIC_MODEL',
      'ANTHROPIC_MODELS',
      'OPENAI_API_KEY',
      'OPENAI_API_KEYS',
      'OPENAI_MODEL',
      'OPENAI_MODELS',
      'GOOGLE_GENERATIVE_AI_API_KEY',
      'GOOGLE_GENERATIVE_AI_API_KEYS',
      'GOOGLE_MODEL',
      'GOOGLE_MODELS',
      'GEMINI_API_KEY',
      'GEMINI_API_KEYS',
      'GEMINI_MODEL',
      'GEMINI_MODELS',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
    ]) {
      delete process.env[envKey];
    }
  });

  it('GET /api/health reports status without leaking secrets', async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      status: 'ok',
      mode: 'rules-only',
      ratelimit: 'memory',
    });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('POST /api/analyze works end to end in rules-only mode on sample input', async () => {
    const res = await postAnalyze(
      makeAnalyzeRequest(JSON.stringify({ text: 'Build a modern website quickly' })),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const parsed = AnalyzeResponseSchema.safeParse(json);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.mode).toBe('rules-only');
      expect(parsed.data.vagueTerms.map((v) => v.term)).toEqual(['modern', 'quickly']);
      expect(parsed.data.clarity.confirmed).toBe(0);
    }
  });

  it('POST /api/analyze returns 200 in rules-only mode when mocked LLM throws, times out, or returns invalid JSON', async () => {
    vi.spyOn(llmExtract, 'extractWithLlm')
      .mockResolvedValueOnce({ ok: false, reason: 'provider-error', message: 'Upstream 500' })
      .mockResolvedValueOnce({ ok: false, reason: 'timeout', message: 'Timed out' })
      .mockResolvedValueOnce({ ok: false, reason: 'invalid-json', message: 'Invalid JSON' });

    for (let i = 0; i < 3; i++) {
      const res = await postAnalyze(
        makeAnalyzeRequest(JSON.stringify({ text: 'Build a modern website quickly' }), {
          ip: `198.51.100.${i + 1}`,
        }),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.mode).toBe('rules-only');
      expect(data.warnings.length).toBeGreaterThan(0);
    }
  });

  it('POST /api/analyze skips LLM extraction when rulesOnly is true', async () => {
    const spy = vi.spyOn(llmExtract, 'extractWithLlm');
    const res = await postAnalyze(
      makeAnalyzeRequest(
        JSON.stringify({ text: 'Build a modern website quickly', rulesOnly: true }),
        {
          ip: '198.51.100.77',
        },
      ),
    );
    expect(res.status).toBe(200);
    expect(spy).not.toHaveBeenCalled();
    const data = await res.json();
    expect(data.mode).toBe('rules-only');
    expect(data.warnings.some((w: string) => /instant deterministic rules-only/i.test(w))).toBe(
      true,
    );
  });

  it('POST /api/analyze streams staged progress over text/event-stream and ends with result', async () => {
    const res = await postAnalyze(
      makeAnalyzeRequest(JSON.stringify({ text: 'Build a modern website quickly' }), {
        accept: 'text/event-stream',
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const rawStream = await res.text();
    const events = rawStream
      .split('\n\n')
      .filter((block) => block.startsWith('data: '))
      .map((block) => JSON.parse(block.slice(6)));

    expect(events.map((e) => e.stage ?? e.type)).toEqual([
      'guard',
      'rules',
      'llm',
      'verify',
      'gaps',
      'brief',
      'result',
    ]);
    const finalEvent = events.at(-1);
    expect(AnalyzeResponseSchema.safeParse(finalEvent?.data).success).toBe(true);
  });

  it('rejects empty, oversized, non-string, and malformed JSON payloads with HTTP 400', async () => {
    const badInputs = [
      '',
      '{not-valid-json',
      JSON.stringify({}),
      JSON.stringify({ text: 42 }),
      JSON.stringify({ text: '   \n\t  ' }),
      JSON.stringify({ text: 'x'.repeat(24_001) }),
      JSON.stringify({ text: 'x'.repeat(100_000) }),
    ];

    for (const [idx, payload] of badInputs.entries()) {
      const res = await postAnalyze(makeAnalyzeRequest(payload, { ip: `192.0.2.${idx + 10}` }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(typeof body.error).toBe('string');
      expect(body.stack).toBeUndefined();
    }
  });

  it('enforces the 20 requests/minute/IP rate limit and returns HTTP 429', async () => {
    const ip = '203.0.113.99';
    for (let i = 0; i < 20; i++) {
      const res = await postAnalyze(
        makeAnalyzeRequest(JSON.stringify({ text: 'Build a modern website quickly' }), { ip }),
      );
      expect(res.status).toBe(200);
    }

    const blocked = await postAnalyze(
      makeAnalyzeRequest(JSON.stringify({ text: 'Build a modern website quickly' }), { ip }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
    expect(blocked.headers.get('x-ratelimit-remaining')).toBe('0');
  });

  it('Railway standalone HTTP server serves /api/health, CORS preflight, and SSE over /api/analyze', async () => {
    process.env.FRONTEND_URL = 'https://*.vercel.app';
    const server = createBackendServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected ephemeral TCP port');
      }
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const preflight = await fetch(`${baseUrl}/api/analyze`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://codeastra-preview.vercel.app' },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-origin')).toBe(
        'https://codeastra-preview.vercel.app',
      );

      const healthRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://codeastra-preview.vercel.app' },
      });
      expect(healthRes.status).toBe(200);
      const healthBody = (await healthRes.json()) as { status: string; mode: string };
      expect(healthBody.status).toBe('ok');

      const sseRes = await fetch(`${baseUrl}/api/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Origin: 'https://codeastra-preview.vercel.app',
        },
        body: JSON.stringify({ text: 'Build a modern website quickly' }),
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('access-control-allow-origin')).toBe(
        'https://codeastra-preview.vercel.app',
      );
      const streamText = await sseRes.text();
      expect(streamText).toContain('"type":"result"');
    } finally {
      delete process.env.FRONTEND_URL;
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('POST /api/analyze accepts multi-chunk provenance and computes v1->v2 revisionDiff', async () => {
    const firstRes = await postAnalyze(
      makeAnalyzeRequest(
        JSON.stringify({
          text: '',
          chunks: [
            {
              id: 'c1',
              sourceName: 'rfp.pdf',
              sourceType: 'pdf',
              pageOrSection: 'Page 1',
              order: 0,
              text: 'Build a 5 pages website.',
            },
          ],
        }),
        { ip: '198.51.100.88' },
      ),
    );
    expect(firstRes.status).toBe(200);
    const v1 = (await firstRes.json()) as {
      clarity: { confirmed: number; total: 10; label: string; decisions: unknown[] };
      questions: unknown[];
      feasibilityWarnings: unknown[];
    };
    expect(v1.clarity.confirmed).toBe(1);

    const secondRes = await postAnalyze(
      makeAnalyzeRequest(
        JSON.stringify({
          text: '[Original Request]\nBuild a 5 pages website.\n\n[Follow-up Answers]\n- Budget & Constraints: $4500 fixed budget',
          previousSnapshot: {
            version: 1,
            clarity: v1.clarity,
            feasibilityCount: v1.feasibilityWarnings.length,
            questionCount: v1.questions.length,
          },
        }),
        { ip: '198.51.100.88' },
      ),
    );
    expect(secondRes.status).toBe(200);
    const v2 = await secondRes.json();
    expect(AnalyzeResponseSchema.safeParse(v2).success).toBe(true);
    expect(v2.revisionDiff).toMatchObject({
      fromVersion: 1,
      toVersion: 2,
      previousConfirmed: 1,
      nextConfirmed: 2,
      clarityDelta: 1,
    });
  });

  it('POST /api/feedback validates payload, targets xyzmishra220@gmail.com with mailto-fallback when unconfigured, and dispatches via Resend when configured', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.FEEDBACK_TO_EMAIL;

    const badRes = await POST_FEEDBACK(
      new Request('http://localhost/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.55' },
        body: JSON.stringify({ category: 'bug', message: 'short' }),
      }),
    );
    expect(badRes.status).toBe(400);

    const fallbackRes = await POST_FEEDBACK(
      new Request('http://localhost/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.55' },
        body: JSON.stringify({
          category: 'ux',
          message: 'Please improve dark mode spacing inside the mobile workspace toolbar.',
          replyEmail: '',
          pageContext: 'workspace',
        }),
      }),
    );
    expect(fallbackRes.status).toBe(201);
    const fallbackBody = (await fallbackRes.json()) as {
      ok: boolean;
      ticketId: string;
      mode: string;
      recipient: string;
      mailtoUrl?: string;
    };
    expect(fallbackBody.ok).toBe(true);
    expect(fallbackBody.mode).toBe('mailto-fallback');
    expect(fallbackBody.recipient).toBe('xyzmishra220@gmail.com');
    expect(fallbackBody.mailtoUrl).toContain('mailto:xyzmishra220@gmail.com');
    expect(getRecentFeedbackTickets()).toHaveLength(1);

    process.env.RESEND_API_KEY = 're_test_mock_key';
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));

    try {
      const emailRes = await POST_FEEDBACK(
        new Request('http://localhost/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.56' },
          body: JSON.stringify({
            category: 'bug',
            message: 'Exported receipt timestamp showed local timezone format.',
            replyEmail: 'qa@example.com',
          }),
        }),
      );
      expect(emailRes.status).toBe(201);
      const emailBody = (await emailRes.json()) as {
        ok: boolean;
        mode: string;
        recipient: string;
        mailtoUrl?: string;
      };
      expect(emailBody.ok).toBe(true);
      expect(emailBody.mode).toBe('email');
      expect(emailBody.recipient).toBe('xyzmishra220@gmail.com');
      expect(emailBody.mailtoUrl).toBeUndefined();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      delete process.env.RESEND_API_KEY;
    }
  });
});
