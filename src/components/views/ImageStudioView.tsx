import { useState } from 'react';
import { Info, Copy, Check, BookmarkPlus, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { ApiStatusSummary, PublicUser } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface ImageStudioViewProps {
  t: TranslationPack;
  apiStatus: ApiStatusSummary | null;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const STYLES = ['Educational Illustration', 'Realistic Photography', 'Scientific Diagram', 'Watercolor Editorial', 'Minimalist Infographic'];
const RATIOS = ['16:9', '4:3', '1:1', '3:4', '9:16'];

export function ImageStudioView({ t, apiStatus, user, onRequireAuth }: ImageStudioViewProps) {
  const [idea, setIdea] = useState('');
  const [style, setStyle] = useState(STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [promptResult, setPromptResult] = useState('');
  const [renderNotice, setRenderNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const handlePlanPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim() || loading) return;
    setLoading(true);
    setError('');
    setSaved(false);
    try {
      const res = await apiRequest<{ result: string }>('/api/ai/image-prompt', {
        method: 'POST',
        body: JSON.stringify({ idea, style, aspectRatio }),
      });
      setPromptResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to craft image prompt.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckRender = async () => {
    setRenderNotice('');
    try {
      const res = await fetch('/api/media/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: idea, style, aspectRatio }),
      });
      const data = await res.json();
      setRenderNotice(data.message || t.common.requiresApi);
    } catch {
      setRenderNotice(t.common.requiresApi);
    }
  };

  const handleSave = async () => {
    if (!user) { onRequireAuth(); return; }
    if (!promptResult) return;
    await apiRequest('/api/projects', {
      method: 'POST',
      body: JSON.stringify({
        type: 'image_prompt',
        title: `Visual Plan: ${idea.slice(0, 55)}`,
        content: promptResult,
        meta: { style, aspectRatio },
      }),
    });
    setSaved(true);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.images}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Visual prompt studio (free tier) · Direct image rendering status: {apiStatus?.image.configured ? 'Configured' : 'Requires Provider Setup'}
        </p>
      </div>

      {/* Honest Provider Availability Disclosure */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="font-semibold">
            {apiStatus?.image.configured
              ? 'An external image provider is connected.'
              : 'Please configure the required API to activate this feature.'}
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            High-resolution AI image rendering requires a compatible third-party API or paid-tier Gemini image model (`gemini-3.1-flash-lite-image` / `gemini-nano-banana-3`), which is never enabled automatically without administrator approval. In the meantime, you can use the free Gemini Visual Prompt Architect below.
          </p>
        </div>
      </div>

      <form onSubmit={handlePlanPrompt} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Visual Style</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {STYLES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Aspect Ratio</label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {RATIOS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAspectRatio(r)}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md ${
                    aspectRatio === r ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <textarea
          rows={4}
          required
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="Describe the educational illustration, biology diagram, or historical scene you want to design..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || !idea.trim()}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {loading ? t.common.loading : 'Design Visual Prompt'}
          </button>
          <button
            type="button"
            onClick={handleCheckRender}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Render Image (Check API)
          </button>
        </div>
      </form>

      {renderNotice && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3.5 text-sm text-slate-700 dark:text-slate-300">
          {renderNotice}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {promptResult && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Refined Prompt & Composition Guide</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(promptResult);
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
          <MarkdownView content={promptResult} />
        </div>
      )}
    </div>
  );
}
