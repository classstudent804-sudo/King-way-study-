export type SynthTimbre = 'rubab' | 'guitar' | 'piano' | 'pad';
export type TimeSignature = '4/4' | '6/8' | '3/4';

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Parse a standard chord symbol (e.g. "Dm", "Bb", "F#m7", "Asus4", "Cmaj7")
 * into MIDI pitches centered around a warm mid-low register.
 */
export function parseChordToMidi(symbol: string): number[] {
  const cleaned = (symbol || 'C').trim().split('/')[0];
  const match = cleaned.match(/^([A-G][#b]?)(.*)$/);
  if (!match) return [50, 53, 57, 62]; // Fallback D minor
  const rootName = match[1];
  const quality = match[2].toLowerCase();
  const semitone = NOTE_SEMITONES[rootName] ?? 0;
  const bass = 48 + semitone; // C3..B3

  let intervals = [0, 4, 7]; // Major triad
  if (quality.startsWith('dim') || quality.startsWith('°')) {
    intervals = [0, 3, 6];
  } else if (quality.startsWith('aug') || quality.startsWith('+')) {
    intervals = [0, 4, 8];
  } else if (quality.startsWith('sus2')) {
    intervals = [0, 2, 7];
  } else if (quality.startsWith('sus4') || quality === 'sus') {
    intervals = [0, 5, 7];
  } else if (quality.startsWith('m7') || quality.startsWith('min7')) {
    intervals = [0, 3, 7, 10];
  } else if (quality.startsWith('maj7')) {
    intervals = [0, 4, 7, 11];
  } else if (quality.startsWith('m') && !quality.startsWith('maj')) {
    intervals = [0, 3, 7];
  } else if (quality.includes('7')) {
    intervals = [0, 4, 7, 10];
  }

  const voicing = [bass - 12, ...intervals.map((i) => bass + i)];
  // Add an upper octave shimmer for plucked folk instruments
  voicing.push(bass + 12 + (intervals[1] ?? 7));
  return voicing;
}

function getSharedContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  return new AudioCtx();
}

function triggerNote(
  ctx: AudioContext,
  master: GainNode,
  freq: number,
  startTime: number,
  duration: number,
  timbre: SynthTimbre,
  velocity = 0.25,
) {
  if (timbre === 'rubab' || timbre === 'guitar') {
    const osc = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = timbre === 'rubab' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(freq * (timbre === 'rubab' ? 2 : 1.002), startTime);

    filter.type = 'lowpass';
    const peakCutoff = timbre === 'rubab' ? Math.min(2800, freq * 6.5) : Math.min(2200, freq * 5);
    filter.frequency.setValueAtTime(peakCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), startTime + duration * 0.85);
    filter.Q.setValueAtTime(timbre === 'rubab' ? 2.4 : 0.9, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(velocity, startTime + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(timbre === 'rubab' ? 0.32 : 0.2, startTime);

    osc.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    osc.start(startTime);
    oscHarm.start(startTime);
    osc.stop(startTime + duration + 0.04);
    oscHarm.stop(startTime + duration + 0.04);
    return;
  }

  if (timbre === 'piano') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, startTime);
    filter.frequency.exponentialRampToValueAtTime(420, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(velocity * 0.9, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
    return;
  }

  // Warm ambient pad
  const osc = ctx.createOscillator();
  const oscDetune = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, startTime);
  oscDetune.type = 'triangle';
  oscDetune.frequency.setValueAtTime(freq * 1.003, startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(950, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(velocity * 0.45, startTime + Math.min(0.35, duration * 0.35));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 1.05);

  osc.connect(filter);
  oscDetune.connect(filter);
  filter.connect(gain);
  gain.connect(master);

  osc.start(startTime);
  oscDetune.start(startTime);
  osc.stop(startTime + duration + 0.12);
  oscDetune.stop(startTime + duration + 0.12);
}

function triggerPercussion(
  ctx: AudioContext,
  master: GainNode,
  kind: 'bayan' | 'dayan' | 'shaker',
  startTime: number,
  velocity = 0.28,
) {
  if (kind === 'bayan') {
    // Deep tabla / dhol bass pulse
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, startTime);
    osc.frequency.exponentialRampToValueAtTime(52, startTime + 0.14);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(velocity * 1.15, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);
    osc.connect(gain);
    gain.connect(master);
    osc.start(startTime);
    osc.stop(startTime + 0.26);
    return;
  }

  if (kind === 'dayan') {
    // Tuned bright tabla/mangey stroke
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, startTime);
    osc.frequency.exponentialRampToValueAtTime(210, startTime + 0.07);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(velocity * 0.65, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(startTime);
    osc.stop(startTime + 0.12);
    return;
  }

  // Soft shaker / high percussion burst
  const bufferSize = Math.floor(ctx.sampleRate * 0.045);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(4800, startTime);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(velocity * 0.22, startTime);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  noise.start(startTime);
}

export function playSingleChord(symbol: string, timbre: SynthTimbre = 'rubab', volume = 0.65): void {
  const ctx = getSharedContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.05, Math.min(1, volume)) * 0.6, ctx.currentTime);
  master.connect(ctx.destination);

  const notes = parseChordToMidi(symbol);
  const now = ctx.currentTime + 0.01;
  notes.forEach((midi, idx) => {
    triggerNote(ctx, master, midiToFreq(midi), now + idx * 0.045, 1.35, timbre, idx === 0 ? 0.3 : 0.18);
  });

  window.setTimeout(() => {
    void ctx.close().catch(() => {});
  }, 1800);
}

