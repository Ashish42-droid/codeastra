import { getLlmConfigSummary } from '../llm/provider';
import { isUpstashConfigured } from '../rate-limit';

export async function GET() {
  const llm = getLlmConfigSummary();
  return Response.json(
    {
      status: 'ok',
      mode: llm.configured ? 'ai-configured' : 'rules-only',
      provider: llm.provider,
      model: llm.model,
      providers: llm.providers,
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
