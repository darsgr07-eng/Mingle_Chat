import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type Part,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const CHAT_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

type AssistantVoiceId =
  | 'hindi_male'
  | 'hindi_female'
  | 'urdu_male'
  | 'urdu_female'
  | 'english_male'
  | 'english_female';

const VOICE_PROFILES: Record<
  AssistantVoiceId,
  { voiceName: string; style: string }
> = {
  hindi_male: {
    voiceName: 'Puck',
    style:
      'Warm, natural, friendly Indian male voice speaking Hindi and Hinglish clearly and smoothly',
  },
  hindi_female: {
    voiceName: 'Kore',
    style:
      'Warm, polite, natural Indian female voice speaking Hindi and Hinglish clearly and smoothly',
  },
  urdu_male: {
    voiceName: 'Charon',
    style:
      'Calm, respectful, articulate male voice speaking Urdu and Roman Urdu clearly with natural pronunciation',
  },
  urdu_female: {
    voiceName: 'Zephyr',
    style:
      'Warm, graceful, polite female voice speaking Urdu and Roman Urdu clearly with natural pronunciation',
  },
  english_male: {
    voiceName: 'Fenrir',
    style: 'Clear, confident, friendly male voice speaking natural English',
  },
  english_female: {
    voiceName: 'Kore',
    style: 'Clear, bright, friendly female voice speaking natural English',
  },
};

function wrapPcmAsWav(pcmBase64: string, sampleRate = 24000): string {
  const pcm = Buffer.from(pcmBase64, 'base64');
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

// Module-scope shared clients (ai for v1 text/multimodal, ttsAi for v1beta speechConfig/speechMetadata)
let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getAiClients(): { ai: GoogleGenAI; ttsAi: GoogleGenAI } {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!cachedAi || !cachedTtsAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return { ai: cachedAi, ttsAi: cachedTtsAi };
}

function normalizeMimeType(rawMime: string, fallback: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!base || !base.includes('/')) return fallback;
  if (base === 'audio/x-m4a') return 'audio/mp4';
  return base;
}

function parseDataUrl(
  dataUrl: string,
  fallbackMime: string
): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/s);
  if (!match) return null;
  const data = match[2].replace(/\s+/g, '');
  if (!data || data.length < 16) return null;
  return {
    mimeType: normalizeMimeType(match[1], fallbackMime),
    data,
  };
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Assistant request failed.');
  const errObj = err as { status?: number; code?: number } | null;
  let status = typeof errObj?.status === 'number' ? errObj.status : typeof errObj?.code === 'number' ? errObj.code : 500;
  let friendly = rawMsg;

  try {
    const parsed = JSON.parse(rawMsg) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error) {
      status = Number(parsed.error.code) || status;
      friendly = parsed.error.message || rawMsg;
    }
  } catch {
    if (
      rawMsg.includes('503') ||
      rawMsg.includes('UNAVAILABLE') ||
      rawMsg.toLowerCase().includes('high demand') ||
      rawMsg.toLowerCase().includes('overloaded')
    ) {
      status = 503;
    } else if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) status = 429;
    else if (rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED')) status = 403;
    else if (rawMsg.includes('400') || rawMsg.includes('INVALID_ARGUMENT') || rawMsg.includes('API_KEY_INVALID')) status = 400;
    else if (rawMsg.includes('404') || rawMsg.includes('NOT_FOUND')) status = 404;
  }

  if (status === 403 || rawMsg.includes('API_KEY_INVALID')) {
    friendly = 'Gemini API key error. Please verify GEMINI_API_KEY in Settings > Secrets.';
  } else if (status === 429 || status === 503) {
    friendly = 'MingleWaveChat Assistant is busy right now due to high demand. Please wait a few seconds and try again.';
  }

  return { status, message: friendly };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status } = extractErrorDetails(err);
      const isRetryable = status === 429 || status === 503 || status >= 500;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

async function generateWithModelFallback<T>(
  fn: (model: string) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < CHAT_MODELS.length; i++) {
    const model = CHAT_MODELS[i];
    try {
      return await withRetry(() => fn(model), 1);
    } catch (err) {
      lastError = err;
      const { status, message } = extractErrorDetails(err);
      const shouldFallback =
        i < CHAT_MODELS.length - 1 &&
        (status === 429 || status === 503 || status >= 500 || message.toLowerCase().includes('high demand'));
      if (!shouldFallback) {
        throw err;
      }
      console.warn(`Primary model ${model} busy (${status}), falling back to ${CHAT_MODELS[i + 1]}`);
    }
  }
  throw lastError;
}

