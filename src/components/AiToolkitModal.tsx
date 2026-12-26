import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  ScanText,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  shouldBypassMissingBackend,
} from '../lib/api';
import {
  generateGeminiImageSvg,
  generateGeminiOcr,
  generateGeminiToolkit,
  getStoredGeminiApiKey,
} from '../lib/geminiClient';
import type { MingleSuiteState } from '../lib/suiteStore';
import type { ChatMessage, ChatThread } from '../types/whatsapp';

interface AiToolkitModalProps {
  suite: MingleSuiteState;
  onUpdateSuite: (updater: (prev: MingleSuiteState) => MingleSuiteState) => void;
  activeChat: ChatThread | null;
  activeMessages: ChatMessage[];
  onInsertTextIntoChat?: (text: string) => void;
  onClose: () => void;
}

type AiTab = 'write' | 'docs' | 'safety' | 'create' | 'builder';

const WRITE_MODES = [
  { id: 'write', label: 'AI Message Write' },
  { id: 'replies', label: 'Reply Suggestions' },
  { id: 'grammar', label: 'Grammar & Spelling' },
  { id: 'sentiment', label: 'Language & Sentiment' },
  { id: 'auto_reply', label: 'Auto-Reply Draft' },
  { id: 'voice_translate', label: 'Voice Text Translate' },
] as const;

