import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Drum,
  Info,
  Music,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  BackingTrackPlayer,
  playSingleChord,
  type SynthTimbre,
  type TimeSignature,
} from '../../lib/musicSynth.ts';
import type { ApiStatusSummary, PublicUser } from '../../types.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface SongSection {
  label: string;
  lyrics: string;
  romanization: string;
  englishMeaning: string;
  melodyNote: string;
}

interface GeneratedSong {
  title: string;
  titleEnglish: string;
  language: string;
  direction: 'ltr' | 'rtl';
  style: string;
  mood: string;
  bpm: number;
  keySignature: string;
  timeSignature: TimeSignature;
  instruments: string[];
  chordProgression: string[];
  sections: SongSection[];
  musicalNotes: string;
  lyriaPrompt: string;
}

interface MusicStudioViewProps {
  t: TranslationPack;
  apiStatus: ApiStatusSummary | null;
  user: PublicUser | null;
  onRequireAuth: () => void;
  defaultLanguageName?: string;
}

const SONG_LANGUAGES = [
  'Pashto (پښتو)',
  'English',
  'Urdu (اردو)',
  'Dari (دری)',
  'Persian (فارسی)',
  'Arabic (العربية)',
  'Hindi (हिन्दी)',
  'Turkish (Türkçe)',
  'Spanish (Español)',
  'French (Français)',
  'German (Deutsch)',
  'Chinese (中文)',
  'Punjabi (پنجابی)',
  'Sindhi (سنڌي)',
  'Bengali (বাংলা)',
  'Portuguese (Português)',
  'Russian (Русский)',
  'Japanese (日本語)',
  'Korean (한국어)',
  'Italian (Italiano)',
  'Custom Language',
];

const MUSIC_STYLES = [
  'Traditional Pashto Folk (Rubab & Tabla)',
  'Pashto Attan Dance (6/8 Dhol & Rubab)',
  'Classic Pashto Tappa / Landay',
  'Urdu / Hindi Ghazal',
  'Devotional / Nasheed',
  'Arabic Oud Ballad',
  'Persian Classical',
  'Modern Acoustic Pop',
  'Educational Study Memory Song',
  'Inspirational Anthem',
  'Hip-Hop / Rap',
  'Calm Lullaby',
  'Lo-fi Chill Beats',
];

const MOODS = [
  'Uplifting & Warm',
  'Soulful & Nostalgic',
  'Joyful & Celebratory',
  'Peaceful & Reflective',
  'Inspiring & Courageous',
  'Romantic & Poetic',
  'Energetic & Rhythmic',
];

const INSPIRATION_CHIPS = [
  {
    label: 'Pashto Homeland & Mountains',
    language: 'Pashto (پښتو)',
    style: 'Traditional Pashto Folk (Rubab & Tabla)',
    mood: 'Soulful & Nostalgic',
    topic: 'A poetic song about the green mountains, spring rain, hospitality, and longing for home in Pashto.',
  },
  {
    label: 'Pashto Attan Celebration',
    language: 'Pashto (پښتو)',
    style: 'Pashto Attan Dance (6/8 Dhol & Rubab)',
    mood: 'Joyful & Celebratory',
    topic: 'An energetic joyful celebration song inviting friends to dance Attan under the stars with dhol and rubab.',
  },
  {
    label: 'Study & Dreams Anthem',
    language: 'Pashto (پښتو)',
    style: 'Inspirational Anthem',
    mood: 'Inspiring & Courageous',
    topic: 'An encouraging song for students studying late at night to build a brighter future through knowledge.',
  },
  {
    label: 'Urdu Learning Ghazal',
    language: 'Urdu (اردو)',
    style: 'Urdu / Hindi Ghazal',
    mood: 'Peaceful & Reflective',
    topic: 'A serene Urdu ghazal celebrating curiosity, hope, and the quiet light of learning.',
  },
  {
    label: 'English Science Song',
    language: 'English',
    style: 'Educational Study Memory Song',
    mood: 'Uplifting & Warm',
    topic: 'A catchy, easy-to-memorize song explaining the solar system and planets in order from the Sun.',
  },
];

