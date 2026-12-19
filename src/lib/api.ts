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
    return 'AI backend is static build (GitHub Pages) par nahi chalta (HTTP 405). Is app ke server wale build mein full AI direct yahin chalta hai — chats, groups, communities, calls, status aur basic helper yahan bina kisi link ke kaam karte hain.';
  }
  if (status === 404 && fallbackMessage && /<!doctype|<html/i.test(fallbackMessage)) {
    return 'AI backend endpoint is build par nahi mila (404). Full AI sirf server wale build mein yahin chalta hai.';
  }
  const cleanFallback = (fallbackMessage || '').trim();
  if (cleanFallback && !/<!doctype|<html/i.test(cleanFallback)) {
    return cleanFallback.slice(0, 260);
  }
  return `Server error (${status}). Please try again.`;
}

function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().%]+$/.test(cleaned) || !/[+\-*/%]/.test(cleaned)) return null;
  let pos = 0;

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;
    while (
      pos < cleaned.length &&
      (cleaned[pos] === '*' || cleaned[pos] === '/' || cleaned[pos] === '%')
    ) {
      const op = cleaned[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if ((op === '/' || op === '%') && right === 0) return null;
      left = op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return left;
  };

  const parseFactor = (): number | null => {
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (val === null || cleaned[pos] !== ')') return null;
      pos++;
      return val;
    }
    const start = pos;
    let dots = 0;
    while (pos < cleaned.length && ((cleaned[pos] >= '0' && cleaned[pos] <= '9') || cleaned[pos] === '.')) {
      if (cleaned[pos] === '.') dots++;
      if (dots > 1) return null;
      pos++;
    }
    if (start === pos) return null;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpression();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) return null;
  return result;
}

export function getLocalAssistantReply(
  input: string,
  userName?: string
): string | null {
  const text = (input || '').trim();
  const q = text.toLowerCase();
  if (!q) return null;

  const mathCandidate = text.replace(/^(what is|calculate|calc|solve|kitna hoga|kitna)\s+/i, '').replace(/\?+$/, '').trim();
  const mathVal = evaluateSafeArithmetic(mathCandidate);
  if (mathVal !== null) {
    const formatted = Number.isInteger(mathVal) ? String(mathVal) : Number(mathVal.toFixed(6)).toString();
    return `${mathCandidate} = ${formatted}`;
  }

  if (/\b(time|samay|waqt|kitne baje)\b/.test(q)) {
    return `Abhi ka time: ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  }
  if (/\b(date|aaj|tareekh|today|day)\b/.test(q)) {
    return `Aaj ki date: ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  if (/^(hi|hii+|hello|hey|salaam|salam|assalam|namaste|bolo|kya hal|kaise ho)\b/.test(q)) {
    const namePart = userName ? ` ${userName}` : '';
    return `Salam${namePart}! Main yahin hoon. Is static link par full AI server available nahi hota, lekin main date/time, math calculations, aur MingleWaveChat help abhi yahin de sakta hoon.`;
  }

  if (/\b(group|community|communities|admin|settings|lock|archive|delete|status|call)\b/.test(q)) {
    if (q.includes('lock') || q.includes('archive') || q.includes('delete')) {
      return 'Chat list mein kisi bhi chat ko long-press karein, phir multiple chats select karke ek saath Cancel, Delete, Archive/Unarchive ya Lock/Unlock (4-digit PIN ke saath) kar sakte hain.';
    }
    if (q.includes('group') || q.includes('community') || q.includes('admin')) {
      return 'Group/Community kholkar upar naam par click karein: wahan se admin profile photo, naam, "Who can send messages" (Everyone/Only admins), members long-press multi-select (Admin/Dismiss/Remove), aur Delete options milenge.';
    }
    if (q.includes('status')) {
      return 'Updates tab mein jakar aap photo/video/text status laga sakte hain. Sirf aapke contacts hi status dekh sakte hain, aur status pe like/reply bhi kar sakte hain.';
    }
    if (q.includes('call')) {
      return 'Kisi bhi chat ya group mein upar phone/video icon se direct voice ya video call shuru karein. Contact profile mein phone number par Call (tel:) aur Copy option bhi hai.';
    }
  }

  return null;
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
