import { useEffect, useState } from 'react';
import { Search, Bookmark, BookmarkCheck, ArrowLeft, ExternalLink, BookOpen } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { LibraryBook, PublicUser, ReadingState } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface LibraryViewProps {
  t: TranslationPack;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const CATEGORIES = ['All', 'Science', 'Mathematics', 'Computer Science', 'Literature', 'History', 'Languages', 'Technology'];

export function LibraryView({ t, user, onRequireAuth }: LibraryViewProps) {
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [reading, setReading] = useState<ReadingState>({ bookmarkedBookIds: [], progressByBook: {} });
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [activeBook, setActiveBook] = useState<LibraryBook | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [fontScale, setFontScale] = useState<'normal' | 'large'>('normal');
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiRequest<{ books: LibraryBook[]; reading: ReadingState }>('/api/library')
      .then((res) => {
        if (cancelled) return;
        setBooks(res.books || []);
        setReading(res.reading || { bookmarkedBookIds: [], progressByBook: {} });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user?.id]);

  const toggleBookmark = async (bookId: string) => {
    if (!user) { onRequireAuth(); return; }
    const res = await apiRequest<{ reading: ReadingState }>('/api/library/bookmark', {
      method: 'POST',
      body: JSON.stringify({ bookId }),
    });
    setReading(res.reading);
  };

  const openBook = (book: LibraryBook) => {
    const saved = reading.progressByBook[book.id];
    setActiveBook(book);
    setChapterIdx(saved ? Math.min(saved.chapterIndex, book.chapters.length - 1) : 0);
  };

  const updateProgress = async (book: LibraryBook, nextIdx: number) => {
    setChapterIdx(nextIdx);
    const percent = Math.round(((nextIdx + 1) / book.chapters.length) * 100);
    if (!user) return;
    const res = await apiRequest<{ reading: ReadingState }>('/api/library/progress', {
      method: 'POST',
      body: JSON.stringify({ bookId: book.id, chapterIndex: nextIdx, percent }),
    });
    setReading(res.reading);
  };

  const filtered = books.filter((b) => {
    const matchesCat = category === 'All' || b.category === category;
    const q = search.trim().toLowerCase();
    const matchesQ = !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.category.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  if (activeBook) {
    const chapter = activeBook.chapters[chapterIdx];
    const isBookmarked = reading.bookmarkedBookIds.includes(activeBook.id);
    const progressPercent = Math.round(((chapterIdx + 1) / activeBook.chapters.length) * 100);
    const safeUrl = activeBook.sourceUrl.startsWith('https://') || activeBook.sourceUrl.startsWith('http://') ? activeBook.sourceUrl : '#';

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveBook(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>Back to Library</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setFontScale((s) => (s === 'normal' ? 'large' : 'normal'))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Text: {fontScale === 'normal' ? 'Standard' : 'Large'}
            </button>
            <button
              type="button"
              onClick={() => toggleBookmark(activeBook.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {isBookmarked ? <BookmarkCheck className="w-3.5 h-3.5 text-blue-600" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>
            {safeUrl !== '#' && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Open {activeBook.sourceName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeBook.category} · {activeBook.license} · Progress: {progressPercent}%
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {activeBook.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{activeBook.author}</p>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-blue-600 transition-all" style={{ width: `${progressPercent}%` }} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <nav className="md:col-span-4 space-y-1 border-e border-slate-200 dark:border-slate-800 pe-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Chapters</p>
            {activeBook.chapters.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => updateProgress(activeBook, idx)}
                className={`block w-full text-start rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  idx === chapterIdx
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {ch.title}
              </button>
            ))}
          </nav>

          <article className="md:col-span-8 space-y-6">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {chapter?.title}
            </h2>
            <div
              className={`${fontScale === 'large' ? 'text-lg leading-8' : 'text-[15px] leading-7'} text-slate-700 dark:text-slate-300 whitespace-pre-wrap`}
            >
              {chapter?.content}
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                disabled={chapterIdx === 0}
                onClick={() => updateProgress(activeBook, Math.max(0, chapterIdx - 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 disabled:opacity-40"
              >
                Previous Chapter
              </button>
              <button
                type="button"
                disabled={chapterIdx >= activeBook.chapters.length - 1}
                onClick={() => updateProgress(activeBook, Math.min(activeBook.chapters.length - 1, chapterIdx + 1))}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Next Chapter
              </button>
            </div>
          </article>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.library}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Curated legally open-access books & reference guides · Always free
        </p>
      </div>

      {/* Search + Category Filters */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search books by title, author, or subject..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-8">Loading library catalog...</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((book) => {
            const isBookmarked = reading.bookmarkedBookIds.includes(book.id);
            const prog = reading.progressByBook[book.id]?.percent || 0;
            const useCover = Boolean(book.coverUrl && !failedCovers[book.id]);
            return (
              <article
                key={book.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => openBook(book)}
                  className="aspect-[4/3] relative overflow-hidden text-start w-full"
                >
                  {useCover ? (
                    <img
                      src={book.coverUrl}
                      alt={book.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [book.id]: true }))}
                      className="w-full h-full object-cover scale-[1.08] hover:scale-[1.12] transition-transform duration-300"
                    />
                  ) : (
                    <div
                      className="w-full h-full p-6 flex flex-col justify-between text-white"
                      style={{ background: `linear-gradient(135deg, ${book.accentColor}, #0F172A)` }}
                    >
                      <BookOpen className="w-7 h-7 text-amber-300/90" />
                      <div>
                        <p className="text-xs text-white/75">{book.category}</p>
                        <p className="font-display text-lg font-bold leading-snug mt-1">{book.title}</p>
                      </div>
                    </div>
                  )}
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {book.category} · {book.readMinutes} min · {book.sourceName}
                    </p>
                    <h2 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      {book.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{book.author}</p>
                    <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {book.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    {prog > 0 && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>Reading Progress</span>
                          <span>{prog}%</span>
                        </div>
                        <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-blue-600" style={{ width: `${prog}%` }} />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openBook(book)}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {prog > 0 ? 'Continue Reading →' : 'Read Book →'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(book.id)}
                        aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark book'}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {isBookmarked ? <BookmarkCheck className="w-4 h-4 text-blue-600" /> : <Bookmark className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
