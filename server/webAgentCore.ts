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

export const AGENT_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes silent auto-sync
const MAX_CACHED_POSTS = 36;
const AGENT_CACHE_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'core-joint-data')
  : path.resolve(__dirname, '..', 'data');
const AGENT_CACHE_FILE = path.join(AGENT_CACHE_DIR, 'web_feed_cache.json');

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

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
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
          'Agent ready to scan public startup pitches, founders, investors, and tech learning updates.',
        lastError: null,
      };
    }
    const raw = fs.readFileSync(AGENT_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AgentCacheState>;
    const posts = Array.isArray(parsed.posts)
      ? parsed.posts.filter((p) => p && isSafeHttpsUrl(p.sourceUrl))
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

export function buildAgentStatusPayload() {
  return {
    running: agentRunning,
    lastRunAtMs: agentCache.lastRunAtMs,
    nextRunAtMs: agentCache.lastRunAtMs ? agentCache.lastRunAtMs + AGENT_INTERVAL_MS : null,
    intervalMinutes: Math.round(AGENT_INTERVAL_MS / 60000),
    totalDiscovered: agentCache.posts.length,
    lastAddedCount: agentCache.lastAddedCount,
    lastSummary: agentCache.lastSummary,
    lastError: agentCache.lastError,
  };
}

export function getAgentPostsPayload() {
  return {
    posts: agentCache.posts,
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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CoreJoint-DiscoveryAgent/1.0' },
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
  url?: string;
  published_timestamp?: string;
  positive_reactions_count?: number;
  public_reactions_count?: number;
  comments_count?: number;
  tag_list?: string[];
  cover_image?: string | null;
  user?: {
    name?: string;
    username?: string;
    profile_image_90?: string;
  };
}

async function fetchHackerNewsPosts(topicFocus: string): Promise<CachedWebPost[]> {
  const now = Date.now();
  const q = topicFocus.trim();
  const showUrl = q
    ? `https://hn.algolia.com/api/v1/search?tags=show_hn&query=${encodeURIComponent(q)}&hitsPerPage=4`
    : 'https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=4';
  const sixMonthsAgoSec = Math.floor((now - 180 * 24 * 60 * 60 * 1000) / 1000);
  const thesisUrl = q
    ? `https://hn.algolia.com/api/v1/search?tags=story&query=${encodeURIComponent(`${q} startup`)}&hitsPerPage=3`
    : `https://hn.algolia.com/api/v1/search?tags=story&query=cofounder%20OR%20equity%20OR%20investor%20OR%20bootstrapped&numericFilters=created_at_i>${sixMonthsAgoSec}&hitsPerPage=3`;

  const [showRes, thesisRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{ hits?: HnHit[] }>(showUrl),
    fetchJsonWithTimeout<{ hits?: HnHit[] }>(thesisUrl),
  ]);

  const out: CachedWebPost[] = [];

  if (showRes.status === 'fulfilled') {
    for (const hit of showRes.value.hits ?? []) {
      const title = cleanText(hit.title || '', 140);
      const hnThreadUrl = hit.objectID
        ? `https://news.ycombinator.com/item?id=${hit.objectID}`
        : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl)
        ? hnThreadUrl
        : isSafeHttpsUrl(hit.url)
          ? hit.url
          : '';
      if (!title || !sourceUrl) continue;
      const author = cleanText(hit.author || 'hn_founder', 60);
      const textBody = hit.story_text ? stripHtml(hit.story_text) : '';
      const body = trimExcerpt(
        textBody ||
          `Launched publicly on Hacker News by @${author}. Join the live thread to give product feedback or connect with the builder.`,
        420,
      );
      const createdAtMs = hit.created_at_i ? hit.created_at_i * 1000 : now;
      out.push({
        postId: makeStableWebPostId(sourceUrl, title),
        visibility: 'public',
        authorId: makeWebAuthorId(author),
        authorName: author,
        authorRole: 'founder',
        authorHeadline: 'Founder launch via Show HN',
        authorAvatarUrl: '',
        category: 'pitch',
        title,
        body,
        codeSnippet: '',
        tags: q ? ['Show HN', 'Launch', cleanText(q, 20)] : ['Show HN', 'Launch', 'Founder'],
        stage: 'Idea',
        fundingTarget: '',
        traction: hit.points
          ? `${hit.points} HN pts · ${hit.num_comments || 0} comments`
          : '',
        imageUrl: '',
        likesCount: Math.max(0, Number(hit.points) || 0),
        commentsCount: Math.max(0, Number(hit.num_comments) || 0),
        createdAtMs,
        updatedAtMs: createdAtMs,
        source: 'web',
        sourceUrl,
        sourceName: 'Hacker News',
        originalPoster: `@${author}`,
        discoveredAtMs: now,
      });
    }
  }

  if (thesisRes.status === 'fulfilled') {
    for (const hit of thesisRes.value.hits ?? []) {
      const title = cleanText(hit.title || '', 140);
      const hnThreadUrl = hit.objectID
        ? `https://news.ycombinator.com/item?id=${hit.objectID}`
        : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl)
        ? hnThreadUrl
        : isSafeHttpsUrl(hit.url)
          ? hit.url
          : '';
      if (!title || !sourceUrl) continue;
      const author = cleanText(hit.author || 'hn_member', 60);
      const textBody = hit.story_text ? stripHtml(hit.story_text) : '';
      const lowerTitle = title.toLowerCase();
      const isQuestion = lowerTitle.startsWith('ask hn') || lowerTitle.includes('?');
      const isThesis =
        lowerTitle.includes('vc') ||
        lowerTitle.includes('invest') ||
        lowerTitle.includes('seed') ||
        lowerTitle.includes('fund');
      const body = trimExcerpt(
        textBody ||
          `Public startup discussion shared on Hacker News by @${author}. Open the source thread to read replies and join the conversation.`,
        420,
      );
      const createdAtMs = hit.created_at_i ? hit.created_at_i * 1000 : now;
      out.push({
        postId: makeStableWebPostId(sourceUrl, title),
        visibility: 'public',
        authorId: makeWebAuthorId(author),
        authorName: author,
        authorRole: isThesis ? 'investor' : 'founder',
        authorHeadline: isThesis
          ? 'Startup & investor thread · HN'
          : 'Community discussion · HN',
        authorAvatarUrl: '',
        category: isQuestion ? 'question' : isThesis ? 'thesis' : 'build_log',
        title,
        body,
        codeSnippet: '',
        tags: isThesis ? ['Investing', 'Startups'] : ['Hacker News', 'Discussion'],
        stage: '',
        fundingTarget: '',
        traction: '',
        imageUrl: '',
        likesCount: Math.max(0, Number(hit.points) || 0),
        commentsCount: Math.max(0, Number(hit.num_comments) || 0),
        createdAtMs,
        updatedAtMs: createdAtMs,
        source: 'web',
        sourceUrl,
        sourceName: 'Hacker News',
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
    ? `https://dev.to/api/articles?tag=${encodeURIComponent(slugTag)}&per_page=4`
    : 'https://dev.to/api/articles?tag=startup&per_page=3';
  const beginnerUrl = 'https://dev.to/api/articles?tag=beginners&top=7&per_page=2';

  const [startupRes, beginnerRes] = await Promise.allSettled([
    fetchJsonWithTimeout<DevToArticle[]>(startupUrl),
    fetchJsonWithTimeout<DevToArticle[]>(beginnerUrl),
  ]);

  const out: CachedWebPost[] = [];
  const entries: Array<{ article: DevToArticle; isBeginner: boolean }> = [];
  if (startupRes.status === 'fulfilled' && Array.isArray(startupRes.value)) {
    for (const article of startupRes.value)
      entries.push({ article, isBeginner: false });
  }
  if (beginnerRes.status === 'fulfilled' && Array.isArray(beginnerRes.value)) {
    for (const article of beginnerRes.value)
      entries.push({ article, isBeginner: true });
  }

  for (const { article, isBeginner } of entries) {
    const title = cleanText(article.title || '', 140);
    const sourceUrl = isSafeHttpsUrl(article.url) ? article.url : '';
    if (!title || !sourceUrl) continue;
    const posterName = cleanText(
      article.user?.name || article.user?.username || 'Dev.to Builder',
      60,
    );
    const username = cleanText(article.user?.username || '', 40);
    const body = trimExcerpt(
      stripHtml(article.description || '') ||
        `Published on Dev.to by ${posterName}. Open the original article to comment and connect with the author.`,
      420,
    );
    const createdAtMs = article.published_timestamp
      ? Date.parse(article.published_timestamp) || now
      : now;
    const tags = Array.isArray(article.tag_list)
      ? article.tag_list
          .map((t) => cleanText(t, 20))
          .filter(Boolean)
          .slice(0, 3)
      : isBeginner
        ? ['Beginners', 'Learning']
        : ['Startups', 'Build Log'];

    out.push({
      postId: makeStableWebPostId(sourceUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(posterName),
      authorName: posterName,
      authorRole: isBeginner ? 'beginner' : 'founder',
      authorHeadline: isBeginner
        ? 'Tech beginner guide · Dev.to'
        : 'Founder & builder post · Dev.to',
      authorAvatarUrl: isSafeHttpsUrl(article.user?.profile_image_90)
        ? article.user!.profile_image_90!
        : '',
      category: isBeginner ? 'question' : 'build_log',
      title,
      body,
      codeSnippet: '',
      tags,
      stage: '',
      fundingTarget: '',
      traction: '',
      imageUrl: isSafeHttpsUrl(article.cover_image) ? article.cover_image : '',
      likesCount: Math.max(
        0,
        Number(article.positive_reactions_count ?? article.public_reactions_count) || 0,
      ),
      commentsCount: Math.max(0, Number(article.comments_count) || 0),
      createdAtMs,
      updatedAtMs: createdAtMs,
      source: 'web',
      sourceUrl,
      sourceName: 'Dev.to',
      originalPoster: username ? `@${username}` : posterName,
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

  try {
    const geminiWithTimeout = Promise.race([
      fetchGeminiGroundedPosts(cleanFocus),
      new Promise<CachedWebPost[]>((_resolve, reject) =>
        setTimeout(
          () => reject(new Error('Gemini search enrichment timed out.')),
          6000,
        ),
      ),
    ]);

    const [hnResult, devToResult, geminiResult] = await Promise.allSettled([
      fetchHackerNewsPosts(cleanFocus),
      fetchDevToPosts(cleanFocus),
      geminiWithTimeout,
    ]);

    const candidates: CachedWebPost[] = [];
    const activeSources: string[] = [];

    if (hnResult.status === 'fulfilled' && hnResult.value.length > 0) {
      candidates.push(...hnResult.value);
      activeSources.push('Hacker News');
    }
    if (devToResult.status === 'fulfilled' && devToResult.value.length > 0) {
      candidates.push(...devToResult.value);
      activeSources.push('Dev.to');
    }
    if (geminiResult.status === 'fulfilled' && geminiResult.value.length > 0) {
      candidates.push(...geminiResult.value);
      activeSources.push('Web Search');
    }

    const existingKeys = new Set(
      agentCache.posts.map(
        (p) => `${p.sourceUrl?.toLowerCase()}|${p.title.toLowerCase()}`,
      ),
    );
    const existingIds = new Set(agentCache.posts.map((p) => p.postId));
    const discovered: CachedWebPost[] = [];

    for (const item of candidates) {
      const dedupeKey = `${item.sourceUrl.toLowerCase()}|${item.title.toLowerCase()}`;
      if (existingKeys.has(dedupeKey) || existingIds.has(item.postId)) continue;
      discovered.push(item);
      existingKeys.add(dedupeKey);
      existingIds.add(item.postId);
    }

    if (candidates.length === 0) {
      const geminiErr =
        geminiResult.status === 'rejected'
          ? getErrorPayload(geminiResult.reason).message
          : 'No reachable web feeds right now.';
      agentCache.lastError = geminiErr;
      agentCache.lastRunAtMs = startedAt;
      saveAgentCache(agentCache);
      return {
        addedCount: 0,
        posts: agentCache.posts,
        status: buildAgentStatusPayload(),
      };
    }

    const merged = [...discovered, ...agentCache.posts]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, MAX_CACHED_POSTS);

    agentCache.posts = merged;
    agentCache.lastRunAtMs = startedAt;
    agentCache.lastAddedCount = discovered.length;
    agentCache.lastError = null;
    const sourcesLabel = activeSources.join(' & ');
    agentCache.lastSummary =
      discovered.length > 0
        ? `Synced ${discovered.length} new live ${discovered.length === 1 ? 'post' : 'posts'} from ${sourcesLabel}${cleanFocus ? ` for "${cleanFocus}"` : ''}.`
        : `Checked ${sourcesLabel}${cleanFocus ? ` for "${cleanFocus}"` : ''}; all ${merged.length} web posts are up to date.`;

    saveAgentCache(agentCache);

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
