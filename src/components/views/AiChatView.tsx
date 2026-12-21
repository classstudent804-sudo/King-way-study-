import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Send, Trash2, AlertCircle } from 'lucide-react';
import { streamChatRequest } from '../../lib/api.ts';
import type { ChatMessage } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface AiChatViewProps {
  t: TranslationPack;
  defaultLanguageName: string;
}

const STORAGE_KEY = 'kws_chat_history';

const PERSONAS = [
  { id: 'friendly_tutor', label: 'Friendly Tutor' },
  { id: 'homework_coach', label: 'Homework Coach' },
  { id: 'research_mentor', label: 'Research Mentor' },
  { id: 'writing_editor', label: 'Writing Editor' },
];

const STARTERS = [
  'Explain photosynthesis in simple steps with an everyday analogy.',
  'How do I structure a strong five-paragraph history essay?',
  'Help me understand Newton’s three laws of motion with examples.',
  'Teach me 5 useful everyday phrases in Arabic with pronunciation.',
];

export function AiChatView({ t, defaultLanguageName }: AiChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [persona, setPersona] = useState('friendly_tutor');
  const [language, setLanguage] = useState(defaultLanguageName);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || streaming) return;
    setError('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: Date.now(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestamp: Date.now(),
    };

    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);

    await streamChatRequest(
      {
        message: prompt,
        persona,
        language,
        history: priorHistory,
      },
      {
        onDelta: (chunk) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + chunk } : m)),
          );
        },
        onDone: () => {
          setStreaming(false);
        },
        onError: (msg) => {
          setStreaming(false);
          setError(msg);
          setMessages((prev) => prev.filter((m) => !(m.id === assistantId && m.text === '')));
        },
      },
    );
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleClear = () => {
    setMessages([]);
    setError('');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col min-h-[calc(100vh-5rem)]">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t.nav.chat}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Powered by Google Gemini free tier · Subject to API provider limits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Tutor style"
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          <select
            aria-label="Reply language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {['English', 'Urdu', 'Arabic', 'Hindi', 'French', 'Spanish', 'Chinese', 'German', 'Portuguese', 'Turkish'].map((lang) => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleClear}
            disabled={messages.length === 0 || streaming}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.common.clear}</span>
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 py-6 space-y-5 overflow-y-auto">
        {messages.length === 0 && (
          <div className="py-10 text-center max-w-2xl mx-auto">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Welcome to King Way Study!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Ask any question across science, mathematics, writing, history, coding, or languages.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-start">
              {STARTERS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-sm text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-5 py-3.5 ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
              ) : msg.text ? (
                <MarkdownView content={msg.text} />
              ) : (
                <span className="text-sm text-slate-500 dark:text-slate-400">{t.common.loading}</span>
              )}
            </div>
            {msg.role === 'assistant' && msg.text && (
              <div className="mt-1.5 flex items-center gap-3 px-1">
                <button
                  type="button"
                  onClick={() => handleCopy(msg.id, msg.text)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                >
                  {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === msg.id ? t.common.copied : t.common.copy}</span>
                </button>
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2.5"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Ask your study question, paste a homework problem, or request an outline..."
          className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white transition-colors shrink-0"
        >
          <Send className="w-4 h-4 rtl:rotate-180" />
          <span className="hidden sm:inline">{streaming ? t.common.loading : t.common.send}</span>
        </button>
      </form>
    </div>
  );
}
