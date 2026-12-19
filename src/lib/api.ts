export function getApiUrl(path: string): string {
  return path.startsWith('/') ? path : `/${path}`;
}

function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError') return false;
  return (
    err instanceof TypeError ||
    /networkerror|failed to fetch|load failed|network request failed/i.test(err.message)
  );
}

export function formatApiHttpError(status: number, fallbackMessage?: string): string {
  if (status === 405) {
    return 'AI Assistant backend is not available on this static host (HTTP 405). Open the live MingleWaveChat app link to use AI Assistant — messaging, groups, communities, calls, and status work everywhere.';
  }
  if (status === 404 && fallbackMessage && /<!doctype|<html/i.test(fallbackMessage)) {
    return 'AI Assistant backend endpoint was not found on this host. Please open the live MingleWaveChat app link to use AI Assistant.';
  }
  const cleanFallback = (fallbackMessage || '').trim();
  if (cleanFallback && !/<!doctype|<html/i.test(cleanFallback)) {
    return cleanFallback.slice(0, 260);
  }
  return `Server error (${status}). Please try again.`;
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
        cache: 'no-store',
        ...init,
        signal: init.signal || internalController?.signal,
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
        throw new Error('MingleWaveChat server took too long to respond. Please try again.');
      }

      if (attempt < retries && isTransientNetworkError(err)) {
        await new Promise((resolve) => window.setTimeout(resolve, 750));
        continue;
      }
      break;
    }
  }

  if (isTransientNetworkError(lastError)) {
    throw new Error('Connection to MingleWaveChat server was interrupted. Please try again in a moment.');
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}
