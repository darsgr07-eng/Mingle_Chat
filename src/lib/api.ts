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
    return `Abhi ka time: ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  }
  if (/\b(date|aaj|tareekh|today|day)\b/.test(q)) {
    return `Aaj ki date: ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  if (/^(hi|hii+|hello|hey|salaam|salam|assalam|namaste|bolo|kya hal|kaise ho)\b/.test(q)) {
    const namePart = userName ? ` ${userName}` : '';
    return `Salam${namePart}! Built-in helper ready hai. Yahan aap date/time, math, percentage (18% of 1200), unit convert (10 km to miles), password banao, coin toss, dice roll aur app guide pooch sakte hain.`;
  }

  if (/\b(group|community|communities|admin|settings|lock|archive|delete|status|call|export|draft)\b/.test(q)) {
    if (q.includes('export')) {
      return 'Chat kholkar upar 3-dot menu dabayein aur "Export chat (.txt)" select karein — puri chat file save ho jayegi.';
    }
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
