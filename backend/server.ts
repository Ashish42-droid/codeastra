import http from 'node:http';
import { Readable } from 'node:stream';
import { POST as handleAnalyze } from './api/analyze';
import {
  DELETE_CLARIFY,
  GET_CLARIFY,
  POST_CREATE_CLARIFY,
  POST_SUBMIT_CLARIFY,
} from './api/clarify';
import { POST_FEEDBACK } from './api/feedback';
import { GET as handleHealth } from './api/health';

const MAX_INCOMING_BYTES = 128 * 1024;

function normalizeOrigin(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function parseAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL ?? process.env.CORS_ORIGINS ?? '';
  return raw
    .split(',')
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

function isOriginAllowed(origin: string, allowed: string[]): boolean {
  if (allowed.includes('*')) {
    return true;
  }
  for (const rule of allowed) {
    if (rule === origin) {
      return true;
    }
    if (rule.includes('*')) {
      const escaped = rule
        .split('*')
        .map((segment) => segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]+');
      if (new RegExp(`^${escaped}$`, 'i').test(origin)) {
        return true;
      }
    }
  }
  return false;
}

export function buildCorsHeaders(requestOrigin: string | undefined): Record<string, string> {
  const allowed = parseAllowedOrigins();
  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, Retry-After',
    'Access-Control-Max-Age': '86400',
  };

  if (allowed.length === 0) {
    return {
      ...base,
      'Access-Control-Allow-Origin': '*',
    };
  }

  const normalizedOrigin = requestOrigin?.trim().replace(/\/+$/, '') ?? '';
  if (normalizedOrigin && isOriginAllowed(normalizedOrigin, allowed)) {
    return {
      ...base,
      'Access-Control-Allow-Origin': normalizedOrigin,
      Vary: 'Origin',
    };
  }

  return {
    ...base,
    Vary: 'Origin',
  };
}

function toHeaderInit(req: http.IncomingMessage): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }
  if (!headers.has('x-forwarded-for') && req.socket.remoteAddress) {
    headers.set('x-forwarded-for', req.socket.remoteAddress);
  }
  return headers;
}

