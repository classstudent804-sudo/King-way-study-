// Auth bearer token stays strictly in JS memory (never written to localStorage/sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

// Non-sensitive guest ID for anonymous rate limiting and local usage history.
function getGuestId(): string {
  const key = 'kws_guest_id';
  let existing = '';
  try {
    existing = localStorage.getItem(key) || '';
    if (!existing) {
      existing = `v_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
      localStorage.setItem(key, existing);
    }
  } catch {
    existing = 'anon_browser';
  }
  return existing;
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-guest-id': getGuestId(),
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || data?.message || 'Request failed') as Error & { status?: number; payload?: unknown };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export async function streamChatRequest(
  body: Record<string, unknown>,
  callbacks: {
    onDelta: (chunk: string) => void;
    onDone: () => void;
    onError: (msg: string) => void;
  },
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-guest-id': getGuestId(),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    callbacks.onError(data?.error || 'Unable to connect to AI Chat.');
    return;
  }
  if (!res.body) {
    callbacks.onError('Streaming response unavailable.');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.type === 'delta' && evt.text) {
          callbacks.onDelta(evt.text);
        } else if (evt.type === 'done') {
          callbacks.onDone();
        } else if (evt.type === 'error') {
          callbacks.onError(evt.message || 'AI error occurred.');
        }
      } catch {
        // Ignore partial frames
      }
    }
  }
}
