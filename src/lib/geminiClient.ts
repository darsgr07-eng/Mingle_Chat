import { GoogleGenAI, type Content, type Part } from '@google/genai';

const GEMINI_API_KEY_STORAGE = 'mingle_gemini_api_key';
const CLIENT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-helium', 'gemini-3.5-flash-lite'] as const;

export function cleanApiKey(raw: string): string {
  return (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

export function getStoredGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return cleanApiKey(localStorage.getItem(GEMINI_API_KEY_STORAGE) || '');
  } catch {
    return '';
  }
}

export function hasStoredGeminiApiKey(): boolean {
  return getStoredGeminiApiKey().length > 10;
}

export function setStoredGeminiApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = cleanApiKey(key);
    if (!cleaned) {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_API_KEY_STORAGE, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
}

function parseDataUrl(dataUrl: string, fallbackMime: string): { mimeType: string; data: string } | null {
  const match = String(dataUrl || '').match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/s);
  if (!match) return null;
  const data = match[2].replace(/\s+/g, '');
  if (!data || data.length < 16) return null;
  const baseMime = match[1].split(';')[0].trim().toLowerCase();
  const mimeType = baseMime === 'audio/x-m4a' ? 'audio/mp4' : baseMime || fallbackMime;
  return { mimeType, data };
}

function extractJsonObject<T = Record<string, unknown>>(rawText: string): T | null {
  const cleaned = String(rawText || '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function formatGeminiError(err: unknown): { fatalKeyError: boolean; retryNextModel: boolean; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    (lower.includes('403') && lower.includes('key')) ||
    lower.includes('401')
  ) {
    return {
      fatalKeyError: true,
      retryNextModel: false,
      message: 'Invalid Gemini API key. App admin can update the Google AI Studio key in Admin Panel → System & Ops.',
    };
  }

  if (lower.includes('404') || lower.includes('not found') || lower.includes('is not supported')) {
    return { fatalKeyError: false, retryNextModel: true, message: raw };
  }

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      fatalKeyError: false,
      retryNextModel: true,
      message: 'Gemini API quota reached temporarily. Please wait a few seconds or check your AI Studio plan.',
    };
  }

  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      fatalKeyError: false,
      retryNextModel: true,
      message: 'Gemini AI is experiencing high demand right now. Please try again in a moment.',
    };
  }

  return { fatalKeyError: false, retryNextModel: false, message: raw };
}

async function generateWithClientModels(
  params: {
    contents: Content[];
    systemInstruction?: string;
    responseMimeType?: string;
  },
  apiKeyOverride?: string
): Promise<{ text: string; model: string }> {
  const apiKey = apiKeyOverride ? cleanApiKey(apiKeyOverride) : getStoredGeminiApiKey();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastErrorMsg = 'Gemini AI could not generate a response.';

  for (let i = 0; i < CLIENT_MODELS.length; i++) {
    const model = CLIENT_MODELS[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
          ...(params.responseMimeType ? { responseMimeType: params.responseMimeType } : {}),
        },
      });
      const out = (response?.text || '').trim();
      if (out) {
        return { text: out, model };
      }
      lastErrorMsg = 'Empty response from Gemini API.';
    } catch (err) {
      const parsed = formatGeminiError(err);
      lastErrorMsg = parsed.message;
      if (parsed.fatalKeyError || !parsed.retryNextModel) {
        throw new Error(parsed.message);
      }
    }
  }

  throw new Error(lastErrorMsg);
}

export async function testGeminiApiKey(
  apiKeyOverride?: string
): Promise<{ ok: boolean; model?: string; error?: string }> {
  try {
    const res = await generateWithClientModels(
      {
        contents: [{ role: 'user', parts: [{ text: 'Reply with a single word: OK' }] }],
      },
      apiKeyOverride
    );
    return { ok: true, model: res.model };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'API key verification failed.';
    return { ok: false, error: msg === 'MISSING_GEMINI_API_KEY' ? 'Please enter an API key first.' : msg };
  }
}

