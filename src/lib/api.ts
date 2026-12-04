const FALLBACK_API_ORIGIN =
  'https://ais-pre-w7gcu7gvjzc2eechnjca7m-1024761704459.asia-east1.run.app';

export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (
      host.endsWith('.github.io') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.pages.dev') ||
      host === 'minglewavechat.com' ||
      host === 'www.minglewavechat.com'
    ) {
      return `${FALLBACK_API_ORIGIN}${normalized}`;
    }
  }
  return normalized;
}
