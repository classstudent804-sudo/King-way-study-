import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type UserRole = 'student' | 'admin';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  preferredLanguage: string;
  preferredLevel: string;
  bio: string;
  createdAt: number;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  preferredLanguage: string;
  preferredLevel: string;
  bio: string;
  createdAt: number;
}

export interface PlatformSettings {
  rateLimitPerMinute: number;
  activeTextModel: string;
  activeTtsModel: string;
  activeTranscribeModel: string;
  announcementBanner: string;
  communityGuidelines: string;
  enabledTools: Record<string, boolean>;
}

export interface UsageLog {
  id: string;
  userId: string;
  userName: string;
  tool: string;
  model: string;
  status: 'ok' | 'error' | 'blocked';
  latencyMs: number;
  timestamp: number;
}

export interface ErrorLog {
  id: string;
  route: string;
  message: string;
  code: string;
  timestamp: number;
}

export interface BookChapter {
  title: string;
  content: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  category: string;
  license: string;
  sourceName: string;
  sourceUrl: string;
  description: string;
  coverUrl?: string;
  accentColor: string;
  readMinutes: number;
  level: string;
  chapters: BookChapter[];
  createdAt: number;
}

export interface ReadingState {
  bookmarkedBookIds: string[];
  progressByBook: Record<string, { chapterIndex: number; percent: number; updatedAt: number }>;
}

export interface CommunityReply {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  category: string;
  title: string;
  content: string;
  likes: string[];
  replies: CommunityReply[];
  reports: { reporterId: string; reason: string; createdAt: number }[];
  hidden: boolean;
  createdAt: number;
}

export interface SavedProject {
  id: string;
  userId: string;
  type: 'note' | 'essay' | 'summary' | 'quiz' | 'flashcards' | 'grammar' | 'research' | 'planner' | 'math' | 'translation' | 'image_prompt' | 'video_script' | 'voiceover' | 'song';
  title: string;
  content: string;
  meta?: Record<string, string | number>;
  createdAt: number;
}