function buildNormalizedHistoryContents(
  history: Array<{ role: string; text: string }> | undefined,
  currentParts: Part[]
): Content[] {
  const contents: Content[] = [];
  if (history && history.length > 0) {
    for (const h of history) {
      const cleanText = (h.text || '').trim();
      if (!cleanText) continue;
      const role: 'user' | 'model' = h.role === 'user' ? 'user' : 'model';
      if (contents.length === 0 && role === 'model') continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts = [...(prev.parts || []), { text: cleanText }];
      } else {
        contents.push({ role, parts: [{ text: cleanText }] });
      }
    }
  }

  // Avoid duplicate trailing prompt if Firestore listener already added current message to history
  const lastContent = contents[contents.length - 1];
  const firstTextPart = currentParts.find((p) => typeof p.text === 'string')?.text?.trim();
  if (
    lastContent &&
    lastContent.role === 'user' &&
    firstTextPart &&
    lastContent.parts?.some((p) => (p.text || '').trim() === firstTextPart)
  ) {
    lastContent.parts = currentParts;
    return contents;
  }

  if (lastContent && lastContent.role === 'user') {
    lastContent.parts = [...(lastContent.parts || []), ...currentParts];
  } else {
    contents.push({ role: 'user', parts: currentParts });
  }
  return contents;
}

function buildClientSystemPrompt(preferredLanguage?: string, userName?: string): string {
  const langRule =
    preferredLanguage === 'kashmiri'
      ? 'Respond in warm, natural Kashmiri (Koshur / کٲشُر script, with gentle Roman Kashmiri if helpful).'
      : preferredLanguage === 'urdu'
        ? 'Respond naturally in Urdu (script or Roman Urdu matching the user style).'
        : preferredLanguage === 'hindi'
          ? 'Respond naturally in Hindi / Hinglish matching the user style.'
          : preferredLanguage === 'english'
            ? 'Respond clearly in natural conversational English.'
            : 'Automatically match the user language (English, Hindi, Hinglish, Urdu, or Kashmiri).';

  return `You are MingleWaveChat Assistant, an intelligent, warm, super-capable AI inside MingleWaveChat.${
    userName ? ` You are talking to ${userName}.` : ''
  }
${langRule}
Answer any question directly, accurately, and thoroughly — coding, math, daily life, writing, recipes, translations, summaries, study help, or general knowledge. Avoid robotic markdown clutter unless helpful for code or lists.`;
}

export async function generateGeminiAssistantReply(
  promptOrOptions:
    | string
    | {
        prompt: string;
        history?: Array<{ role: string; text: string }>;
        imageDataUrl?: string;
        audioDataUrl?: string;
        userName?: string;
        preferredLanguage?: string;
      },
  legacyHistory?: Array<{ role: string; text: string }>
): Promise<{ reply: string; transcript?: string }> {
  const opts =
    typeof promptOrOptions === 'string'
      ? { prompt: promptOrOptions, history: legacyHistory }
      : promptOrOptions;

  const userText = (opts.prompt || '').trim();
  const parsedImg = opts.imageDataUrl ? parseDataUrl(opts.imageDataUrl, 'image/jpeg') : null;
  const parsedAudio = opts.audioDataUrl ? parseDataUrl(opts.audioDataUrl, 'audio/webm') : null;

  const parts: Part[] = [];
  if (parsedImg) {
    parts.push({ inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } });
  }
  if (parsedAudio) {
    parts.push({ inlineData: { mimeType: parsedAudio.mimeType, data: parsedAudio.data } });
    parts.push({
      text: `Listen carefully to this voice audio (which may be in Urdu, Hindi, Hinglish, Kashmiri, or English). First transcribe accurately what the user said into "transcript", then answer clearly in "reply". Return JSON {"transcript": "...", "reply": "..."}.${
        userText && userText !== 'Voice question' ? ` Context: ${userText}` : ''
      }`,
    });
    const res = await generateWithClientModels({
      contents: buildNormalizedHistoryContents(opts.history, parts),
      systemInstruction: buildClientSystemPrompt(opts.preferredLanguage, opts.userName),
      responseMimeType: 'application/json',
    });
    const parsed = extractJsonObject<{ transcript?: string; reply?: string }>(res.text);
    return {
      reply: (parsed?.reply || res.text || 'I heard your voice note — could you repeat that clearly?').trim(),
      transcript: (parsed?.transcript || '').trim(),
    };
  }

  parts.push({ text: userText || 'Please examine this photo and answer helpfully.' });
  const res = await generateWithClientModels({
    contents: buildNormalizedHistoryContents(opts.history, parts),
    systemInstruction: buildClientSystemPrompt(opts.preferredLanguage, opts.userName),
  });
  return { reply: res.text, transcript: '' };
}

