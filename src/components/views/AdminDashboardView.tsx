import { useEffect, useState } from 'react';
import { Shield, Activity, AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { apiRequest, setAuthToken } from '../../lib/api.ts';
import type { ApiStatusSummary, CommunityPost, ErrorLog, LibraryBook, PublicUser, UsageLog } from '../../types.ts';

interface AdminDashboardViewProps {
  user: PublicUser | null;
  adminNeedsSetup: boolean;
  onAdminAuthenticated: (u: PublicUser) => void;
  onRefreshGlobalStatus: () => Promise<void>;
}

interface AdminOverview {
  analytics: {
    totalUsers: number;
    totalUsageCalls: number;
    totalBooks: number;
    totalPosts: number;
    reportedCount: number;
    errorCount: number;
    requestsLast24h: number;
  };
  apiStatus: ApiStatusSummary;
  settings: {
    rateLimitPerMinute: number;
    activeTextModel: string;
    activeTtsModel: string;
    activeTranscribeModel: string;
    announcementBanner: string;
    communityGuidelines: string;
    enabledTools: Record<string, boolean>;
  };
  users: PublicUser[];
  usageLogs: UsageLog[];
  errorLogs: ErrorLog[];
  books: LibraryBook[];
  reportedPosts: CommunityPost[];
}

export function AdminDashboardView({
  user,
  adminNeedsSetup,
  onAdminAuthenticated,
  onRefreshGlobalStatus,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<'overview' | 'api' | 'users' | 'books' | 'moderation' | 'errors'>('overview');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; latencyMs: number; message: string; model: string } | null>(null);
  const [testing, setTesting] = useState(false);

  // First-run admin claim form
  const [claimName, setClaimName] = useState('Platform Admin');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');

  // Book form
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState('Science');
  const [bookUrl, setBookUrl] = useState('https://openstax.org');
  const [bookContent, setBookContent] = useState('');

  const loadOverview = async () => {
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadOverview();
    }
  }, [user?.id, user?.role]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ name: claimName, email: claimEmail, password: claimPassword }),
      });
      setAuthToken(res.token);
      onAdminAuthenticated(res.user);
      await onRefreshGlobalStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim admin account.');
    }
  };

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {adminNeedsSetup ? 'First-Run Admin Setup' : 'Administrator Access Required'}
            </h1>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {adminNeedsSetup ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                No administrator has been configured yet. Claim the initial admin account once with a strong password. Once claimed, this setup form locks permanently.
              </p>
              <input
                type="text"
                required
                value={claimName}
                onChange={(e) => setClaimName(e.target.value)}
                placeholder="Administrator name"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="email"
                required
                value={claimEmail}
                onChange={(e) => setClaimEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={claimPassword}
                onChange={(e) => setClaimPassword(e.target.value)}
                placeholder="Strong password (8+ characters)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white"
              >
                Claim Admin Account
              </button>
            </form>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Only authorized administrators can access analytics, API health controls, rate limits, and moderation. Please sign in with an administrator account.
            </p>
          )}
        </div>
      </div>
    );
  }

  const handleTestGemini = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiRequest<{ ok: boolean; latencyMs: number; message: string; model: string }>('/api/admin/test-gemini', {
        method: 'POST',
      });
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const saveSettings = async (patch: Record<string, unknown>) => {
    setNotice('');
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setNotice('Settings saved.');
    await loadOverview();
    await onRefreshGlobalStatus();
  };

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/books', {
        method: 'POST',
        body: JSON.stringify({
          title: bookTitle,
          author: bookAuthor,
          category: bookCategory,
          sourceUrl: bookUrl,
          chapterTitle: '1. Introduction',
          chapterContent: bookContent,
        }),
      });
      setBookTitle('');
      setBookAuthor('');
      setBookContent('');
      setNotice('Book added to library.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add book.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Admin Dashboard</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Platform analytics, API connection health, rate limiting, library catalog, and moderation.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit">
        {([
          ['overview', 'Overview'],
          ['api', 'API Settings'],
          ['users', 'Users'],
          ['books', 'Library Books'],
          ['moderation', 'Moderation'],
          ['errors', 'Error Logs'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setNotice(''); setError(''); }}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              tab === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {!data ? (
        <p className="text-sm text-slate-500">Loading admin console...</p>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                <div className="p-5">
                  <p className="text-xs text-slate-500">Registered Users</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{data.analytics.totalUsers}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500">AI Requests Logged</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{data.analytics.totalUsageCalls}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500">Requests (24h)</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{data.analytics.requestsLast24h}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500">Library / Flagged Posts</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.analytics.totalBooks} / {data.analytics.reportedCount}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Platform Announcement & Rate Limiting</h2>
                <input
                  type="text"
                  defaultValue={data.settings.announcementBanner}
                  onBlur={(e) => saveSettings({ announcementBanner: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
                <div className="max-w-xs">
                  <label className="text-xs text-slate-600 dark:text-slate-400">
                    Rate Limit (req / min per student)
                    <input
                      type="number"
                      min={5}
                      max={120}
                      defaultValue={data.settings.rateLimitPerMinute}
                      onBlur={(e) => saveSettings({ rateLimitPerMinute: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {tab === 'api' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">API Connection Status</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Secret credentials are managed strictly in server environment variables (Settings &gt; Secrets) and are never displayed or edited in the browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestGemini}
                    disabled={testing}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>{testing ? 'Testing...' : 'Test Gemini Connection'}</span>
                  </button>
                </div>

                {testResult && (
                  <div className={`rounded-lg border p-3 text-xs ${
                    testResult.ok
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                  }`}>
                    {testResult.ok ? 'Connected' : 'Error'} ({testResult.model}) · {testResult.latencyMs}ms · {testResult.message}
                  </div>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">Google Gemini Text Engine</p>
                      <p className="text-xs text-slate-500 font-mono">{data.apiStatus.gemini.textModel} (Free Tier)</p>
                    </div>
                    <span className={`text-xs font-semibold ${data.apiStatus.gemini.configured ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {data.apiStatus.gemini.configured ? 'Configured' : 'Missing Env Secret'}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">Voice Over (TTS) & Speech-to-Text</p>
                      <p className="text-xs text-slate-500 font-mono">{data.apiStatus.voice.model} · {data.apiStatus.transcribe.model}</p>
                    </div>
                    <span className={`text-xs font-semibold ${data.apiStatus.voice.configured ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {data.apiStatus.voice.configured ? 'Configured' : 'Missing Env Secret'}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">Image Rendering Provider</p>
                      <p className="text-xs text-slate-500">{data.apiStatus.image.provider}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      {data.apiStatus.image.configured ? 'Configured' : 'Unconfigured (Optional Paid)'}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">Video Rendering Provider</p>
                      <p className="text-xs text-slate-500">{data.apiStatus.video.provider}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      {data.apiStatus.video.configured ? 'Configured' : 'Unconfigured (Optional Paid)'}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">AI Songs & Music Provider (Lyria 4)</p>
                      <p className="text-xs text-slate-500">{data.apiStatus.music.provider}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      {data.apiStatus.music.configured ? 'Configured' : 'Unconfigured (Optional Paid)'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">AI Model & Tool Switches</h2>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Free-Tier Text Model:</span>
                  <select
                    value={data.settings.activeTextModel}
                    onChange={(e) => saveSettings({ activeTextModel: e.target.value })}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-white"
                  >
                    <option value="gemini-helium">gemini-helium</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {Object.entries(data.settings.enabledTools).map(([tool, enabled]) => (
                    <label key={tool} className="flex items-center gap-2 text-sm capitalize text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          saveSettings({ enabledTools: { ...data.settings.enabledTools, [tool]: e.target.checked } })
                        }
                      />
                      <span>{tool}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 text-start font-medium">Name</th>
                    <th className="py-2 text-start font-medium">Email</th>
                    <th className="py-2 text-start font-medium">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 text-slate-900 dark:text-white">{u.name}</td>
                      <td className="py-2.5 text-slate-500">{u.email}</td>
                      <td className="py-2.5 capitalize">{u.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'books' && (
            <div className="space-y-6">
              <form onSubmit={handleAddBook} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Add Open-Access Book</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} placeholder="Book title" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                  <input required value={bookAuthor} onChange={(e) => setBookAuthor(e.target.value)} placeholder="Author / Collective" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                  <select value={bookCategory} onChange={(e) => setBookCategory(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
                    <option>Science</option><option>Mathematics</option><option>Computer Science</option><option>Literature</option><option>History</option><option>Languages</option><option>Technology</option>
                  </select>
                  <input required type="url" value={bookUrl} onChange={(e) => setBookUrl(e.target.value)} placeholder="https://openstax.org/..." className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                </div>
                <textarea required rows={4} value={bookContent} onChange={(e) => setBookContent(e.target.value)} placeholder="First chapter text..." className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                <button type="submit" className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white">Add Book</button>
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                {data.books.map((b) => (
                  <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{b.title}</p>
                      <p className="text-xs text-slate-500">{b.category} · {b.author}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/books/${b.id}`, { method: 'DELETE' });
                        await loadOverview();
                      }}
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'moderation' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {data.reportedPosts.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No flagged or hidden community posts.</p>
              ) : (
                data.reportedPosts.map((p) => (
                  <div key={p.id} className="p-5 space-y-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
                    <p className="text-xs text-slate-500">{p.authorName} · {p.reports.length} reports</p>
                    <div className="flex gap-2 pt-1">
                      <button type="button" onClick={async () => { await apiRequest(`/api/admin/community/${p.id}/moderate`, { method: 'POST', body: JSON.stringify({ action: 'restore' }) }); await loadOverview(); }} className="text-xs px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Approve / Restore</button>
                      <button type="button" onClick={async () => { await apiRequest(`/api/admin/community/${p.id}/moderate`, { method: 'POST', body: JSON.stringify({ action: 'hide' }) }); await loadOverview(); }} className="text-xs px-3 py-1 rounded border border-amber-300 text-amber-700">Hide</button>
                      <button type="button" onClick={async () => { await apiRequest(`/api/admin/community/${p.id}/moderate`, { method: 'POST', body: JSON.stringify({ action: 'delete' }) }); await loadOverview(); }} className="text-xs px-3 py-1 rounded border border-red-300 text-red-700">Delete</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'errors' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {data.errorLogs.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No server errors logged.</p>
              ) : (
                data.errorLogs.map((e) => (
                  <div key={e.id} className="p-4 text-xs space-y-1">
                    <p className="font-mono text-slate-900 dark:text-white">{e.route} · {e.code} · {new Date(e.timestamp).toLocaleString()}</p>
                    <p className="text-slate-600 dark:text-slate-400">{e.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
