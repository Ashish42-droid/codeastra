import { normalizeApiBaseUrl } from '@/lib/api/client';

export const runtime = 'nodejs';

export async function GET() {
  const backendBase = normalizeApiBaseUrl(
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL,
  );

  if (!backendBase) {
    return Response.json(
      {
        status: 'unconfigured',
        error: 'Set NEXT_PUBLIC_API_URL or BACKEND_URL to your Railway backend URL.',
      },
      { status: 503 },
    );
  }

  try {
    const upstream = await fetch(`${backendBase}/api/health`, {
      cache: 'no-store',
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return Response.json(
      {
        status: 'unreachable',
        backendBase,
      },
      { status: 502 },
    );
  }
}
