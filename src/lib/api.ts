const RUNTIME_API_BASE_URL_STORAGE = 'mingle_runtime_api_base_url';
let runtimeApiBaseUrlCache: string | null = null;

export function normalizeApiBaseUrl(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') return '';
    return `${parsed.protocol}//${parsed.host}`.slice(0, 240);
  } catch {
    return '';
  }
}

export function getRuntimeApiBaseUrl(): string {
  if (runtimeApiBaseUrlCache !== null) return runtimeApiBaseUrlCache;
  if (typeof window === 'undefined') return '';
  try {
    runtimeApiBaseUrlCache = normalizeApiBaseUrl(
      localStorage.getItem(RUNTIME_API_BASE_URL_STORAGE) || ''
    );
  } catch {
    runtimeApiBaseUrlCache = '';
  }
  return runtimeApiBaseUrlCache;
}

export function setRuntimeApiBaseUrl(raw: string): string {
  const normalized = normalizeApiBaseUrl(raw);
  runtimeApiBaseUrlCache = normalized;
  if (normalized) {
    sessionStaticBackendMissing = false;
  }
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        localStorage.setItem(RUNTIME_API_BASE_URL_STORAGE, normalized);
      } else {
        localStorage.removeItem(RUNTIME_API_BASE_URL_STORAGE);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return normalized;
}

export function getEffectiveApiBaseUrl(): string {
  const envBase = normalizeApiBaseUrl(
    ((import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env
      ?.VITE_API_BASE_URL || '')
  );
  return envBase || getRuntimeApiBaseUrl();
}

export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getEffectiveApiBaseUrl();
  return base ? `${base}${normalized}` : normalized;
}

let sessionStaticBackendMissing = false;

export function markStaticBackendMissing(): void {
  sessionStaticBackendMissing = true;
}

export function shouldBypassMissingBackend(): boolean {
  const base = getEffectiveApiBaseUrl();
  if (base) return false;
  if (sessionStaticBackendMissing) return true;
  if (typeof window !== 'undefined') {
    const host = (window.location.hostname || '').toLowerCase();
    if (host.endsWith('.github.io') || window.location.protocol === 'file:') {
      return true;
    }
  }
  return false;
}

