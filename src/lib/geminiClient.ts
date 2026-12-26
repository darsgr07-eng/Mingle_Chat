import { GoogleGenAI } from '@google/genai';

const GEMINI_API_KEY_STORAGE = 'mingle_gemini_api_key';

export function getStoredGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredGeminiApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, key.trim());
  } catch {
    // Ignore storage errors
  }
}

export async function generateGeminiAssistantReply(prompt: string, history?: { role: string; text: string }[]): Promise<string> {
  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }

  const ai = new GoogleGenAI({ apiKey });
  const modelName = 'gemini-2.5-flash';

  const contents = [];
  if (history && history.length > 0) {
    for (const h of history) {
      contents.push({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.text }],
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: prompt }],
  });

  const response = await ai.models.generateContent({
    model: modelName,
    contents,
    config: {
      systemInstruction: 'You are MingleWave AI, an extremely intelligent, helpful, and friendly AI assistant inside MingleWaveChat. Answer questions accurately and concisely.',
    },
  });

  if (!response || !response.text) {
    throw new Error('Empty response from Gemini API.');
  }

  return response.text;
}
