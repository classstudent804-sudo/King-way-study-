import { useEffect, useState } from 'react';
import { ThumbsUp, MessageSquare, Flag, Plus, ShieldCheck, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { CommunityPost, PublicUser } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface CommunityViewProps {
  t: TranslationPack;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const CATEGORIES = ['All', 'Study Tips', 'Mathematics', 'Science', 'Languages', 'Career & Exams', 'General'];

export function CommunityView({ t, user, onRequireAuth }: CommunityViewProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [guidelines, setGuidelines] = useState('');
  const [category, setCategory] = useState('All');
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [postCat, setPostCat] = useState('Study Tips');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadPosts = async () => {
    const res = await apiRequest<{ posts: CommunityPost[]; guidelines: string }>('/api/community');
    setPosts(res.posts || []);
    setGuidelines(res.guidelines || '');
  };

  useEffect(() => {
    loadPosts();
  }, [user?.id]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { onRequireAuth(); return; }
    setError('');
    try {
      await apiRequest('/api/community', {
        method: 'POST',
        body: JSON.stringify({ title, content, category: postCat }),
      });
      setTitle('');
      setContent('');
      setShowNew(false);
      setFeedback('Discussion published.');
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post.');
    }
  };

  const handleLike = async (postId: string) => {
    if (!user) { onRequireAuth(); return; }
    await apiRequest(`/api/community/${postId}/like`, { method: 'POST' });
    await loadPosts();
  };

  const handleReply = async (postId: string) => {
    if (!user) { onRequireAuth(); return; }
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    await apiRequest(`/api/community/${postId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ content: text }),
    });
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    await loadPosts();
  };

  const handleReport = async (postId: string) => {
    if (!user) { onRequireAuth(); return; }
    const res = await apiRequest<{ message: string }>(`/api/community/${postId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Flagged by student for moderator review' }),
    });
    setFeedback(res.message);
  };

  const filtered = posts.filter((p) => category === 'All' || p.category === category);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.community}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Safe, respectful global student discussions · Always free
          </p>
        </div>

        <button
          type="button"
          onClick={() => (user ? setShowNew((s) => !s) : onRequireAuth())}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Discussion</span>
        </button>
      </div>

      {guidelines && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">Community Guidelines: </span>
            {guidelines}
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-sm text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {showNew && (
        <form onSubmit={handleCreatePost} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Discussion title..."
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <select
              value={postCat}
              onChange={(e) => setPostCat(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share your study question, resource, or advice (avoid posting private contact details)..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Publish Post
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
              category === cat ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((post) => {
          const liked = Boolean(user && post.likes.includes(user.id));
          const isOpen = expandedPost === post.id;
          return (
            <article
              key={post.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {post.category} · {post.authorName} · {new Date(post.createdAt).toLocaleDateString()}
                {post.hidden && ' · Hidden by moderator'}
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{post.title}</h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{post.content}</p>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => handleLike(post.id)}
                  className={`inline-flex items-center gap-1.5 tabular-nums ${liked ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'hover:text-blue-600'}`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>{post.likes.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedPost(isOpen ? null : post.id)}
                  className="inline-flex items-center gap-1.5 hover:text-blue-600 tabular-nums"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{post.replies.length} Replies</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReport(post.id)}
                  className="inline-flex items-center gap-1.5 ms-auto hover:text-red-600"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>

              {isOpen && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  {post.replies.map((r) => (
                    <div key={r.id} className="rounded-lg bg-slate-50 dark:bg-slate-950/60 p-3 text-sm">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {r.authorName} · {new Date(r.createdAt).toLocaleDateString()}
                      </p>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{r.content}</p>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyDrafts[post.id] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder={user ? 'Write a helpful reply...' : 'Sign in to reply...'}
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(post.id)}
                      className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