function getTtsLangCode(langName: string): string {
  const lower = langName.toLowerCase();
  if (lower.includes('pashto')) return 'ps-AF';
  if (lower.includes('urdu')) return 'ur-PK';
  if (lower.includes('dari') || lower.includes('persian')) return 'fa-AF';
  if (lower.includes('arabic')) return 'ar-EG';
  if (lower.includes('hindi')) return 'hi-IN';
  if (lower.includes('turkish')) return 'tr-TR';
  if (lower.includes('spanish')) return 'es-ES';
  if (lower.includes('french')) return 'fr-FR';
  if (lower.includes('german')) return 'de-DE';
  if (lower.includes('chinese')) return 'zh-CN';
  return 'en-US';
}

export function MusicStudioView({
  t,
  apiStatus,
  user,
  onRequireAuth,
  defaultLanguageName,
}: MusicStudioViewProps) {
  const initialLang = defaultLanguageName?.toLowerCase().includes('pashto')
    ? 'Pashto (پښتو)'
    : 'Pashto (پښتو)';

  const [language, setLanguage] = useState(initialLang);
  const [customLanguage, setCustomLanguage] = useState('');
  const [style, setStyle] = useState(MUSIC_STYLES[0]);
  const [mood, setMood] = useState(MOODS[0]);
  const [length, setLength] = useState('Standard (2 verses + chorus)');
  const [rhythm, setRhythm] = useState('Auto');
  const [topic, setTopic] = useState('');

  const [song, setSong] = useState<GeneratedSong | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [renderNotice, setRenderNotice] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedLyrics, setCopiedLyrics] = useState(false);
  const [saved, setSaved] = useState(false);

  // Lyrics view toggles
  const [showRoman, setShowRoman] = useState(true);
  const [showMeaning, setShowMeaning] = useState(true);

  // Live Web Audio backing track synth state
  const playerRef = useRef<BackingTrackPlayer | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(96);
  const [timbre, setTimbre] = useState<SynthTimbre>('rubab');
  const [drumsEnabled, setDrumsEnabled] = useState(true);
  const [volume, setVolume] = useState(0.7);
  const [activeChordIdx, setActiveChordIdx] = useState(-1);
  const [activeBeatIdx, setActiveBeatIdx] = useState(-1);

  // Free Gemini TTS Spoken Poetry Recitation state
  const [reciting, setReciting] = useState(false);
  const [reciteError, setReciteError] = useState('');
  const [reciteAudioUrl, setReciteAudioUrl] = useState('');
  const [reciteVoice, setReciteVoice] = useState('Charon');

  useEffect(() => {
    return () => {
      playerRef.current?.stop();
      if (reciteAudioUrl) URL.revokeObjectURL(reciteAudioUrl);
    };
  }, [reciteAudioUrl]);

  useEffect(() => {
    playerRef.current?.updateOptions({ bpm, timbre, drumsEnabled, volume });
  }, [bpm, timbre, drumsEnabled, volume]);

  const stopPlayback = () => {
    playerRef.current?.stop();
    playerRef.current = null;
    setIsPlaying(false);
    setActiveChordIdx(-1);
    setActiveBeatIdx(-1);
  };

  const togglePlayback = () => {
    if (!song) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const player = new BackingTrackPlayer({
      chords: song.chordProgression,
      bpm,
      timeSignature: song.timeSignature || '4/4',
      timbre,
      drumsEnabled,
      volume,
      onStep: ({ chordIndex, beatIndex }) => {
        setActiveChordIdx(chordIndex);
        setActiveBeatIdx(beatIndex);
      },
    });
    playerRef.current = player;
    player.start();
    setIsPlaying(true);
  };

  const activeLanguage = language === 'Custom Language' ? customLanguage.trim() || 'Pashto (پښتو)' : language;

  const handleCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || loading) return;
    stopPlayback();
    setLoading(true);
    setError('');
    setSaved(false);
    setReciteError('');
    if (reciteAudioUrl) {
      URL.revokeObjectURL(reciteAudioUrl);
      setReciteAudioUrl('');
    }
    try {
      const res = await apiRequest<{ song: GeneratedSong }>('/api/ai/song', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          language: activeLanguage,
          style,
          mood,
          length,
          rhythm,
        }),
      });
      const created = res.song;
      setSong(created);
      setBpm(Math.max(58, Math.min(155, Number(created.bpm) || 96)));
      const lowerStyle = `${style} ${activeLanguage}`.toLowerCase();
      if (lowerStyle.includes('pashto') || lowerStyle.includes('rubab') || lowerStyle.includes('dari') || lowerStyle.includes('attan')) {
        setTimbre('rubab');
      } else if (lowerStyle.includes('lo-fi') || lowerStyle.includes('ambient') || lowerStyle.includes('lullaby')) {
        setTimbre('pad');
      } else if (lowerStyle.includes('acoustic') || lowerStyle.includes('ballad') || lowerStyle.includes('arabic')) {
        setTimbre('guitar');
      } else {
        setTimbre('piano');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compose your song right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckMusicApi = async () => {
    setRenderNotice('');
    try {
      const res = await fetch('/api/media/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, language: activeLanguage, style }),
      });
      const data = await res.json();
      setRenderNotice(data.message || t.common.requiresApi);
    } catch {
      setRenderNotice(t.common.requiresApi);
    }
  };

  const handleReciteLyrics = async () => {
    if (!song || reciting) return;
    setReciting(true);
    setReciteError('');
    try {
      const lyricsText = [
        song.title,
        ...song.sections.slice(0, 4).map((s) => s.lyrics),
      ].join('\n\n').slice(0, 2200);

      const res = await apiRequest<{ audioBase64: string; mimeType: string }>('/api/ai/voice', {
        method: 'POST',
        body: JSON.stringify({
          text: lyricsText,
          voice: reciteVoice,
          language: getTtsLangCode(song.language || activeLanguage),
          style: 'Expressive, poetic, warm rhythmic recital with gentle pauses between lines',
        }),
      });
      const byteStr = atob(res.audioBase64);
      const bytes = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
      const blob = new Blob([bytes], { type: res.mimeType || 'audio/wav' });
      if (reciteAudioUrl) URL.revokeObjectURL(reciteAudioUrl);
      setReciteAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setReciteError(err instanceof Error ? err.message : 'Unable to generate spoken recitation right now.');
    } finally {
      setReciting(false);
    }
  };

  const formatSongSheet = (s: GeneratedSong): string => {
    const header = [
      `${s.title} (${s.titleEnglish})`,
      `Language: ${s.language} | Style: ${s.style} | Mood: ${s.mood}`,
      `Key: ${s.keySignature} | Tempo: ${s.bpm} BPM | Rhythm: ${s.timeSignature}`,
      `Chords: ${s.chordProgression.join(' - ')}`,
      `Instruments: ${s.instruments.join(', ')}`,
      '',
    ].join('\n');

    const body = s.sections
      .map((sec) => {
        const parts = [`[${sec.label}]`, sec.lyrics];
        if (sec.romanization) parts.push(`Romanization:\n${sec.romanization}`);
        if (sec.englishMeaning) parts.push(`Meaning: ${sec.englishMeaning}`);
        if (sec.melodyNote) parts.push(`Note: ${sec.melodyNote}`);
        return parts.join('\n');
      })
      .join('\n\n');

    return `${header}\n${body}\n\nArrangement Notes:\n${s.musicalNotes}\n\nAI Music Prompt:\n${s.lyriaPrompt}`;
  };

  const downloadSongSheet = () => {
    if (!song) return;
    const blob = new Blob([formatSongSheet(song)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `king-way-study-song-${song.language.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!song) return;
    await apiRequest('/api/projects', {
      method: 'POST',
      body: JSON.stringify({
        type: 'song',
        title: `Song: ${song.titleEnglish || song.title}`.slice(0, 120),
        content: formatSongSheet(song),
        meta: {
          language: song.language,
          style: song.style,
          bpm: song.bpm,
          keySignature: song.keySignature,
        },
      }),
    });
    setSaved(true);
  };

  const beatsCount = song?.timeSignature === '6/8' ? 6 : song?.timeSignature === '3/4' ? 3 : 4;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <Music className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t.nav.music}
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Compose original songs, lyrics, chords & live backing rhythms in Pashto (پښتو) and all world languages · Free-tier Gemini + Live Browser Synth
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="font-semibold">
            {apiStatus?.music.configured
              ? 'An AI vocal music provider is connected.'
              : 'Full AI vocal song rendering (Lyria 4) is disabled in Free Tier mode.'}
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            Programmatic sung-audio generation via Lyria 4 requires a billing-enabled API key. To keep KING WAY STUDY free for students, you can compose authentic multilingual & Pashto lyrics, chords, and arrangements below, play the live backing rhythm & Rubab-style chord synthesizer directly in your browser, hear a spoken poetry recitation via free Gemini TTS, or copy the ready-made prompt into an AI music generator.
          </p>
        </div>
      </div>

      {/* Inspiration Starter Presets */}
      <div className="flex flex-wrap gap-2">
        {INSPIRATION_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => {
              setLanguage(chip.language);
              setStyle(chip.style);
              setMood(chip.mood);
              setTopic(chip.topic);
            }}
            className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-500 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleCompose} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Song Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {SONG_LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          {language === 'Custom Language' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Enter Any Language
              </label>
              <input
                type="text"
                required
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="e.g., Balochi, Swahili, Kurdish, Uzbek..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Musical Style
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {MUSIC_STYLES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Mood
            </label>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {MOODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Song Length
            </label>
            <select
              value={length}
              onChange={(e) => setLength(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option>Short (1 verse + chorus)</option>
              <option>Standard (2 verses + chorus)</option>
              <option>Full (3 verses + chorus + bridge + outro)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Rhythm / Time Signature
            </label>
            <select
              value={rhythm}
              onChange={(e) => setRhythm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="Auto">Auto (match style)</option>
              <option value="6/8 (Pashto Folk / Attan)">6/8 (Pashto Folk / Attan)</option>
              <option value="4/4 (Modern / Pop / Study)">4/4 (Modern / Pop / Study)</option>
              <option value="3/4 (Ballad / Waltz)">3/4 (Ballad / Waltz)</option>
            </select>
          </div>
        </div>

        <textarea
          rows={3}
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Describe your song idea, story, or topic (e.g., A warm Pashto song about spring flowers in Swat and Peshawar, friendship, and hopeful student dreams)..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading || !topic.trim()}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {loading ? 'Composing Song & Music...' : 'Compose Song & Music'}
          </button>
          <button
            type="button"
            onClick={handleCheckMusicApi}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Render Full Vocal Song (Check API)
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

      {song && (
        <div className="space-y-6">
          {/* Header & Actions */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1 min-w-0">
                <h2
                  dir={song.direction}
                  className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-snug"
                >
                  {song.title}
                </h2>
                <p className="text-sm text-indigo-700 dark:text-indigo-300 font-medium">
                  {song.titleEnglish} · {song.language}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {song.style} · {song.mood} · Key: <span className="font-mono text-slate-800 dark:text-slate-200">{song.keySignature}</span> · {song.timeSignature} · {song.bpm} BPM
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={downloadSongSheet}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.common.download}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(formatSongSheet(song));
                    setCopiedLyrics(true);
                    setTimeout(() => setCopiedLyrics(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                >
                  {copiedLyrics ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLyrics ? t.common.copied : t.common.copy}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{saved ? t.common.saved : t.common.save}</span>
                </button>
              </div>
            </div>

            {/* Live Browser Backing Track & Chord Synthesizer */}
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Live Backing Music & Chord Synth (Browser Web Audio)
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Real-time instrumental backing loop synced to {song.keySignature} and {song.timeSignature}. Click any chord to audition it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={togglePlayback}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                    isPlaying ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{isPlaying ? 'Stop Music' : 'Play Backing Music'}</span>
                </button>
              </div>

              {/* Chord Progression Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {song.chordProgression.map((chord, idx) => (
                  <button
                    key={`${chord}-${idx}`}
                    type="button"
                    onClick={() => playSingleChord(chord, timbre, volume)}
                    className={`min-w-[68px] rounded-lg border px-3 py-2 text-center font-mono text-sm font-semibold transition-all ${
                      activeChordIdx === idx && isPlaying
                        ? 'border-indigo-600 bg-indigo-600 text-white scale-105 shadow-sm'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:border-indigo-500'
                    }`}
                  >
                    {chord}
                  </button>
                ))}
                <div className="ms-auto flex items-center gap-1.5" aria-label="Beat indicator">
                  {Array.from({ length: beatsCount }).map((_, b) => (
                    <span
                      key={b}
                      className={`h-2.5 w-2.5 rounded-full transition-colors ${
                        activeBeatIdx === b && isPlaying
                          ? b === 0 ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-indigo-400'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Synth Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-indigo-200/70 dark:border-indigo-900/60 text-xs">
                <label className="flex flex-col gap-1 text-slate-700 dark:text-slate-300">
                  <span>Instrument Voice</span>
                  <select
                    value={timbre}
                    onChange={(e) => setTimbre(e.target.value as SynthTimbre)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="rubab">Rubab / Folk Pluck</option>
                    <option value="guitar">Acoustic Guitar</option>
                    <option value="piano">Soft Piano</option>
                    <option value="pad">Ambient Pad</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-slate-700 dark:text-slate-300">
                  <span>Tempo: <strong className="font-mono tabular-nums">{bpm} BPM</strong></span>
                  <input
                    type="range"
                    min={58}
                    max={155}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="mt-1.5"
                  />
                </label>

                <label className="flex flex-col gap-1 text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    {volume > 0 ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    Volume: <strong className="font-mono tabular-nums">{Math.round(volume * 100)}%</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="mt-1.5"
                  />
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setDrumsEnabled((prev) => !prev)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      drumsEnabled
                        ? 'border-indigo-500 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Drum className="w-3.5 h-3.5" />
                    <span>{drumsEnabled ? 'Tabla / Dhol Rhythm: On' : 'Rhythm: Off'}</span>
                  </button>
                </div>
              </div>

              {song.instruments.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Suggested arrangement: <span className="font-medium text-slate-800 dark:text-slate-200">{song.instruments.join(' · ')}</span>
                </p>
              )}
            </div>

            {/* Spoken Poetry Recitation (Free Gemini TTS) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Listen to Lyrics Recitation (Free Gemini TTS — Spoken Poetry)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generates natural spoken recitation of your lyrics as downloadable WAV audio (not sung vocals).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Recitation voice"
                    value={reciteVoice}
                    onChange={(e) => setReciteVoice(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="Charon">Charon (Deep Male)</option>
                    <option value="Puck">Puck (Warm Male)</option>
                    <option value="Kore">Kore (Clear Female)</option>
                    <option value="Zephyr">Zephyr (Gentle Female)</option>
                    <option value="Fenrir">Fenrir (Crisp Male)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleReciteLyrics}
                    disabled={reciting}
                    className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    {reciting ? 'Generating Voice...' : 'Recite Lyrics'}
                  </button>
                </div>
              </div>
              {reciteError && (
                <p className="text-xs text-red-600 dark:text-red-400">{reciteError}</p>
              )}
              {reciteAudioUrl && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                  <audio src={reciteAudioUrl} controls className="w-full" />
                  <a
                    href={reciteAudioUrl}
                    download="king-way-study-lyrics-recitation.wav"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>WAV</span>
                  </a>
                </div>
              )}
            </div>

            {/* Lyrics Display Controls */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showRoman} onChange={(e) => setShowRoman(e.target.checked)} />
                <span>Show Romanization / Pronunciation</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showMeaning} onChange={(e) => setShowMeaning(e.target.checked)} />
                <span>Show English Meaning</span>
              </label>
            </div>

            {/* Song Sections */}
            <div className="space-y-4">
              {song.sections.map((section, idx) => (
                <div
                  key={`${section.label}-${idx}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 sm:p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                      {section.label}
                    </span>
                    <span className="text-xs italic text-slate-500 dark:text-slate-400">
                      {section.melodyNote}
                    </span>
                  </div>

                  <p
                    dir={song.direction}
                    className="text-lg sm:text-xl font-medium text-slate-900 dark:text-white leading-loose whitespace-pre-line"
                  >
                    {section.lyrics}
                  </p>

                  {showRoman && section.romanization && (
                    <p className="text-sm text-indigo-700 dark:text-indigo-300 leading-relaxed whitespace-pre-line pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      {section.romanization}
                    </p>
                  )}

                  {showMeaning && section.englishMeaning && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      <span className="font-semibold">Meaning:</span> {section.englishMeaning}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Musical Notes & External AI Music Prompt */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Arrangement & Melody Notes
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {song.musicalNotes}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Ready Prompt for AI Music Generators
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(song.lyriaPrompt);
                        setCopiedPrompt(true);
                        setTimeout(() => setCopiedPrompt(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedPrompt ? t.common.copied : t.common.copy}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {song.lyriaPrompt}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