export async function generateGeminiImageSvg(prompt: string): Promise<{
  title: string;
  caption: string;
  imageUrl: string;
}> {
  const cleanPrompt = (prompt || 'Cinematic sunset over mountains').trim().slice(0, 800);
  const res = await generateWithClientModels({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `You are an elite digital matte painter, illustrator, and SVG shader artist.
Create a BREATHTAKING, ULTRA-HIGH-DETAIL 1024x1024 digital artwork (viewBox="0 0 1024 1024") of: "${cleanPrompt}".

OUTPUT FORMAT (follow EXACTLY — do NOT wrap in JSON or markdown fences):
TITLE: <short 3-6 word artwork title>
CAPTION: <1 vivid sentence describing the scene>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
...rich high-detail artwork...
</svg>

ARTISTIC MANDATES:
1. Build rich <defs> with multi-stop <linearGradient> & <radialGradient> palettes and subtle <feGaussianBlur> lighting glows.
2. Build at least 6 distinct depth layers (sky, light shafts, distant horizon, hero subject, reflections/ground, foreground silhouette).
3. Include sculpted <path>, <ellipse>, and layered <g> elements. Keep total SVG compact (under 18 KB) and ALWAYS close with </svg>.`,
          },
        ],
      },
    ],
  });

  const rawText = res.text.replace(/```(?:svg|xml|html)?/gi, '').replace(/```/g, '').trim();
  const titleMatch = rawText.match(/^TITLE:\s*(.+)$/im);
  const captionMatch = rawText.match(/^CAPTION:\s*(.+)$/im);
  let svgMatch = rawText.match(/<svg[\s\S]*?<\/svg>/i);
  if (!svgMatch) {
    const startIdx = rawText.search(/<svg\b/i);
    if (startIdx !== -1) {
      svgMatch = [`${rawText.slice(startIdx).trim()}\n</svg>`];
    }
  }
  if (!svgMatch) {
    throw new Error('Could not render SVG artwork. Please try a simpler visual prompt.');
  }

  let svgRaw = svgMatch[0].trim();
  if (!svgRaw.includes('xmlns=')) {
    svgRaw = svgRaw.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!svgRaw.includes('viewBox=')) {
    svgRaw = svgRaw.replace('<svg', '<svg viewBox="0 0 1024 1024"');
  }

  const svgBytes = new TextEncoder().encode(svgRaw);
  let binary = '';
  for (let i = 0; i < svgBytes.length; i++) {
    binary += String.fromCharCode(svgBytes[i]);
  }
  const svgBase64 = btoa(binary);

  return {
    title: (titleMatch?.[1] || 'High-Graphics AI Artwork').trim(),
    caption: (captionMatch?.[1] || cleanPrompt).trim(),
    imageUrl: `data:image/svg+xml;base64,${svgBase64}`,
  };
}

export async function generateGeminiWebsite(
  prompt: string,
  history?: Array<{ role: 'user' | 'assistant'; text: string }>
): Promise<{ title: string; description: string; htmlCode: string }> {
  const cleanPrompt = (prompt || 'Build a modern responsive landing page').trim().slice(0, 2000);
  const systemInstruction = `You are a world-class Senior Frontend Architect & UI/UX Product Designer.
Build a COMPLETE, PRODUCTION-GRADE, responsive standalone HTML5 website for the user's request.
- Load Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>) and Google Fonts in <head>.
- Use cohesive intentional color palettes, clean 3-zone navbar with mobile drawer toggle, expressive hero with inline SVG illustration, interactive tabs/filters, catalog/pricing cards, FAQ accordion, and working contact form with confirmation message.
- Write clean vanilla JS inside <script> so interactive features work smoothly.
- Return JSON strictly with keys "title", "description", and "htmlCode".`;

  const res = await generateWithClientModels({
    contents: buildNormalizedHistoryContents(history, [{ text: cleanPrompt }]),
    systemInstruction,
    responseMimeType: 'application/json',
  });

  const parsed = extractJsonObject<{ title?: string; description?: string; htmlCode?: string }>(res.text);
  let htmlCode = parsed?.htmlCode || '';
  if (!htmlCode && /<!doctype html|<html/i.test(res.text)) {
    const htmlMatch = res.text.match(/<!doctype html[\s\S]*<\/html>|<html[\s\S]*<\/html>/i);
    htmlCode = htmlMatch?.[0] || res.text;
  }
  if (!htmlCode) {
    throw new Error('Could not generate website HTML. Please try again.');
  }

  return {
    title: (parsed?.title || 'Custom AI Website').trim(),
    description: (parsed?.description || 'Production-grade responsive HTML & Tailwind CSS site.').trim(),
    htmlCode,
  };
}

