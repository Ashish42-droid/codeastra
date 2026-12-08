import type { NextConfig } from 'next';

function buildConnectSrcDirective(): string {
  const sources = ["'self'", 'https://*.up.railway.app'];
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? '').trim();
  if (raw) {
    const normalized = /^https?:\/\//i.test(raw)
      ? raw
      : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(raw)
        ? `http://${raw}`
        : `https://${raw}`;
    try {
      const origin = new URL(normalized).origin;
      if (!sources.includes(origin)) {
        sources.push(origin);
      }
    } catch {
      // Ignore malformed build-time URL
    }
  }
  return `connect-src ${sources.join(' ')}`;
}

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      buildConnectSrcDirective(),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
