import { useState } from 'react';
import { Copy, Check, BookmarkPlus, AlertCircle, RotateCw } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { FlashcardItem, PublicUser, QuizQuestion } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface StudyToolsViewProps {
  t: TranslationPack;
  user: PublicUser | null;
  onRequireAuth: () => void;
  defaultLanguageName: string;
}

const TOOLS = [
  { id: 'notes', label: 'Notes Maker', placeholder: 'Paste a lecture topic, chapter summary, or raw notes...' },
  { id: 'essay', label: 'Essay Assistant', placeholder: 'Enter your essay prompt, thesis idea, or required length...' },
  { id: 'summary', label: 'Summarizer', placeholder: 'Paste the article, chapter, or research passage to summarize...' },
  { id: 'quiz', label: 'Quiz Generator', placeholder: 'Enter a topic or study passage to build an interactive quiz...' },
  { id: 'flashcards', label: 'Flashcards', placeholder: 'Enter a subject or vocabulary list to create flip cards...' },
  { id: 'grammar', label: 'Grammar Checker', placeholder: 'Paste your paragraph or essay draft for proofreading...' },
  { id: 'research', label: 'Research Assistant', placeholder: 'Enter your research question to plan sub-questions & keywords...' },
  { id: 'planner', label: 'Study Planner', placeholder: 'Describe your exams, deadlines, available hours per day...' },
] as const;

type ToolId = (typeof TOOLS)[number]['id'];

export function StudyToolsView({ t, user, onRequireAuth, defaultLanguageName }: StudyToolsViewProps) {
  const [activeTool, setActiveTool] = useState<ToolId>('notes');
  const [input, setInput] = useState('');
  const [level, setLevel] = useState('High School');
  const [count, setCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultText, setResultText] = useState('');
  const [quizItems, setQuizItems] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const meta = TOOLS.find((x) => x.id === activeTool)!;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    setLoading(true);
    setError('');
    setSaved(false);
    setResultText('');
    setQuizItems([]);
    setQuizAnswers({});
    setFlashcards([]);
    setFlippedMap({});
    try {
      const res = await apiRequest<{
        result?: string;
        structured?: QuizQuestion[] | FlashcardItem[];
      }>('/api/ai/study', {
        method: 'POST',
        body: JSON.stringify({ tool: activeTool, input, level, count, language: defaultLanguageName }),
      });
      if (activeTool === 'quiz' && Array.isArray(res.structured)) {
        setQuizItems(res.structured as QuizQuestion[]);
      } else if (activeTool === 'flashcards' && Array.isArray(res.structured)) {
        setFlashcards(res.structured as FlashcardItem[]);
      } else {
        setResultText(res.result || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study content.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user) { onRequireAuth(); return; }
    const content = activeTool === 'quiz'
      ? JSON.stringify(quizItems, null, 2)
      : activeTool === 'flashcards'
      ? JSON.stringify(flashcards, null, 2)
      : resultText;
    if (!content) return;
    const typeMap: Record<ToolId, 'note' | 'essay' | 'summary' | 'quiz' | 'flashcards' | 'grammar' | 'research' | 'planner'> = {
      notes: 'note',
      essay: 'essay',
      summary: 'summary',
      quiz: 'quiz',
      flashcards: 'flashcards',
      grammar: 'grammar',
      research: 'research',
      planner: 'planner',
    };
    await apiRequest('/api/projects', {
      method: 'POST',
      body: JSON.stringify({
        type: typeMap[activeTool],
        title: `${meta.label}: ${input.slice(0, 50)}`,
        content,
      }),
    });
    setSaved(true);
  };

  const quizScore = quizItems.reduce((acc, q, idx) => (quizAnswers[idx] === q.correctIndex ? acc + 1 : acc), 0);
  const hasOutput = Boolean(resultText || quizItems.length > 0 || flashcards.length > 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.study}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          8 specialized Gemini-powered study workflows · Open student access
        </p>
      </div>

      {/* Tool Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
        {TOOLS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTool(item.id);
              setError('');
              setSaved(false);
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTool === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Academic level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <option>Middle School</option>
            <option>High School</option>
            <option>University</option>
            <option>Beginner</option>
          </select>
          {(activeTool === 'quiz' || activeTool === 'flashcards') && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Items:</span>
              <input
                type="number"
                min={3}
                max={10}
                value={count}
                onChange={(e) => setCount(Math.min(10, Math.max(3, Number(e.target.value) || 5)))}
                className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
          )}
        </div>

        <textarea
          rows={5}
          required
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={meta.placeholder}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
        />

        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          {loading ? t.common.loading : `${t.common.generate} ${meta.label}`}
        </button>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {hasOutput && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{meta.label} Output</span>
            <div className="flex items-center gap-3">
              {resultText && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(resultText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t.common.copied : t.common.copy}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{saved ? t.common.saved : t.common.save}</span>
              </button>
            </div>
          </div>

          {resultText && <MarkdownView content={resultText} />}

          {quizItems.length > 0 && (
            <div className="space-y-5">
              {Object.keys(quizAnswers).length === quizItems.length && (
                <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 p-3.5 text-sm font-medium text-blue-900 dark:text-blue-200 tabular-nums">
                  Score: {quizScore} / {quizItems.length}
                </div>
              )}
              {quizItems.map((q, idx) => {
                const chosen = quizAnswers[idx];
                const answered = chosen !== undefined;
                return (
                  <div key={idx} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <p className="font-medium text-slate-900 dark:text-white mb-2.5">
                      {idx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        let style = 'border-slate-200 dark:border-slate-700 hover:border-blue-400';
                        if (answered) {
                          if (optIdx === q.correctIndex) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          else if (optIdx === chosen) style = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                            className={`text-start rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {flashcards.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {flashcards.map((card, idx) => {
                const flipped = Boolean(flippedMap[idx]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFlippedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className={`text-start rounded-xl border p-5 min-h-[160px] flex flex-col justify-between transition-colors ${
                      flipped
                        ? 'border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/30 dark:border-indigo-700'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 hover:border-blue-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{card.category}</span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="w-3 h-3" />
                        {flipped ? 'Answer' : 'Prompt'}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                      {flipped ? card.back : card.front}
                    </p>
                    <span className="mt-3 text-[11px] text-slate-400">Click to flip</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
