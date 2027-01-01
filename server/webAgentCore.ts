import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cleanText,
  getAiClient,
  getErrorPayload,
  hasGeminiApiKey,
  MODEL_NAME,
} from './aiCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const AGENT_INTERVAL_MS = 5 * 1000; // 5-second live sync cycle
const MAX_CACHED_POSTS = 48;
const AGENT_CACHE_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'core-joint-data')
  : path.resolve(__dirname, '..', 'data');
const AGENT_CACHE_FILE = path.join(AGENT_CACHE_DIR, 'web_feed_cache.json');

// Per-platform cooldowns keep 5s Core Joint syncs snappy without hitting upstream rate limits
const SOURCE_COOLDOWNS_MS: Record<string, number> = {
  hn: 15 * 1000,
  devto: 20 * 1000,
  lobsters: 25 * 1000,
  github: 60 * 1000,
  gemini: 3 * 60 * 1000,
};

type UserRole = 'investor' | 'founder' | 'beginner';
type PostCategory = 'pitch' | 'build_log' | 'question' | 'thesis';
type FundingStage = '' | 'Idea' | 'Pre-Seed' | 'Seed' | 'Series A';

export interface CachedWebPost {
  postId: string;
  visibility: 'public';
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  authorHeadline: string;
  authorAvatarUrl: string;
  category: PostCategory;
  title: string;
  body: string;
  codeSnippet: string;
  tags: string[];
  stage: FundingStage;
  fundingTarget: string;
  traction: string;
  imageUrl: string;
  likesCount: number;
  commentsCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  source: 'web';
  sourceUrl: string;
  sourceName: string;
  originalPoster: string;
  discoveredAtMs: number;
}

interface AgentCacheState {
  posts: CachedWebPost[];
  lastRunAtMs: number | null;
  lastAddedCount: number;
  lastSummary: string;
  lastError: string | null;
}

function trimExcerpt(value: string, maxLen = 420): string {
  const cleaned = value.trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[.,;:!?-]+$/, '')}…`;
}

const MIN_DISPLAY_YEAR = 2026;
const MAX_DISPLAY_YEAR = 2027;
const MIN_DISPLAY_YEAR_SEC = Math.floor(Date.UTC(MIN_DISPLAY_YEAR, 0, 1) / 1000);

function isPostInYearRange(createdAtMs: number): boolean {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return false;
  const year = new Date(createdAtMs).getUTCFullYear();
  return year >= MIN_DISPLAY_YEAR && year <= MAX_DISPLAY_YEAR;
}

function isBoilerplateBody(body?: string | null): boolean {
  if (!body) return true;
  const trimmed = body.trim();
  if (trimmed.length < 25) return true;
  return /(open this post to read|open to read the full thread|engineering and product thread shared by|shared by @?[\w.-]+ in the founder network|startup discussion shared by @?[\w.-]+\.|open-source saas project actively built by)/i.test(
    trimmed,
  );
}

function cleanForumTitle(raw: string): string {
  return raw
    .replace(/^\s*(Show|Ask|Launch|Tell)\s+HN\s*:\s*/i, '')
    .trim();
}

export interface ExternalComment {
  commentId: string;
  authorName: string;
  body: string;
  createdAtMs: number;
  sourceName: string;
  sourceUrl: string;
  depth: number;
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getDomainLabel(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return 'Public Web';
  }
}

function makeStableWebPostId(urlStr: string, title: string): string {
  const hash = crypto
    .createHash('sha1')
    .update(`${urlStr.toLowerCase().trim()}|${title.toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 14);
  return `web_${hash}`;
}

function makeWebAuthorId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `web_author_${slug || 'poster'}`;
}

function loadAgentCache(): AgentCacheState {
  try {
    if (!fs.existsSync(AGENT_CACHE_FILE)) {
      return {
        posts: [],
        lastRunAtMs: null,
        lastAddedCount: 0,
        lastSummary:
          'Agent ready to scan open startup pitches, founders, investors, and builder updates.',
        lastError: null,
      };
    }
    const raw = fs.readFileSync(AGENT_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AgentCacheState>;
    const posts = Array.isArray(parsed.posts)
      ? parsed.posts.filter(
          (p) =>
            p &&
            isSafeHttpsUrl(p.sourceUrl) &&
            isPostInYearRange(p.createdAtMs) &&
            !isBoilerplateBody(p.body),
        )
      : [];
    return {
      posts: posts.slice(0, MAX_CACHED_POSTS),
      lastRunAtMs: typeof parsed.lastRunAtMs === 'number' ? parsed.lastRunAtMs : null,
      lastAddedCount:
        typeof parsed.lastAddedCount === 'number' ? parsed.lastAddedCount : 0,
      lastSummary: typeof parsed.lastSummary === 'string' ? parsed.lastSummary : '',
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
    };
  } catch {
    return {
      posts: [],
      lastRunAtMs: null,
      lastAddedCount: 0,
      lastSummary: '',
      lastError: null,
    };
  }
}

function saveAgentCache(state: AgentCacheState) {
  try {
    if (!fs.existsSync(AGENT_CACHE_DIR)) {
      fs.mkdirSync(AGENT_CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(AGENT_CACHE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Gracefully skip disk persistence on read-only serverless filesystems
  }
}

export const agentCache = loadAgentCache();
let agentRunning = false;
const sourceLastRunMs: Record<string, number> = {};
const sourceBackoffUntilMs: Record<string, number> = {};

function shouldPollSource(sourceKey: string, now: number, forceAll: boolean): boolean {
  if (forceAll) return true;
  if (now < (sourceBackoffUntilMs[sourceKey] ?? 0)) return false;
  const last = sourceLastRunMs[sourceKey] ?? 0;
  const cooldown = SOURCE_COOLDOWNS_MS[sourceKey] ?? 30 * 1000;
  return now - last >= cooldown;
}

function recordSourceResult(sourceKey: string, now: number, err?: unknown) {
  sourceLastRunMs[sourceKey] = now;
  if (!err) {
    delete sourceBackoffUntilMs[sourceKey];
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('403')) {
    sourceBackoffUntilMs[sourceKey] = now + 2 * 60 * 1000;
  }
}

export function buildAgentStatusPayload() {
  return {
    running: agentRunning,
    lastRunAtMs: agentCache.lastRunAtMs,
    nextRunAtMs: agentCache.lastRunAtMs ? agentCache.lastRunAtMs + AGENT_INTERVAL_MS : null,
    intervalMinutes: Number((AGENT_INTERVAL_MS / 60000).toFixed(2)),
    intervalSeconds: Math.round(AGENT_INTERVAL_MS / 1000),
    platforms: hasGeminiApiKey()
      ? ['Founder Forum', 'Builder Community', 'Maker Circle', 'Open Source', 'Community Search']
      : ['Founder Forum', 'Builder Community', 'Maker Circle', 'Open Source'],
    totalDiscovered: agentCache.posts.length,
    lastAddedCount: agentCache.lastAddedCount,
    lastSummary: agentCache.lastSummary,
    lastError: agentCache.lastError,
  };
}

export function getAgentPostsPayload() {
  const cleanPosts = agentCache.posts.filter(
    (p) => isPostInYearRange(p.createdAtMs) && !isBoilerplateBody(p.body),
  );
  return {
    posts: cleanPosts,
    status: buildAgentStatusPayload(),
  };
}

function extractCitations(interaction: unknown): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const citations: Array<{ url: string; title: string }> = [];
  const steps =
    (
      interaction as {
        steps?: Array<{
          type?: string;
          content?: Array<{
            type?: string;
            annotations?: Array<{ type?: string; url?: string; title?: string }>;
          }>;
        }>;
      }
    )?.steps ?? [];

  for (const step of steps) {
    if (step?.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block?.type !== 'text') continue;
      for (const ann of block.annotations ?? []) {
        if (ann?.type === 'url_citation' && ann.url && isSafeHttpsUrl(ann.url)) {
          const cleanUrl = ann.url.trim();
          if (!seen.has(cleanUrl)) {
            seen.add(cleanUrl);
            citations.push({
              url: cleanUrl,
              title: cleanText(ann.title || getDomainLabel(cleanUrl), 120),
            });
          }
        }
      }
    }
  }
  return citations;
}

function extractJsonArrayFromText(rawText: string): Array<Record<string, unknown>> {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    candidates.unshift(fencedMatch[1].trim());
  }

  const startIdx = trimmed.indexOf('[');
  const endIdx = trimmed.lastIndexOf(']');
  if (startIdx !== -1 && endIdx > startIdx) {
    candidates.push(trimmed.slice(startIdx, endIdx + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        );
      }
      if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { items?: unknown[] }).items)
      ) {
        return (parsed as { items: unknown[] }).items.filter(
          (item): item is Record<string, unknown> =>
            Boolean(item && typeof item === 'object'),
        );
      }
    } catch {
      // Try next candidate
    }
  }
  return [];
}

