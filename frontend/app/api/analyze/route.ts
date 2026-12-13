import { normalizeApiBaseUrl } from '@/lib/api/client';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const backendBase = normalizeApiBaseUrl(
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL,
  );

  if (!backendBase) {
    return Response.json(
      {
        error:
          'Backend URL is not configured on Vercel. Set NEXT_PUBLIC_API_URL or BACKEND_URL to your Railway https:// backend URL and redeploy.',
      },
      { status: 503 },
    );
  }

  let bodyText = '';
  try {
    bodyText = await request.text();
  } catch {
    return Response.json({ error: 'Unable to read request body.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${backendBase}/api/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': request.headers.get('content-type') ?? 'application/json',
        Accept: request.headers.get('accept') ?? 'application/json',
      },
      body: bodyText,
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch {
    return Response.json(
      {
        error: `Failed to reach Railway backend (${backendBase}). Check that your Railway deployment is healthy.`,
      },
      { status: 502 },
    );
  }
}
