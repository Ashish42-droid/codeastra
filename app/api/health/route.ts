import { NextResponse } from 'next/server';
import { getLlmConfigSummary } from '@/lib/llm/provider';
import { isUpstashConfigured } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function GET() {
  const llm = getLlmConfigSummary();
  return NextResponse.json(
    {
      status: 'ok',
      mode: llm.configured ? 'ai-configured' : 'rules-only',
      provider: llm.provider,
      model: llm.model,
      ratelimit: isUpstashConfigured() ? 'upstash' : 'memory',
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
}