export const AiToolkitModal: React.FC<AiToolkitModalProps> = ({
  suite,
  onUpdateSuite,
  activeChat,
  activeMessages,
  onInsertTextIntoChat,
  onClose,
}) => {
  const [tab, setTab] = useState<AiTab>('write');
  const [mode, setMode] = useState<string>('write');
  const [input, setInput] = useState('');
  const [tone, setTone] = useState('friendly');
  const [targetLang, setTargetLang] = useState('English');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  // Create studio (Avatar / Sticker / Background / Image Edit / Video Storyboard)
  const [createKind, setCreateKind] = useState<'sticker' | 'avatar' | 'background' | 'edit' | 'storyboard'>('sticker');
  const [createPrompt, setCreatePrompt] = useState('');
  const [generatedImg, setGeneratedImg] = useState('');

  // Builder / Knowledge / Reminders
  const [newBotName, setNewBotName] = useState('');
  const [newBotRole, setNewBotRole] = useState('Customer Support');
  const [newBotPrompt, setNewBotPrompt] = useState('');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [knowledgeQuestion, setKnowledgeQuestion] = useState('');
  const [reminderInput, setReminderInput] = useState('');

  const runToolkit = async (runMode: string, textValue: string, extraContext = '') => {
    setError('');
    setOutput('');
    setSuggestions([]);
    if (!textValue.trim() && !extraContext.trim()) {
      setError('Please enter some text first.');
      return;
    }
    setLoading(true);
    try {
      if (!shouldBypassMissingBackend()) {
        const resp = await apiFetch('/api/ai/toolkit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: runMode,
            text: textValue.trim(),
            context: extraContext.trim(),
            tone,
            targetLanguage: targetLang,
          }),
        });
        const raw = await resp.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { result?: string; suggestions?: string[]; error?: string };
          } catch {
            return {};
          }
        })();
        if (resp.ok) {
          setOutput(data.result || '');
          if (Array.isArray(data.suggestions)) {
            setSuggestions(data.suggestions);
          }
          return;
        }
        if (isStaticMissingBackendResponse(resp, raw)) {
          markStaticBackendMissing();
        } else {
          setError(data.error || 'AI request failed.');
          return;
        }
      }

      if (!getStoredGeminiApiKey()) {
        setError('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }
      const direct = await generateGeminiToolkit({
        mode: runMode,
        text: textValue.trim(),
        context: extraContext.trim(),
        tone,
        targetLanguage: targetLang,
      });
      setOutput(direct.result || '');
      if (Array.isArray(direct.suggestions)) {
        setSuggestions(direct.suggestions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach AI service.');
    } finally {
      setLoading(false);
    }
  };

  const handleSummarizeActiveChat = () => {
    const transcript = activeMessages
      .slice(-30)
      .map((m) => `${m.senderName || 'User'}: ${m.text || `[${m.type}]`}`)
      .join('\n');
    if (!transcript.trim()) {
      setError('No recent messages in the active chat to summarize.');
      return;
    }
    void runToolkit('summarize_chat', transcript);
  };

  const handleOcrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setOutput('');
    setLoading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File read failed'));
        reader.readAsDataURL(file);
      });
      if (!shouldBypassMissingBackend()) {
        const resp = await apiFetch('/api/ai/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/png',
          }),
        });
        const raw = await resp.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { text?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (resp.ok) {
          setOutput(data.text || 'No readable text found.');
          return;
        }
        if (isStaticMissingBackendResponse(resp, raw)) {
          markStaticBackendMissing();
        } else {
          setError(data.error || 'OCR failed.');
          return;
        }
      }
      if (!getStoredGeminiApiKey()) {
        setError('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }
      const ocrText = await generateGeminiOcr(dataUrl, file.type || 'image/png');
      setOutput(ocrText || 'No readable text found.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not run OCR on that image.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleCreateStudio = async () => {
    if (!createPrompt.trim()) {
      setError('Describe what you want to create.');
      return;
    }
    setError('');
    setGeneratedImg('');
    setOutput('');
    if (createKind === 'storyboard') {
      await runToolkit('storyboard', createPrompt);
      return;
    }
    const prefixMap = {
      sticker: 'Cute expressive die-cut chat sticker illustration with clean white border: ',
      avatar: 'Stylized glowing portrait avatar profile picture centered composition: ',
      background: 'Atmospheric minimalist chat wallpaper background, soft aesthetic gradients: ',
      edit: 'Enhanced reimagined digital artwork edited with cinematic lighting: ',
    };
    const finalPrompt = `${prefixMap[createKind]}${createPrompt.trim()}`;
    setLoading(true);
    try {
      if (!shouldBypassMissingBackend()) {
        const resp = await apiFetch('/api/ai/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: finalPrompt }),
        });
        const raw = await resp.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as {
              imageUrl?: string;
              imageDataUrl?: string;
              dataUrl?: string;
              title?: string;
              caption?: string;
              error?: string;
            };
          } catch {
            return {};
          }
        })();
        if (resp.ok) {
          setGeneratedImg(data.imageUrl || data.imageDataUrl || data.dataUrl || '');
          setOutput(`${data.title || 'Generated Artwork'}\n${data.caption || ''}`.trim());
          return;
        }
        if (isStaticMissingBackendResponse(resp, raw)) {
          markStaticBackendMissing();
        } else {
          setError(data.error || 'Could not generate artwork.');
          return;
        }
      }
      if (!getStoredGeminiApiKey()) {
        setError('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }
      const directImg = await generateGeminiImageSvg(finalPrompt);
      setGeneratedImg(directImg.imageUrl);
      setOutput(`${directImg.title}\n${directImg.caption}`.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error while generating artwork.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-white/10 shadow-2xl">
        <header className="px-5 py-4 bg-gradient-to-r from-[#0F2A24] via-[#1668C7] to-teal-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">AI Smart Toolkit</h2>
              <p className="text-[11px] text-white/80">
                Write · Grammar · Replies · Summarize · OCR · Safety · Builder
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
            aria-label="Close AI Toolkit"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Tabs */}
        <div className="grid grid-cols-5 gap-1 p-2 bg-[#EFF3F8] dark:bg-[#17212B] shrink-0">
          {(
            [
              { id: 'write', label: 'Write', icon: Wand2 },
              { id: 'docs', label: 'Docs & OCR', icon: FileText },
              { id: 'safety', label: 'Safety', icon: ShieldAlert },
              { id: 'create', label: 'Create', icon: ImageIcon },
              { id: 'builder', label: 'Builder', icon: Bot },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError('');
                }}
                className={`py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1682FB] text-white'
                    : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'write' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {WRITE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                      mode === m.id
                        ? 'bg-[#1682FB] text-white'
                        : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC]"
                >
                  <option value="friendly">Tone: Friendly</option>
                  <option value="professional">Tone: Professional</option>
                  <option value="casual">Tone: Casual / Hinglish</option>
                  <option value="urgent">Tone: Concise & Urgent</option>
                </select>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC]"
                >
                  <option value="English">Target: English</option>
                  <option value="Hindi">Target: Hindi</option>
                  <option value="Urdu">Target: Urdu</option>
                  <option value="Kashmiri">Target: Kashmiri</option>
                  <option value="Hinglish">Target: Hinglish</option>
                </select>
              </div>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={4}
                placeholder="Paste a message to fix grammar, suggest replies, write politely, detect sentiment/language, or translate..."
                className="w-full p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit(mode, input)}
                  className="px-5 py-2.5 rounded-full bg-[#1682FB] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Run AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => void runToolkit('reminders', input)}
                  className="px-4 py-2.5 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                >
                  Extract Smart Reminder
                </button>
              </div>
            </div>
          )}

          {tab === 'docs' && (
            <div className="space-y-3">
              {activeChat && (
                <div className="p-3.5 rounded-2xl bg-[#1682FB]/10 border border-[#1682FB]/30 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      Summarize Active Chat: {activeChat.title}
                    </div>
                    <div className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                      Uses latest {Math.min(30, activeMessages.length)} messages
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSummarizeActiveChat}
                    className="px-3.5 py-2 rounded-full bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Summarize
                  </button>
                </div>
              )}

              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={4}
                placeholder="Paste document text, notes, email, or group chat transcript to summarize & understand..."
                className="w-full p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('document', input)}
                  className="px-4 py-2 rounded-full bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Summarize Document
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('summarize_chat', input)}
                  className="px-4 py-2 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-semibold cursor-pointer"
                >
                  Summarize Group Chat
                </button>
                <label className="px-4 py-2 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <ScanText className="w-3.5 h-3.5" />
                  <span>OCR Image</span>
                  <input type="file" accept="image/*" onChange={(e) => void handleOcrFile(e)} className="hidden" />
                </label>
              </div>
            </div>
          )}

          {tab === 'safety' && (
            <div className="space-y-3">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={4}
                placeholder="Paste suspicious SMS, OTP message, phone number, email, or chat message to check spam/scam risk or moderate..."
                className="w-full p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('spam_scam', input)}
                  className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Check Spam / Scam Risk
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('moderation', input)}
                  className="px-4 py-2 rounded-full bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  AI Moderation Check
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('support', input)}
                  className="px-4 py-2 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-semibold cursor-pointer"
                >
                  AI Customer Support
                </button>
              </div>
            </div>
          )}

          {tab === 'create' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'sticker', label: 'AI Sticker' },
                    { id: 'avatar', label: 'AI Avatar' },
                    { id: 'background', label: 'AI Background' },
                    { id: 'edit', label: 'AI Image Edit Style' },
                    { id: 'storyboard', label: 'AI Video Storyboard' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setCreateKind(k.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                      createKind === k.id
                        ? 'bg-[#1682FB] text-white'
                        : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <textarea
                value={createPrompt}
                onChange={(e) => setCreatePrompt(e.target.value)}
                rows={3}
                placeholder="Describe your sticker, avatar, background, image edit style, or short video idea..."
                className="w-full p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCreateStudio()}
                  className="px-5 py-2.5 rounded-full bg-[#1682FB] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Generate</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runToolkit('recommendations', createPrompt || 'tech, chat, productivity, Kashmir, music')}
                  className="px-4 py-2.5 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-semibold cursor-pointer"
                >
                  Content Recommendations
                </button>
              </div>
              {generatedImg && (
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-col items-center gap-2">
                  <img src={generatedImg} alt="AI generated" className="w-56 h-56 rounded-2xl object-contain bg-white" />
                  <a
                    href={generatedImg}
                    download={`mingle-ai-${createKind}.svg`}
                    className="px-4 py-1.5 rounded-full bg-[#1682FB] text-white text-[11px] font-bold"
                  >
                    Download Artwork
                  </a>
                </div>
              )}
            </div>
          )}

          {tab === 'builder' && (
            <div className="space-y-4">
              {/* Auto-Reply Toggle */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <label className="flex items-center justify-between text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                  <span>AI Automatic Replies</span>
                  <input
                    type="checkbox"
                    checked={suite.ai.autoReplyEnabled}
                    onChange={(e) =>
                      onUpdateSuite((prev) => ({
                        ...prev,
                        ai: { ...prev.ai, autoReplyEnabled: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[#1682FB]"
                  />
                </label>
                <input
                  type="text"
                  value={suite.ai.autoReplyTemplate}
                  onChange={(e) =>
                    onUpdateSuite((prev) => ({
                      ...prev,
                      ai: { ...prev.ai, autoReplyTemplate: e.target.value },
                    }))
                  }
                  placeholder="Default auto-reply message..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                />
              </div>

              {/* AI Chatbot Builder */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                  AI Chatbot Builder
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={newBotName}
                    onChange={(e) => setNewBotName(e.target.value)}
                    placeholder="Bot name (e.g. Sales Bot)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <input
                    value={newBotRole}
                    onChange={(e) => setNewBotRole(e.target.value)}
                    placeholder="Role"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={newBotPrompt}
                    onChange={(e) => setNewBotPrompt(e.target.value)}
                    placeholder="Bot instructions..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBotName.trim()) return;
                      onUpdateSuite((prev) => ({
                        ...prev,
                        ai: {
                          ...prev.ai,
                          customBots: [
                            {
                              id: `bot_${Date.now()}`,
                              name: newBotName.trim(),
                              role: newBotRole.trim() || 'Assistant',
                              systemPrompt: newBotPrompt.trim() || 'Be helpful and concise.',
                              active: true,
                            },
                            ...prev.ai.customBots,
                          ],
                        },
                      }));
                      setNewBotName('');
                      setNewBotPrompt('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {suite.ai.customBots.map((bot) => (
                  <div key={bot.id} className="p-2.5 rounded-xl bg-white dark:bg-[#233245] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{bot.name} · {bot.role}</div>
                      <div className="text-[10.5px] text-[#657A94] truncate">{bot.systemPrompt}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSuite((prev) => ({
                          ...prev,
                          ai: {
                            ...prev.ai,
                            customBots: prev.ai.customBots.filter((b) => b.id !== bot.id),
                          },
                        }))
                      }
                      className="text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Smart Reminders */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                  AI Smart Reminders
                </div>
                <div className="flex gap-2">
                  <input
                    value={reminderInput}
                    onChange={(e) => setReminderInput(e.target.value)}
                    placeholder="e.g. Call Ali tomorrow 5 PM"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!reminderInput.trim()) return;
                      onUpdateSuite((prev) => ({
                        ...prev,
                        ai: {
                          ...prev.ai,
                          smartReminders: [
                            {
                              id: `rem_${Date.now()}`,
                              text: reminderInput.trim(),
                              dueLabel: 'Scheduled',
                              done: false,
                              createdAtMs: Date.now(),
                            },
                            ...prev.ai.smartReminders,
                          ],
                        },
                      }));
                      setReminderInput('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {suite.ai.smartReminders.map((r) => (
                  <label key={r.id} className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#233245] text-xs">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={r.done}
                        onChange={() =>
                          onUpdateSuite((prev) => ({
                            ...prev,
                            ai: {
                              ...prev.ai,
                              smartReminders: prev.ai.smartReminders.map((x) =>
                                x.id === r.id ? { ...x, done: !x.done } : x
                              ),
                            },
                          }))
                        }
                        className="accent-[#1682FB]"
                      />
                      <span className={r.done ? 'line-through opacity-55' : ''}>{r.text}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSuite((prev) => ({
                          ...prev,
                          ai: {
                            ...prev.ai,
                            smartReminders: prev.ai.smartReminders.filter((x) => x.id !== r.id),
                          },
                        }))
                      }
                      className="text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </label>
                ))}
              </div>

              {/* Personal Knowledge Assistant */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                  AI Personal Knowledge Assistant
                </div>
                <div className="flex gap-2">
                  <input
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    placeholder="Note title"
                    className="w-1/3 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <input
                    value={newNoteBody}
                    onChange={(e) => setNewNoteBody(e.target.value)}
                    placeholder="Fact / note to remember..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newNoteBody.trim()) return;
                      onUpdateSuite((prev) => ({
                        ...prev,
                        ai: {
                          ...prev.ai,
                          knowledgeNotes: [
                            {
                              id: `kn_${Date.now()}`,
                              title: newNoteTitle.trim() || 'Note',
                              content: newNoteBody.trim(),
                              createdAtMs: Date.now(),
                            },
                            ...prev.ai.knowledgeNotes,
                          ],
                        },
                      }));
                      setNewNoteTitle('');
                      setNewNoteBody('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    value={knowledgeQuestion}
                    onChange={(e) => setKnowledgeQuestion(e.target.value)}
                    placeholder="Ask your saved notes..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      const ctx = suite.ai.knowledgeNotes
                        .map((n) => `${n.title}: ${n.content}`)
                        .join('\n');
                      void runToolkit('knowledge', knowledgeQuestion, ctx);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Ask
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-medium">
              {error}
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
                Quick Reply Suggestions
              </div>
              {suggestions.map((s, idx) => (
                <div
                  key={`${s}_${idx}`}
                  className="p-2.5 rounded-xl bg-[#1682FB]/10 border border-[#1682FB]/25 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[#0B1220] dark:text-[#EEF4FC]">{s}</span>
                  <div className="flex gap-1 shrink-0">
                    {onInsertTextIntoChat && activeChat && (
                      <button
                        type="button"
                        onClick={() => {
                          onInsertTextIntoChat(s);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        <span>Use</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(s)}
                      className="p-1.5 rounded-lg bg-white/80 dark:bg-[#233245] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {output && (
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-[#1682FB]/25 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
                  AI Result
                </span>
                <div className="flex gap-1.5">
                  {onInsertTextIntoChat && activeChat && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertTextIntoChat(output);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[10px] font-bold cursor-pointer"
                    >
                      Insert in Chat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopy(output)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#233245] text-[10px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3 h-3 text-[#1682FB]" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-[#0B1220] dark:text-[#EEF4FC] leading-relaxed">
                {output}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
