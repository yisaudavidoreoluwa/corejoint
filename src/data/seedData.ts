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

export const SEED_MEMBERS: MemberProfile[] = [
  {
    userId: 'seed_investor_ananya',
    visibility: 'public',
    displayName: 'Ananya Verma',
    handle: 'ananyavc',
    role: 'investor',
    headline: 'Partner, Redline Seed Ventures',
    bio: 'Backing technical founders building applied AI infrastructure, fintech rails, and hardware telemetry across Europe and South Asia.',
    focus: 'Developer Tools & Industrial AI',
    seeking: 'Pre-seed founders with working prototypes',
    offering: 'First checks ($150K-$500K) and customer intros',
    location: 'London',
    avatarUrl: GENERATED_ASSETS.avatarInvestorOne,
    createdAtMs: NOW - 30 * DAY,
    updatedAtMs: NOW - 2 * DAY,
  },
  {
    userId: 'seed_founder_devon',
    visibility: 'public',
    displayName: 'Devon Kapoor',
    handle: 'devonships',
    role: 'founder',
    headline: 'Co-founder at Kiln Grid',
    bio: 'Former embedded systems engineer building compact acoustic sensors that spot industrial motor failures weeks ahead of downtime.',
    focus: 'Hardware & Edge Telemetry',
    seeking: 'Seed co-lead and pilot manufacturing partners',
    offering: 'BOM optimization feedback for hardware founders',
    location: 'Bengaluru',
    avatarUrl: GENERATED_ASSETS.avatarFounderOne,
    createdAtMs: NOW - 25 * DAY,
    updatedAtMs: NOW - 1 * DAY,
  },
  {
    userId: 'seed_founder_clara',
    visibility: 'public',
    displayName: 'Clara Okafor',
    handle: 'clara_ledger',
    role: 'founder',
    headline: 'Founder at ClearFloat',
    bio: 'Automating multi-currency treasury reconciliation for small export businesses that still juggle spreadsheets every Friday night.',
    focus: 'B2B Fintech & Treasury',
    seeking: 'Design partners processing $50K+/mo in invoices',
    offering: 'Honest teardown of onboarding flows',
    location: 'Lagos / London',
    avatarUrl: '',
    createdAtMs: NOW - 19 * DAY,
    updatedAtMs: NOW - 5 * HOUR,
  },
  {
    userId: 'seed_investor_marcus',
    visibility: 'public',
    displayName: 'Marcus Chen',
    handle: 'mchen_angel',
    role: 'investor',
    headline: 'Operator Angel & ex-VP Engineering',
    bio: 'Writing $25K-$100K checks into early software teams that ship fast and write clean post-mortems.',
    focus: 'API Infrastructure & Security',
    seeking: 'Founders who love talking to skeptical buyers',
    offering: 'Architecture reviews and first-hire recruiting',
    location: 'Singapore',
    avatarUrl: '',
    createdAtMs: NOW - 28 * DAY,
    updatedAtMs: NOW - 3 * DAY,
  },
  {
    userId: 'seed_beginner_maya',
    visibility: 'public',
    displayName: 'Maya Haddad',
    handle: 'maya_codes',
    role: 'beginner',
    headline: 'Self-taught developer shipping my first SaaS',
    bio: 'Three months into TypeScript and React. Documenting every bug, milestone, and startup term I decode along the way.',
    focus: 'Full-Stack Web & AI APIs',
    seeking: 'Code review buddy and micro-SaaS advice',
    offering: 'Fresh beginner UX testing for your product',
    location: 'Toronto',
    avatarUrl: '',
    createdAtMs: NOW - 12 * DAY,
    updatedAtMs: NOW - 6 * HOUR,
  },
  {
    userId: 'seed_beginner_tomas',
    visibility: 'public',
    displayName: 'Tomas Lindqvist',
    handle: 'tomas_learns',
    role: 'beginner',
    headline: 'Mechanical student exploring founder life',
    bio: 'Switching from CAD drawings to building web tools for small workshops. Curious how early funding actually works.',
    focus: 'CAD Automation & Learning',
    seeking: 'Co-founder perspective from software devs',
    offering: '3D prototyping advice and workshop contacts',
    location: 'Stockholm',
    avatarUrl: '',
    createdAtMs: NOW - 10 * DAY,
    updatedAtMs: NOW - 12 * HOUR,
  },
];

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