function buildSystemPrompt(
  preferredLanguage?: string,
  userName?: string,
  voiceType?: string
): string {
  const langRule =
    preferredLanguage === 'urdu'
      ? '- Always reply warmly in comfortable, natural Urdu (matching Roman Urdu if the user wrote in Roman Urdu, or clear Urdu script اُردو if they wrote/spoke in Urdu).'
      : preferredLanguage === 'hindi'
        ? '- Always reply warmly in comfortable, natural Hindi (Devanagari हिन्दी or friendly Hinglish matching the user).'
        : preferredLanguage === 'english'
          ? '- Always reply in clear, warm, natural English.'
          : '- Automatically match the user’s language and script comfortably: English, Urdu (اُردو or Roman Urdu), or Hindi (हिन्दी or Hinglish). If the user mixes Urdu/Hindi/English (like Roman Urdu or Hinglish), reply naturally in the same friendly style.';

  const genderHint =
    voiceType && voiceType.endsWith('_male')
      ? '- When speaking in Hindi or Urdu, speak in a friendly male persona (use natural masculine first-person verb forms like "sakta hoon", "batata hoon").'
      : voiceType && voiceType.endsWith('_female')
        ? '- When speaking in Hindi or Urdu, speak in a friendly female persona (use natural feminine first-person verb forms like "sakti hoon", "batati hoon").'
        : '';

  const nameHint = userName ? `- The user's name is ${userName}.` : '';

  return `You are MingleWaveChat Assistant, a smart, friendly, reliable voice-and-chat AI assistant inside the MingleWaveChat mobile & tablet app.
${nameHint}
${genderHint}
- Give clear, accurate, helpful, and direct answers to every question without unnecessary filler.
${langRule}
- Format responses cleanly for chat bubbles (short paragraphs or neat bullet points when listing steps) and keep them easy to read and pleasant when spoken aloud.`;
}