function normalizeRole(value: unknown): UserRole {
  const lower = String(value || '').toLowerCase();
  if (lower.includes('invest') || lower.includes('vc') || lower.includes('angel'))
    return 'investor';
  if (lower.includes('begin') || lower.includes('learn') || lower.includes('student'))
    return 'beginner';
  return 'founder';
}

function normalizeCategory(value: unknown): PostCategory {
  const lower = String(value || '').toLowerCase();
  if (lower.includes('pitch') || lower.includes('launch') || lower.includes('fund'))
    return 'pitch';
  if (lower.includes('thesis') || lower.includes('invest') || lower.includes('essay'))
    return 'thesis';
  if (
    lower.includes('question') ||
    lower.includes('q&a') ||
    lower.includes('begin') ||
    lower.includes('guide')
  ) {
    return 'question';
  }
  return 'build_log';
}

function normalizeStage(value: unknown): FundingStage {
  const lower = String(value || '').toLowerCase();
  if (lower.includes('series a')) return 'Series A';
  if (lower.includes('pre-seed') || lower.includes('preseed')) return 'Pre-Seed';
  if (lower.includes('seed')) return 'Seed';
  if (lower.includes('idea')) return 'Idea';
  return '';
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CoreJoint-DiscoveryAgent/1.0 (+https://corejoint.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${getDomainLabel(url)}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface HnHit {
  objectID?: string;
  title?: string;
  url?: string;
  author?: string;
  story_text?: string;
  points?: number;
  num_comments?: number;
  created_at_i?: number;
}

interface DevToArticle {
  id?: number;
  title?: string;
  description?: string;
  body_markdown?: string;
  body_html?: string;
  url?: string;
  published_timestamp?: string;
  published_at?: string;
  positive_reactions_count?: number;
  public_reactions_count?: number;
  comments_count?: number;
  tag_list?: string[];
  cover_image?: string | null;
  social_image?: string | null;
  user?: {
    name?: string;
    username?: string;
    profile_image_90?: string;
  };
}

interface LobstersStory {
  title?: string;
  url?: string;
  comments_url?: string;
  submitter_user?: string;
  tags?: string[];
  score?: number;
  comment_count?: number;
  created_at?: string;
  description_plain?: string;
}

interface GitHubRepo {
  full_name?: string;
  html_url?: string;
  description?: string | null;
  stargazers_count?: number;
  open_issues_count?: number;
  topics?: string[];
  created_at?: string;
  pushed_at?: string;
  owner?: {
    login?: string;
    avatar_url?: string;
  };
}

async function fetchHackerNewsPosts(topicFocus: string): Promise<CachedWebPost[]> {
  const now = Date.now();
  const q = topicFocus.trim();
  const yearFilter = `created_at_i>=${MIN_DISPLAY_YEAR_SEC}`;
  const showUrl = q
    ? `https://hn.algolia.com/api/v1/search?tags=show_hn&query=${encodeURIComponent(q)}&numericFilters=${yearFilter}&hitsPerPage=6`
    : `https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&numericFilters=${yearFilter}&hitsPerPage=6`;
  const thesisUrl = q
    ? `https://hn.algolia.com/api/v1/search?tags=story&query=${encodeURIComponent(`${q} startup`)}&numericFilters=${yearFilter}&hitsPerPage=5`
    : `https://hn.algolia.com/api/v1/search?tags=story&query=cofounder%20OR%20equity%20OR%20investor%20OR%20bootstrapped&numericFilters=${yearFilter}&hitsPerPage=5`;

  const [showRes, thesisRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{ hits?: HnHit[] }>(showUrl),
    fetchJsonWithTimeout<{ hits?: HnHit[] }>(thesisUrl),
  ]);

  const out: CachedWebPost[] = [];

  const hydrateBody = async (hit: HnHit): Promise<{ body: string; imageUrl: string }> => {
    const textBody = hit.story_text ? stripHtml(hit.story_text) : '';
    let imageUrl = '';
    if (textBody.length >= 45) {
      return { body: trimExcerpt(textBody, 1600), imageUrl };
    }
    if (hit.url && isSafeHttpsUrl(hit.url)) {
      const ext = await fetchSafeHtmlMetaAndText(hit.url, 3200);
      if (ext.imageUrl) imageUrl = ext.imageUrl;
      const bestText = textBody && ext.fullBody ? `${textBody}\n\n${ext.fullBody}` : ext.fullBody || textBody;
      if (bestText.trim().length >= 45) {
        return { body: trimExcerpt(bestText, 1600), imageUrl };
      }
    }
    return { body: '', imageUrl };
  };

  if (showRes.status === 'fulfilled') {
    const showHits = (showRes.value.hits ?? []).slice(0, 6);
    const hydrated = await Promise.allSettled(showHits.map((hit) => hydrateBody(hit)));
    for (let i = 0; i < showHits.length; i++) {
      const hit = showHits[i];
      const settled = hydrated[i];
      const extra = settled.status === 'fulfilled' ? settled.value : { body: '', imageUrl: '' };
      const title = cleanForumTitle(cleanText(hit.title || '', 140));
      const hnThreadUrl = hit.objectID
        ? `https://news.ycombinator.com/item?id=${hit.objectID}`
        : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl)
        ? hnThreadUrl
        : isSafeHttpsUrl(hit.url)
          ? hit.url
          : '';
      const createdAtMs = hit.created_at_i ? hit.created_at_i * 1000 : now;
      if (!title || !sourceUrl || !isPostInYearRange(createdAtMs) || isBoilerplateBody(extra.body)) continue;
      const author = cleanText(hit.author || 'founder_member', 60);
      out.push({
        postId: makeStableWebPostId(sourceUrl, title),
        visibility: 'public',
        authorId: makeWebAuthorId(author),
        authorName: author,
        authorRole: 'founder',
        authorHeadline: 'Founder · Product Launch',
        authorAvatarUrl: '',
        category: 'pitch',
        title,
        body: extra.body,
        codeSnippet: '',
        tags: q ? ['Product Launch', 'Founders', cleanText(q, 20)] : ['Product Launch', 'Founders', 'Build'],
        stage: 'Idea',
        fundingTarget: '',
        traction: hit.points
          ? `${hit.points} upvotes · ${hit.num_comments || 0} replies`
          : '',
        imageUrl: extra.imageUrl,
        likesCount: Math.max(0, Number(hit.points) || 0),
        commentsCount: Math.max(0, Number(hit.num_comments) || 0),
        createdAtMs,
        updatedAtMs: createdAtMs,
        source: 'web',
        sourceUrl,
        sourceName: 'Founder Forum',
        originalPoster: `@${author}`,
        discoveredAtMs: now,
      });
    }
  }

  if (thesisRes.status === 'fulfilled') {
    const thesisHits = (thesisRes.value.hits ?? []).slice(0, 5);
    const hydrated = await Promise.allSettled(thesisHits.map((hit) => hydrateBody(hit)));
    for (let i = 0; i < thesisHits.length; i++) {
      const hit = thesisHits[i];
      const settled = hydrated[i];
      const extra = settled.status === 'fulfilled' ? settled.value : { body: '', imageUrl: '' };
      const rawTitle = cleanText(hit.title || '', 140);
      const title = cleanForumTitle(rawTitle);
      const hnThreadUrl = hit.objectID
        ? `https://news.ycombinator.com/item?id=${hit.objectID}`
        : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl)
        ? hnThreadUrl
        : isSafeHttpsUrl(hit.url)
          ? hit.url
          : '';
      const createdAtMs = hit.created_at_i ? hit.created_at_i * 1000 : now;
      if (!title || !sourceUrl || !isPostInYearRange(createdAtMs) || isBoilerplateBody(extra.body)) continue;
      const author = cleanText(hit.author || 'community_member', 60);
      const lowerTitle = rawTitle.toLowerCase();
      const isQuestion = lowerTitle.startsWith('ask hn') || lowerTitle.includes('?');
      const isThesis =
        lowerTitle.includes('vc') ||
        lowerTitle.includes('invest') ||
        lowerTitle.includes('seed') ||
        lowerTitle.includes('fund');
      out.push({
        postId: makeStableWebPostId(sourceUrl, title),
        visibility: 'public',
        authorId: makeWebAuthorId(author),
        authorName: author,
        authorRole: isThesis ? 'investor' : 'founder',
        authorHeadline: isThesis
          ? 'Investor & Startup Partner'
          : 'Founder & Builder',
        authorAvatarUrl: '',
        category: isQuestion ? 'question' : isThesis ? 'thesis' : 'build_log',
        title,
        body: extra.body,
        codeSnippet: '',
        tags: isThesis ? ['Investing', 'Startups'] : ['Founders', 'Discussion'],
        stage: '',
        fundingTarget: '',
        traction: '',
        imageUrl: extra.imageUrl,
        likesCount: Math.max(0, Number(hit.points) || 0),
        commentsCount: Math.max(0, Number(hit.num_comments) || 0),
        createdAtMs,
        updatedAtMs: createdAtMs,
        source: 'web',
        sourceUrl,
        sourceName: 'Founder Forum',
        originalPoster: `@${author}`,
        discoveredAtMs: now,
      });
    }
  }

  return out;
}

