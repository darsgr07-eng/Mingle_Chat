const FALLBACK_API_ORIGIN =
  'https://ais-pre-w7gcu7gvjzc2eechnjca7m-1024761704459.asia-east1.run.app';

export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.github.io')
  ) {
    return `${FALLBACK_API_ORIGIN}${normalized}`;
  }
  return normalized;
}
