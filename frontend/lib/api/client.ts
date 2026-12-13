export function normalizeApiBaseUrl(rawValue: string | undefined): string {
  const trimmed = (rawValue ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    return new URL(withProtocol).origin;
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  return normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
}

export function getAnalyzeEndpoint(): string {
  const base = getApiBaseUrl();
  return base ? `${base}/api/analyze` : '/api/analyze';
}

export function getClarifyEndpoint(suffix = ''): string {
  const base = getApiBaseUrl();
  const cleanSuffix = suffix ? (suffix.startsWith('/') ? suffix : `/${suffix}`) : '';
  return base ? `${base}/api/clarify${cleanSuffix}` : `/api/clarify${cleanSuffix}`;
}

export function getFeedbackEndpoint(): string {
  const base = getApiBaseUrl();
  return base ? `${base}/api/feedback` : '/api/feedback';
}

export function validateEndpointForBrowser(endpoint: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (
    window.location.protocol === 'https:' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(endpoint)
  ) {
    return 'Frontend NEXT_PUBLIC_API_URL points to localhost on an HTTPS deployment. Update Vercel Environment Variables to your Railway https:// URL and redeploy.';
  }
  return null;
}

export function describeFetchFailure(err: unknown, endpoint: string): string {
  if (err instanceof TypeError) {
    const originHint = typeof window !== 'undefined' ? ` from ${window.location.origin}` : '';
    return `Unable to reach backend (${endpoint})${originHint}. Confirm your Railway backend is live (/api/health), NEXT_PUBLIC_API_URL uses https://, and Railway FRONTEND_URL allows your Vercel origin.`;
  }
  return err instanceof Error ? err.message : 'Unable to complete analysis. Please try again.';
}
