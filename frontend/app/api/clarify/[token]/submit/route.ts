import { normalizeApiBaseUrl } from '@/lib/api/client';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const backendBase = normalizeApiBaseUrl(
    process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL,
  );
  if (!backendBase) {
    return Response.json(
      { error: 'Backend URL is not configured. Set NEXT_PUBLIC_API_URL or BACKEND_URL.' },
      { status: 503 },
    );
  }
  const bodyText = await request.text().catch(() => '');
  try {
    const upstream = await fetch(`${backendBase}/api/clarify/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyText,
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
    return Response.json({ error: 'Failed to reach Railway backend.' }, { status: 502 });
  }
}