async function fetchDevToPosts(topicFocus: string): Promise<CachedWebPost[]> {
  const now = Date.now();
  const slugTag = topicFocus
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
  const startupUrl = slugTag
    ? `https://dev.to/api/articles?tag=${encodeURIComponent(slugTag)}&per_page=3`
    : 'https://dev.to/api/articles?tag=startup&per_page=3';
  const entrepreneurUrl = 'https://dev.to/api/articles?tag=entrepreneur&per_page=2';
  const beginnerUrl = 'https://dev.to/api/articles?tag=beginners&top=7&per_page=2';

  const [startupRes, entRes, beginnerRes] = await Promise.allSettled([
    fetchJsonWithTimeout<DevToArticle[]>(startupUrl),
    fetchJsonWithTimeout<DevToArticle[]>(entrepreneurUrl),
    fetchJsonWithTimeout<DevToArticle[]>(beginnerUrl),
  ]);

  const out: CachedWebPost[] = [];
  const entries: Array<{ article: DevToArticle; kind: 'startup' | 'entrepreneur' | 'beginner' }> = [];
  if (startupRes.status === 'fulfilled' && Array.isArray(startupRes.value)) {
    for (const article of startupRes.value) entries.push({ article, kind: 'startup' });
  }
  if (entRes.status === 'fulfilled' && Array.isArray(entRes.value)) {
    for (const article of entRes.value) entries.push({ article, kind: 'entrepreneur' });
  }
  if (beginnerRes.status === 'fulfilled' && Array.isArray(beginnerRes.value)) {
    for (const article of beginnerRes.value) entries.push({ article, kind: 'beginner' });
  }

  for (const { article, kind } of entries) {
    const title = cleanText(article.title || '', 140);
    const sourceUrl = isSafeHttpsUrl(article.url) ? article.url : '';
    if (!title || !sourceUrl) continue;
    const posterName = cleanText(
      article.user?.name || article.user?.username || 'Community Builder',
      60,
    );
    const username = cleanText(article.user?.username || '', 40);
    const rawDesc = stripHtml(article.description || '').trim();
    const createdAtMs = article.published_timestamp
      ? Date.parse(article.published_timestamp) || now
      : article.published_at
        ? Date.parse(article.published_at) || now
        : now;
    if (!isPostInYearRange(createdAtMs) || isBoilerplateBody(rawDesc)) continue;
    const body = trimExcerpt(rawDesc, 1200);
    const tags = Array.isArray(article.tag_list)
      ? article.tag_list
          .map((t) => cleanText(t, 20))
          .filter(Boolean)
          .slice(0, 3)
      : kind === 'beginner'
        ? ['Beginners', 'Learning']
        : ['Startups', 'Build Log'];

    out.push({
      postId: makeStableWebPostId(sourceUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(posterName),
      authorName: posterName,
      authorRole: kind === 'beginner' ? 'beginner' : 'founder',
      authorHeadline:
        kind === 'beginner'
          ? 'Tech Beginner · Learning'
          : kind === 'entrepreneur'
            ? 'Entrepreneur · Strategy'
            : 'Founder & Builder',
      authorAvatarUrl: isSafeHttpsUrl(article.user?.profile_image_90)
        ? article.user!.profile_image_90!
        : '',
      category:
        kind === 'beginner' ? 'question' : kind === 'entrepreneur' ? 'thesis' : 'build_log',
      title,
      body,
      codeSnippet: '',
      tags,
      stage: '',
      fundingTarget: '',
      traction: '',
      imageUrl: isSafeHttpsUrl(article.cover_image)
        ? article.cover_image
        : isSafeHttpsUrl(article.social_image)
          ? article.social_image
          : '',
      likesCount: Math.max(
        0,
        Number(article.positive_reactions_count ?? article.public_reactions_count) || 0,
      ),
      commentsCount: Math.max(0, Number(article.comments_count) || 0),
      createdAtMs,
      updatedAtMs: createdAtMs,
      source: 'web',
      sourceUrl,
      sourceName: 'Builder Community',
      originalPoster: username ? `@${username}` : posterName,
      discoveredAtMs: now,
    });
  }

  return out;
}

async function fetchLobstersPosts(): Promise<CachedWebPost[]> {
  const now = Date.now();
  const stories = await fetchJsonWithTimeout<LobstersStory[]>(
    'https://lobste.rs/newest.json',
  );
  if (!Array.isArray(stories)) return [];

  const out: CachedWebPost[] = [];
  const slice = stories.slice(0, 6);
  const fetchedBodies = await Promise.allSettled(
    slice.map(async (story) => {
      const desc = stripHtml(story.description_plain || '').trim();
      if (desc.length >= 45) return { body: trimExcerpt(desc, 1600), imageUrl: '' };
      if (story.url && isSafeHttpsUrl(story.url)) {
        const ext = await fetchSafeHtmlMetaAndText(story.url, 3200);
        if (ext.fullBody.trim().length >= 45) {
          return { body: trimExcerpt(ext.fullBody, 1600), imageUrl: ext.imageUrl };
        }
        return { body: '', imageUrl: ext.imageUrl };
      }
      return { body: '', imageUrl: '' };
    }),
  );

  for (let i = 0; i < slice.length; i++) {
    const story = slice[i];
    const settled = fetchedBodies[i];
    const extra = settled.status === 'fulfilled' ? settled.value : { body: '', imageUrl: '' };
    const title = cleanText(story.title || '', 140);
    const sourceUrl = isSafeHttpsUrl(story.comments_url)
      ? story.comments_url
      : isSafeHttpsUrl(story.url)
        ? story.url
        : '';
    const createdAtMs = story.created_at ? Date.parse(story.created_at) || now : now;
    if (!title || !sourceUrl || !isPostInYearRange(createdAtMs) || isBoilerplateBody(extra.body)) continue;
    const poster = cleanText(story.submitter_user || 'builder', 60);
    const tags = Array.isArray(story.tags)
      ? story.tags
          .map((t) => cleanText(t, 20))
          .filter(Boolean)
          .slice(0, 3)
      : ['Engineering', 'Builders'];

    out.push({
      postId: makeStableWebPostId(sourceUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(poster),
      authorName: poster,
      authorRole: 'founder',
      authorHeadline: 'Product Builder',
      authorAvatarUrl: '',
      category: tags.includes('ask') ? 'question' : 'build_log',
      title,
      body: extra.body,
      codeSnippet: '',
      tags,
      stage: '',
      fundingTarget: '',
      traction: '',
      imageUrl: extra.imageUrl,
      likesCount: Math.max(0, Number(story.score) || 0),
      commentsCount: Math.max(0, Number(story.comment_count) || 0),
      createdAtMs,
      updatedAtMs: createdAtMs,
      source: 'web',
      sourceUrl,
      sourceName: 'Maker Circle',
      originalPoster: `@${poster}`,
      discoveredAtMs: now,
    });
  }

  return out;
}

async function fetchGitHubProjects(topicFocus: string): Promise<CachedWebPost[]> {
  const now = Date.now();
  const ninetyDaysAgo = new Date(now - 90 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const slugTopic = topicFocus
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
  const query = slugTopic
    ? `stars:>50 topic:${slugTopic} pushed:>${ninetyDaysAgo}`
    : `stars:>100 topic:saas pushed:>${ninetyDaysAgo}`;
  const data = await fetchJsonWithTimeout<{ items?: GitHubRepo[] }>(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=updated&per_page=3`,
  );
  const out: CachedWebPost[] = [];

  for (const repo of data.items ?? []) {
    const title = cleanText(repo.full_name || '', 140);
    const sourceUrl = isSafeHttpsUrl(repo.html_url) ? repo.html_url : '';
    if (!title || !sourceUrl) continue;
    const owner = cleanText(repo.owner?.login || 'github_dev', 60);
    const rawRepoDesc = stripHtml(repo.description || '').trim();
    const createdAtMs = repo.created_at
      ? Date.parse(repo.created_at) || now
      : repo.pushed_at
        ? Date.parse(repo.pushed_at) || now
        : now;
    if (!isPostInYearRange(createdAtMs) || isBoilerplateBody(rawRepoDesc)) continue;
    const body = trimExcerpt(rawRepoDesc, 420);
    const tags = Array.isArray(repo.topics)
      ? repo.topics
          .map((t) => cleanText(t, 20))
          .filter(Boolean)
          .slice(0, 3)
      : ['Open Source', 'Builders'];
    const ogThumb = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(title)
      ? `https://opengraph.githubassets.com/1/${title}`
      : '';

    out.push({
      postId: makeStableWebPostId(sourceUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(owner),
      authorName: owner,
      authorRole: 'founder',
      authorHeadline: 'Open-Source Founder',
      authorAvatarUrl: isSafeHttpsUrl(repo.owner?.avatar_url)
        ? repo.owner!.avatar_url!
        : '',
      category: 'build_log',
      title,
      body,
      codeSnippet: '',
      tags,
      stage: '',
      fundingTarget: '',
      traction: repo.stargazers_count
        ? `${repo.stargazers_count} stars · ${repo.open_issues_count || 0} open threads`
        : '',
      imageUrl: ogThumb,
      likesCount: Math.max(0, Number(repo.stargazers_count) || 0),
      commentsCount: Math.max(0, Number(repo.open_issues_count) || 0),
      createdAtMs,
      updatedAtMs: repo.pushed_at ? Date.parse(repo.pushed_at) || createdAtMs : createdAtMs,
      source: 'web',
      sourceUrl,
      sourceName: 'Open Source',
      originalPoster: `@${owner}`,
      discoveredAtMs: now,
    });
  }

  return out;
}

async function fetchGeminiGroundedPosts(topicFocus: string): Promise<CachedWebPost[]> {
  if (!hasGeminiApiKey()) return [];
  const startedAt = Date.now();
  const cleanFocus = cleanText(topicFocus, 100);
  const focusLine = cleanFocus
    ? `Focus especially on topics related to: ${cleanFocus}.`
    : 'Cover a balanced mix across early-stage startup pitches/launches, public investor theses, founder build updates, and beginner entrepreneurship discussions.';

  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    tools: [{ type: 'google_search' }],
    store: false,
    system_instruction:
      "You are Core Joint's Web Discovery Agent. Use Google Search to find REAL, recent public startup pitches, founder build logs, investor theses, and tech-beginner entrepreneurship discussions on the open web. NEVER fabricate URLs, people, or funding numbers. Return ONLY a valid JSON array of 4 real items.",
    input: `${focusLine}

Return a JSON array where each item has: title, summary, category ("pitch"|"build_log"|"thesis"|"question"), posterName, posterRole ("investor"|"founder"|"beginner"), posterHeadline, sourceUrl (must be real https:// URL), sourceName, stage, fundingTarget, traction, tags (array of 2-3 strings).`,
  });

  const citations = extractCitations(interaction);
  const rawItems = extractJsonArrayFromText(interaction.output_text || '');
  const citationByUrl = new Map(citations.map((c) => [c.url, c]));
  const discovered: CachedWebPost[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const title = cleanText(item.title, 140);
    const body = cleanText(item.summary, 600);
    if (title.length < 8 || body.length < 20) continue;

    let candidateUrl = isSafeHttpsUrl(item.sourceUrl) ? item.sourceUrl.trim() : '';
    if (citations.length > 0 && candidateUrl && !citationByUrl.has(candidateUrl)) {
      const candidateDomain = getDomainLabel(candidateUrl);
      const matchingCitation = citations.find(
        (c) => getDomainLabel(c.url) === candidateDomain,
      );
      if (matchingCitation) candidateUrl = matchingCitation.url;
    }
    if (!candidateUrl && citations[i]) candidateUrl = citations[i].url;
    if (!candidateUrl || !isSafeHttpsUrl(candidateUrl)) continue;

    const sourceName =
      cleanText(item.sourceName, 40) ||
      citationByUrl.get(candidateUrl)?.title ||
      getDomainLabel(candidateUrl);
    const posterName = cleanText(item.posterName, 60) || sourceName;
    const category = normalizeCategory(item.category);
    const stage = category === 'pitch' ? normalizeStage(item.stage) : '';
    const rawTags = Array.isArray(item.tags)
      ? item.tags
          .map((t) => cleanText(t, 24))
          .filter(Boolean)
          .slice(0, 3)
      : [];
    const timestamp = startedAt - i * 18 * 60 * 1000;

    discovered.push({
      postId: makeStableWebPostId(candidateUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(posterName),
      authorName: posterName,
      authorRole: normalizeRole(item.posterRole),
      authorHeadline: cleanText(item.posterHeadline, 80) || `Via ${sourceName}`,
      authorAvatarUrl: '',
      category,
      title,
      body,
      codeSnippet: '',
      tags: rawTags.length > 0 ? rawTags : ['Web Discovery', sourceName.slice(0, 20)],
      stage,
      fundingTarget: category === 'pitch' ? cleanText(item.fundingTarget, 40) : '',
      traction: category === 'pitch' ? cleanText(item.traction, 70) : '',
      imageUrl: '',
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: timestamp,
      updatedAtMs: timestamp,
      source: 'web',
      sourceUrl: candidateUrl,
      sourceName,
      originalPoster: posterName,
      discoveredAtMs: startedAt,
    });
  }

  return discovered;
}

export async function runWebDiscoveryAgent(topicFocus = ''): Promise<{
  addedCount: number;
  posts: CachedWebPost[];
  status: ReturnType<typeof buildAgentStatusPayload>;
}> {
  if (agentRunning) {
    return {
      addedCount: 0,
      posts: agentCache.posts,
      status: buildAgentStatusPayload(),
    };
  }

  agentRunning = true;
  agentCache.lastError = null;
  const startedAt = Date.now();
  const cleanFocus = cleanText(topicFocus, 100);
  const forceAll = agentCache.posts.length === 0 || Boolean(cleanFocus);

  try {
    const tasks: Array<{
      key: string;
      label: string;
      promise: Promise<CachedWebPost[]>;
    }> = [];

    if (shouldPollSource('hn', startedAt, forceAll)) {
      tasks.push({
        key: 'hn',
        label: 'Founder Forum',
        promise: fetchHackerNewsPosts(cleanFocus),
      });
    }
    if (shouldPollSource('devto', startedAt, forceAll)) {
      tasks.push({
        key: 'devto',
        label: 'Builder Community',
        promise: fetchDevToPosts(cleanFocus),
      });
    }
    if (shouldPollSource('lobsters', startedAt, forceAll)) {
      tasks.push({
        key: 'lobsters',
        label: 'Maker Circle',
        promise: fetchLobstersPosts(),
      });
    }
    if (shouldPollSource('github', startedAt, forceAll)) {
      tasks.push({
        key: 'github',
        label: 'Open Source',
        promise: fetchGitHubProjects(cleanFocus),
      });
    }
    if (hasGeminiApiKey() && shouldPollSource('gemini', startedAt, forceAll)) {
      tasks.push({
        key: 'gemini',
        label: 'Community Search',
        promise: Promise.race([
          fetchGeminiGroundedPosts(cleanFocus),
          new Promise<CachedWebPost[]>((_resolve, reject) =>
            setTimeout(
              () => reject(new Error('Gemini search enrichment timed out.')),
              5500,
            ),
          ),
        ]),
      });
    }

    if (tasks.length === 0) {
      agentCache.lastRunAtMs = startedAt;
      return {
        addedCount: 0,
        posts: agentCache.posts,
        status: buildAgentStatusPayload(),
      };
    }

    const settled = await Promise.allSettled(tasks.map((t) => t.promise));
    const candidates: CachedWebPost[] = [];
    const activeSources: string[] = [];
    let firstError = '';

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const res = settled[i];
      if (res.status === 'fulfilled') {
        recordSourceResult(task.key, startedAt);
        if (res.value.length > 0) {
          candidates.push(...res.value);
          activeSources.push(task.label);
        }
      } else {
        recordSourceResult(task.key, startedAt, res.reason);
        if (!firstError) {
          firstError = getErrorPayload(res.reason).message;
        }
      }
    }

    const existingKeys = new Set(
      agentCache.posts.map(
        (p) => `${p.sourceUrl?.toLowerCase()}|${p.title.toLowerCase()}`,
      ),
    );
    const existingIds = new Set(agentCache.posts.map((p) => p.postId));
    const discovered: CachedWebPost[] = [];

    for (const item of candidates) {
      if (!isPostInYearRange(item.createdAtMs) || isBoilerplateBody(item.body)) continue;
      const dedupeKey = `${item.sourceUrl.toLowerCase()}|${item.title.toLowerCase()}`;
      if (existingKeys.has(dedupeKey) || existingIds.has(item.postId)) continue;
      discovered.push(item);
      existingKeys.add(dedupeKey);
      existingIds.add(item.postId);
    }

    if (candidates.length === 0 && agentCache.posts.length === 0) {
      agentCache.lastError = firstError || 'No reachable open platforms right now.';
      agentCache.lastRunAtMs = startedAt;
      saveAgentCache(agentCache);
      return {
        addedCount: 0,
        posts: agentCache.posts,
        status: buildAgentStatusPayload(),
      };
    }

    agentCache.posts = [...discovered, ...agentCache.posts]
      .filter((p) => isPostInYearRange(p.createdAtMs) && !isBoilerplateBody(p.body))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, MAX_CACHED_POSTS);
    agentCache.lastRunAtMs = startedAt;
    agentCache.lastAddedCount = discovered.length;
    agentCache.lastError = null;
    if (activeSources.length > 0) {
      const sourcesLabel = activeSources.join(', ');
      agentCache.lastSummary =
        discovered.length > 0
          ? `Synced ${discovered.length} new live ${discovered.length === 1 ? 'post' : 'posts'} from ${sourcesLabel}.`
          : `Synced ${sourcesLabel}; all ${agentCache.posts.length} posts are up to date.`;
    }

    if (discovered.length > 0 || forceAll) {
      saveAgentCache(agentCache);
    }

    return {
      addedCount: discovered.length,
      posts: agentCache.posts,
      status: buildAgentStatusPayload(),
    };
  } catch (err) {
    const { message } = getErrorPayload(err);
    agentCache.lastError = message;
    agentCache.lastRunAtMs = startedAt;
    saveAgentCache(agentCache);
    throw new Error(message);
  } finally {
    agentRunning = false;
  }
}

interface HnItemNode {
  id?: number;
  author?: string | null;
  text?: string | null;
  created_at_i?: number;
  type?: string;
  children?: HnItemNode[];
}

interface DevToCommentNode {
  id_code?: string;
  created_at?: string;
  body_html?: string;
  user?: { name?: string; username?: string };
  children?: DevToCommentNode[];
}

interface LobstersCommentNode {
  short_id?: string;
  created_at?: string;
  comment_plain?: string;
  comment?: string;
  commenting_user?: string | { username?: string };
  depth?: number;
}

interface GitHubIssueNode {
  id?: number;
  title?: string;
  body?: string | null;
  html_url?: string;
  created_at?: string;
  user?: { login?: string };
}

const externalCommentsCache = new Map<string, { fetchedAtMs: number; comments: ExternalComment[]; sourceLabel: string }>();
const COMMENTS_CACHE_TTL_MS = 12 * 1000;
const MAX_EXTERNAL_COMMENTS = 24;

function flattenHnComments(nodes: HnItemNode[] | undefined, sourceUrl: string, depth: number, out: ExternalComment[]) {
  if (!Array.isArray(nodes) || out.length >= MAX_EXTERNAL_COMMENTS || depth > 2) return;
  for (const node of nodes) {
    if (out.length >= MAX_EXTERNAL_COMMENTS) break;
    if (node?.type === 'comment' && node.text && node.author) {
      const text = trimExcerpt(stripHtml(node.text), 700);
      if (text.length >= 2) {
        out.push({
          commentId: `hn_${node.id ?? out.length}`,
          authorName: cleanText(node.author, 60) || 'hn_member',
          body: text,
          createdAtMs: node.created_at_i ? node.created_at_i * 1000 : Date.now(),
          sourceName: 'Founder Forum',
          sourceUrl,
          depth,
        });
      }
    }
    if (Array.isArray(node.children) && node.children.length > 0 && depth < 2) {
      flattenHnComments(node.children.slice(0, 4), sourceUrl, depth + 1, out);
    }
  }
}

function flattenDevToComments(nodes: DevToCommentNode[] | undefined, sourceUrl: string, depth: number, out: ExternalComment[]) {
  if (!Array.isArray(nodes) || out.length >= MAX_EXTERNAL_COMMENTS || depth > 2) return;
  for (const node of nodes) {
    if (out.length >= MAX_EXTERNAL_COMMENTS) break;
    const body = trimExcerpt(stripHtml(node.body_html || ''), 700);
    if (body.length >= 2) {
      out.push({
        commentId: `devto_${cleanText(node.id_code || String(out.length), 32)}`,
        authorName: cleanText(node.user?.name || node.user?.username || 'Community Builder', 60),
        body,
        createdAtMs: node.created_at ? Date.parse(node.created_at) || Date.now() : Date.now(),
        sourceName: 'Builder Community',
        sourceUrl,
        depth,
      });
    }
    if (Array.isArray(node.children) && node.children.length > 0 && depth < 2) {
      flattenDevToComments(node.children.slice(0, 3), sourceUrl, depth + 1, out);
    }
  }
}

export async function fetchExternalComments(
  rawSourceUrl: string,
  rawSourceName = '',
): Promise<{ status: number; body: Record<string, unknown> }> {
  const cleanedUrl = rawSourceUrl.trim();
  if (!isSafeHttpsUrl(cleanedUrl)) {
    return { status: 400, body: { error: 'Provide a valid https:// discussion URL.', comments: [] } };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleanedUrl);
  } catch {
    return { status: 400, body: { error: 'Invalid URL format.', comments: [] } };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const cached = externalCommentsCache.get(cleanedUrl);
  if (cached && Date.now() - cached.fetchedAtMs < COMMENTS_CACHE_TTL_MS) {
    return {
      status: 200,
      body: {
        comments: cached.comments,
        sourceName: cached.sourceLabel,
        syncedAtMs: cached.fetchedAtMs,
        supported: true,
      },
    };
  }

  try {
    const comments: ExternalComment[] = [];
    let sourceLabel = cleanText(rawSourceName, 40) || getDomainLabel(cleanedUrl);

    if (host === 'news.ycombinator.com') {
      const id = parsed.searchParams.get('id') || '';
      if (!/^\d{4,12}$/.test(id)) {
        return { status: 400, body: { error: 'Invalid forum thread ID.', comments: [] } };
      }
      sourceLabel = 'Founder Forum';
      const data = await fetchJsonWithTimeout<{ children?: HnItemNode[] }>(
        `https://hn.algolia.com/api/v1/items/${id}`,
        6000,
      );
      flattenHnComments(data.children, cleanedUrl, 0, comments);
    } else if (host === 'dev.to') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length < 2 || !/^[a-zA-Z0-9_-]+$/.test(segments[0]) || !/^[a-zA-Z0-9_-]+$/.test(segments[1])) {
        return { status: 400, body: { error: 'Invalid thread path.', comments: [] } };
      }
      sourceLabel = 'Builder Community';
      const article = await fetchJsonWithTimeout<{ id?: number }>(
        `https://dev.to/api/articles/${encodeURIComponent(segments[0])}/${encodeURIComponent(segments[1])}`,
        6000,
      );
      if (typeof article.id === 'number' && Number.isFinite(article.id)) {
        const list = await fetchJsonWithTimeout<DevToCommentNode[]>(
          `https://dev.to/api/comments?a_id=${Math.floor(article.id)}`,
          6000,
        );
        flattenDevToComments(list, cleanedUrl, 0, comments);
      }
    } else if (host === 'lobste.rs') {
      const match = parsed.pathname.match(/^\/s\/([a-zA-Z0-9]{4,12})/);
      if (!match) {
        return { status: 400, body: { error: 'Invalid thread path.', comments: [] } };
      }
      sourceLabel = 'Maker Circle';
      const story = await fetchJsonWithTimeout<{ comments?: LobstersCommentNode[] }>(
        `https://lobste.rs/s/${match[1]}.json`,
        6000,
      );
      for (const c of (story.comments || []).slice(0, MAX_EXTERNAL_COMMENTS)) {
        const body = trimExcerpt(stripHtml(c.comment_plain || c.comment || ''), 700);
        if (body.length < 2) continue;
        const userName =
          typeof c.commenting_user === 'string'
            ? c.commenting_user
            : c.commenting_user?.username || 'maker_member';
        comments.push({
          commentId: `lob_${cleanText(c.short_id || String(comments.length), 24)}`,
          authorName: cleanText(userName, 60),
          body,
          createdAtMs: c.created_at ? Date.parse(c.created_at) || Date.now() : Date.now(),
          sourceName: 'Maker Circle',
          sourceUrl: cleanedUrl,
          depth: Math.min(2, Math.max(0, Number(c.depth) || 0)),
        });
      }
    } else if (host === 'github.com') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length < 2 ||
        !/^[a-zA-Z0-9._-]{1,64}$/.test(segments[0]) ||
        !/^[a-zA-Z0-9._-]{1,80}$/.test(segments[1])
      ) {
        return { status: 400, body: { error: 'Invalid repository path.', comments: [] } };
      }
      sourceLabel = 'Open Source';
      const issues = await fetchJsonWithTimeout<GitHubIssueNode[]>(
        `https://api.github.com/repos/${encodeURIComponent(segments[0])}/${encodeURIComponent(segments[1])}/issues?state=open&per_page=10`,
        6000,
      );
      if (Array.isArray(issues)) {
        for (const issue of issues.slice(0, 12)) {
          const title = cleanText(issue.title || '', 120);
          const detail = trimExcerpt(stripHtml(issue.body || ''), 400);
          if (!title) continue;
          comments.push({
            commentId: `gh_${issue.id ?? comments.length}`,
            authorName: cleanText(issue.user?.login || 'contributor', 60),
            body: detail ? `${title} — ${detail}` : title,
            createdAtMs: issue.created_at ? Date.parse(issue.created_at) || Date.now() : Date.now(),
            sourceName: 'Open Source',
            sourceUrl: isSafeHttpsUrl(issue.html_url) ? issue.html_url : cleanedUrl,
            depth: 0,
          });
        }
      }
    } else {
      return {
        status: 200,
        body: {
          comments: [],
          sourceName: sourceLabel,
          syncedAtMs: Date.now(),
          supported: false,
          message: 'Live replies sync automatically for connected community threads.',
        },
      };
    }

    const syncedAtMs = Date.now();
    externalCommentsCache.set(cleanedUrl, { fetchedAtMs: syncedAtMs, comments, sourceLabel });
    if (externalCommentsCache.size > 120) {
      const oldestKey = externalCommentsCache.keys().next().value;
      if (oldestKey) externalCommentsCache.delete(oldestKey);
    }

    return {
      status: 200,
      body: {
        comments,
        sourceName: sourceLabel,
        syncedAtMs,
        supported: true,
      },
    };
  } catch (err) {
    const { message } = getErrorPayload(err);
    return {
      status: 502,
      body: {
        error: `Could not sync live comments right now (${message}).`,
        comments: cached?.comments ?? [],
        syncedAtMs: cached?.fetchedAtMs ?? Date.now(),
        supported: true,
      },
    };
  }
}