export interface BackingTrackOptions {
  chords: string[];
  bpm: number;
  timeSignature: TimeSignature;
  timbre: SynthTimbre;
  drumsEnabled: boolean;
  volume: number;
  onStep: (state: { chordIndex: number; beatIndex: number; totalBeats: number }) => void;
}

export class BackingTrackPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timerId: number | null = null;
  private options: BackingTrackOptions;
  private chordIdx = 0;
  private beatIdx = 0;
  private running = false;

  constructor(options: BackingTrackOptions) {
    this.options = options;
  }

  public updateOptions(partial: Partial<BackingTrackOptions>): void {
    this.options = { ...this.options, ...partial };
    if (this.master && this.ctx && typeof partial.volume === 'number') {
      this.master.gain.setTargetAtTime(Math.max(0.02, Math.min(1, partial.volume)) * 0.65, this.ctx.currentTime, 0.04);
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    const ctx = getSharedContext();
    if (!ctx) return;
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.master = ctx.createGain();
    this.master.gain.setValueAtTime(Math.max(0.02, Math.min(1, this.options.volume)) * 0.65, ctx.currentTime);
    this.master.connect(ctx.destination);

    this.chordIdx = 0;
    this.beatIdx = 0;
    this.running = true;
    this.tick();
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.master = null;
    }
  }

  private getBeatsPerBar(): number {
    if (this.options.timeSignature === '6/8') return 6;
    if (this.options.timeSignature === '3/4') return 3;
    return 4;
  }

  private getStepMs(): number {
    const safeBpm = Math.max(55, Math.min(165, this.options.bpm || 96));
    if (this.options.timeSignature === '6/8') {
      // Dotted-quarter pulse ≈ BPM, so each eighth-note step is (60000 / bpm) / 2
      return (60_000 / safeBpm) / 2;
    }
    return 60_000 / safeBpm;
  }

  private tick = (): void => {
    if (!this.running || !this.ctx || !this.master) return;
    const chords = this.options.chords.length > 0 ? this.options.chords : ['Dm', 'C', 'Bb', 'A'];
    const totalBeats = this.getBeatsPerBar();
    const currentChord = chords[this.chordIdx % chords.length];
    const midiNotes = parseChordToMidi(currentChord);
    const now = this.ctx.currentTime + 0.015;
    const stepSec = this.getStepMs() / 1000;
    const { timbre, drumsEnabled, timeSignature } = this.options;

    this.options.onStep({
      chordIndex: this.chordIdx % chords.length,
      beatIndex: this.beatIdx,
      totalBeats,
    });

    // Harmony & plucked melody pattern
    if (this.beatIdx === 0) {
      if (timbre === 'pad') {
        midiNotes.slice(0, 4).forEach((m) => {
          triggerNote(this.ctx!, this.master!, midiToFreq(m), now, stepSec * totalBeats * 0.98, 'pad', 0.22);
        });
      } else {
        midiNotes.forEach((m, idx) => {
          triggerNote(this.ctx!, this.master!, midiToFreq(m), now + idx * 0.032, stepSec * 2.2, timbre, idx === 0 ? 0.3 : 0.16);
        });
      }
    } else if (timbre !== 'pad') {
      const patternIdx = this.beatIdx % midiNotes.length;
      const note = midiNotes[patternIdx];
      triggerNote(this.ctx, this.master, midiToFreq(note), now, stepSec * 1.15, timbre, 0.18);
      if (timeSignature === '6/8' && (this.beatIdx === 3 || this.beatIdx === 5)) {
        const highNote = midiNotes[midiNotes.length - 1];
        triggerNote(this.ctx, this.master, midiToFreq(highNote), now, stepSec * 0.9, timbre, 0.13);
      }
    }

    // Authentic rhythmic percussion (Tabla/Dhol-inspired)
    if (drumsEnabled) {
      if (timeSignature === '6/8') {
        // Classic Pashto folk / Attan swaying 6/8 groove
        if (this.beatIdx === 0) triggerPercussion(this.ctx, this.master, 'bayan', now, 0.34);
        if (this.beatIdx === 2) triggerPercussion(this.ctx, this.master, 'dayan', now, 0.26);
        if (this.beatIdx === 3) triggerPercussion(this.ctx, this.master, 'bayan', now, 0.28);
        if (this.beatIdx === 4) triggerPercussion(this.ctx, this.master, 'dayan', now, 0.22);
        if (this.beatIdx === 5) triggerPercussion(this.ctx, this.master, 'shaker', now, 0.24);
      } else if (timeSignature === '3/4') {
        if (this.beatIdx === 0) triggerPercussion(this.ctx, this.master, 'bayan', now, 0.3);
        else triggerPercussion(this.ctx, this.master, 'dayan', now, 0.2);
      } else {
        if (this.beatIdx === 0 || this.beatIdx === 2) triggerPercussion(this.ctx, this.master, 'bayan', now, 0.3);
        if (this.beatIdx === 1 || this.beatIdx === 3) triggerPercussion(this.ctx, this.master, 'dayan', now, 0.24);
        triggerPercussion(this.ctx, this.master, 'shaker', now, 0.18);
      }
    }

    this.beatIdx += 1;
    if (this.beatIdx >= totalBeats) {
      this.beatIdx = 0;
      this.chordIdx = (this.chordIdx + 1) % chords.length;
    }

    this.timerId = window.setTimeout(this.tick, this.getStepMs());
  };
}
