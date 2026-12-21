import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  createSession,
  deleteSession,
  getReadingState,
  getSession,
  getStore,
  hashPassword,
  isValidHttpUrl,
  recordError,
  recordUsage,
  saveStore,
  toPublicUser,
  verifyPassword,
  type CommunityPost,
  type LibraryBook,
  type SavedProject,
  type UserRecord,
} from './server/store.ts';
import {
  friendlyGeminiError,
  generateText,
  getApiStatus,
  streamChat,
  synthesizeSpeech,
  testGeminiConnection,
  transcribeAudio,
} from './server/gemini.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Minimal security headers compatible with iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// In-memory sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (rateBuckets.get(key) || []).filter((ts) => ts > windowStart);
  if (list.length >= maxPerMinute) {
    rateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}

interface AuthedRequest extends Request {
  user?: UserRecord;
  sessionToken?: string;
  guestKey: string;
}

function getGuestKey(req: Request): string {
  const headerGuest = String(req.headers['x-guest-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const ip = req.ip || req.socket.remoteAddress || 'anon';
  return headerGuest ? `g_${headerGuest}` : `ip_${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
}

app.use((req: Request, _res: Response, next: NextFunction) => {
  const aReq = req as AuthedRequest;
  aReq.guestKey = getGuestKey(req);
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = getSession(token);
    if (session) {
      const store = getStore();
      const user = store.users.find((u) => u.id === session.userId);
      if (user) {
        aReq.user = user;
        aReq.sessionToken = token;
      }
    }
  }
  next();
});

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const aReq = req as AuthedRequest;
  if (!aReq.user) {
    res.status(401).json({ error: 'Please sign in to access this feature.' });
    return;
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const aReq = req as AuthedRequest;
  if (!aReq.user || aReq.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

function enforceAiGuard(toolKey: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const aReq = req as AuthedRequest;
    const store = getStore();
    if (!store.settings.enabledTools[toolKey] && toolKey !== 'image_prompt' && toolKey !== 'video_script') {
      res.status(403).json({ error: 'This AI tool is currently paused by the administrator.' });
      return;
    }
    const rlKey = aReq.user ? `u_${aReq.user.id}` : aReq.guestKey;
    if (!checkRateLimit(rlKey, store.settings.rateLimitPerMinute)) {
      res.status(429).json({ error: 'Too many requests in a short time. Please pause briefly and try again.' });
      return;
    }
    next();
  };
}

// ---------- Health & Public Status ----------
app.get('/api/status', (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const apiStatus = getApiStatus(
    store.settings.activeTextModel,
    store.settings.activeTtsModel,
    store.settings.activeTranscribeModel,
  );
  res.json({
    apiStatus,
    settings: {
      announcementBanner: store.settings.announcementBanner,
      communityGuidelines: store.settings.communityGuidelines,
      enabledTools: store.settings.enabledTools,
    },
    adminNeedsSetup: !store.adminClaimed && !process.env.ADMIN_PASSCODE,
    user: aReq.user ? toPublicUser(aReq.user) : null,
  });
});

// ---------- Authentication Routes ----------
app.post('/api/auth/register', (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const store = getStore();
  if (!checkRateLimit(`auth_${req.ip || 'x'}`, 20)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
    return;
  }
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = Date.now();
  const user: UserRecord = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash: hashPassword(password),
    role: 'student',
    preferredLanguage: 'en',
    preferredLevel: 'High School',
    bio: '',
    createdAt: now,
  };
  store.users.push(user);
  saveStore();

  const token = createSession(user.id, user.role);
  res.status(201).json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!checkRateLimit(`auth_${req.ip || 'x'}`, 25)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
    return;
  }

  const store = getStore();
  const user = store.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSession(user.id, user.role);
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  if (aReq.sessionToken) {
    deleteSession(aReq.sessionToken);
  }
  res.json({ ok: true });
});

// Verify Firebase ID token via Firebase Auth REST lookup (no IAM required)
app.post('/api/auth/firebase', async (req: Request, res: Response) => {
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken || idToken.length > 8192) {
    res.status(400).json({ error: 'Missing Firebase ID token.' });
    return;
  }
  if (!checkRateLimit(`fb_${req.ip || 'x'}`, 30)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
    return;
  }

  let fbApiKey = '';
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    fbApiKey = String(cfg.apiKey || '');
  } catch {
    res.status(503).json({ error: 'Firebase configuration is unavailable on the server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    const verifyData = await verifyRes.json().catch(() => ({}));
    const fbUser = verifyData?.users?.[0];
    if (!verifyRes.ok || !fbUser?.localId || !fbUser?.email) {
      res.status(401).json({ error: 'Invalid or expired Firebase sign-in session.' });
      return;
    }

    const email = String(fbUser.email).trim().toLowerCase();
    const displayName = String(fbUser.displayName || email.split('@')[0] || 'Student').trim().slice(0, 80);
    const isAdminEmail = Boolean(fbUser.emailVerified) && email === 'classstudent804@gmail.com';
    const store = getStore();

    let user = store.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: String(fbUser.localId).replace(/[^a-zA-Z0-9_-]/g, '_'),
        name: displayName,
        email,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: isAdminEmail ? 'admin' : 'student',
        preferredLanguage: 'en',
        preferredLevel: 'High School',
        bio: '',
        createdAt: Date.now(),
      };
      store.users.push(user);
    } else if (isAdminEmail && user.role !== 'admin') {
      user.role = 'admin';
    }
    if (isAdminEmail) store.adminClaimed = true;
    saveStore();

    const token = createSession(user.id, user.role);
    res.json({ token, user: toPublicUser(user) });
  } catch {
    res.status(502).json({ error: 'Could not verify Firebase sign-in right now.' });
  }
});

app.post('/api/auth/recover/request', (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please enter your account email.' });
    return;
  }
  const store = getStore();
  const exists = store.users.some((u) => u.email === email);
  if (exists) {
    const code = crypto.randomInt(100000, 999999).toString();
    store.recoveryTokens[code] = { email, expiresAt: Date.now() + 15 * 60_000 };
    saveStore();
    res.json({
      ok: true,
      message: 'Because no external email server is configured in this preview environment, use the verification code shown below within 15 minutes.',
      previewCode: code,
    });
    return;
  }
  res.json({
    ok: true,
    message: 'If an account matches that email, a password recovery code is ready.',
  });
});

app.post('/api/auth/recover/reset', (req: Request, res: Response) => {
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  const store = getStore();
  const rec = store.recoveryTokens[code];
  if (!rec || rec.expiresAt < Date.now()) {
    res.status(400).json({ error: 'Invalid or expired recovery code.' });
    return;
  }
  const user = store.users.find((u) => u.email === rec.email);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  delete store.recoveryTokens[code];
  saveStore();
  res.json({ ok: true, message: 'Password updated successfully. You may now sign in.' });
});

app.patch('/api/auth/profile', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const user = aReq.user!;
  const name = String(req.body?.name ?? user.name).trim().slice(0, 80);
  const bio = String(req.body?.bio ?? user.bio).trim().slice(0, 300);
  const preferredLanguage = String(req.body?.preferredLanguage ?? user.preferredLanguage).slice(0, 12);
  const preferredLevel = String(req.body?.preferredLevel ?? user.preferredLevel).slice(0, 40);
  if (name.length >= 2) user.name = name;
  user.bio = bio;
  user.preferredLanguage = preferredLanguage;
  user.preferredLevel = preferredLevel;
  saveStore();
  res.json({ user: toPublicUser(user) });
});

// One-time Admin Setup / Passcode Auth
app.post('/api/admin/claim', (req: Request, res: Response) => {
  const store = getStore();
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const name = String(req.body?.name || 'Administrator').trim().slice(0, 80);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');

  if (envPasscode) {
    // When ADMIN_PASSCODE is set in env, require exact match to sign in/promote
    const provided = String(req.body?.passcode || '');
    const a = Buffer.from(provided);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid administrator passcode.' });
      return;
    }
    const aReq = req as AuthedRequest;
    if (aReq.user) {
      aReq.user.role = 'admin';
      store.adminClaimed = true;
      saveStore();
      const token = createSession(aReq.user.id, 'admin');
      res.json({ token, user: toPublicUser(aReq.user) });
      return;
    }
    res.status(400).json({ error: 'Please sign in with a student account first, then enter the admin passcode.' });
    return;
  }

  if (store.adminClaimed) {
    res.status(403).json({ error: 'Administrator account has already been claimed. Please sign in with your admin email and password.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid administrator email.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
    return;
  }
  let user = store.users.find((u) => u.email === email);
  if (user) {
    user.role = 'admin';
    user.passwordHash = hashPassword(password);
  } else {
    user = {
      id: crypto.randomUUID(),
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'admin',
      preferredLanguage: 'en',
      preferredLevel: 'University',
      bio: 'Platform Administrator',
      createdAt: Date.now(),
    };
    store.users.push(user);
  }
  store.adminClaimed = true;
  saveStore();
  const token = createSession(user.id, 'admin');
  res.json({ token, user: toPublicUser(user) });
});

// ---------- Dashboard & Saved Projects ----------
app.get('/api/dashboard', (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  const history = store.usageLogs.filter((l) => l.userId === actorId).slice(0, 50);
  const projects = aReq.user
    ? store.savedProjects.filter((p) => p.userId === aReq.user!.id).sort((a, b) => b.createdAt - a.createdAt)
    : [];
  const reading = aReq.user ? getReadingState(aReq.user.id) : { bookmarkedBookIds: [], progressByBook: {} };
  res.json({ history, projects, reading });
});

app.post('/api/projects', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const type = String(req.body?.type || 'note') as SavedProject['type'];
  const title = String(req.body?.title || 'Untitled Study Item').trim().slice(0, 140);
  const content = String(req.body?.content || '').slice(0, 20000);
  const meta = typeof req.body?.meta === 'object' && req.body.meta ? req.body.meta : undefined;
  const allowedTypes: SavedProject['type'][] = [
    'note', 'essay', 'summary', 'quiz', 'flashcards', 'grammar', 'research', 'planner', 'math', 'translation', 'image_prompt', 'video_script', 'voiceover', 'song',
  ];
  if (!allowedTypes.includes(type) || !content.trim()) {
    res.status(400).json({ error: 'Valid project type and content are required.' });
    return;
  }
  const store = getStore();
  const project: SavedProject = {
    id: crypto.randomUUID(),
    userId: aReq.user!.id,
    type,
    title,
    content,
    meta,
    createdAt: Date.now(),
  };
  store.savedProjects.unshift(project);
  saveStore();
  res.status(201).json({ project });
});

app.delete('/api/projects/:id', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const idx = store.savedProjects.findIndex((p) => p.id === req.params.id && p.userId === aReq.user!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Saved item not found.' });
    return;
  }
  store.savedProjects.splice(idx, 1);
  saveStore();
  res.json({ ok: true });
});

// ---------- AI Chat (Streaming SSE with Google Gemini Free Tier) ----------
app.post('/api/ai/chat', enforceAiGuard('chat'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const message = String(req.body?.message || '').trim().slice(0, 6000);
  const persona = String(req.body?.persona || 'friendly_tutor').slice(0, 40);
  const language = String(req.body?.language || 'English').slice(0, 40);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const history = rawHistory
    .filter((m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
      Boolean(m && typeof m === 'object' && ('role' in m) && ('text' in m)),
    )
    .map((m: { role: string; text: string }) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      text: String(m.text).slice(0, 3000),
    }));

  if (!message) {
    res.status(400).json({ error: 'Please enter a message.' });
    return;
  }

  const personaInstructions: Record<string, string> = {
    friendly_tutor: 'You are a warm, encouraging educational tutor on KING WAY STUDY. Explain ideas clearly with examples, structure, and patience.',
    homework_coach: 'You are a patient homework coach on KING WAY STUDY. Guide students through reasoning step by step so they understand the method.',
    research_mentor: 'You are an academic research mentor on KING WAY STUDY. Offer structured outlines, evidence-based perspectives, and critical questions.',
    writing_editor: 'You are a thoughtful writing coach on KING WAY STUDY. Help improve clarity, vocabulary, thesis strength, and academic tone.',
  };

  const systemInstruction = `${personaInstructions[persona] || personaInstructions.friendly_tutor} Respond naturally in ${language} unless the student asks for another language. Use clean headings, concise bullets, and clear formatting. Never invent citations.`;

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  const actorName = aReq.user ? aReq.user.name : 'Guest Student';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    await streamChat({
      model: store.settings.activeTextModel,
      history,
      message,
      systemInstruction,
      onDelta: (chunk) => {
        res.write(`data: ${JSON.stringify({ type: 'delta', text: chunk })}\n\n`);
      },
    });

    recordUsage({
      userId: actorId,
      userName: actorName,
      tool: 'AI Chat',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });

    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/chat', mapped.message, mapped.code);
    recordUsage({
      userId: actorId,
      userName: actorName,
      tool: 'AI Chat',
      model: store.settings.activeTextModel,
      status: 'error',
      latencyMs: Date.now() - start,
    });
    res.write(`data: ${JSON.stringify({ type: 'error', message: mapped.message })}\n\n`);
    res.end();
  }
});

// ---------- AI Mathematics Helper ----------
app.post('/api/ai/math', enforceAiGuard('math'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const problem = String(req.body?.problem || '').trim().slice(0, 4000);
  const topic = String(req.body?.topic || 'Algebra').slice(0, 40);
  const level = String(req.body?.level || 'High School').slice(0, 40);
  const mode = String(req.body?.mode || 'solve').slice(0, 30);
  const language = String(req.body?.language || 'English').slice(0, 40);

  if (!problem) {
    res.status(400).json({ error: 'Please enter a math question or topic.' });
    return;
  }

  const modePrompt: Record<string, string> = {
    solve: 'Provide a clear step-by-step solution: 1) Given & Goal, 2) Key Formula(s), 3) Numbered Solution Steps showing every algebraic transformation, 4) Verification / Sanity Check, 5) Final Answer clearly highlighted.',
    formulas: 'Explain the essential formulas for this topic, what every variable means, when to use each formula, common mistakes to avoid, and one worked example.',
    practice: 'Generate 5 progressive practice questions with increasing difficulty, provide a short hint for each, and include a clearly separated Answer Key with brief worked solutions at the bottom.',
  };

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  try {
    const result = await generateText({
      model: store.settings.activeTextModel,
      input: `Topic: ${topic}\nStudent Level: ${level}\nRequest: ${problem}`,
      systemInstruction: `You are an expert, patient mathematics professor on KING WAY STUDY. Respond in ${language}. ${modePrompt[mode] || modePrompt.solve} Use clean Unicode math notation (², ³, √, π, θ, ∫, Σ, ≤, ≥, ≠, ±) so it reads clearly in any browser.`,
    });
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Math Helper',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ result });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/math', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- AI Study Tools (8-in-1 Suite) ----------
app.post('/api/ai/study', enforceAiGuard('study'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const tool = String(req.body?.tool || 'notes').slice(0, 30);
  const input = String(req.body?.input || '').trim().slice(0, 12000);
  const level = String(req.body?.level || 'High School').slice(0, 40);
  const count = Math.min(12, Math.max(3, Number(req.body?.count) || 5));
  const language = String(req.body?.language || 'English').slice(0, 40);

  if (!input) {
    res.status(400).json({ error: 'Please provide your topic or study text.' });
    return;
  }

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;

  try {
    if (tool === 'quiz') {
      const raw = await generateText({
        model: store.settings.activeTextModel,
        input: `Create ${count} multiple-choice quiz questions at a ${level} level in ${language} about:\n${input}`,
        systemInstruction: 'Return strictly valid JSON array of quiz question objects with clear explanations and zero markdown fences.',
        jsonSchema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        },
      });
      const parsed = JSON.parse(raw || '[]');
      recordUsage({
        userId: actorId,
        userName: aReq.user?.name || 'Guest Student',
        tool: 'Quiz Generator',
        model: store.settings.activeTextModel,
        status: 'ok',
        latencyMs: Date.now() - start,
      });
      res.json({
        structured: parsed,
        result: '',
      });
      return;
    }

    if (tool === 'flashcards') {
      const raw = await generateText({
        model: store.settings.activeTextModel,
        input: `Create ${count} concise, high-retention study flashcards at a ${level} level in ${language} for:\n${input}`,
        systemInstruction: 'Return strictly valid JSON array of flashcard objects with front, back, and category.',
        jsonSchema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              front: { type: 'string' },
              back: { type: 'string' },
              category: { type: 'string' },
            },
            required: ['front', 'back', 'category'],
          },
        },
      });
      const parsed = JSON.parse(raw || '[]');
      recordUsage({
        userId: actorId,
        userName: aReq.user?.name || 'Guest Student',
        tool: 'Flashcards',
        model: store.settings.activeTextModel,
        status: 'ok',
        latencyMs: Date.now() - start,
      });
      res.json({
        structured: parsed,
        result: '',
      });
      return;
    }

    const instructions: Record<string, string> = {
      notes: 'Transform the topic/text into well-organized study notes with clear headings, core definitions, bulleted takeaways, key terms, and quick review questions.',
      essay: 'Help craft a polished academic essay outline and well-structured draft with thesis statement, topic sentences, supporting arguments, and conclusion.',
      summary: 'Produce a concise executive summary, 5 bulleted key insights, and a one-sentence takeaway suitable for rapid revision.',
      grammar: 'Proofread the text carefully. Present: 1) Corrected Polished Version, 2) Key Improvements Made (bulleted explanations of grammar/clarity/tone changes), 3) Optional Vocabulary Enhancements.',
      research: 'Act as a research assistant. Break down the research question into sub-questions, key concepts, historical/theoretical perspectives, methodology suggestions, and search terms for scholarly databases. Never fabricate citations.',
      planner: 'Create a realistic, balanced day-by-day study planner with focused time blocks, active recall reviews, rest breaks, and milestone checkpoints.',
    };

    const result = await generateText({
      model: store.settings.activeTextModel,
      input: `Student Level: ${level}\n\n${input}`,
      systemInstruction: `You are an expert educational assistant on KING WAY STUDY. Respond in ${language}. ${instructions[tool] || instructions.notes}`,
    });

    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: `Study: ${tool}`,
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ result });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/study', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- Universal Translator ----------
app.post('/api/ai/translate', enforceAiGuard('translate'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const text = String(req.body?.text || '').trim().slice(0, 6000);
  const sourceLang = String(req.body?.sourceLang || 'Auto Detect').slice(0, 40);
  const targetLang = String(req.body?.targetLang || 'Spanish').slice(0, 40);
  const tone = String(req.body?.tone || 'Natural').slice(0, 30);

  if (!text) {
    res.status(400).json({ error: 'Please enter text to translate.' });
    return;
  }

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  try {
    const raw = await generateText({
      model: store.settings.activeTextModel,
      input: `Source Language: ${sourceLang}\nTarget Language: ${targetLang}\nTone: ${tone}\nText:\n${text}`,
      systemInstruction: 'You are a master multilingual translator and linguist. Translate accurately and naturally. Return strictly JSON matching the schema.',
      jsonSchema: {
        type: 'object',
        properties: {
          detectedLanguage: { type: 'string' },
          translatedText: { type: 'string' },
          pronunciationGuide: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['detectedLanguage', 'translatedText', 'pronunciationGuide', 'notes'],
      },
    });
    const parsed = JSON.parse(raw || '{}');
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Translator',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ ...parsed });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/translate', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- Voice Over Studio (Real Gemini TTS) ----------
app.post('/api/ai/voice', enforceAiGuard('voice'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const text = String(req.body?.text || '').trim().slice(0, 2500);
  const voice = String(req.body?.voice || 'Kore').slice(0, 24);
  const language = String(req.body?.language || 'en-US').slice(0, 20);
  const style = String(req.body?.style || 'Clear, warm, natural educational narrator').slice(0, 120);

  if (!text) {
    res.status(400).json({ error: 'Please enter text to synthesize into speech.' });
    return;
  }

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  try {
    const audio = await synthesizeSpeech({
      model: store.settings.activeTtsModel,
      text,
      voice,
      language,
      style,
    });
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Voice Over',
      model: store.settings.activeTtsModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({
      audioBase64: audio.base64,
      mimeType: audio.mimeType,
    });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/voice', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- Speech-to-Text Transcription (Real Gemini Transcribe) ----------
app.post('/api/ai/transcribe', enforceAiGuard('transcribe'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const base64Audio = String(req.body?.base64Audio || '');
  const mimeType = String(req.body?.mimeType || 'audio/webm').slice(0, 40);

  if (!base64Audio || base64Audio.length > 7_000_000) {
    res.status(400).json({ error: 'Please provide a valid audio clip (under 5 MB).' });
    return;
  }

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;
  try {
    const transcript = await transcribeAudio({
      model: store.settings.activeTranscribeModel,
      base64Audio,
      mimeType,
    });
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Transcription',
      model: store.settings.activeTranscribeModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ transcript });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/transcribe', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- Image & Video Studio Routes (Honest Provider Checks + Free Gemini Prompt/Storyboard) ----------
app.post('/api/ai/image-prompt', enforceAiGuard('image_prompt'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const idea = String(req.body?.idea || '').trim().slice(0, 1500);
  const style = String(req.body?.style || 'Educational Illustration').slice(0, 60);
  const aspectRatio = String(req.body?.aspectRatio || '16:9').slice(0, 10);

  if (!idea) {
    res.status(400).json({ error: 'Please describe the image you want to plan.' });
    return;
  }

  const start = Date.now();
  try {
    const result = await generateText({
      model: store.settings.activeTextModel,
      input: `Concept: ${idea}\nVisual Style: ${style}\nAspect Ratio: ${aspectRatio}`,
      systemInstruction: 'You are a visual director for educational media on KING WAY STUDY. Provide: 1) Refined Generation Prompt (ready for any image generator), 2) Composition & Lighting Notes, 3) Color Palette Suggestion, 4) Alternative Diagram/Classroom Caption.',
    });
    recordUsage({
      userId: aReq.user?.id || aReq.guestKey,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Image Prompt Studio',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ result });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/image-prompt', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/video-script', enforceAiGuard('video_script'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const topic = String(req.body?.topic || '').trim().slice(0, 1500);
  const style = String(req.body?.style || 'Explainer').slice(0, 60);
  const duration = String(req.body?.duration || '60 seconds').slice(0, 30);
  const mode = String(req.body?.mode || 'Text-to-Video').slice(0, 30);

  if (!topic) {
    res.status(400).json({ error: 'Please describe your educational video topic.' });
    return;
  }

  const start = Date.now();
  try {
    const result = await generateText({
      model: store.settings.activeTextModel,
      input: `Mode: ${mode}\nStyle: ${style}\nTarget Duration: ${duration}\nTopic: ${topic}`,
      systemInstruction: 'You are an educational video producer on KING WAY STUDY. Create a complete scene-by-scene storyboard with timestamps, narration script, visual prompt for each scene, on-screen labels, and recommended calm background audio mood.',
    });
    recordUsage({
      userId: aReq.user?.id || aReq.guestKey,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'Video Storyboard',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ result });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/video-script', mapped.message, mapped.code);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/media/image', (_req: Request, res: Response) => {
  const status = getApiStatus();
  if (!status.image.configured) {
    res.status(503).json({
      configured: false,
      message: 'Please configure the required API to activate this feature.',
      note: 'High-quality AI image rendering uses optional third-party or paid-tier Gemini image models (such as gemini-3.1-flash-lite-image). Administrators can enable a compatible provider in server environment variables.',
    });
    return;
  }
  res.status(501).json({
    configured: true,
    message: 'A custom image provider is marked active. Connect your provider adapter inside server/gemini.ts to stream rendered images.',
  });
});

app.post('/api/media/video', (_req: Request, res: Response) => {
  const status = getApiStatus();
  if (!status.video.configured) {
    res.status(503).json({
      configured: false,
      message: 'Please configure the required API to activate this feature.',
      note: 'AI video rendering (text-to-video and image-to-video) requires a paid-tier or external video API provider (such as gemini-omni-1.2-flash). Free-tier Gemini keys power the full Script & Storyboard Builder above.',
    });
    return;
  }
  res.status(501).json({
    configured: true,
    message: 'A custom video provider is marked active. Connect your provider adapter inside server/gemini.ts to queue video rendering jobs.',
  });
});

// ---------- AI Songs & Music Studio (Multilingual incl. Pashto) ----------
app.post('/api/ai/song', enforceAiGuard('music'), async (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const topic = String(req.body?.topic || '').trim().slice(0, 1500);
  const language = String(req.body?.language || 'Pashto (پښتو)').trim().slice(0, 60);
  const style = String(req.body?.style || 'Traditional Pashto Folk (Rubab & Tabla)').trim().slice(0, 80);
  const mood = String(req.body?.mood || 'Uplifting & Warm').trim().slice(0, 50);
  const length = String(req.body?.length || 'Standard (2 verses + chorus)').trim().slice(0, 60);
  const rhythm = String(req.body?.rhythm || 'Auto').trim().slice(0, 40);

  if (!topic) {
    res.status(400).json({ error: 'Please describe the song theme or topic you want to create.' });
    return;
  }

  const start = Date.now();
  const actorId = aReq.user ? aReq.user.id : aReq.guestKey;

  try {
    const raw = await generateText({
      model: store.settings.activeTextModel,
      input: `Song Topic / Story: ${topic}\nLanguage: ${language}\nMusical Style: ${style}\nMood: ${mood}\nSong Length: ${length}\nRhythm Preference: ${rhythm}`,
      systemInstruction: `You are an acclaimed multilingual songwriter, poet, and music arranger on KING WAY STUDY.
You write deeply authentic, poetic, culturally resonant, singable songs in ANY world language—especially Pashto (پښتو, using correct Afghan/Peshawar Pashto script with letters like ښ, ږ, ځ, څ, ړ, ڼ, ټ, ډ, ې, ۍ, ؤ where appropriate), Urdu, Dari/Persian, Arabic, Hindi, Turkish, English, Spanish, French, German, Chinese, and more.
Return strictly valid JSON matching the schema with zero markdown fences:
- title: poetic song title written in the target language script.
- titleEnglish: concise English title or translation.
- language: the target language name.
- direction: "rtl" for Pashto, Urdu, Arabic, Persian, Dari, Sindhi, Hebrew; otherwise "ltr".
- style: musical genre/style.
- mood: emotional mood.
- bpm: realistic tempo integer between 64 and 150 matching the style (e.g., 108-128 for Pashto Attan, 76-94 for soulful Rubab ballad, 100-120 for pop).
- keySignature: musical key (e.g. "D minor", "G major", "A minor", "E Phrygian").
- timeSignature: rhythm feel, choose one of "4/4", "6/8", or "3/4" (prefer "6/8" for Pashto folk/Attan when fitting).
- instruments: array of 3-5 authentic instruments (e.g., "Rubab", "Tabla", "Harmonium", "Mangey", "Dhol" for Pashto).
- chordProgression: array of 4 simple standard chord symbols (using roots C, C#, D, Eb, E, F, F#, G, Ab, A, Bb, B with optional m, 7, maj7, dim, sus2, sus4) matching the keySignature so a live browser synthesizer can play them accurately.
- sections: ordered song sections (e.g., Verse 1, Chorus, Verse 2, Bridge, Outro) each containing:
  - label: section name
  - lyrics: original poetic singable lyrics in the target language script (use line breaks between lines; never placeholder text)
  - romanization: accurate phonetic Latin transliteration so anyone can sing along
  - englishMeaning: natural English meaning of that section
  - melodyNote: short direction on vocal phrasing/energy/instrument cue
- musicalNotes: practical arrangement, melodic scale/mode (e.g., Bhairavi/Yaman/D minor/Phrygian), rhythm pattern, and performance notes.
- lyriaPrompt: a crisp single-paragraph prompt in English describing genre, tempo, key, instruments, vocal gender/style, and emotional arc—ready to paste into Lyria 4 or any AI music generator.`,
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          titleEnglish: { type: 'string' },
          language: { type: 'string' },
          direction: { type: 'string', enum: ['ltr', 'rtl'] },
          style: { type: 'string' },
          mood: { type: 'string' },
          bpm: { type: 'integer' },
          keySignature: { type: 'string' },
          timeSignature: { type: 'string', enum: ['4/4', '6/8', '3/4'] },
          instruments: { type: 'array', items: { type: 'string' } },
          chordProgression: { type: 'array', items: { type: 'string' } },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                lyrics: { type: 'string' },
                romanization: { type: 'string' },
                englishMeaning: { type: 'string' },
                melodyNote: { type: 'string' },
              },
              required: ['label', 'lyrics', 'romanization', 'englishMeaning', 'melodyNote'],
            },
          },
          musicalNotes: { type: 'string' },
          lyriaPrompt: { type: 'string' },
        },
        required: [
          'title', 'titleEnglish', 'language', 'direction', 'style', 'mood',
          'bpm', 'keySignature', 'timeSignature', 'instruments', 'chordProgression',
          'sections', 'musicalNotes', 'lyriaPrompt',
        ],
      },
    });

    const parsed = JSON.parse(raw || '{}');
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'AI Songs & Music',
      model: store.settings.activeTextModel,
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    res.json({ song: parsed });
  } catch (err) {
    const mapped = friendlyGeminiError(err);
    recordError('/api/ai/song', mapped.message, mapped.code);
    recordUsage({
      userId: actorId,
      userName: aReq.user?.name || 'Guest Student',
      tool: 'AI Songs & Music',
      model: store.settings.activeTextModel,
      status: 'error',
      latencyMs: Date.now() - start,
    });
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/media/music', (_req: Request, res: Response) => {
  const status = getApiStatus();
  if (!status.music.configured) {
    res.status(503).json({
      configured: false,
      message: 'Full AI vocal song rendering (Lyria 4) requires a billing-enabled API key.',
      note: 'To keep KING WAY STUDY free for students, paid Lyria 4 rendering is disabled. You can still compose full multilingual & Pashto lyrics, play the live backing chord & rhythm synthesizer directly in your browser, listen to a spoken poetry recitation via free Gemini TTS, or copy the ready-made prompt below into an external AI music studio.',
    });
    return;
  }
  res.status(501).json({
    configured: true,
    message: 'A music rendering provider is marked active. Connect your provider adapter inside server/gemini.ts to stream full AI songs.',
  });
});

// ---------- Digital Student Library ----------
app.get('/api/library', (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const reading = aReq.user ? getReadingState(aReq.user.id) : { bookmarkedBookIds: [], progressByBook: {} };
  res.json({ books: store.books, reading });
});

app.post('/api/library/bookmark', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const bookId = String(req.body?.bookId || '');
  const store = getStore();
  if (!store.books.some((b) => b.id === bookId)) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }
  const reading = getReadingState(aReq.user!.id);
  const idx = reading.bookmarkedBookIds.indexOf(bookId);
  if (idx >= 0) reading.bookmarkedBookIds.splice(idx, 1);
  else reading.bookmarkedBookIds.push(bookId);
  saveStore();
  res.json({ reading });
});

app.post('/api/library/progress', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const bookId = String(req.body?.bookId || '');
  const chapterIndex = Math.max(0, Number(req.body?.chapterIndex) || 0);
  const percent = Math.min(100, Math.max(0, Math.round(Number(req.body?.percent) || 0)));
  const store = getStore();
  if (!store.books.some((b) => b.id === bookId)) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }
  const reading = getReadingState(aReq.user!.id);
  reading.progressByBook[bookId] = { chapterIndex, percent, updatedAt: Date.now() };
  saveStore();
  res.json({ reading });
});

// ---------- Student Community ----------
app.get('/api/community', (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const isAdmin = aReq.user?.role === 'admin';
  const posts = store.communityPosts
    .filter((p) => isAdmin || !p.hidden)
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ posts, guidelines: store.settings.communityGuidelines });
});

app.post('/api/community', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const content = String(req.body?.content || '').trim().slice(0, 3000);
  const category = String(req.body?.category || 'General').slice(0, 40);
  if (title.length < 4 || content.length < 10) {
    res.status(400).json({ error: 'Please include a clear title and message (at least 10 characters).' });
    return;
  }
  const store = getStore();
  const post: CommunityPost = {
    id: crypto.randomUUID(),
    authorId: aReq.user!.id,
    authorName: aReq.user!.name,
    category,
    title,
    content,
    likes: [],
    replies: [],
    reports: [],
    hidden: false,
    createdAt: Date.now(),
  };
  store.communityPosts.unshift(post);
  saveStore();
  res.status(201).json({ post });
});

app.post('/api/community/:id/reply', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const content = String(req.body?.content || '').trim().slice(0, 1500);
  if (!content) {
    res.status(400).json({ error: 'Reply cannot be empty.' });
    return;
  }
  const store = getStore();
  const post = store.communityPosts.find((p) => p.id === req.params.id);
  if (!post || post.hidden) {
    res.status(404).json({ error: 'Discussion not found.' });
    return;
  }
  post.replies.push({
    id: crypto.randomUUID(),
    authorId: aReq.user!.id,
    authorName: aReq.user!.name,
    content,
    createdAt: Date.now(),
  });
  saveStore();
  res.json({ post });
});

app.post('/api/community/:id/like', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const store = getStore();
  const post = store.communityPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Discussion not found.' });
    return;
  }
  const idx = post.likes.indexOf(aReq.user!.id);
  if (idx >= 0) post.likes.splice(idx, 1);
  else post.likes.push(aReq.user!.id);
  saveStore();
  res.json({ post });
});

app.post('/api/community/:id/report', requireAuth, (req: Request, res: Response) => {
  const aReq = req as AuthedRequest;
  const reason = String(req.body?.reason || 'Inappropriate content').trim().slice(0, 300);
  const store = getStore();
  const post = store.communityPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Discussion not found.' });
    return;
  }
  post.reports.push({
    reporterId: aReq.user!.id,
    reason,
    createdAt: Date.now(),
  });
  saveStore();
  res.json({ ok: true, message: 'Thank you. Our moderators have received your report.' });
});

// ---------- Admin Dashboard Routes ----------
app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
  const store = getStore();
  const users = store.users.map(toPublicUser);
  const reportedPosts = store.communityPosts.filter((p) => p.reports.length > 0 || p.hidden);
  const apiStatus = getApiStatus(
    store.settings.activeTextModel,
    store.settings.activeTtsModel,
    store.settings.activeTranscribeModel,
  );
  res.json({
    analytics: {
      totalUsers: store.users.length,
      totalUsageCalls: store.usageLogs.length,
      totalBooks: store.books.length,
      totalPosts: store.communityPosts.length,
      reportedCount: reportedPosts.length,
      errorCount: store.errorLogs.length,
      requestsLast24h: store.usageLogs.filter((l) => Date.now() - l.timestamp < 86_400_000).length,
    },
    apiStatus,
    settings: store.settings,
    users,
    usageLogs: store.usageLogs.slice(0, 80),
    errorLogs: store.errorLogs.slice(0, 60),
    books: store.books,
    reportedPosts,
  });
});

app.post('/api/admin/test-gemini', requireAdmin, async (_req: Request, res: Response) => {
  const store = getStore();
  const result = await testGeminiConnection(store.settings.activeTextModel);
  res.json(result);
});

app.patch('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
  const store = getStore();
  const body = req.body || {};
  if (typeof body.rateLimitPerMinute === 'number') {
    store.settings.rateLimitPerMinute = Math.min(120, Math.max(5, Math.round(body.rateLimitPerMinute)));
  }
  if (typeof body.activeTextModel === 'string' && ['gemini-helium', 'gemini-3.5-flash-lite'].includes(body.activeTextModel)) {
    store.settings.activeTextModel = body.activeTextModel;
  }
  if (typeof body.announcementBanner === 'string') {
    store.settings.announcementBanner = body.announcementBanner.trim().slice(0, 240);
  }
  if (typeof body.communityGuidelines === 'string') {
    store.settings.communityGuidelines = body.communityGuidelines.trim().slice(0, 1000);
  }
  if (body.enabledTools && typeof body.enabledTools === 'object') {
    for (const [k, v] of Object.entries(body.enabledTools)) {
      if (typeof v === 'boolean' && k in store.settings.enabledTools) {
        store.settings.enabledTools[k] = v;
      }
    }
  }
  saveStore();
  res.json({ settings: store.settings });
});

app.post('/api/admin/books', requireAdmin, (req: Request, res: Response) => {
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const author = String(req.body?.author || '').trim().slice(0, 100);
  const category = String(req.body?.category || 'Science').slice(0, 40);
  const license = String(req.body?.license || 'CC BY 4.0').slice(0, 80);
  const sourceName = String(req.body?.sourceName || 'Open Resource').slice(0, 80);
  const sourceUrl = String(req.body?.sourceUrl || 'https://openstax.org').trim();
  const description = String(req.body?.description || '').trim().slice(0, 500);
  const chapterTitle = String(req.body?.chapterTitle || '1. Overview').trim().slice(0, 100);
  const chapterContent = String(req.body?.chapterContent || '').trim().slice(0, 12000);

  if (!title || !author || !chapterContent) {
    res.status(400).json({ error: 'Title, author, and chapter content are required.' });
    return;
  }
  if (!isValidHttpUrl(sourceUrl)) {
    res.status(400).json({ error: 'Source URL must begin with http:// or https://.' });
    return;
  }
  const store = getStore();
  const book: LibraryBook = {
    id: `book-${crypto.randomUUID().slice(0, 8)}`,
    title,
    author,
    category,
    license,
    sourceName,
    sourceUrl,
    description: description || `Open-access ${category.toLowerCase()} resource.`,
    accentColor: '#1E3A8A',
    readMinutes: Math.max(5, Math.ceil(chapterContent.split(/\s+/).length / 180)),
    level: 'All Levels',
    chapters: [{ title: chapterTitle, content: chapterContent }],
    createdAt: Date.now(),
  };
  store.books.unshift(book);
  saveStore();
  res.status(201).json({ book });
});

app.delete('/api/admin/books/:id', requireAdmin, (req: Request, res: Response) => {
  const store = getStore();
  const idx = store.books.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }
  store.books.splice(idx, 1);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/admin/community/:id/moderate', requireAdmin, (req: Request, res: Response) => {
  const store = getStore();
  const post = store.communityPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const action = String(req.body?.action || '');
  if (action === 'hide') post.hidden = true;
  else if (action === 'restore') {
    post.hidden = false;
    post.reports = [];
  } else if (action === 'delete') {
    store.communityPosts = store.communityPosts.filter((p) => p.id !== req.params.id);
  }
  saveStore();
  res.json({ ok: true });
});

// ---------- Vite Dev Middleware or Static Production Build ----------
async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KING WAY STUDY server running at http://localhost:${PORT}`);
  });
}

start();