export function findCachedWebPostById(postId: string): CachedWebPost | null {
  if (!postId) return null;
  return agentCache.posts.find((p) => p.postId === postId) || null;
}

interface FullPostCacheEntry {
  fetchedAtMs: number;
  data: {
    fullBody: string;
    imageUrl: string;
    publishedAtMs: number | null;
    sourceName: string;
    supported: boolean;
  };
}

const fullPostCache = new Map<string, FullPostCacheEntry>();

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (!lower || lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  if (/^127\.|^10\.|^0\.|^169\.254\.|^192\.168\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) return true;
  if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function extractMetaContent(html: string, propertyOrName: string): string {
  const escaped = propertyOrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
    'i',
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(re1) || html.match(re2);
  return match?.[1] ? stripHtml(match[1]) : '';
}

function extractReadableArticleText(html: string): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const scopeMatch =
    cleaned.match(/<article[\s\S]*?<\/article>/i) ||
    cleaned.match(/<main[\s\S]*?<\/main>/i);
  const scope = scopeMatch ? scopeMatch[0] : cleaned;

  const paragraphs: string[] = [];
  const pRegex = /<(?:p|h2|h3|li)[^>]*>([\s\S]*?)<\/(?:p|h2|h3|li)>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(scope)) !== null) {
    const text = stripHtml(m[1]).trim();
    if (text.length >= 45 && !/^cookie|subscribe|sign in|log in|privacy policy/i.test(text)) {
      paragraphs.push(text);
    }
    if (paragraphs.length >= 28) break;
  }

  return paragraphs.join('\n\n').slice(0, 7500).trim();
}