export async function generateGeminiAudioCompose(params: {
  topic: string;
  style?: string;
  withMusic?: boolean;
  preferredLanguage?: string;
  voiceType?: string;
  targetDurationSec?: number;
}): Promise<{
  title: string;
  lyrics: string;
  arrangement: string;
  voiceType: string;
  withMusic: boolean;
  style: string;
  targetDurationSec: number;
  beatStyle: string;
  keyScale: string;
  tempoBpm: number;
}> {
  const cleanTopic = (params.topic || 'Dil se nikli ek nayi kahani aur sukoon').trim().slice(0, 600);
  const cleanStyle = (params.style || 'Song').trim().slice(0, 80);
  const isLong2Min = Number(params.targetDurationSec) >= 90;
  const isPureInstrumental = /^ai\s*music$/i.test(cleanStyle);
  const isRap = /rap|hip[\s-]*hop|trap/i.test(cleanStyle);
  const isLoFi = /lo[\s-]*fi|chill/i.test(cleanStyle);

  const langHint =
    params.preferredLanguage === 'kashmiri'
      ? 'Kashmiri (کٲشُر / Koshur)'
      : params.preferredLanguage === 'urdu'
        ? 'Urdu (اُردو or Roman Urdu)'
        : params.preferredLanguage === 'hindi'
          ? 'Hindi / Hinglish'
          : params.preferredLanguage === 'english'
            ? 'English'
            : 'natural language matching the request (Hinglish, Hindi, Urdu, Kashmiri, or English)';

  const composePrompt = isPureInstrumental
    ? `Design a professional ${isLong2Min ? '2-minute' : '35-second'} musical beat & instrumental score for "${cleanTopic}".
Return JSON with: "title", "stanzas" (array of 1 vibe subtitle), "vocalStyle", "arrangement", "beatStyle" ("trap_rap"|"pop_groove"|"boom_bap_lofi"|"sufi_acoustic"|"cinematic_epic"), "keyScale" ("yaman"|"bhairavi"|"hijaz"|"major_pop"|"minor_trap"|"cinematic"), "tempoBpm" (int 74-132).`
    : `Compose an expressive ${cleanStyle} about "${cleanTopic}" in ${langHint}.
Length: ${isLong2Min ? '4 sections (Hook, Verse 1, Verse 2, Finale)' : '2 catchy sections (Chorus + Verse)'}.
Return JSON with: "title", "stanzas" (array of ${isLong2Min ? 4 : 2} lyrical stanzas), "vocalStyle", "arrangement", "beatStyle" ("trap_rap"|"pop_groove"|"boom_bap_lofi"|"sufi_acoustic"|"cinematic_epic"), "keyScale" ("yaman"|"bhairavi"|"hijaz"|"major_pop"|"minor_trap"|"cinematic"), "tempoBpm" (int 72-128).`;

  const res = await generateWithClientModels({
    contents: [{ role: 'user', parts: [{ text: composePrompt }] }],
    responseMimeType: 'application/json',
  });

  const composed =
    extractJsonObject<{
      title?: string;
      stanzas?: string[];
      arrangement?: string;
      beatStyle?: string;
      keyScale?: string;
      tempoBpm?: number;
    }>(res.text) || {};

  const stanzas = (composed.stanzas || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, isLong2Min ? 4 : 2);

  return {
    title: composed.title || `${cleanStyle} Creation`,
    lyrics: (stanzas.length > 0 ? stanzas.join('\n\n') : cleanTopic).slice(0, 1600),
    arrangement:
      composed.arrangement ||
      (params.withMusic ? 'Studio vocals with beat & music' : 'Pure vocal recitation'),
    voiceType: params.voiceType || 'hindi_female',
    withMusic: Boolean(params.withMusic || isPureInstrumental),
    style: cleanStyle,
    targetDurationSec: isLong2Min ? 120 : 36,
    beatStyle: composed.beatStyle || (isRap ? 'trap_rap' : isLoFi ? 'boom_bap_lofi' : 'pop_groove'),
    keyScale: composed.keyScale || (isRap ? 'minor_trap' : 'major_pop'),
    tempoBpm: Number(composed.tempoBpm) || (isRap ? 102 : isLoFi ? 80 : 96),
  };
}

