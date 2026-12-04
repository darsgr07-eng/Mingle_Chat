import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, type Part } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+)(?:;[^,]*)?;base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1].trim(), data: match[2].trim() };
}

function buildSystemPrompt(preferredLanguage?: string): string {
  const langRule =
    preferredLanguage === 'urdu'
      ? '- Reply warmly in comfortable, clear Urdu (matching Roman Urdu if the user wrote in Roman Urdu, or easy Urdu script اُردو if they wrote/spoke in Urdu).'
      : preferredLanguage === 'hindi'
        ? '- Reply warmly in comfortable, natural Hindi (Devanagari हिन्दी or friendly Hinglish matching the user).'
        : preferredLanguage === 'english'
          ? '- Reply in clear, warm, natural English.'
          : '- Automatically match the user’s language and script comfortably: English, Urdu (اُردو or Roman Urdu), or Hindi (हिन्दी or Hinglish). If the user mixes Urdu/Hindi/English (like Roman Urdu or Hinglish), reply naturally in the exact same friendly style so it is effortless to read and listen to.';

  return `You are Mingle Assistant, a warm, intelligent, and helpful voice-and-chat AI assistant inside the Mingle mobile & tablet app.
- Answer every question clearly, accurately, and naturally.
${langRule}
- Keep answers concise, well-structured, and conversational so they read cleanly in mobile/tablet chat bubbles and sound natural when spoken aloud.`;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '8mb' }));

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
      };

      const ai = getAiClient();
      const userText = (body.message || '').trim();
      const parsedAudio = body.audioDataUrl ? parseDataUrl(body.audioDataUrl) : null;
      const parsedImg = body.imageDataUrl ? parseDataUrl(body.imageDataUrl) : null;

      if (!userText && !parsedAudio && !parsedImg) {
        return res.status(400).json({
          error: 'Please provide a question, voice note, or image.',
        });
      }

      const historyBlock = (body.history || [])
        .slice(-10)
        .filter((h) => h.text && h.text.trim())
        .map((h) => `${h.role === 'user' ? body.userName || 'User' : 'Mingle Assistant'}: ${h.text}`)
        .join('\n');

      const systemInstruction = buildSystemPrompt(body.preferredLanguage);

      if (parsedAudio) {
        const audioParts: Part[] = [];
        if (parsedImg) {
          audioParts.push({
            inlineData: {
              mimeType: parsedImg.mimeType || 'image/jpeg',
              data: parsedImg.data,
            },
          });
        }
        audioParts.push({
          inlineData: {
            mimeType: parsedAudio.mimeType || 'audio/webm',
            data: parsedAudio.data,
          },
        });

        const promptForAudio = historyBlock
          ? `Recent conversation:\n${historyBlock}\n\nListen to the user's spoken audio (which may be in Urdu, Hindi, Hinglish, Roman Urdu, or English). First transcribe accurately what they asked into "transcript", then provide a helpful answer in "reply" matching their language comfortably.${userText && userText !== 'Voice question' ? ` Additional text note: ${userText}` : ''}`
          : `Listen to the user's spoken audio (which may be in Urdu, Hindi, Hinglish, Roman Urdu, or English). First transcribe accurately what they asked into "transcript", then provide a helpful answer in "reply" matching their language comfortably.${userText && userText !== 'Voice question' ? ` Additional text note: ${userText}` : ''}`;

        audioParts.push({ text: promptForAudio });

        const audioResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts: audioParts },
          config: {
            systemInstruction,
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
        });

        const rawJson = (audioResponse.text || '').trim();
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
          reply: reply || 'I heard your voice message — could you repeat your question once more?',
          transcript,
        });
      }

      const promptText = historyBlock
        ? `Recent conversation:\n${historyBlock}\n\nUser's current message: ${userText || 'Please describe and answer about this image.'}`
        : userText || 'Please describe and answer about this image.';

      const parts: Part[] = [];
      if (parsedImg) {
        parts.push({
          inlineData: {
            mimeType: parsedImg.mimeType || 'image/jpeg',
            data: parsedImg.data,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text || '').trim() || 'I am here to help — could you ask that again?';
      return res.json({ reply, transcript: '' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant request failed.';
      console.error('Assistant chat error:', msg);
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/assistant/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
      }

      const body = req.body as { text?: string };
      const rawText = (body.text || '').trim().slice(0, 1200);
      if (!rawText) {
        return res.status(400).json({ error: 'Text is required for speech.' });
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style: 'Warm, friendly, clear conversational assistant speaking Urdu, Hindi, or English naturally',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        return res.status(500).json({ error: 'Speech generation returned empty audio.' });
      }

      return res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS generation failed.';
      console.error('TTS error:', msg);
      return res.status(500).json({ error: msg });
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
    console.log(`Mingle server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