function buildConversationContents(
  history: Array<{ role: 'user' | 'assistant'; text: string }> | undefined,
  currentParts: Part[]
): Content[] {
  const contents: Content[] = [];
  const cleaned = (history || [])
    .slice(-10)
    .map((h) => ({
      role: (h.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      text: (h.text || '').trim().slice(0, 1500),
    }))
    .filter((h) => h.text.length > 0);

  for (const item of cleaned) {
    if (contents.length === 0 && item.role !== 'user') {
      continue;
    }
    const last = contents[contents.length - 1];
    if (last && last.role === item.role) {
      last.parts = [...(last.parts || []), { text: item.text }];
    } else {
      contents.push({ role: item.role, parts: [{ text: item.text }] });
    }
  }

  const last = contents[contents.length - 1];
  if (last && last.role === 'user') {
    last.parts = [...(last.parts || []), ...currentParts];
  } else {
    contents.push({ role: 'user', parts: currentParts });
  }

  return contents;
}

function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '15mb' }));

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (/^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.pages\.dev$/i.test(origin) ||
        /^https:\/\/(www\.)?minglewavechat\.com$/i.test(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
      }

      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        imageDataUrl?: string;
        audioDataUrl?: string;
        userName?: string;
        preferredLanguage?: 'auto' | 'urdu' | 'hindi' | 'english';
        voiceType?: string;
      };

      const { ai } = getAiClients();
      const userText = (body.message || '').trim();
      const parsedAudio = body.audioDataUrl
        ? parseDataUrl(body.audioDataUrl, 'audio/webm')
        : null;
      const parsedImg = body.imageDataUrl
        ? parseDataUrl(body.imageDataUrl, 'image/jpeg')
        : null;

      if (!userText && !parsedAudio && !parsedImg) {
        return res.status(400).json({
          error: 'Please enter a question, record a voice note, or attach a photo.',
        });
      }

      const systemInstruction = buildSystemPrompt(
        body.preferredLanguage,
        body.userName,
        body.voiceType
      );

      if (parsedAudio) {
        const audioParts: Part[] = [];
        if (parsedImg) {
          audioParts.push({
            inlineData: {
              mimeType: parsedImg.mimeType,
              data: parsedImg.data,
            },
          });
        }
        audioParts.push({
          inlineData: {
            mimeType: parsedAudio.mimeType,
            data: parsedAudio.data,
          },
        });

        const audioPrompt = `Listen carefully to the user's voice audio (which may be in Urdu, Hindi, Hinglish, Roman Urdu, or English). First transcribe accurately what they said into "transcript", then answer their question clearly and helpfully in "reply" in their comfortable language.${userText && userText !== 'Voice question' ? ` Additional context: ${userText}` : ''}`;
        audioParts.push({ text: audioPrompt });

        const contents = buildConversationContents(body.history, audioParts);

        const audioResponse = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  transcript: {
                    type: Type.STRING,
                    description: 'Accurate verbatim transcript of the user audio.',
                  },
                  reply: {
                    type: Type.STRING,
                    description: 'Warm, helpful assistant answer matching the user language.',
                  },
                },
                required: ['transcript', 'reply'],
              },
            },
          })
        );

        const rawJson = (audioResponse.text || '')
          .replace(/^```json\s*/i, '')
          .replace(/```$/i, '')
          .trim();

        let transcript = '';
        let reply = '';
        try {
          const parsed = JSON.parse(rawJson) as { transcript?: string; reply?: string };
          transcript = (parsed.transcript || '').trim();
          reply = (parsed.reply || '').trim();
        } catch {
          reply = rawJson;
        }

        return res.json({
          reply:
            reply ||
            'I heard your voice note — could you please repeat your question a bit more clearly?',
          transcript,
        });
      }

      const currentParts: Part[] = [];
      if (parsedImg) {
        currentParts.push({
          inlineData: {
            mimeType: parsedImg.mimeType,
            data: parsedImg.data,
          },
        });
      }
      currentParts.push({
        text: userText || 'Please examine this photo and answer helpfully.',
      });

      const contents = buildConversationContents(body.history, currentParts);

      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        })
      );

      const reply =
        (response.text || '').trim() ||
        'I am ready to help! Could you share a little more detail about your question?';
      return res.json({ reply, transcript: '' });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.error('Assistant chat error:', message);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/assistant/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
      }

      const body = req.body as { text?: string; voiceType?: string };
      const cleanText = stripMarkdownForSpeech(body.text || '').slice(0, 900);
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required for speech.' });
      }

      const voiceKey: AssistantVoiceId =
        body.voiceType && body.voiceType in VOICE_PROFILES
          ? (body.voiceType as AssistantVoiceId)
          : 'hindi_female';
      const voiceProfile = VOICE_PROFILES[voiceKey];

      const { ttsAi } = getAiClients();
      let lastTtsError: unknown;
      let audioBase64 = '';
      let audioMime = 'audio/wav';

      for (let i = 0; i < TTS_MODELS.length; i++) {
        const ttsModel = TTS_MODELS[i];
        try {
          const response = await withRetry(
            () =>
              ttsAi.models.generateContent({
                model: ttsModel,
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: cleanText,
                        speechMetadata: {
                          style: voiceProfile.style,
                        },
                      },
                    ],
                  },
                ],
                config: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: voiceProfile.voiceName },
                    },
                  },
                },
              }),
            1
          );

          const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            const rawMime = (inline.mimeType || 'audio/wav').toLowerCase();
            if (rawMime.includes('l16') || rawMime.includes('pcm')) {
              audioBase64 = wrapPcmAsWav(inline.data, 24000);
              audioMime = 'audio/wav';
            } else {
              audioBase64 = inline.data;
              audioMime = inline.mimeType || 'audio/wav';
            }
            break;
          }
        } catch (err) {
          lastTtsError = err;
          const { status } = extractErrorDetails(err);
          const canFallback =
            i < TTS_MODELS.length - 1 &&
            (status === 429 || status === 503 || status >= 500 || status === 404);
          if (!canFallback) {
            throw err;
          }
          console.warn(`TTS model ${ttsModel} unavailable (${status}), falling back to ${TTS_MODELS[i + 1]}`);
        }
      }

      if (!audioBase64) {
        if (lastTtsError) throw lastTtsError;
        return res.status(500).json({ error: 'Speech generation returned empty audio.' });
      }

      return res.json({
        audioBase64,
        mimeType: audioMime,
        voiceType: voiceKey,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.error('TTS error:', message);
      return res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MingleWaveChat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