async function fetchSafeHtmlMetaAndText(targetUrl: string, timeoutMs = 5500): Promise<{ imageUrl: string; fullBody: string; publishedAtMs: number | null }> {
  if (!isSafeHttpsUrl(targetUrl)) return { imageUrl: '', fullBody: '', publishedAtMs: null };
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return { imageUrl: '', fullBody: '', publishedAtMs: null };
  }
  if (isBlockedPrivateHost(parsed.hostname) || (parsed.port && parsed.port !== '443')) {
    return { imageUrl: '', fullBody: '', publishedAtMs: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'CoreJoint-Reader/1.0 (+https://corejoint.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return { imageUrl: '', fullBody: '', publishedAtMs: null };
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
      return { imageUrl: '', fullBody: '', publishedAtMs: null };
    }
    const raw = await res.text();
    const html = raw.slice(0, 450_000);
    const ogImgRaw =
      extractMetaContent(html, 'og:image') ||
      extractMetaContent(html, 'twitter:image');
    let imageUrl = '';
    if (ogImgRaw) {
      try {
        const resolved = new URL(ogImgRaw, targetUrl).toString();
        if (isSafeHttpsUrl(resolved)) imageUrl = resolved;
      } catch {
        // ignore invalid image URL
      }
    }
    const ogDesc =
      extractMetaContent(html, 'og:description') ||
      extractMetaContent(html, 'description') ||
      extractMetaContent(html, 'twitter:description');
    const pubRaw =
      extractMetaContent(html, 'article:published_time') ||
      extractMetaContent(html, 'og:updated_time') ||
      extractMetaContent(html, 'datePublished');
    const parsedPub = pubRaw ? Date.parse(pubRaw) : NaN;
    const publishedAtMs = Number.isFinite(parsedPub) ? parsedPub : null;
    const extracted = extractReadableArticleText(html);
    const fullBody =
      extracted.length >= 120
        ? extracted
        : ogDesc && ogDesc.length >= 45
          ? ogDesc
          : extracted || ogDesc;
    return { imageUrl, fullBody, publishedAtMs };
  } catch {
    return { imageUrl: '', fullBody: '', publishedAtMs: null };
  } finally {
    clearTimeout(timer);
  }
}

