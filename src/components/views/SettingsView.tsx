import { useState } from 'react';
import { Moon, Sun, CheckCircle2 } from 'lucide-react';
import { LANGUAGES, type TranslationPack } from '../../lib/i18n.ts';
import { apiRequest } from '../../lib/api.ts';
import type { LanguageCode, PublicUser, ThemeMode } from '../../types.ts';

interface SettingsViewProps {
  t: TranslationPack;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  language: LanguageCode;
  onChangeLanguage: (code: LanguageCode) => void;
  user: PublicUser | null;
  onUserUpdated: (u: PublicUser) => void;
  onRequireAuth: () => void;
}

export function SettingsView({
  t,
  theme,
  onToggleTheme,
  language,
  onChangeLanguage,
  user,
  onUserUpdated,
  onRequireAuth,
}: SettingsViewProps) {
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [level, setLevel] = useState(user?.preferredLevel || 'High School');
  const [saved, setSaved] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { onRequireAuth(); return; }
    const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name, bio, preferredLanguage: language, preferredLevel: level }),
    });
    onUserUpdated(res.user);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.settings}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Personalize appearance, language direction (LTR/RTL), and student profile.
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
              theme === 'light'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>{t.common.lightMode}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
              theme === 'dark'
                ? 'border-blue-500 bg-blue-950/60 text-blue-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>{t.common.darkMode}</span>
          </button>
        </div>
      </section>

      {/* Language & Direction */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">{t.common.language}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Automatically switches left-to-right (LTR) and right-to-left (RTL) layouts.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => onChangeLanguage(lang.code)}
              className={`rounded-lg border px-3 py-2.5 text-start transition-colors ${
                language === lang.code
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 text-slate-700 dark:text-slate-300'
              }`}
            >
              <p className="text-sm font-semibold">{lang.nativeName}</p>
              <p className="text-[11px] opacity-75">{lang.englishName} · {lang.dir.toUpperCase()}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Student Profile */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Student Profile</h2>
        {!user ? (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">Sign in to update your profile and study preferences.</p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              {t.common.signIn}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Academic Level</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option>Middle School</option>
                  <option>High School</option>
                  <option>University</option>
                  <option>Lifelong Learner</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Learning Goals (optional)</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What subjects are you focusing on this term?"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
              >
                Save Preferences
              </button>
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" /> Saved
                </span>
              )}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