async function readRawBody(req: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_INCOMING_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function sendWebResponse(
  res: http.ServerResponse,
  webRes: Response,
  corsHeaders: Record<string, string>,
): Promise<void> {
  const headers: Record<string, string> = { ...corsHeaders };
  webRes.headers.forEach((value, key) => {
    headers[key] = value;
  });

  res.writeHead(webRes.status, headers);

  if (!webRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(
    webRes.body as unknown as import('node:stream/web').ReadableStream<Uint8Array>,
  );
  nodeStream.on('error', () => {
    if (!res.writableEnded) {
      res.end();
    }
  });
  nodeStream.pipe(res);
}

async function readRequestOrRespondError(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  corsHeaders: Record<string, string>,
): Promise<Buffer | null> {
  try {
    return await readRawBody(req);
  } catch (err) {
    const isTooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';
    res.writeHead(400, {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    });
    res.end(
      JSON.stringify({
        error: isTooLarge
          ? 'Request payload exceeds maximum allowed size.'
          : 'Unable to read request body.',
      }),
    );
    return null;
  }
}

export function createBackendServer(): http.Server {
  return http.createServer(async (req, res) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const corsHeaders = buildCorsHeaders(originHeader);

    try {
      const method = (req.method ?? 'GET').toUpperCase();
      const host = (req.headers.host ?? '').trim() || 'localhost';
      const url = new URL(req.url ?? '/', `http://${host}`);

      if (method === 'OPTIONS') {
        res.writeHead(204, corsHeaders);
        res.end();
        return;
      }

      if ((url.pathname === '/' || url.pathname === '/api/health') && method === 'GET') {
        const healthRes = await handleHealth();
        await sendWebResponse(res, healthRes, corsHeaders);
        return;
      }

      if (url.pathname === '/api/analyze') {
        if (method !== 'POST') {
          res.writeHead(405, {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
          });
          res.end(JSON.stringify({ error: 'Method Not Allowed. Use POST /api/analyze.' }));
          return;
        }

        const rawBody = await readRequestOrRespondError(req, res, corsHeaders);
        if (!rawBody) {
          return;
        }

        const webReq = new Request(url.toString(), {
          method: 'POST',
          headers: toHeaderInit(req),
          body: new Uint8Array(rawBody),
        });

        const analyzeRes = await handleAnalyze(webReq);
        await sendWebResponse(res, analyzeRes, corsHeaders);
        return;
      }

      if (url.pathname === '/api/clarify') {
        if (method !== 'POST') {
          res.writeHead(405, {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
          });
          res.end(JSON.stringify({ error: 'Method Not Allowed. Use POST /api/clarify.' }));
          return;
        }
        const rawBody = await readRequestOrRespondError(req, res, corsHeaders);
        if (!rawBody) {
          return;
        }
        const webReq = new Request(url.toString(), {
          method: 'POST',
          headers: toHeaderInit(req),
          body: new Uint8Array(rawBody),
        });
        const clarifyRes = await POST_CREATE_CLARIFY(webReq);
        await sendWebResponse(res, clarifyRes, corsHeaders);
        return;
      }

      if (url.pathname === '/api/feedback') {
        if (method !== 'POST') {
          res.writeHead(405, {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
          });
          res.end(JSON.stringify({ error: 'Method Not Allowed. Use POST /api/feedback.' }));
          return;
        }
        const rawBody = await readRequestOrRespondError(req, res, corsHeaders);
        if (!rawBody) {
          return;
        }
        const webReq = new Request(url.toString(), {
          method: 'POST',
          headers: toHeaderInit(req),
          body: new Uint8Array(rawBody),
        });
        const feedbackRes = await POST_FEEDBACK(webReq);
        await sendWebResponse(res, feedbackRes, corsHeaders);
        return;
      }

      const clarifySubmitMatch = /^\/api\/clarify\/([A-Za-z0-9_-]+)\/submit$/.exec(url.pathname);
      if (clarifySubmitMatch) {
        if (method !== 'POST') {
          res.writeHead(405, {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
          });
          res.end(JSON.stringify({ error: 'Method Not Allowed.' }));
          return;
        }
        const rawBody = await readRequestOrRespondError(req, res, corsHeaders);
        if (!rawBody) {
          return;
        }
        const webReq = new Request(url.toString(), {
          method: 'POST',
          headers: toHeaderInit(req),
          body: new Uint8Array(rawBody),
        });
        const submitRes = await POST_SUBMIT_CLARIFY(clarifySubmitMatch[1]!, webReq);
        await sendWebResponse(res, submitRes, corsHeaders);
        return;
      }

      const clarifyTokenMatch = /^\/api\/clarify\/([A-Za-z0-9_-]+)$/.exec(url.pathname);
      if (clarifyTokenMatch) {
        const token = clarifyTokenMatch[1]!;
        if (method === 'GET') {
          const getRes = await GET_CLARIFY(token);
          await sendWebResponse(res, getRes, corsHeaders);
          return;
        }
        if (method === 'DELETE') {
          const delRes = await DELETE_CLARIFY(token);
          await sendWebResponse(res, delRes, corsHeaders);
          return;
        }
        res.writeHead(405, {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
        });
        res.end(JSON.stringify({ error: 'Method Not Allowed.' }));
        return;
      }

      res.writeHead(404, {
        ...corsHeaders,
        'Content-Type': 'application/json; charset=utf-8',
      });
      res.end(JSON.stringify({ error: 'Not Found' }));
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
        });
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ error: 'Internal server error.' }));
      }
    }
  });
}

if (require.main === module) {
  const parsedPort = Number.parseInt(process.env.PORT ?? '', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000;
  const host = process.env.HOST?.trim() || '0.0.0.0';
  const server = createBackendServer();

  server.listen(port, host, () => {
    console.info(`[briefready-backend] listening on http://${host}:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
