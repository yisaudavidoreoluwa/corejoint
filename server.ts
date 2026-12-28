import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';
const AGENT_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes silent auto-sync
const AGENT_CACHE_DIR = path.resolve(__dirname, 'data');
const AGENT_CACHE_FILE = path.join(AGENT_CACHE_DIR, 'web_feed_cache.json');
const MAX_CACHED_POSTS = 36;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

type UserRole = 'investor' | 'founder' | 'beginner';
type PostCategory = 'pitch' | 'build_log' | 'question' | 'thesis';
type FundingStage = '' | 'Idea' | 'Pre-Seed' | 'Seed' | 'Series A';

interface CachedWebPost {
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

function getErrorPayload(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error while calling Gemini.';
  const lower = message.toLowerCase();
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message: 'Gemini API access failed. Please verify the API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached right now. Please wait a moment and try again.',
    };
  }
  return { status: 502, message };
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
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
    const host = new URL(urlStr).hostname.replace(/^www\./, '');
    return host;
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
        lastSummary: 'Agent ready to scan public startup pitches, founders, investors, and tech learning updates.',
        lastError: null,
      };
    }
    const raw = fs.readFileSync(AGENT_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AgentCacheState>;
    const posts = Array.isArray(parsed.posts) ? parsed.posts.filter((p) => p && isSafeHttpsUrl(p.sourceUrl)) : [];
    return {
      posts: posts.slice(0, MAX_CACHED_POSTS),
      lastRunAtMs: typeof parsed.lastRunAtMs === 'number' ? parsed.lastRunAtMs : null,
      lastAddedCount: typeof parsed.lastAddedCount === 'number' ? parsed.lastAddedCount : 0,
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
  } catch (err) {
    console.error('Failed to persist web discovery cache:', err);
  }
}

const agentCache = loadAgentCache();
let agentRunning = false;