export async function generateGeminiTranslate(text: string, targetLanguage: string): Promise<string> {
  const res = await generateWithClientModels({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Translate the following message naturally into ${targetLanguage}. Return ONLY the translated text.\n\n"${text.slice(0, 2000)}"`,
          },
        ],
      },
    ],
  });
  return res.text;
}

export async function generateGeminiTranscribe(audioDataUrlOrBase64: string, mimeTypeHint?: string): Promise<string> {
  let mimeType = mimeTypeHint || 'audio/webm';
  let base64 = audioDataUrlOrBase64.trim();
  const parsed = parseDataUrl(audioDataUrlOrBase64, mimeType);
  if (parsed) {
    mimeType = parsed.mimeType;
    base64 = parsed.data;
  }
  const res = await generateWithClientModels({
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType, data: base64 } },
          {
            text: 'Transcribe this audio accurately in its original spoken language (Hindi, Hinglish, Urdu, Kashmiri, or English). Return only the clean transcript text without commentary.',
          },
        ],
      },
    ],
  });
  return res.text || 'Could not detect clear speech.';
}

export async function generateGeminiSummarizeCall(params: {
  transcript: string;
  peerName?: string;
  durationSec?: number;
}): Promise<string> {
  const res = await generateWithClientModels({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Create a crisp summary of this call with ${params.peerName || 'caller'} (${params.durationSec || 0}s). Include:\n1. Summary (2 sentences)\n2. Key Points (bullets)\n3. Action Items.\n\nTranscript:\n${params.transcript.slice(0, 6000)}`,
          },
        ],
      },
    ],
  });
  return res.text;
}

export async function generateGeminiToolkit(params: {
  mode: string;
  text: string;
  context?: string;
  tone?: string;
  targetLanguage?: string;
}): Promise<{ result: string; suggestions?: string[] }> {
  const mode = (params.mode || 'write').toLowerCase();
  const text = (params.text || '').trim().slice(0, 8000);
  const context = (params.context || '').trim().slice(0, 4000);
  const tone = params.tone || 'friendly';
  const targetLanguage = params.targetLanguage || 'English';

  const prompts: Record<string, string> = {
    write: `Write a clear, natural ${tone} chat message based on this instruction. Return ONLY the message text ready to send.\n\nInstruction: ${text}\nContext: ${context}`,
    replies: `Suggest exactly 3 short, natural, varied reply options to the following message (tone: ${tone}). Format strictly as:\n1. ...\n2. ...\n3. ...\n\nMessage:\n${text}`,
    grammar: `Correct all grammar, spelling, punctuation, and clarity issues in the text below. Return ONLY the corrected text.\n\nText:\n${text}`,
    summarize_chat: `Summarize this chat conversation concisely with Overview, Key Points, and Action Items:\n\n${text || context}`,
    spam_scam: `Analyze this message/number for spam, phishing, OTP theft, or scam risk. Include Risk Level (LOW/MEDIUM/HIGH), Category, Why, and Recommended Action:\n\n${text || context}`,
    sentiment: `Analyze the language, sentiment, emotional tone, and suggested response tone of:\n\n${text}`,
    document: `Summarize and explain the key facts, figures, deadlines, and takeaways from:\n\n${text || context}`,
    moderation: `Moderate this message for harassment, scams, NSFW, or spam. Return Status (APPROVED/REVIEW/FLAGGED) and Reason:\n\n${text}`,
    auto_reply: `Draft a crisp, polite automatic reply in ${tone} tone for:\n\n${text}`,
    recommendations: `Suggest 5 relevant channels, group topics, or content ideas for:\n\n${text || context}`,
    knowledge: `Answer the question accurately using the provided notes.\n\nNotes:\n${context}\n\nQuestion:\n${text}`,
    support: `Help resolve this MingleWaveChat user issue politely in 2-4 sentences:\n\n${text}`,
    storyboard: `Create a 4-scene short AI video storyboard (visuals, camera, lighting, captions) for:\n\n${text}`,
    voice_translate: `Translate this spoken voice message naturally into ${targetLanguage}. Return ONLY the translated text.\n\n${text}`,
    reminders: `Extract actionable reminders, dates, times, or tasks from:\n\n${text}`,
  };

  const res = await generateWithClientModels({
    contents: [{ role: 'user', parts: [{ text: prompts[mode] || prompts.write }] }],
  });

  const suggestions =
    mode === 'replies'
      ? res.text
          .split('\n')
          .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 4)
      : undefined;

  return { result: res.text, suggestions };
}

export async function generateGeminiOcr(imageDataUrlOrBase64: string, mimeTypeHint = 'image/png'): Promise<string> {
  let mimeType = mimeTypeHint;
  let base64 = imageDataUrlOrBase64.trim();
  const parsed = parseDataUrl(imageDataUrlOrBase64, mimeTypeHint);
  if (parsed) {
    mimeType = parsed.mimeType;
    base64 = parsed.data;
  } else if (base64.includes(',')) {
    base64 = base64.split(',')[1];
  }
  const res = await generateWithClientModels({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: 'Extract ALL readable text from this image accurately (OCR). Then briefly describe what the image shows in 1-2 lines.',
          },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
  });
  return res.text || 'No readable text found.';
}