interface StoreShape {
  users: UserRecord[];
  settings: PlatformSettings;
  usageLogs: UsageLog[];
  errorLogs: ErrorLog[];
  books: LibraryBook[];
  readingByUser: Record<string, ReadingState>;
  communityPosts: CommunityPost[];
  savedProjects: SavedProject[];
  recoveryTokens: Record<string, { email: string; expiresAt: number }>;
  adminClaimed: boolean;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const SEED_BOOKS: LibraryBook[] = [
  {
    id: 'book-cosmos',
    title: 'Foundations of Astronomy & the Cosmos',
    author: 'OpenStax Astronomy Collective',
    category: 'Science',
    license: 'CC BY 4.0 · Open Educational Resource',
    sourceName: 'OpenStax',
    sourceUrl: 'https://openstax.org/details/books/astronomy-2e',
    description: 'An accessible guide to orbital mechanics, star formation, galaxies, and the physical laws governing our expanding universe.',
    coverUrl: '/src/assets/images/library_science_cosmos_1797784654084.jpg',
    accentColor: '#1E3A8A',
    readMinutes: 28,
    level: 'High School & University',
    createdAt: Date.now() - DAY_MS * 10,
    chapters: [
      {
        title: '1. Observing the Sky and Celestial Coordinates',
        content: `Ancient astronomers mapped the heavens by recognizing that stars appear to move together across an imaginary celestial sphere surrounding Earth. While we now know this nightly drift reflects Earth's rotation on its axis, the celestial sphere remains a precise geometric tool for locating objects in space.\n\nJust as Earth uses latitude and longitude, astronomers use Declination (degrees north or south of the celestial equator) and Right Ascension (hours, minutes, and seconds measured eastward along the equator). Understanding this grid lets observers in Lahore, Cairo, London, and Tokyo point telescopes toward the exact same nebula or planet.\n\nKey Takeaway: Seasons are not caused by Earth's distance from the Sun, but by the 23.5° axial tilt that shifts how directly sunlight strikes each hemisphere throughout the year.`
      },
      {
        title: '2. Kepler’s Laws and Gravity',
        content: `Johannes Kepler transformed astronomy by demonstrating that planets move in elliptical orbits rather than perfect circles:\n\n• First Law: Every planet follows an ellipse with the Sun at one focus.\n• Second Law: A line connecting a planet to the Sun sweeps out equal areas in equal times—meaning planets travel faster near perihelion and slower near aphelion.\n• Third Law: The square of a planet’s orbital period is proportional to the cube of its semi-major axis (P² = a³).\n\nIsaac Newton later unified these observations under universal gravitation: F = G(m₁m₂)/r², revealing why apples fall and moons remain bound in orbit by the exact same physical law.`
      },
      {
        title: '3. The Life Cycle of Stars',
        content: `Stars form inside dense molecular clouds where gravity overcomes internal gas pressure. As core temperatures climb past 10 million Kelvin, hydrogen nuclei fuse into helium, releasing radiant energy that balances gravitational collapse.\n\nLow- to medium-mass stars like our Sun spend roughly 10 billion years on the main sequence before expanding into red giants and gently shedding planetary nebulae, leaving behind Earth-sized white dwarfs. Massive stars end far more dramatically in core-collapse supernovae, forging heavy elements like iron, gold, and oxygen that seed future planets and living cells.`
      }
    ]
  },
  {
    id: 'book-geometry',
    title: 'Elements of Geometry & Proof',
    author: 'Inspired by Euclid & Open Mathematics',
    category: 'Mathematics',
    license: 'Public Domain & CC BY 4.0',
    sourceName: 'MIT OpenCourseWare',
    sourceUrl: 'https://ocw.mit.edu/courses/mathematics/',
    description: 'Master logical deduction, Euclidean axioms, golden ratios, trigonometry, and the elegant structure of three-dimensional solids.',
    coverUrl: '/src/assets/images/library_math_geometry_1797784653375.jpg',
    accentColor: '#4C1D95',
    readMinutes: 24,
    level: 'Middle & High School',
    createdAt: Date.now() - DAY_MS * 9,
    chapters: [
      {
        title: '1. Axioms, Postulates, and Deductive Proof',
        content: `Every rigorous mathematical system begins with a minimal set of accepted truths called axioms or postulates. Euclid constructed centuries of geometry from just five concise statements about points, straight lines, circles, and right angles.\n\nA deductive proof works step by step: given hypotheses, apply definitions and previously proven theorems until the conclusion follows without ambiguity. Practice writing both what you do and why it is valid.\n\nExample: The interior angles of any triangle sum to 180° because drawing a parallel line through the top vertex produces alternate interior angles equal to the two base angles along a straight line.`
      },
      {
        title: '2. Proportion and the Golden Ratio',
        content: `Two lengths a and b (with a > b > 0) satisfy the golden ratio φ when the ratio of the whole to the larger part equals the ratio of the larger part to the smaller: (a + b) / a = a / b = φ.\n\nSolving the quadratic equation φ² − φ − 1 = 0 yields φ = (1 + √5) / 2 ≈ 1.6180339. Remarkably, the ratios of consecutive Fibonacci numbers (1, 1, 2, 3, 5, 8, 13, 21…) converge smoothly to this exact value, linking discrete sequences with continuous geometry.`
      },
      {
        title: '3. Platonic Solids and Euler’s Formula',
        content: `Only five convex regular polyhedra exist in three-dimensional space: the Tetrahedron, Cube, Octahedron, Dodecahedron, and Icosahedron. Each is bounded by identical regular polygons meeting symmetrically at every vertex.\n\nFor every convex polyhedron, Leonhard Euler proved the timeless invariant:\nV − E + F = 2\nwhere V is the number of vertices, E is edges, and F is faces. Try checking a cube: 8 − 12 + 6 = 2.`
      }
    ]
  },
  {
    id: 'book-algorithms',
    title: 'Introduction to Algorithms & Data Structures',
    author: 'Open CS Curriculum Project',
    category: 'Computer Science',
    license: 'CC BY-NC-SA 4.0 · Open Resource',
    sourceName: 'Open Textbook Library',
    sourceUrl: 'https://open.umn.edu/opentextbooks/subjects/computer-science-information-systems',
    description: 'Build clear intuition for computational thinking, Big-O complexity, binary trees, sorting strategies, and graph traversal.',
    coverUrl: '/src/assets/images/library_cs_algorithms_1797784652488.jpg',
    accentColor: '#0F172A',
    readMinutes: 32,
    level: 'High School & University',
    createdAt: Date.now() - DAY_MS * 8,
    chapters: [
      {
        title: '1. Measuring Efficiency with Big-O Notation',
        content: `Correct code solves a problem; efficient code solves it gracefully as input size n grows to millions. Big-O notation characterizes the upper bound of how runtime or memory scales:\n\n• O(1) Constant: Accessing an array item by index.\n• O(log n) Logarithmic: Binary search halving the search space each step.\n• O(n) Linear: Scanning an unsorted list once.\n• O(n log n) Linearithmic: Merge sort dividing and merging sorted halves.\n• O(n²) Quadratic: Nested loops comparing every pair of items.\n\nChoosing binary search over linear search on one billion sorted entries reduces work from ~1,000,000,000 comparisons to at most 30.`
      },
      {
        title: '2. Trees, Recursion, and Divide-and-Conquer',
        content: `A binary search tree stores keys so every node in the left subtree is smaller than its parent, while every node in the right subtree is larger. Balanced trees guarantee search, insert, and delete operations run in O(log n) time.\n\nRecursion pairs a clear base case with a smaller self-similar subproblem. Always confirm that each recursive step moves closer to the base case to avoid infinite loops or stack overflows.`
      },
      {
        title: '3. Graphs and Shortest Paths',
        content: `Cities connected by roads, students sharing study groups, and web pages linking to articles are all graphs made of vertices (nodes) and edges (connections). Breadth-First Search (BFS) explores layer by layer using a queue, finding shortest paths in unweighted graphs. When edges carry positive weights such as travel time, Dijkstra’s algorithm greedily locks in the nearest unvisited node using a priority queue.`
      }
    ]
  },
  {
    id: 'book-literature',
    title: 'Voices of World Literature & Critical Reading',
    author: 'Global Humanities Commons',
    category: 'Literature',
    license: 'Public Domain Anthology',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/',
    description: 'Explore timeless essays, storytelling craft, rhetorical analysis, and comparative literary traditions from across cultures.',
    coverUrl: '/src/assets/images/library_literature_world_1797784655169.jpg',
    accentColor: '#3730A3',
    readMinutes: 22,
    level: 'All Levels',
    createdAt: Date.now() - DAY_MS * 7,
    chapters: [
      {
        title: '1. Reading Closely for Theme and Voice',
        content: `Active reading means holding a quiet conversation with the text. Pay attention not only to what happens, but to why the author chose a particular metaphor, pacing, or narrative viewpoint.\n\nWhen analyzing any passage, ask three questions:\n1. What tension or central question anchors this paragraph?\n2. How does the tone shift from beginning to end?\n3. Which concrete image lingers after you finish reading?`
      },
      {
        title: '2. Crafting Persuasive Academic Essays',
        content: `Strong essays guide readers effortlessly from curiosity to insight. Anchor your introduction with a crisp, arguable thesis statement rather than a vague summary. Build each body paragraph around a clear claim, specific textual evidence, and thoughtful analysis explaining how that evidence advances your thesis.\n\nRead your final draft aloud: awkward rhythm, repetitive phrasing, and missing transitions become immediately audible.`
      }
    ]
  },
  {
    id: 'book-world-history',
    title: 'Crossroads of World History & Scholarship',
    author: 'Open History Scholars',
    category: 'History',
    license: 'CC BY 4.0 · Open Educational Resource',
    sourceName: 'OpenStax World History',
    sourceUrl: 'https://openstax.org/subjects/humanities',
    description: 'Trace the rise of ancient libraries, the Silk Road exchange of ideas, the House of Wisdom, and modern global scholarship.',
    accentColor: '#7C2D12',
    readMinutes: 25,
    level: 'High School & University',
    createdAt: Date.now() - DAY_MS * 6,
    chapters: [
      {
        title: '1. Ancient Centers of Learning',
        content: `Across continents, early societies preserved hard-won knowledge in enduring archives—from the clay tablets of Mesopotamia and the Library of Alexandria to Nalanda in India and the House of Wisdom in Baghdad. Scholars translated works across Greek, Sanskrit, Syriac, Arabic, Persian, and Latin, proving that education flourishes most brightly when cultures exchange ideas freely.`
      },
      {
        title: '2. Printing, Literacy, and Public Education',
        content: `Movable type and later public schooling transformed knowledge from a privilege held by a few into a shared foundation for global progress. Today, digital open textbooks continue that tradition by allowing students everywhere to read, question, and contribute regardless of geography or income.`
      }
    ]
  },
  {
    id: 'book-languages',
    title: 'Foundations of Multilingual Fluency',
    author: 'Global Language Lab',
    category: 'Languages',
    license: 'CC BY 4.0 · Open Educational Resource',
    sourceName: 'LibreTexts Humanities',
    sourceUrl: 'https://human.libretexts.org/',
    description: 'Practical cognitive science strategies for mastering pronunciation, grammar patterns, spaced repetition, and reading in new scripts.',
    accentColor: '#0F766E',
    readMinutes: 19,
    level: 'All Levels',
    createdAt: Date.now() - DAY_MS * 5,
    chapters: [
      {
        title: '1. Comprehensible Input and Active Recall',
        content: `Research in second-language acquisition shows two habits outperform passive memorization: daily exposure to meaningful content just slightly above your current level, and active recall using spaced repetition.\n\nPair short reading passages with natural audio pronunciation. Even fifteen focused minutes per day builds stronger neural pathways than a single marathon session once a week.`
      },
      {
        title: '2. Navigating Scripts and Directionality',
        content: `Languages carry rich writing systems—from right-to-left abjads such as Arabic and Urdu, to Devanagari abugidas in Hindi, to logographic Hanzi characters in Chinese, and Latin alphabets across Europe and the Americas. Start by connecting sounds to real high-frequency words rather than drilling isolated symbols.`
      }
    ]
  },
  {
    id: 'book-clean-tech',
    title: 'Modern Technology & Engineering Ethics',
    author: 'Open Engineering Press',
    category: 'Technology',
    license: 'CC BY 4.0 · Open Educational Resource',
    sourceName: 'NASA Technical Publications',
    sourceUrl: 'https://www.nasa.gov/ebooks/',
    description: 'Understand networks, renewable energy systems, human-centered software design, and responsible artificial intelligence.',
    accentColor: '#1D4ED8',
    readMinutes: 21,
    level: 'High School & University',
    createdAt: Date.now() - DAY_MS * 4,
    chapters: [
      {
        title: '1. How the Internet Moves Information',
        content: `Every message sent across the web is broken into small packets labeled with source and destination addresses. Routers collaborate dynamically to forward packets across fiber-optic cables, wireless towers, and satellites, while transport protocols like TCP verify that every piece arrives in order without loss.`
      },
      {
        title: '2. Building Responsible, Accessible Systems',
        content: `Great technology serves people with dignity, transparency, and privacy. That means protecting personal credentials, designing interfaces readable in bright sunlight and by screen readers, checking AI outputs for accuracy, and keeping learning tools open and affordable for students worldwide.`
      }
    ]
  }
];

const SEED_POSTS: CommunityPost[] = [
  {
    id: 'post-welcome',
    authorId: 'system',
    authorName: 'King Way Study Team',
    category: 'Study Tips',
    title: 'Welcome to the King Way Study Community — How do you organize your daily revision?',
    content: 'Every question is a step towards knowledge! Share your favorite study routine (Pomodoro, active recall flashcards, teaching back concepts, or morning deep work) to help fellow students around the world prepare with confidence.',
    likes: ['seed-1', 'seed-2'],
    reports: [],
    hidden: false,
    createdAt: Date.now() - DAY_MS * 2,
    replies: [
      {
        id: 'reply-1',
        authorId: 'seed-student-1',
        authorName: 'Amina R.',
        content: 'I turn each lecture chapter into 8 flashcards using the Study Tools tab and review them for 10 minutes before sleep. Huge difference in retention!',
        createdAt: Date.now() - DAY_MS,
      }
    ]
  },
  {
    id: 'post-math-tip',
    authorId: 'seed-student-2',
    authorName: 'Daniel K.',
    category: 'Mathematics',
    title: 'Best way to intuit trigonometric identities instead of cramming?',
    content: 'Whenever I forget sin²(θ) + cos²(θ) = 1 or double-angle formulas, drawing the unit circle clears everything up immediately. What visual tricks helped you master trig or calculus?',
    likes: ['seed-1'],
    reports: [],
    hidden: false,
    createdAt: Date.now() - DAY_MS * 3,
    replies: []
  }
];

const DEFAULT_SETTINGS: PlatformSettings = {
  rateLimitPerMinute: 25,
  activeTextModel: 'gemini-helium',
  activeTtsModel: 'gemini-3.8-flash-lite-tts',
  activeTranscribeModel: 'gemini-3.5-transcribe',
  announcementBanner: 'Free to use for students worldwide. Powered by Google Gemini (subject to API provider free-tier limits).',
  communityGuidelines: 'Be respectful, cite honest sources, protect personal privacy (never share phone numbers, passwords, or private addresses), encourage curiosity, and report harmful or off-topic posts for moderation.',
  enabledTools: {
    chat: true,
    math: true,
    study: true,
    translate: true,
    voice: true,
    transcribe: true,
    image: true,
    video: true,
    music: true,
    library: true,
    community: true,
  }
};

function createEmptyStore(): StoreShape {
  return {
    users: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    usageLogs: [],
    errorLogs: [],
    books: structuredClone(SEED_BOOKS),
    readingByUser: {},
    communityPosts: structuredClone(SEED_POSTS),
    savedProjects: [],
    recoveryTokens: {},
    adminClaimed: false,
  };
}

let store: StoreShape = loadStore();

// Ephemeral in-memory session store (no secrets written to disk)
const sessions = new Map<string, { userId: string; role: UserRole; expiresAt: number }>();

function loadStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createEmptyStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    const defaults = createEmptyStore();
    const rawSettings = parsed.settings as Partial<PlatformSettings> | undefined;
    const banner = typeof rawSettings?.announcementBanner === 'string'
      && !/credit/i.test(rawSettings.announcementBanner)
      ? rawSettings.announcementBanner
      : defaults.settings.announcementBanner;
    return {
      ...defaults,
      users: Array.isArray(parsed.users) ? parsed.users : defaults.users,
      usageLogs: Array.isArray(parsed.usageLogs) ? parsed.usageLogs : defaults.usageLogs,
      errorLogs: Array.isArray(parsed.errorLogs) ? parsed.errorLogs : defaults.errorLogs,
      readingByUser: parsed.readingByUser || defaults.readingByUser,
      savedProjects: Array.isArray(parsed.savedProjects) ? parsed.savedProjects : defaults.savedProjects,
      recoveryTokens: parsed.recoveryTokens || defaults.recoveryTokens,
      adminClaimed: Boolean(parsed.adminClaimed),
      settings: {
        rateLimitPerMinute: typeof rawSettings?.rateLimitPerMinute === 'number'
          ? rawSettings.rateLimitPerMinute
          : defaults.settings.rateLimitPerMinute,
        activeTextModel: rawSettings?.activeTextModel || defaults.settings.activeTextModel,
        activeTtsModel: rawSettings?.activeTtsModel || defaults.settings.activeTtsModel,
        activeTranscribeModel: rawSettings?.activeTranscribeModel || defaults.settings.activeTranscribeModel,
        announcementBanner: banner,
        communityGuidelines: rawSettings?.communityGuidelines || defaults.settings.communityGuidelines,
        enabledTools: { ...defaults.settings.enabledTools, ...(rawSettings?.enabledTools || {}) },
      },
      books: Array.isArray(parsed.books) && parsed.books.length > 0 ? parsed.books : defaults.books,
      communityPosts: Array.isArray(parsed.communityPosts) ? parsed.communityPosts : defaults.communityPosts,
    };
  } catch {
    return createEmptyStore();
  }
}

