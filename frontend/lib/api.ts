export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
}

export function getAnalyzeEndpoint(): string {
  const base = getApiBaseUrl();
  return base ? `${base}/api/analyze` : '/api/analyze';
}
