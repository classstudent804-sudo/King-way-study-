import { useEffect, useRef, useState } from 'react';
import { Download, AlertCircle, Upload, Copy, Check } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { TranslationPack } from '../../lib/i18n.ts';

interface VoiceOverViewProps {
  t: TranslationPack;
}

const VOICES = [
  { id: 'Kore', label: 'Kore — Clear Female Narrator' },
  { id: 'Zephyr', label: 'Zephyr — Warm Female Guide' },
  { id: 'Puck', label: 'Puck — Friendly Male Educator' },
  { id: 'Charon', label: 'Charon — Deep Male Documentary' },
  { id: 'Fenrir', label: 'Fenrir — Crisp Male Instructor' },
];

const TTS_LANGS = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'ps-AF', label: 'Pashto (پښتو)' },
  { code: 'ur-PK', label: 'Urdu (اردو)' },
  { code: 'fa-AF', label: 'Dari / Persian (فارسی)' },
  { code: 'ar-EG', label: 'Arabic (العربية)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'tr-TR', label: 'Turkish (Türkçe)' },
  { code: 'fr-FR', label: 'French (Français)' },
  { code: 'es-ES', label: 'Spanish (Español)' },
  { code: 'de-DE', label: 'German (Deutsch)' },
  { code: 'zh-CN', label: 'Chinese (中文)' },
];

export function VoiceOverView({ t }: VoiceOverViewProps) {
  const [tab, setTab] = useState<'tts' | 'stt'>('tts');
  const [text, setText] = useState('');
  const [voice, setVoice] = useState('Kore');
  const [language, setLanguage] = useState('en-US');
  const [style, setStyle] = useState('Clear, calm, natural educational narrator');
  const [speed, setSpeed] = useState(1);
  const [audioUrl, setAudioUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);

  // Transcription state
  const [transcript, setTranscript] = useState('');
  const [fileName, setFileName] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, audioUrl]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ audioBase64: string; mimeType: string }>('/api/ai/voice', {
        method: 'POST',
        body: JSON.stringify({ text, voice, language, style }),
      });
      const byteStr = atob(res.audioBase64);
      const bytes = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
      const blob = new Blob([bytes], { type: res.mimeType || 'audio/wav' });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate audio right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setError('Please upload an audio clip smaller than 4.5 MB.');
      return;
    }
    setFileName(file.name);
    setLoading(true);
    setError('');
    setTranscript('');
    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ transcript: string }>('/api/ai/transcribe', {
        method: 'POST',
        body: JSON.stringify({ base64Audio, mimeType: file.type || 'audio/mp3' }),
      });
      setTranscript(res.transcript);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{t.nav.voice}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Google Gemini TTS & Speech-to-Text · Open student access
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => { setTab('tts'); setError(''); }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'tts' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Text to Speech
          </button>
          <button
            type="button"
            onClick={() => { setTab('stt'); setError(''); }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'stt' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Transcribe Audio
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'tts' ? (
        <form onSubmit={handleSynthesize} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Voice Persona</label>
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {TTS_LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Delivery Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option>Clear, calm, natural educational narrator</option>
                <option>Warm, encouraging teacher speaking slowly</option>
                <option>Crisp documentary storyteller</option>
                <option>Friendly podcast host explaining a concept</option>
              </select>
            </div>
          </div>

          <textarea
            rows={6}
            required
            maxLength={2500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write or paste your lesson narration, presentation script, or study notes to convert into natural speech..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/40"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <span>Playback Speed:</span>
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-32"
              />
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">{speed.toFixed(2)}×</span>
            </label>

            <button
              type="submit"
              disabled={loading || !text.trim()}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              {loading ? 'Synthesizing Audio...' : 'Generate Natural Voice Over'}
            </button>
          </div>

          {audioUrl && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">Audio Ready</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">High-clarity 24kHz WAV generated via Google Gemini TTS</p>
                </div>
                <a
                  href={audioUrl}
                  download={`king-way-study-${voice.toLowerCase()}.wav`}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.common.download} WAV</span>
                </a>
              </div>
              <audio ref={audioRef} src={audioUrl} controls className="w-full" />
            </div>
          )}
        </form>
      ) : (
        <div className="space-y-5">
          <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center cursor-pointer hover:border-blue-500 transition-colors">
            <Upload className="w-7 h-7 text-blue-600 dark:text-blue-400 mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {fileName ? `Selected: ${fileName}` : 'Upload lecture or voice memo audio'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Supports MP3, WAV, M4A, or WebM up to 4.5 MB · Transcribed by Google Gemini
            </p>
            <input type="file" accept="audio/*" onChange={handleFileChange} className="hidden" />
          </label>

          {loading && <p className="text-sm text-slate-500 dark:text-slate-400">Transcribing audio...</p>}

          {transcript && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Transcript</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(transcript);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t.common.copied : t.common.copy}</span>
                </button>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{transcript}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
