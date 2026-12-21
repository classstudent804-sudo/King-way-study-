import { GoogleGenAI } from '@google/genai';

const hasGeminiKey = () => Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0 && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');

let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;
let cachedKey = '';

function ensureClients() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!hasGeminiKey()) {
    return { ai: null, audioAi: null };
  }
  if (cachedAi && cachedAudioAi && cachedKey === key) {
    return { ai: cachedAi, audioAi: cachedAudioAi };
  }
  cachedKey = key;
  cachedAi = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 45000,
    },
  });
  cachedAudioAi = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 45000,
    },
  });
  return { ai: cachedAi, audioAi: cachedAudioAi };
}

export interface ApiStatusSummary {
  gemini: {
    configured: boolean;
    textModel: string;
    ttsModel: string;
    transcribeModel: string;
    tier: 'free-tier';
  };
  image: {
    configured: boolean;
    provider: string;
    requiresPaidOrCustom: boolean;
    message: string;
  };
  video: {
    configured: boolean;
    provider: string;
    requiresPaidOrCustom: boolean;
    message: string;
  };
  music: {
    configured: boolean;
    provider: string;
    requiresPaidOrCustom: boolean;
    message: string;
  };
  voice: {
    configured: boolean;
    provider: string;
    model: string;
  };
  transcribe: {
    configured: boolean;
    provider: string;
    model: string;
  };
}

export function getApiStatus(textModel = 'gemini-helium', ttsModel = 'gemini-3.8-flash-lite-tts', transcribeModel = 'gemini-3.5-transcribe'): ApiStatusSummary {
  const geminiReady = hasGeminiKey();
  const imageCustomReady = Boolean(process.env.IMAGE_API_URL && process.env.IMAGE_API_KEY);
  const videoCustomReady = Boolean(process.env.VIDEO_API_URL && process.env.VIDEO_API_KEY);
  const musicCustomReady = Boolean(process.env.MUSIC_API_URL && process.env.MUSIC_API_KEY);
  const paidGeminiMedia = process.env.ENABLE_PAID_GEMINI_MEDIA === 'true' && geminiReady;

  return {
    gemini: {
      configured: geminiReady,
      textModel,
      ttsModel,
      transcribeModel,
      tier: 'free-tier',
    },
    image: {
      configured: imageCustomReady || paidGeminiMedia,
      provider: imageCustomReady
        ? 'Custom Image Provider'
        : paidGeminiMedia
        ? 'Gemini Paid Media Tier'
        : 'Not Configured',
      requiresPaidOrCustom: !imageCustomReady && !paidGeminiMedia,
      message: imageCustomReady || paidGeminiMedia
        ? 'Image generation provider is active.'
        : 'Please configure the required API to activate this feature.',
    },
    video: {
      configured: videoCustomReady || paidGeminiMedia,
      provider: videoCustomReady
        ? 'Custom Video Provider'
        : paidGeminiMedia
        ? 'Gemini Paid Media Tier'
        : 'Not Configured',
      requiresPaidOrCustom: !videoCustomReady && !paidGeminiMedia,
      message: videoCustomReady || paidGeminiMedia
        ? 'Video generation provider is active.'
        : 'Please configure the required API to activate this feature.',
    },
    music: {
      configured: musicCustomReady || paidGeminiMedia,
      provider: musicCustomReady
        ? 'Custom Music Provider'
        : paidGeminiMedia
        ? 'Gemini Lyria 4 (Paid Tier)'
        : 'Not Configured',
      requiresPaidOrCustom: !musicCustomReady && !paidGeminiMedia,
      message: musicCustomReady || paidGeminiMedia
        ? 'AI song & music rendering provider is active.'
        : 'Full AI vocal song rendering (Lyria 4) requires a billing-enabled API key. Free-tier Gemini lyrics, chords, live browser backing synth, and spoken recitation are ready to use.',
    },
    voice: {
      configured: geminiReady,
      provider: geminiReady ? 'Google Gemini TTS' : 'Not Configured',
      model: ttsModel,
    },
    transcribe: {
      configured: geminiReady,
      provider: geminiReady ? 'Google Gemini Speech-to-Text' : 'Not Configured',
      model: transcribeModel,
    },
  };
}