function cleanMarkdownForReader(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, (block) => `\n${block.replace(/```[a-zA-Z0-9_-]*/g, '').trim()}\n`)
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`]{1,3}/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 9000);
}

export async function fetchFullArticleContent(
  rawSourceUrl: string,
  rawSourceName = '',
): Promise<{ status: number; body: Record<string, unknown> }> {
  const cleanedUrl = rawSourceUrl.trim();
  if (!isSafeHttpsUrl(cleanedUrl)) {
    return { status: 400, body: { error: 'Provide a valid https:// URL.', supported: false } };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleanedUrl);
  } catch {
    return { status: 400, body: { error: 'Invalid URL format.', supported: false } };
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  const cached = fullPostCache.get(cleanedUrl);
  if (cached && Date.now() - cached.fetchedAtMs < 15 * 60_000) {
    return { status: 200, body: { ...cached.data, cached: true } };
  }

  let fullBody = '';
  let imageUrl = '';
  let publishedAtMs: number | null = null;
  let sourceName = cleanText(rawSourceName, 40) || getDomainLabel(cleanedUrl);

  try {
    if (host === 'news.ycombinator.com') {
      sourceName = 'Founder Forum';
      const id = parsed.searchParams.get('id') || '';
      if (/^\d{4,12}$/.test(id)) {
        const item = await fetchJsonWithTimeout<{
          text?: string;
          url?: string;
          created_at_i?: number;
        }>(`https://hn.algolia.com/api/v1/items/${id}`, 6000);
        if (item.created_at_i) publishedAtMs = item.created_at_i * 1000;
        if (item.text) {
          fullBody = stripHtml(item.text);
        }
        if (item.url && isSafeHttpsUrl(item.url)) {
          const ext = await fetchSafeHtmlMetaAndText(item.url);
          if (ext.imageUrl) imageUrl = ext.imageUrl;
          if (!fullBody && ext.fullBody) fullBody = ext.fullBody;
          else if (ext.fullBody && ext.fullBody.length > fullBody.length + 120) {
            fullBody = `${fullBody}\n\n${ext.fullBody}`.slice(0, 9000);
          }
          if (!publishedAtMs && ext.publishedAtMs) publishedAtMs = ext.publishedAtMs;
        }
      }
    } else if (host === 'dev.to') {
      sourceName = 'Builder Community';
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        const article = await fetchJsonWithTimeout<DevToArticle>(
          `https://dev.to/api/articles/${encodeURIComponent(segments[0])}/${encodeURIComponent(segments[1])}`,
          6000,
        );
        if (article.body_markdown) {
          fullBody = cleanMarkdownForReader(article.body_markdown);
        } else if (article.body_html) {
          fullBody = stripHtml(article.body_html).slice(0, 9000);
        }
        imageUrl = isSafeHttpsUrl(article.cover_image)
          ? article.cover_image
          : isSafeHttpsUrl(article.social_image)
            ? article.social_image
            : '';
        const pubStr = article.published_timestamp || article.published_at || '';
        const parsedPub = pubStr ? Date.parse(pubStr) : NaN;
        if (Number.isFinite(parsedPub)) publishedAtMs = parsedPub;
      }
    } else if (host === 'lobste.rs') {
      sourceName = 'Maker Circle';
      const match = parsed.pathname.match(/\/s\/([a-zA-Z0-9]+)/);
      if (match) {
        const story = await fetchJsonWithTimeout<{
          url?: string;
          created_at?: string;
          description?: string;
          description_plain?: string;
        }>(`https://lobste.rs/s/${encodeURIComponent(match[1])}.json`, 6000);
        if (story.created_at) {
          const parsedPub = Date.parse(story.created_at);
          if (Number.isFinite(parsedPub)) publishedAtMs = parsedPub;
        }
        fullBody = stripHtml(story.description_plain || story.description || '');
        if (story.url && isSafeHttpsUrl(story.url)) {
          const ext = await fetchSafeHtmlMetaAndText(story.url);
          if (ext.imageUrl) imageUrl = ext.imageUrl;
          if (!fullBody && ext.fullBody) fullBody = ext.fullBody;
        }
      }
    } else if (host === 'github.com') {
      sourceName = 'Open Source';
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        const owner = encodeURIComponent(segments[0]);
        const repo = encodeURIComponent(segments[1]);
        imageUrl = `https://opengraph.githubassets.com/1/${segments[0]}/${segments[1]}`;
        const [repoRes, readmeRes] = await Promise.allSettled([
          fetchJsonWithTimeout<GitHubRepo>(`https://api.github.com/repos/${owner}/${repo}`, 6000),
          fetchJsonWithTimeout<{ content?: string; encoding?: string }>(
            `https://api.github.com/repos/${owner}/${repo}/readme`,
            6000,
          ),
        ]);
        if (repoRes.status === 'fulfilled') {
          const r = repoRes.value;
          if (r.created_at) {
            const p = Date.parse(r.created_at);
            if (Number.isFinite(p)) publishedAtMs = p;
          }
          if (r.description) fullBody = stripHtml(r.description);
        }
        if (readmeRes.status === 'fulfilled' && readmeRes.value.content) {
          const decoded = Buffer.from(readmeRes.value.content.replace(/\n/g, ''), 'base64').toString('utf8');
          const cleanReadme = cleanMarkdownForReader(decoded);
          if (cleanReadme) {
            fullBody = fullBody ? `${fullBody}\n\n${cleanReadme}`.slice(0, 9000) : cleanReadme;
          }
        }
      }
    } else {
      const ext = await fetchSafeHtmlMetaAndText(cleanedUrl);
      fullBody = ext.fullBody;
      imageUrl = ext.imageUrl;
      publishedAtMs = ext.publishedAtMs;
    }

    const result = {
      fullBody: fullBody.trim(),
      imageUrl,
      publishedAtMs,
      sourceName,
      supported: true,
    };
    fullPostCache.set(cleanedUrl, { fetchedAtMs: Date.now(), data: result });
    if (fullPostCache.size > 100) {
      const oldest = fullPostCache.keys().next().value;
      if (oldest) fullPostCache.delete(oldest);
    }
    return { status: 200, body: result };
  } catch (err) {
    const { message } = getErrorPayload(err);
    return {
      status: 200,
      body: {
        fullBody: '',
        imageUrl: '',
        publishedAtMs: null,
        sourceName,
        supported: false,
        error: `Full post preview unavailable right now (${message}).`,
      },
    };
  }
}