export async function testBackendServerHealth(rawUrl: string): Promise<{
  ok: boolean;
  normalizedUrl: string;
  hasKey: boolean;
  pushReady: boolean;
  error?: string;
}> {
  const normalizedUrl = normalizeApiBaseUrl(rawUrl);
  if (!normalizedUrl) {
    return {
      ok: false,
      normalizedUrl: '',
      hasKey: false,
      pushReady: false,
      error: 'Please enter a valid https:// server URL (e.g. https://minglewavechat-backend.onrender.com).',
    };
  }
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller
      ? window.setTimeout(() => controller.abort(), 15000)
      : undefined;
    const res = await fetch(`${normalizedUrl}/api/health`, {
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (timer !== undefined) window.clearTimeout(timer);
    if (!res.ok) {
      return {
        ok: false,
        normalizedUrl,
        hasKey: false,
        pushReady: false,
        error: `Backend returned HTTP ${res.status}. Make sure the server is publicly deployed.`,
      };
    }
    const text = await res.text();
    const parsed = JSON.parse(text) as {
      ok?: boolean;
      hasKey?: boolean;
      pushReady?: boolean;
    };
    if (!parsed?.ok) {
      return {
        ok: false,
        normalizedUrl,
        hasKey: false,
        pushReady: false,
        error: 'URL did not return a valid MingleWaveChat /api/health response.',
      };
    }
    return {
      ok: true,
      normalizedUrl,
      hasKey: Boolean(parsed.hasKey),
      pushReady: parsed.pushReady !== false,
    };
  } catch (err) {
    return {
      ok: false,
      normalizedUrl,
      hasKey: false,
      pushReady: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Server took too long to reply (if using Render free tier, try again in 20s after wake-up).'
          : 'Could not reach that backend URL (make sure it is public HTTPS without a login wall).',
    };
  }
}

export function isStaticMissingBackendResponse(res: Response, rawText?: string): boolean {
  if (res.status === 405 || res.status === 501) return true;
  if (res.status === 404) {
    if (!rawText) return true;
    return /<!doctype|<html|cannot post|not found/i.test(rawText);
  }
  return false;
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
    return 'AI backend does not run on static builds like GitHub Pages (HTTP 405). Full live Gemini AI can be enabled by the app admin in Admin Panel → System & Ops.';
  }
  if (status === 404 && fallbackMessage && /<!doctype|<html/i.test(fallbackMessage)) {
    return 'AI backend endpoint was not found on this build (404). Full live Gemini AI can be enabled by the app admin in Admin Panel → System & Ops.';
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

  // Percentage helper: "18% of 1200" or "20% on 500"
  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|on|ka)\s*(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const total = Number(pctMatch[2]);
    const part = (pct / 100) * total;
    return `${pct}% of ${total} = ${Number(part.toFixed(4))}\nTotal (+${pct}%): ${Number((total + part).toFixed(4))} | Discount (-${pct}%): ${Number((total - part).toFixed(4))}`;
  }

  // Quick unit converter: km<->miles, kg<->lbs, c<->f
  const unitMatch = text.match(/(\d+(?:\.\d+)?)\s*(km|miles?|mi|kg|lbs?|lb|c|°c|f|°f)\s+(?:to|in|mein)\s+(km|miles?|mi|kg|lbs?|lb|c|°c|f|°f)/i);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    const from = unitMatch[2].toLowerCase().replace('°', '');
    const to = unitMatch[3].toLowerCase().replace('°', '');
    if (from === 'km' && /^mi/.test(to)) return `${val} km = ${(val * 0.621371).toFixed(3)} miles`;
    if (/^mi/.test(from) && to === 'km') return `${val} miles = ${(val * 1.60934).toFixed(3)} km`;
    if (from === 'kg' && /^lb/.test(to)) return `${val} kg = ${(val * 2.20462).toFixed(3)} lbs`;
    if (/^lb/.test(from) && to === 'kg') return `${val} lbs = ${(val * 0.453592).toFixed(3)} kg`;
    if (from === 'c' && to === 'f') return `${val}°C = ${((val * 9) / 5 + 32).toFixed(2)}°F`;
    if (from === 'f' && to === 'c') return `${val}°F = ${(((val - 32) * 5) / 9).toFixed(2)}°C`;
  }

  // Secure random password generator using crypto.getRandomValues
  if (/\b(password|passcode)\b/.test(q) && /\b(generate|banao|create|new|naya|random|strong)\b/.test(q)) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    const arr = new Uint32Array(12);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 100000);
    }
    const pwd = Array.from(arr, (n) => chars[n % chars.length]).join('');
    return `Strong 12-character password:\n${pwd}`;
  }

  if (/\b(toss|coin flip|flip coin|sikka)\b/.test(q)) {
    return `Coin toss result: ${Math.random() < 0.5 ? 'Heads' : 'Tails'}`;
  }
  if (/\b(dice|roll dice|ludo)\b/.test(q)) {
    return `Dice roll: ${Math.floor(Math.random() * 6) + 1}`;
  }

  if (/\b(time|samay|waqt|kitne baje)\b/.test(q)) {
    return `Current time: ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  }
  if (/\b(date|aaj|tareekh|today|day)\b/.test(q)) {
    return `Today's date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  if (/^(hi|hii+|hello|hey|salaam|salam|assalam|namaste|bolo|kya hal|kaise ho)\b/.test(q)) {
    const namePart = userName ? ` ${userName}` : '';
    return `Hello${namePart}! Built-in helper is ready. You can ask for date/time, math, percentages (18% of 1200), unit conversion (10 km to miles), password generation, coin toss, dice roll, and app guides.`;
  }

  if (/\b(group|community|communities|admin|settings|lock|archive|delete|status|call|export|draft)\b/.test(q)) {
    if (q.includes('export')) {
      return 'Open the chat, tap the top 3-dot menu, and select "Export chat (.txt)" to save the full chat history.';
    }
    if (q.includes('lock') || q.includes('archive') || q.includes('delete')) {
      return 'Long-press any chat in the chat list to select multiple chats, then Cancel, Delete, Archive/Unarchive, or Lock/Unlock (with a 4-digit PIN).';
    }
    if (q.includes('group') || q.includes('community') || q.includes('admin')) {
      return 'Open the Group/Community and tap its name at the top for profile photo, title, "Who can send messages" (Everyone/Only admins), member multi-select (Admin/Dismiss/Remove), and Delete options.';
    }
    if (q.includes('status')) {
      return 'Go to the Updates tab to post a photo, video, or text status. Only your contacts can view it, and they can like or reply to it.';
    }
    if (q.includes('call')) {
      return 'Start a voice or video call from the top phone/video icons in any chat or group. You can also Call (tel:) or Copy phone numbers from a contact profile.';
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
