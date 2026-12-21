import { useState } from 'react';
import { Copy, Check, BookmarkPlus, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { PublicUser } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface MathHelperViewProps {
  t: TranslationPack;
  user: PublicUser | null;
  onRequireAuth: () => void;
  defaultLanguageName: string;
}

const TOPICS = ['Arithmetic', 'Algebra', 'Geometry', 'Trigonometry', 'Calculus', 'Statistics', 'Equations', 'Word Problems'];
const LEVELS = ['Middle School', 'High School', 'University', 'Olympiad'];
const EXAMPLES = [
  'Solve 3x² − 12x + 9 = 0 step by step and verify the roots.',
  'Find the derivative of f(x) = x³ · sin(x) using the product rule.',
  'A right triangle has legs of 6 cm and 8 cm. Find the hypotenuse and angles.',
  'A train travels 180 km in 2.5 hours. How long does it take to travel 324 km?',
];

export function MathHelperView({ t, user, onRequireAuth, defaultLanguageName }: MathHelperViewProps) {
  const [topic, setTopic] = useState('Algebra');
  const [level, setLevel] = useState('High School');
  const [mode, setMode] = useState<'solve' | 'formulas' | 'practice'>('solve');
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem.trim() || loading) return;
    setLoading(true);
    setError('');
    setSaved(false);
    try {
      const res = await apiRequest<{ result: string }>('/api/ai/math', {
        method: 'POST',
        body: JSON.stringify({ problem, topic, level, mode, language: defaultLanguageName }),
      });
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to solve right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user) { onRequireAuth(); return; }
    if (!result) return;
    try {
      await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          type: 'math',
          title: `${topic}: ${problem.slice(0, 60)}`,
          content: result,
          meta: { topic, level, mode },
        }),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.math}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Step-by-step solutions, formulas, and practice problems · Powered by Google Gemini
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Mode</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([
                ['solve', 'Step-by-Step'],
                ['formulas', 'Formulas'],
                ['practice', 'Practice'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === m
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Subject Area</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {TOPICS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Student Level</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Equation, Word Problem, or Topic
            </label>
            <textarea
              rows={5}
              required
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder="Type your equation or word problem..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !problem.trim()}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {loading ? t.common.loading : mode === 'solve' ? 'Solve Step by Step' : mode === 'formulas' ? 'Explain Formulas' : 'Generate Practice Set'}
          </button>

          <div className="pt-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Interactive Examples</p>
            <div className="space-y-1.5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setProblem(ex)}
                  className="block w-full text-start text-xs text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 py-1.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 min-h-[380px] flex flex-col">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!result && !loading ? (
            <div className="m-auto text-center max-w-sm py-10">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Clear Math Explanations
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                Choose a topic and level on the left, then submit any equation or concept for a structured walkthrough.
              </p>
            </div>
          ) : loading ? (
            <div className="m-auto text-sm text-slate-500 dark:text-slate-400 py-10">{t.common.loading}</div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {topic} · {level}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(result);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? t.common.copied : t.common.copy}</span>
                  </button>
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
              <MarkdownView content={result} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
