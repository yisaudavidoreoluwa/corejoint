import type {
  AiLabRecord,
  ConnectionRecord,
  FeedPost,
  MemberProfile,
  PostComment,
} from '../types/platform';

const NOW = Date.now();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const GENERATED_ASSETS = {
  featuredPitchStudio: '/src/assets/images/featured_pitch_studio_1798379345044.jpg',
  pitchFintechDesk: '/src/assets/images/pitch_fintech_desk_1798379346312.jpg',
  pitchHardwareSensor: '/src/assets/images/pitch_hardware_sensor_1798379346489.jpg',
  aiLabSculpture: '/src/assets/images/ai_lab_sculpture_1798379347201.jpg',
  avatarInvestorOne: '/src/assets/images/avatar_investor_one_1798379347412.jpg',
  avatarFounderOne: '/src/assets/images/avatar_founder_one_1798379347163.jpg',
} as const;

// Pre-seeded decoy sample profiles intentionally removed — Core Joint displays real signed-up members and live post authors only.
export const SEED_MEMBERS: MemberProfile[] = [];

// Stagnant local seed posts intentionally removed — Core Joint displays live third-party synced posts and verified member posts.
export const SEED_POSTS: FeedPost[] = [];

export const SEED_COMMENTS: Record<string, PostComment[]> = {};

export const SEED_CONNECTIONS: ConnectionRecord[] = [];

export const SEED_AI_HISTORY: AiLabRecord[] = [];

export const MASHUP_DOMAINS = [
  'AgriTech',
  'DevTools',
  'Voice AI',
  'Micro-Fintech',
  'Climate Hardware',
  'EdTech',
  'Creator Economy',
  'Local Logistics',
  'Cybersecurity',
  'Health Habits',
  'Robotics',
  'Open Source',
];

export const JARGON_PRESETS = [
  'SAFE with MFN clause',
  'Idempotent API',
  'Unit Economics (LTV:CAC)',
  'Eventual Consistency',
  'Cold Start Problem',
  'Vector Embeddings',
];
