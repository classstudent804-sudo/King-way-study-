export type NavSection =
  | 'home'
  | 'chat'
  | 'music'
  | 'video'
  | 'images'
  | 'library'
  | 'math'
  | 'voice'
  | 'translator'
  | 'study'
  | 'community'
  | 'dashboard'
  | 'settings'
  | 'admin';

export type LanguageCode = 'en' | 'ps' | 'ur' | 'ar' | 'hi' | 'fr' | 'es' | 'zh' | 'de';

export type ThemeMode = 'light' | 'dark';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'admin';
  preferredLanguage: string;
  preferredLevel: string;
  bio: string;
  createdAt: number;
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

export interface PlatformSettingsPublic {
  announcementBanner: string;
  communityGuidelines: string;
  enabledTools: Record<string, boolean>;
}

export interface StatusResponse {
  apiStatus: ApiStatusSummary;
  settings: PlatformSettingsPublic;
  adminNeedsSetup: boolean;
  user: PublicUser | null;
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
  category: string;
}