function buildStatusPayload() {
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

function extractCitations(interaction: unknown): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const citations: Array<{ url: string; title: string }> = [];
  const steps = (interaction as { steps?: Array<{ type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> }> })?.steps ?? [];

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
        return parsed.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
      }
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
        return (parsed as { items: unknown[] }).items.filter(
          (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'),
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
  if (lower.includes('invest') || lower.includes('vc') || lower.includes('angel')) return 'investor';
  if (lower.includes('begin') || lower.includes('learn') || lower.includes('student')) return 'beginner';
  return 'founder';
}

function normalizeCategory(value: unknown): PostCategory {
  const lower = String(value || '').toLowerCase();
  if (lower.includes('pitch') || lower.includes('launch') || lower.includes('fund')) return 'pitch';
  if (lower.includes('thesis') || lower.includes('invest') || lower.includes('essay')) return 'thesis';
  if (lower.includes('question') || lower.includes('q&a') || lower.includes('begin') || lower.includes('guide')) {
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
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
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
      const hnThreadUrl = hit.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl) ? hnThreadUrl : isSafeHttpsUrl(hit.url) ? hit.url : '';
      if (!title || !sourceUrl) continue;
      const author = cleanText(hit.author || 'hn_founder', 60);
      const textBody = hit.story_text ? stripHtml(hit.story_text) : '';
      const body = trimExcerpt(
        textBody || `Launched publicly on Hacker News by @${author}. Join the live thread to give product feedback or connect with the builder.`,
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
        traction: hit.points ? `${hit.points} HN pts · ${hit.num_comments || 0} comments` : '',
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
      const hnThreadUrl = hit.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : '';
      const sourceUrl = isSafeHttpsUrl(hnThreadUrl) ? hnThreadUrl : isSafeHttpsUrl(hit.url) ? hit.url : '';
      if (!title || !sourceUrl) continue;
      const author = cleanText(hit.author || 'hn_member', 60);
      const textBody = hit.story_text ? stripHtml(hit.story_text) : '';
      const lowerTitle = title.toLowerCase();
      const isQuestion = lowerTitle.startsWith('ask hn') || lowerTitle.includes('?');
      const isThesis = lowerTitle.includes('vc') || lowerTitle.includes('invest') || lowerTitle.includes('seed') || lowerTitle.includes('fund');
      const body = trimExcerpt(
        textBody || `Public startup discussion shared on Hacker News by @${author}. Open the source thread to read replies and join the conversation.`,
        420,
      );
      const createdAtMs = hit.created_at_i ? hit.created_at_i * 1000 : now;
      out.push({
        postId: makeStableWebPostId(sourceUrl, title),
        visibility: 'public',
        authorId: makeWebAuthorId(author),
        authorName: author,
        authorRole: isThesis ? 'investor' : 'founder',
        authorHeadline: isThesis ? 'Startup & investor thread · HN' : 'Community discussion · HN',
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
    for (const article of startupRes.value) entries.push({ article, isBeginner: false });
  }
  if (beginnerRes.status === 'fulfilled' && Array.isArray(beginnerRes.value)) {
    for (const article of beginnerRes.value) entries.push({ article, isBeginner: true });
  }

  for (const { article, isBeginner } of entries) {
    const title = cleanText(article.title || '', 140);
    const sourceUrl = isSafeHttpsUrl(article.url) ? article.url : '';
    if (!title || !sourceUrl) continue;
    const posterName = cleanText(article.user?.name || article.user?.username || 'Dev.to Builder', 60);
    const username = cleanText(article.user?.username || '', 40);
    const body = trimExcerpt(
      stripHtml(article.description || '') ||
        `Published on Dev.to by ${posterName}. Open the original article to comment and connect with the author.`,
      420,
    );
    const createdAtMs = article.published_timestamp ? Date.parse(article.published_timestamp) || now : now;
    const tags = Array.isArray(article.tag_list)
      ? article.tag_list.map((t) => cleanText(t, 20)).filter(Boolean).slice(0, 3)
      : isBeginner
        ? ['Beginners', 'Learning']
        : ['Startups', 'Build Log'];

    out.push({
      postId: makeStableWebPostId(sourceUrl, title),
      visibility: 'public',
      authorId: makeWebAuthorId(posterName),
      authorName: posterName,
      authorRole: isBeginner ? 'beginner' : 'founder',
      authorHeadline: isBeginner ? 'Tech beginner guide · Dev.to' : 'Founder & builder post · Dev.to',
      authorAvatarUrl: isSafeHttpsUrl(article.user?.profile_image_90) ? article.user!.profile_image_90! : '',
      category: isBeginner ? 'question' : 'build_log',
      title,
      body,
      codeSnippet: '',
      tags,
      stage: '',
      fundingTarget: '',
      traction: '',
      imageUrl: isSafeHttpsUrl(article.cover_image) ? article.cover_image : '',
      likesCount: Math.max(0, Number(article.positive_reactions_count ?? article.public_reactions_count) || 0),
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
  if (!process.env.GEMINI_API_KEY) return [];
  const startedAt = Date.now();
  const cleanFocus = cleanText(topicFocus, 100);
  const focusLine = cleanFocus
    ? `Focus especially on topics related to: ${cleanFocus}.`
    : 'Cover a balanced mix across early-stage startup pitches/launches, public investor theses, founder build updates, and beginner entrepreneurship discussions.';

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    tools: [{ type: 'google_search' }],
    store: false,
    system_instruction:
      'You are Core Joint\'s Web Discovery Agent. Use Google Search to find REAL, recent public startup pitches, founder build logs, investor theses, and tech-beginner entrepreneurship discussions on the open web. NEVER fabricate URLs, people, or funding numbers. Return ONLY a valid JSON array of 4 real items.',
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
      const matchingCitation = citations.find((c) => getDomainLabel(c.url) === candidateDomain);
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
      ? item.tags.map((t) => cleanText(t, 24)).filter(Boolean).slice(0, 3)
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

async function runWebDiscoveryAgent(topicFocus = ''): Promise<{
  addedCount: number;
  posts: CachedWebPost[];
  status: ReturnType<typeof buildStatusPayload>;
}> {
  if (agentRunning) {
    return { addedCount: 0, posts: agentCache.posts, status: buildStatusPayload() };
  }

  agentRunning = true;
  agentCache.lastError = null;
  const startedAt = Date.now();
  const cleanFocus = cleanText(topicFocus, 100);

  try {
    const geminiWithTimeout = Promise.race([
      fetchGeminiGroundedPosts(cleanFocus),
      new Promise<CachedWebPost[]>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Gemini search enrichment timed out.')), 6000),
      ),
    ]);

    // Always fetch verified live public web streams (HN + Dev.to) in parallel, plus optional Gemini Search grounding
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
      agentCache.posts.map((p) => `${p.sourceUrl?.toLowerCase()}|${p.title.toLowerCase()}`),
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
      return { addedCount: 0, posts: agentCache.posts, status: buildStatusPayload() };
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

    return { addedCount: discovered.length, posts: agentCache.posts, status: buildStatusPayload() };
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

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'Core Joint', developer: 'Rupal Technologies Limited' });
});

app.get('/api/agent/posts', (_req: Request, res: Response) => {
  res.json({
    posts: agentCache.posts,
    status: buildStatusPayload(),
  });
});

app.post('/api/agent/sync', async (req: Request, res: Response) => {
  const topic = cleanText(req.body?.topic, 100);
  try {
    const result = await runWebDiscoveryAgent(topic);
    res.json(result);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message, status: buildStatusPayload(), posts: agentCache.posts });
  }
});

app.post('/api/ai/roast', async (req: Request, res: Response) => {
  const pitch = cleanText(req.body?.pitch, 1500);
  const title = cleanText(req.body?.title, 140);
  const stage = cleanText(req.body?.stage, 40) || 'Pre-Seed';

  if (pitch.length < 12) {
    res.status(400).json({ error: 'Please share at least a sentence (12+ characters) about your startup pitch.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a sharp, witty, good-hearted venture partner on Core Joint, built by Rupal Technologies Limited (a social network for investors, founders, and tech beginners). Deliver a memorable, funny, genuinely constructive roast followed by an elevated investor-ready rewrite. Keep every field crisp, vivid, and concise — no emojis, no markdown.',
      input: `Startup: ${title || 'Untitled Venture'}\nStage: ${stage}\nPitch: ${pitch}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headlineRoast: { type: 'string', description: 'One punchy, funny VC one-liner roasting the pitch.' },
            blindspot: { type: 'string', description: 'The biggest real business or technical blindspot in 1-2 sentences.' },
            memeTagline: { type: 'string', description: 'A cheeky parody tagline investors would whisper after the call.' },
            glowUpPitch: { type: 'string', description: 'A crisp, compelling 2-sentence investor-ready rewrite.' },
            investorQuestion: { type: 'string', description: 'The single toughest follow-up question a smart investor would ask.' },
          },
          required: ['headlineRoast', 'blindspot', 'memeTagline', 'glowUpPitch', 'investorQuestion'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/mashup', async (req: Request, res: Response) => {
  const domainA = cleanText(req.body?.domainA, 60);
  const domainB = cleanText(req.body?.domainB, 60);
  const vibe = cleanText(req.body?.vibe, 60) || 'bold but surprisingly viable';

  if (!domainA || !domainB) {
    res.status(400).json({ error: 'Pick two themes or technologies to remix a startup concept.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You invent clever, funny, strangely plausible startup mashups for founders and tech beginners on Core Joint. Keep tone energetic, grounded, and dryly witty. No emojis, no markdown.',
      input: `Combine "${domainA}" with "${domainB}". Tone/angle: ${vibe}.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            startupName: { type: 'string', description: 'A crisp memorable brand name (1-2 words).' },
            elevatorPitch: { type: 'string', description: 'Two snappy sentences explaining how it actually makes money.' },
            targetUser: { type: 'string', description: 'Who desperately pays for this first.' },
            absurdMilestone: { type: 'string', description: 'A hilariously specific Week 1 MVP launch milestone.' },
            mockValuation: { type: 'string', description: 'A playful pre-seed valuation string like "$1.8M pre-seed (on vibes & 12 waitlist signups)".' },
            firstPost: { type: 'string', description: 'A ready-to-share short build-in-public launch post (max 240 chars).' },
          },
          required: ['startupName', 'elevatorPitch', 'targetUser', 'absurdMilestone', 'mockValuation', 'firstPost'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/decode', async (req: Request, res: Response) => {
  const term = cleanText(req.body?.term, 140);
  const context = cleanText(req.body?.context, 400);

  if (term.length < 2) {
    res.status(400).json({ error: 'Enter a tech or investor term to decode.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You explain dense startup, venture capital, and software engineering jargon to smart tech beginners on Core Joint with zero condescension and warm dry humor. No emojis, no markdown.',
      input: `Term: ${term}${context ? `\nExtra context: ${context}` : ''}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            plainEnglish: { type: 'string', description: 'Crystal clear 2-sentence explanation without buzzwords.' },
            analogy: { type: 'string', description: 'A funny, concrete everyday analogy (like a bakery, coffee shop, or gym).' },
            demoDayLine: { type: 'string', description: 'One natural sentence you can say in a room full of investors or senior devs.' },
            rookieMistake: { type: 'string', description: 'The classic beginner misconception about this term.' },
          },
          required: ['plainEnglish', 'analogy', 'demoDayLine', 'rookieMistake'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/wingman', async (req: Request, res: Response) => {
  const draft = cleanText(req.body?.draft, 1500);
  const mode = req.body?.mode === 'comment' ? 'comment' : 'polish';
  const role = cleanText(req.body?.role, 30) || 'founder';

  if (draft.length < 6) {
    res.status(400).json({ error: 'Write a quick thought first so the AI wingman can sharpen it.' });
    return;
  }

  try {
    const instruction =
      mode === 'comment'
        ? `You are helping a ${role} leave a sharp, encouraging, genuinely helpful reply on Core Joint, a tech entrepreneur social feed. Return two options: one thoughtful and direct, one brief and witty. No emojis, no markdown.`
        : `You are editing a rough post written by a ${role} for Core Joint, a social network of investors, founders, and tech beginners. Keep their voice authentic, cut filler, sharpen clarity. No emojis, no markdown.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: instruction,
      input: draft,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestion: { type: 'string', description: 'Clean, sharpened main version.' },
            punchyAlternative: { type: 'string', description: 'Shorter, bolder, slightly playful alternative.' },
          },
          required: ['suggestion', 'punchyAlternative'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Core Joint (by Rupal Technologies Limited) running on http://0.0.0.0:${PORT}`);

    // Kick off automated background discovery if cache is empty or older than interval
    const isStale = !agentCache.lastRunAtMs || Date.now() - agentCache.lastRunAtMs > AGENT_INTERVAL_MS;
    if (agentCache.posts.length === 0 || isStale) {
      setTimeout(() => {
        runWebDiscoveryAgent().catch((err) => {
          console.error('Initial web discovery run skipped/failed:', err instanceof Error ? err.message : err);
        });
      }, 3000);
    }

    // Schedule recurring autonomous web discovery every 60 minutes
    setInterval(() => {
      runWebDiscoveryAgent().catch((err) => {
        console.error('Scheduled web discovery run failed:', err instanceof Error ? err.message : err);
      });
    }, AGENT_INTERVAL_MS);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