export function friendlyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (!hasGeminiKey()) {
    return {
      status: 503,
      code: 'MISSING_API_KEY',
      message: 'Please configure the required API to activate this feature.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'FREE_LIMIT_REACHED',
      message: 'Free usage limit reached for now. Please wait a moment and try again, or ask the site administrator to review API quotas in Settings > Secrets.',
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('invalid api key')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'The server API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'MODEL_UNAVAILABLE',
      message: 'The selected Gemini model is currently unavailable on this endpoint. Switch to gemini-helium in Admin Settings.',
    };
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'The AI response took too long. Please try a shorter prompt or retry shortly.',
    };
  }
  return {
    status: 500,
    code: 'AI_ERROR',
    message: 'Unable to complete the AI request right now. Please try again in a moment.',
  };
}

export async function generateText(options: {
  model?: string;
  input: string;
  systemInstruction: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  jsonSchema?: Record<string, unknown>;
}): Promise<string> {
  const { ai } = ensureClients();
  if (!ai) {
    throw new Error('MISSING_API_KEY');
  }
  const model = options.model || 'gemini-helium';
  const interaction = await ai.interactions.create({
    model,
    input: options.input,
    system_instruction: options.systemInstruction,
    store: false,
    stream: false,
    ...(options.thinkingLevel ? { generation_config: { thinking_level: options.thinkingLevel } } : {}),
    ...(options.jsonSchema
      ? {
          response_format: {
            type: 'text' as const,
            mime_type: 'application/json',
            schema: options.jsonSchema,
          },
        }
      : {}),
  });
  return interaction.output_text || '';
}

export async function streamChat(options: {
  model?: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  message: string;
  systemInstruction: string;
  onDelta: (chunk: string) => void;
}): Promise<string> {
  const { ai } = ensureClients();
  if (!ai) {
    throw new Error('MISSING_API_KEY');
  }
  const model = options.model || 'gemini-helium';
  const transcript = options.history
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n\n');
  const combinedInput = transcript
    ? `Previous conversation:\n${transcript}\n\nStudent: ${options.message}`
    : options.message;

  const stream = await ai.interactions.create({
    model,
    input: combinedInput,
    system_instruction: options.systemInstruction,
    stream: true,
    store: false,
  });

  let fullText = '';
  for await (const event of stream) {
    if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
      fullText += event.delta.text;
      options.onDelta(event.delta.text);
    }
  }
  return fullText;
}

export async function synthesizeSpeech(options: {
  model?: string;
  text: string;
  voice: string;
  language: string;
  style?: string;
}): Promise<{ base64: string; mimeType: string }> {
  const { audioAi } = ensureClients();
  if (!audioAi) {
    throw new Error('MISSING_API_KEY');
  }
  const model = options.model || 'gemini-3.8-flash-lite-tts';
  const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
  const selectedVoice = allowedVoices.includes(options.voice) ? options.voice : 'Kore';

  const interaction = await audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text: options.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: options.style || 'Clear, warm, natural educational narrator',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: options.language || 'en-US',
          voice: selectedVoice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Audio output was empty.');
  }
  return {
    base64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function transcribeAudio(options: {
  model?: string;
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  const { audioAi } = ensureClients();
  if (!audioAi) {
    throw new Error('MISSING_API_KEY');
  }
  const model = options.model || 'gemini-3.5-transcribe';
  const interaction = await audioAi.interactions.create({
    model,
    input: [
      {
        type: 'audio',
        data: options.base64Audio,
        mime_type: options.mimeType,
      },
      {
        type: 'text',
        text: 'Transcribe this audio accurately. Preserve the original language and punctuation.',
      },
    ],
    store: false,
  });
  return interaction.output_text || '';
}

export async function testGeminiConnection(model = 'gemini-helium'): Promise<{ ok: boolean; latencyMs: number; message: string; model: string }> {
  const start = Date.now();
  try {
    const text = await generateText({
      model,
      input: 'Reply with the single word: READY',
      systemInstruction: 'Respond concisely with READY.',
      thinkingLevel: 'minimal',
    });
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: text.trim().slice(0, 60) || 'Connection succeeded.',
      model,
    };
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: mapped.message,
      model,
    };
  }
}