export function saveStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function getStore(): StoreShape {
  return store;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function createSession(userId: string, role: UserRole): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    userId,
    role,
    expiresAt: Date.now() + DAY_MS * 7,
  });
  return token;
}

export function getSession(token: string | undefined): { userId: string; role: UserRole } | null {
  if (!token) return null;
  const record = sessions.get(token);
  if (!record) return null;
  if (record.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return { userId: record.userId, role: record.role };
}

export function deleteSession(token: string): void {
  sessions.delete(token);
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    preferredLevel: user.preferredLevel,
    bio: user.bio,
    createdAt: user.createdAt,
  };
}

export function recordUsage(entry: Omit<UsageLog, 'id' | 'timestamp'>): void {
  store.usageLogs.unshift({
    ...entry,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  });
  if (store.usageLogs.length > 500) {
    store.usageLogs.length = 500;
  }
  saveStore();
}

export function recordError(route: string, message: string, code: string): void {
  store.errorLogs.unshift({
    id: crypto.randomUUID(),
    route,
    message: message.slice(0, 400),
    code,
    timestamp: Date.now(),
  });
  if (store.errorLogs.length > 200) {
    store.errorLogs.length = 200;
  }
  saveStore();
}

export function isValidHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getReadingState(userId: string): ReadingState {
  if (!store.readingByUser[userId]) {
    store.readingByUser[userId] = {
      bookmarkedBookIds: [],
      progressByBook: {},
    };
  }
  return store.readingByUser[userId];
}
