import { useState } from 'react';
import { ArrowLeftRight, Copy, Check, Volume2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface TranslatorViewProps {
  t: TranslationPack;
}

const WORLD_LANGUAGES = [
  'English', 'Pashto (پښتو)', 'Urdu', 'Dari', 'Persian', 'Arabic', 'Hindi', 'French', 'Spanish',
  'Chinese (Simplified)', 'German', 'Portuguese', 'Russian', 'Japanese', 'Korean', 'Turkish',
  'Bengali', 'Italian', 'Punjabi', 'Sindhi',
];

export function TranslatorView({ t }: TranslatorViewProps) {
  const [sourceLang, setSourceLang] = useState('Auto Detect');
  const [targetLang, setTargetLang] = useState('Urdu');
  const [tone, setTone] = useState('Natural');
  const [text, setText] = useState('');
  const [output, setOutput] = useState<{
    detectedLanguage: string;
    translatedText: string;
    pronunciationGuide: string;
    notes: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{
        detectedLanguage: string;
        translatedText: string;
        pronunciationGuide: string;
        notes: string;
      }>('/api/ai/translate', {
        method: 'POST',
        body: JSON.stringify({ text, sourceLang, targetLang, tone }),
      });
      setOutput({
        detectedLanguage: res.detectedLanguage,
        translatedText: res.translatedText,
        pronunciationGuide: res.pronunciationGuide,
        notes: res.notes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    if (sourceLang === 'Auto Detect') return;
    const prev = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prev);
    if (output?.translatedText) setText(output.translatedText);
  };

  const speakBrowser = (phrase: string) => {
    if (!('speechSynthesis' in window) || !phrase) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(phrase);
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.translator}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Natural multilingual translation with pronunciation guidance · Powered by Google Gemini
        </p>
      </div>

      <form onSubmit={handleTranslate} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Source language"
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            <option>Auto Detect</option>
            {WORLD_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            disabled={sourceLang === 'Auto Detect'}
            title="Swap languages"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            aria-label="Target language"
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            {WORLD_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
          </select>

          <select
            aria-label="Translation tone"
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="ms-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            <option>Natural</option>
            <option>Academic</option>
            <option>Formal</option>
            <option>Simple for Beginners</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col">
            <textarea
              rows={7}
              required
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type or paste text to translate..."
              className="flex-1 w-full resize-none bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none leading-relaxed"
            />
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400 tabular-nums">{text.length} chars</span>
              <button
                type="submit"
                disabled={loading || !text.trim()}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                {loading ? t.common.loading : 'Translate'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 flex flex-col justify-between min-h-[210px]">
            {output ? (
              <>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    Detected: {output.detectedLanguage} → {targetLang}
                  </p>
                  <p className="text-base font-medium text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap" dir="auto">
                    {output.translatedText}
                  </p>
                  {output.pronunciationGuide && (
                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pronunciation Guide</p>
                      <p className="text-sm text-indigo-700 dark:text-indigo-300 mt-0.5">{output.pronunciationGuide}</p>
                    </div>
                  )}
                  {output.notes && (
                    <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{output.notes}</p>
                  )}
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(output.translatedText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 hover:text-blue-600"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? t.common.copied : t.common.copy}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => speakBrowser(output.translatedText)}
                    className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{speaking ? 'Speaking...' : 'Listen (Browser Voice)'}</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="m-auto text-sm text-slate-500 dark:text-slate-400 text-center">
                {loading ? t.common.loading : 'Your natural translation and pronunciation guide will appear here.'}
              </p>
            )}
          </div>
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
