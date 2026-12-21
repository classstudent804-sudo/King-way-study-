import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { PublicUser, ReadingState, SavedProject, UsageLog } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';
import { MarkdownView } from '../MarkdownView.tsx';

interface DashboardViewProps {
  t: TranslationPack;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

export function DashboardView({ t, user, onRequireAuth }: DashboardViewProps) {
  const [history, setHistory] = useState<UsageLog[]>([]);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [reading, setReading] = useState<ReadingState>({ bookmarkedBookIds: [], progressByBook: {} });
  const [selectedProject, setSelectedProject] = useState<SavedProject | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        history: UsageLog[];
        projects: SavedProject[];
        reading: ReadingState;
      }>('/api/dashboard');
      setHistory(res.history || []);
      setProjects(res.projects || []);
      setReading(res.reading || { bookmarkedBookIds: [], progressByBook: {} });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const handleDeleteProject = async (id: string) => {
    await apiRequest(`/api/projects/${id}`, { method: 'DELETE' });
    if (selectedProject?.id === id) setSelectedProject(null);
    await load();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.dashboard}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {user ? `Welcome back, ${user.name}` : 'Guest view — sign in to save projects, bookmarks, and reading progress across devices.'}
          </p>
        </div>
        {!user && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white self-start"
          >
            {t.common.signIn} / Register
          </button>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rtl:sm:divide-x-reverse">
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saved Study Projects</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {projects.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Library Bookmarks</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {reading.bookmarkedBookIds.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">AI Requests Logged</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {history.length}
          </p>
        </div>
      </div>

      {/* Saved Projects */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Saved Projects & Notes</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
            {user
              ? 'No saved study items yet. Click Save in Math Helper, Study Tools, Music Studio, Image Studio, or Video Studio to keep your work here.'
              : 'Sign in or create a free student account to save study notes, math solutions, quizzes, and storyboards.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-2">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selectedProject?.id === p.id
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                  }`}
                  onClick={() => setSelectedProject(p)}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{p.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.type} · {new Date(p.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDeleteProject(p.id); }}
                    aria-label="Delete saved project"
                    className="p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 min-h-[220px]">
              {selectedProject ? (
                <>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                    {selectedProject.title}
                  </h3>
                  <MarkdownView content={selectedProject.content} />
                </>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">Select a saved item to read or review it.</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Recent Usage History */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Recent Usage History</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No internal credits required · External API provider quotas may apply
          </p>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">No AI usage recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 text-start font-medium">Tool</th>
                <th className="py-2 text-start font-medium">Model</th>
                <th className="py-2 text-end font-medium">Status</th>
                <th className="py-2 text-end font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.slice(0, 15).map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 text-slate-800 dark:text-slate-200">{row.tool}</td>
                  <td className="py-2.5 text-xs font-mono text-slate-500 dark:text-slate-400">{row.model}</td>
                  <td className="py-2.5 text-end text-xs capitalize text-slate-600 dark:text-slate-400">{row.status}</td>
                  <td className="py-2.5 text-end text-xs text-slate-500 tabular-nums">
                    {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
