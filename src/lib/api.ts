const ENV_API_ORIGIN = (import.meta.env.VITE_API_ORIGIN || '')
  .trim()
  .replace(/\/+$/, '');

const FALLBACK_API_ORIGIN =
  'https://ais-pre-w7gcu7gvjzc2eechnjca7m-1024761704459.asia-east1.run.app';

function needsRemoteBackendOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  const host = hostname.toLowerCase();

  if (protocol === 'capacitor:' || protocol === 'ionic:' || protocol === 'file:') {
    return true;
  }
  if ((host === 'localhost' || host === '127.0.0.1') && port !== '3000' && port !== '5173') {
    return true;
  }
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host === 'minglewavechat.com' ||
    host === 'www.minglewavechat.com'
  );
}

export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (ENV_API_ORIGIN) {
    return `${ENV_API_ORIGIN}${normalized}`;
  }
  if (needsRemoteBackendOrigin()) {
    return `${FALLBACK_API_ORIGIN}${normalized}`;
  }
  return normalized;
}

function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError') return false;
  return (
    err instanceof TypeError ||
    /networkerror|failed to fetch|load failed|network request failed/i.test(err.message)
  );
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  options?: { retries?: number; timeoutMs?: number }
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('No internet connection detected. Please check your network and try again.');
  }

  const url = getApiUrl(path);
  const isCrossOrigin =
    typeof window !== 'undefined' &&
    /^https?:\/\//i.test(url) &&
    !url.startsWith(window.location.origin);

  const retries = options?.retries ?? 1;
  const timeoutMs = options?.timeoutMs ?? 75000;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let timer: number | undefined;
    let internalController: AbortController | undefined;

    if (!init.signal && typeof AbortController !== 'undefined') {
      internalController = new AbortController();
      timer = window.setTimeout(() => internalController?.abort(), timeoutMs);
    }

    try {
      const response = await fetch(url, {
        ...init,
        signal: init.signal || internalController?.signal,
        ...(isCrossOrigin ? { mode: 'cors' as RequestMode } : {}),
      });
      if (timer !== undefined) window.clearTimeout(timer);
      return response;
    } catch (err) {
      if (timer !== undefined) window.clearTimeout(timer);
      lastError = err;

      if (init.signal?.aborted) {
        throw err;
      }

      if (internalController?.signal.aborted) {
        throw new Error('MingleWaveChat AI server took too long to respond. Please try again.');
      }

      if (attempt < retries && isTransientNetworkError(err)) {
        await new Promise((resolve) => window.setTimeout(resolve, 750));
        continue;
      }
      break;
    }
  }

  if (isTransientNetworkError(lastError)) {
    throw new Error(
      isCrossOrigin
        ? ENV_API_ORIGIN
          ? `Could not reach your AI server (${ENV_API_ORIGIN}). Check that it is awake and /api/health returns ok.`
          : 'VITE_API_ORIGIN is not set in this GitHub Pages/APK build. Deploy your Node server (e.g. Render), set VITE_API_ORIGIN in GitHub Variables, and re-run the deploy workflow — or open the live AI Studio app link directly.'
        : 'Connection to MingleWaveChat server was interrupted. Please try again in a moment.'
    );
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}
