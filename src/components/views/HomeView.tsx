import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Globe,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Mic,
  Music,
  Users,
  Video,
  Check,
  Info,
} from 'lucide-react';
import type { ApiStatusSummary, NavSection } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface HomeViewProps {
  t: TranslationPack;
  onNavigate: (section: NavSection) => void;
  apiStatus: ApiStatusSummary | null;
  announcement: string;
}

const HERO_IMAGE = '/src/assets/images/hero_king_way_study_1797784654081.jpg';

export function HomeView({ t, onNavigate, apiStatus, announcement }: HomeViewProps) {
  const [heroError, setHeroError] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState(0);

  const workspaces: {
    id: NavSection;
    title: string;
    desc: string;
    tier: string;
    access: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'chat',
      title: t.nav.chat,
      desc: 'Homework help, concept explanations, writing guidance, and research dialogue in your language.',
      tier: 'Free Tier · Gemini',
      access: 'Open Access',
      icon: MessageSquare,
    },
    {
      id: 'math',
      title: t.nav.math,
      desc: 'Step-by-step algebra, calculus, geometry, trigonometry, statistics, and practice sets.',
      tier: 'Free Tier · Gemini',
      access: 'Open Access',
      icon: Calculator,
    },
    {
      id: 'study',
      title: t.nav.study,
      desc: 'Notes maker, essay assistant, summarizer, interactive quizzes, flashcards, grammar, and planner.',
      tier: 'Free Tier · Gemini',
      access: 'Open Access',
      icon: Layers,
    },
    {
      id: 'translator',
      title: t.nav.translator,
      desc: 'Auto-detect language, natural translations, phonetic pronunciation, and tone guidance.',
      tier: 'Free Tier · Gemini',
      access: 'Open Access',
      icon: Globe,
    },
    {
      id: 'voice',
      title: t.nav.voice,
      desc: 'Natural text-to-speech narration with downloadable WAV audio and speech-to-text transcription.',
      tier: 'Free Tier · Gemini TTS',
      access: 'Open Access',
      icon: Mic,
    },
    {
      id: 'music',
      title: t.nav.music,
      desc: 'Compose songs, lyrics & chords in Pashto and all languages with a live backing synth and spoken recitation.',
      tier: apiStatus?.music.configured ? 'Provider Configured' : 'Lyrics & Synth Free · Lyria Paid',
      access: apiStatus?.music.configured ? 'Provider Ready' : 'Lyrics & Synth Free',
      icon: Music,
    },
    {
      id: 'library',
      title: t.nav.library,
      desc: 'Open-access textbooks across science, math, CS, literature, history, languages, and technology.',
      tier: 'Always Free · Open Access',
      access: 'Always Free',
      icon: BookOpen,
    },
    {
      id: 'images',
      title: t.nav.images,
      desc: 'Educational visual prompt studio with Gemini plus status check for third-party image APIs.',
      tier: apiStatus?.image.configured ? 'Provider Configured' : 'Prompt Free · Render API Required',
      access: apiStatus?.image.configured ? 'Provider Ready' : 'Prompt Free',
      icon: ImageIcon,
    },
    {
      id: 'video',
      title: t.nav.video,
      desc: 'Scene-by-scene educational video scripts & storyboards plus video provider readiness check.',
      tier: apiStatus?.video.configured ? 'Provider Configured' : 'Script Free · Render API Required',
      access: apiStatus?.video.configured ? 'Provider Ready' : 'Script Free',
      icon: Video,
    },
    {
      id: 'community',
      title: t.nav.community,
      desc: 'Safe moderated student discussion board to ask questions, share tips, and support peers.',
      tier: 'Always Free',
      access: 'Always Free',
      icon: Users,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-12">
      {announcement && (
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 text-sm text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="truncate">{announcement}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            {t.nav.dashboard} →
          </button>
        </div>
      )}

      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400 tracking-wide mb-3">
            {t.quotes[quoteIdx % t.quotes.length]}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] text-balance">
            {t.hero.headline}
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            {t.hero.subheadline}
          </p>
          <p className="mt-3 text-sm font-medium text-indigo-700 dark:text-indigo-300">
            {t.tagline}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              <span>{t.hero.primaryCta}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <span>{t.hero.secondaryCta}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuoteIdx((n) => (n + 1) % t.quotes.length)}
            className="mt-5 self-start text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            Next encouragement quote →
          </button>
        </div>

        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[260px] lg:min-h-[360px]">
          {!heroError ? (
            <img
              src={HERO_IMAGE}
              alt="Peaceful sunlit university study hall at King Way Study"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-950 flex flex-col items-center justify-center p-8 text-center text-white">
              <BookOpen className="w-10 h-10 text-amber-400 mb-3" />
              <p className="font-display text-lg font-semibold">King Way Study</p>
              <p className="text-sm text-blue-200 mt-1">{t.tagline}</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-5 sm:p-6 text-white">
            <p className="text-sm font-medium">“Create, Learn, Explore and Grow!”</p>
            <p className="text-xs text-slate-200 mt-1">
              Open to students worldwide · 9 languages including Pashto (RTL)
            </p>
          </div>
        </div>
      </section>

      {/* Clean 4-column summary row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rtl:lg:divide-x-reverse">
        <div className="py-5 px-4 first:ps-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Student Access</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
            No Credits
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Primary AI Engine</p>
          <p className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
            {apiStatus?.gemini.configured ? 'Google Gemini Active' : 'Setup Required'}
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Provider Mode</p>
          <p className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
            Free Tier Quotas
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open Library & Tools</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            9 Languages
          </p>
        </div>
      </section>

      {/* Workspaces Directory */}
      <section>
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Explore Learning Workspaces
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Use all available AI tools without internal credits, with honest API availability status.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaces.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group text-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {item.access}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{item.tier}</span>
                  <span className="font-medium text-blue-600 dark:text-blue-400">{t.common.openTool} →</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Free Learning For Everyone */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="max-w-2xl mb-6">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mb-2">
            Your dreams deserve a chance
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance">
            {t.freeSectionTitle}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.freeSectionSub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
              Included Free on King Way Study
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {[
                'AI Chat Assistant powered by Google Gemini free tier',
                'Step-by-step Mathematics Helper & practice question generator',
                'Full 8-in-1 Study Tools (Notes, Essays, Summaries, Quizzes, Flashcards, Grammar, Research, Planner)',
                'Universal Translator across 16+ world languages with pronunciation guides',
                'Voice Over Studio (Gemini TTS) & Speech-to-Text transcription',
                'Complete Digital Student Library with legally open-access books',
                'Moderated Student Community discussion boards',
                'No internal credit limits—subject only to external API provider free-tier quotas',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
              Optional Third-Party / Paid Media Services
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
              To keep this platform free and transparent for students, media generation models that require paid billing are never activated automatically without administrator approval.
            </p>
            <div className="space-y-3 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">AI Image Rendering</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {apiStatus?.image.configured ? 'Active Provider' : 'Optional Paid API'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">AI Video Rendering</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {apiStatus?.video.configured ? 'Active Provider' : 'Optional Paid API'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">AI Vocal Song Rendering</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {apiStatus?.music.configured ? 'Active Provider' : 'Optional Paid API (Lyria 4)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">Lyrics, Chords, Synth, Prompts & Scripts</span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Included Free</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
