import { useState } from 'react';
import { Info, Download, Copy, Check, BookmarkPlus, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { ApiStatusSummary, PublicUser } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface VideoStudioViewProps {
  t: TranslationPack;
  apiStatus: ApiStatusSummary | null;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

export function VideoStudioView({ t, apiStatus, user, onRequireAuth }: VideoStudioViewProps) {
  const [mode, setMode] = useState<'Text-to-Video' | 'Image-to-Video'>('Text-to-Video');
  const [style, setStyle] = useState('Educational Explainer');
  const [duration, setDuration] = useState('60 seconds');
  const [topic, setTopic] = useState('');
  const [scriptResult, setScriptResult] = useState('');
  const [renderNotice, setRenderNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleBuildStoryboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || loading) return;
    setLoading(true);
    setError('');
    setSaved(false);
    try {
      const res = await apiRequest<{ result: string }>('/api/ai/video-script', {
        method: 'POST',
        body: JSON.stringify({ topic, style, duration, mode }),
      });
      setScriptResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build storyboard.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVideo = async () => {
    setRenderNotice('');
    try {
      const res = await fetch('/api/media/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, mode, style }),
      });
      const data = await res.json();
      setRenderNotice(data.message || t.common.requiresApi);
    } catch {
      setRenderNotice(t.common.requiresApi);
    }
  };

  const downloadScript = () => {
    const blob = new Blob([scriptResult], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'king-way-study-storyboard.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!user) { onRequireAuth(); return; }
    if (!scriptResult) return;
    await apiRequest('/api/projects', {
      method: 'POST',
      body: JSON.stringify({
        type: 'video_script',
        title: `Video Storyboard: ${topic.slice(0, 50)}`,
        content: scriptResult,
        meta: { mode, style, duration },
      }),
    });
    setSaved(true);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.video}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Free educational storyboard & script generator · Direct video rendering status: {apiStatus?.video.configured ? 'Configured' : 'Requires Paid/Custom API'}
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-2">
          <p className="font-semibold">
            {apiStatus?.video.configured
              ? 'An external video provider is connected.'
              : 'Direct video rendering is currently disabled (Free Tier mode).'}
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            Google Flow does not provide a standalone public API, and programmatic Veo/Omni rendering requires a billing-enabled API key (`gemini-omni-1.2-flash`). To keep KING WAY STUDY free for students, create your scene-by-scene script and visual prompts below using the free Gemini engine, then copy them into{' '}
            <a
              href="https://labs.google/fx/tools/flow"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold hover:text-amber-700 dark:hover:text-amber-100"
            >
              Google Flow
            </a>{' '}
            whenever you want to render clips manually.
          </p>
        </div>
      </div>

      <form onSubmit={handleBuildStoryboard} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Mode</label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['Text-to-Video', 'Image-to-Video'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    mode === m ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Video Style</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option>Educational Explainer</option>
              <option>Documentary Summary</option>
              <option>Whiteboard Animation</option>
              <option>Science Lab Demo</option>
              <option>Historical Storytelling</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Duration</label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option>30 seconds</option>
              <option>60 seconds</option>
              <option>2 minutes</option>
              <option>5 minutes</option>
            </select>
          </div>
        </div>

        <textarea
          rows={4}
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Describe your lesson topic (e.g., How solar panels convert sunlight into electricity for high school physics)..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || !topic.trim()}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {loading ? t.common.loading : 'Generate Storyboard'}
          </button>
          <button
            type="button"
            onClick={handleCheckVideo}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Render Video (Check API)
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

      {scriptResult && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Scene-by-Scene Storyboard</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={downloadScript}
                className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.common.download}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(scriptResult);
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
          <MarkdownView content={scriptResult} />
        </div>
      )}
    </div>
  );
}
