import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Music,
  Settings,
  Shield,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signOutFirebase, testFirestoreConnection, upsertStudentProfile } from './lib/firebase.ts';
import { getLanguageDir, LANGUAGES, TRANSLATIONS } from './lib/i18n.ts';
import type {
  ApiStatusSummary,
  LanguageCode,
  NavSection,
  PublicUser,
  StatusResponse,
  ThemeMode,
} from './types.ts';
import { LogoMark } from './components/LogoMark.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { HomeView } from './components/views/HomeView.tsx';
import { AiChatView } from './components/views/AiChatView.tsx';
import { MathHelperView } from './components/views/MathHelperView.tsx';
import { StudyToolsView } from './components/views/StudyToolsView.tsx';
import { TranslatorView } from './components/views/TranslatorView.tsx';
import { VoiceOverView } from './components/views/VoiceOverView.tsx';
import { MusicStudioView } from './components/views/MusicStudioView.tsx';
import { ImageStudioView } from './components/views/ImageStudioView.tsx';
import { VideoStudioView } from './components/views/VideoStudioView.tsx';
import { LibraryView } from './components/views/LibraryView.tsx';
import { CommunityView } from './components/views/CommunityView.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { AdminDashboardView } from './components/views/AdminDashboardView.tsx';

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('kws_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('kws_lang') as LanguageCode | null;
      if (saved && saved in TRANSLATIONS) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [user, setUser] = useState<PublicUser | null>(null);
  const [apiStatus, setApiStatus] = useState<ApiStatusSummary | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);

  const t = TRANSLATIONS[language];
  const langDir = getLanguageDir(language);
  const languageName = LANGUAGES.find((l) => l.code === language)?.englishName || 'English';

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('kws_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = langDir;
    try {
      localStorage.setItem('kws_lang', language);
    } catch {
      // ignore
    }
  }, [language, langDir]);

  const refreshStatus = async () => {
    try {
      const data = await apiRequest<StatusResponse>('/api/status');
      setApiStatus(data.apiStatus);
      setAnnouncement(data.settings.announcementBanner || '');
      setAdminNeedsSetup(Boolean(data.adminNeedsSetup));
      if (data.user) setUser(data.user);
    } catch {
      // Keep UI functional even if status check fails transiently
    }
  };

  useEffect(() => {
    refreshStatus();
    testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) return;
      try {
        const idToken = await fbUser.getIdToken();
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        });
        setAuthToken(res.token);
        setUser(res.user);
        if (fbUser.email) {
          await upsertStudentProfile({
            uid: fbUser.uid,
            displayName: fbUser.displayName || res.user.name,
            email: fbUser.email,
            preferredLanguage: res.user.preferredLanguage || 'en',
            preferredLevel: res.user.preferredLevel || 'High School',
            bio: res.user.bio || '',
          }).catch(() => {});
        }
        await refreshStatus();
      } catch {
        // Keep current session state on transient auth refresh error
      }
    });
    return unsubscribe;
  }, []);

  const handleSignOut = async () => {
    try {
      await signOutFirebase();
    } catch {
      // ignore
    }
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    if (section === 'admin') setSection('home');
    await refreshStatus();
  };

  const navigate = (next: NavSection) => {
    setSection(next);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'chat', label: t.nav.chat, icon: MessageSquare },
    { id: 'music', label: t.nav.music, icon: Music },
    { id: 'video', label: t.nav.video, icon: Video },
    { id: 'images', label: t.nav.images, icon: ImageIcon },
    { id: 'library', label: t.nav.library, icon: BookOpen },
    { id: 'math', label: t.nav.math, icon: Calculator },
    { id: 'voice', label: t.nav.voice, icon: Mic },
    { id: 'translator', label: t.nav.translator, icon: Globe },
    { id: 'study', label: t.nav.study, icon: Layers },
    { id: 'community', label: t.nav.community, icon: Users },
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'settings', label: t.nav.settings, icon: Settings },
    ...(user?.role === 'admin' || adminNeedsSetup
      ? [{ id: 'admin' as NavSection, label: t.nav.admin, icon: Shield }]
      : []),
  ];

  const renderContent = () => {
    switch (section) {
      case 'home':
        return (
          <HomeView
            t={t}
            onNavigate={navigate}
            apiStatus={apiStatus}
            announcement={announcement}
          />
        );
      case 'chat':
        return (
          <AiChatView
            t={t}
            defaultLanguageName={languageName}
          />
        );
      case 'math':
        return (
          <MathHelperView
            t={t}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
            defaultLanguageName={languageName}
          />
        );
      case 'study':
        return (
          <StudyToolsView
            t={t}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
            defaultLanguageName={languageName}
          />
        );
      case 'translator':
        return <TranslatorView t={t} />;
      case 'voice':
        return <VoiceOverView t={t} />;
      case 'music':
        return (
          <MusicStudioView
            t={t}
            apiStatus={apiStatus}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
            defaultLanguageName={languageName}
          />
        );
      case 'images':
        return (
          <ImageStudioView
            t={t}
            apiStatus={apiStatus}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'video':
        return (
          <VideoStudioView
            t={t}
            apiStatus={apiStatus}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'library':
        return (
          <LibraryView
            t={t}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'community':
        return (
          <CommunityView
            t={t}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'dashboard':
        return (
          <DashboardView
            t={t}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'settings':
        return (
          <SettingsView
            t={t}
            theme={theme}
            onToggleTheme={setTheme}
            language={language}
            onChangeLanguage={setLanguage}
            user={user}
            onUserUpdated={setUser}
            onRequireAuth={() => setAuthOpen(true)}
          />
        );
      case 'admin':
        return (
          <AdminDashboardView
            user={user}
            adminNeedsSetup={adminNeedsSetup}
            onAdminAuthenticated={setUser}
            onRefreshGlobalStatus={refreshStatus}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <LogoMark className="w-7 h-7 shrink-0" />
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
          >
            KING WAY STUDY
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Free student access · No credits
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-snug mt-1">
            Believe in yourself. Keep learning.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full flex flex-col border-e border-slate-200 dark:border-slate-800">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <LogoMark className="w-6 h-6" />
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">KING WAY STUDY</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setSidebarOpen(false)}
                className="p-2 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:ps-60 flex flex-col min-h-screen min-w-0">
        {/* Clean 1-row Top Bar */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ms-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="lg:hidden flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              <LogoMark className="w-6 h-6" />
              <span>KING WAY STUDY</span>
            </button>
            <span className="hidden lg:block font-display text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
              {t.nav[section]}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Select website language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="hidden sm:inline-block text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 max-w-[120px] truncate"
                >
                  {user.name}
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.common.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                {t.common.signIn}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1">{renderContent()}</main>

        <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p>
              <span className="font-display font-semibold text-slate-800 dark:text-slate-200">KING WAY STUDY</span>
              {' · '}
              {t.tagline}
            </p>
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => navigate('library')} className="hover:text-blue-600">
                {t.nav.library}
              </button>
              <button type="button" onClick={() => navigate('community')} className="hover:text-blue-600">
                {t.nav.community}
              </button>
              <button type="button" onClick={() => navigate('settings')} className="hover:text-blue-600">
                {t.nav.settings}
              </button>
            </div>
          </div>
        </footer>
      </div>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        adminNeedsSetup={adminNeedsSetup}
        onAuthenticated={async (u) => {
          setUser(u);
          await refreshStatus();
        }}
      />
    </div>
  );
}
