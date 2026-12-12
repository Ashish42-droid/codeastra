import { guardInput } from '../pipeline/input-guard';
import { runAnalyzePipeline, type AnalyzeStageEvent } from '../pipeline/orchestrator';
import { checkRateLimit, getClientIp } from '../rate-limit';
import { AnalyzeRequestSchema } from '../schemas/brief';

const MAX_BODY_BYTES = 96 * 1024;

function baseSecurityHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
}

function errorJson(message: string, status: number, extraHeaders: Record<string, string> = {}) {
  return Response.json(
    { error: message },
    {
      status,
      headers: {
        ...baseSecurityHeaders(),
        ...extraHeaders,
      },
    },
  );
}

export async function POST(request: Request) {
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

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return errorJson('Request payload exceeds maximum allowed size.', 400, rateHeaders);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return errorJson('Malformed JSON request body.', 400, rateHeaders);
  }

  const parsedRequest = AnalyzeRequestSchema.safeParse(parsedJson);
  if (!parsedRequest.success) {
    return errorJson('Request body must be JSON with a string "text" field.', 400, rateHeaders);
  }

  const wantsStream = request.headers.get('accept')?.includes('text/event-stream') ?? false;
  const pipelineOptions = {
    ...(parsedRequest.data.rulesOnly ? { rulesOnly: true } : {}),
    ...(parsedRequest.data.chunks ? { chunks: parsedRequest.data.chunks } : {}),
    ...(parsedRequest.data.previousSnapshot
      ? { previousSnapshot: parsedRequest.data.previousSnapshot }
      : {}),
  };

  if (!wantsStream) {
    try {
      const outcome = await runAnalyzePipeline(parsedRequest.data.text, pipelineOptions);
      if (!outcome.ok) {
        return errorJson(outcome.error, 400, rateHeaders);
      }
      return Response.json(outcome.response, {
        status: 200,
        headers: {
          ...baseSecurityHeaders(),
          ...rateHeaders,
        },
      });
    } catch {
      return errorJson('Analysis failed unexpectedly. Please try again.', 500, rateHeaders);
    }
  }

  // Run fast preflight guard before opening SSE stream when raw text is sent directly without chunks
  if (!parsedRequest.data.chunks?.length) {
    const guarded = guardInput(parsedRequest.data.text);
    if (!guarded.ok) {
      return errorJson(guarded.error, 400, rateHeaders);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: AnalyzeStageEvent | { type: 'error'; error: string }) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        const outcome = await runAnalyzePipeline(parsedRequest.data.text, {
          ...pipelineOptions,
          onStage: (event) => send(event),
        });
        if (!outcome.ok) {
          send({ type: 'error', error: outcome.error });
        }
      } catch {
        send({ type: 'error', error: 'Analysis failed unexpectedly. Please try again.' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...baseSecurityHeaders(),
      ...rateHeaders,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    },
  });
}
