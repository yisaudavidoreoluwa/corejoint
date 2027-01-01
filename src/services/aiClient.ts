import type {
  AgentPostsResponse,
  DecodeResponse,
  ExternalCommentsResponse,
  MashupResponse,
  RoastResponse,
  UserRole,
  WingmanResponse,
} from '../types/platform';

function getApiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
  if (!base) return path;
  return `${base.replace(/\/+$/, '')}${path}`;
}

async function parseJsonOrThrow<T>(
  response: Response,
  fallbackError: string,
  requiredKeys: string[] = [],
): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.toLowerCase().includes('application/json');

  if (!isJson) {
    if (!response.ok) {
      throw new Error(`${fallbackError} (${response.status}).`);
    }
    throw new Error(
      'AI API endpoint is not deployed on this host yet. Deploy with serverless /api routes (e.g. Vercel) or run server.ts with GEMINI_API_KEY configured.',
    );
  }

  let data: (T & { error?: string }) | null = null;
  try {
    data = (await response.json()) as T & { error?: string };
  } catch {
    throw new Error(`${fallbackError} (invalid JSON response).`);
  }

  if (!response.ok) {
    throw new Error(data?.error || `${fallbackError} (${response.status}).`);
  }

  if (!data || typeof data !== 'object') {
    throw new Error(`${fallbackError} (empty response).`);
  }

  for (const key of requiredKeys) {
    if (!(key in (data as Record<string, unknown>))) {
      throw new Error(`${fallbackError} (incomplete AI response).`);
    }
  }

  return data;
}

async function postJson<T>(
  path: string,
  body: Record<string, unknown>,
  requiredKeys: string[] = [],
): Promise<T> {
  const response = await fetch(getApiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<T>(response, 'AI request failed', requiredKeys);
}

export function runPitchRoast(payload: { title?: string; pitch: string; stage?: string }) {
  return postJson<RoastResponse>('/api/ai/roast', payload, [
    'headlineRoast',
    'glowUpPitch',
  ]);
}

export function runStartupMashup(payload: {
  domainA: string;
  domainB: string;
  vibe?: string;
}) {
  return postJson<MashupResponse>('/api/ai/mashup', payload, [
    'startupName',
    'elevatorPitch',
  ]);
}

export function runJargonDecode(payload: { term: string; context?: string }) {
  return postJson<DecodeResponse>('/api/ai/decode', payload, [
    'plainEnglish',
    'analogy',
  ]);
}

export function runReplyWingman(payload: {
  draft: string;
  mode: 'polish' | 'comment';
  role: UserRole;
}) {
  return postJson<WingmanResponse>('/api/ai/wingman', payload, ['suggestion']);
}

export async function fetchAgentPosts(): Promise<AgentPostsResponse> {
  const response = await fetch(getApiUrl('/api/agent/posts'));
  return parseJsonOrThrow<AgentPostsResponse>(response, 'Failed to load web feed', [
    'posts',
    'status',
  ]);
}

export async function triggerAgentSync(
  topic?: string,
): Promise<AgentPostsResponse & { addedCount: number }> {
  const response = await fetch(getApiUrl('/api/agent/sync'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: topic || '' }),
  });
  return parseJsonOrThrow<AgentPostsResponse & { addedCount: number }>(
    response,
    'Web sync failed',
    ['posts', 'status'],
  );
}

export async function fetchExternalComments(
  sourceUrl: string,
  sourceName = '',
): Promise<ExternalCommentsResponse> {
  const qs = new URLSearchParams({ url: sourceUrl, source: sourceName });
  const response = await fetch(getApiUrl(`/api/agent/comments?${qs.toString()}`));
  return parseJsonOrThrow<ExternalCommentsResponse>(
    response,
    'Failed to sync source comments',
    ['comments'],
  );
}

export interface FullPostContentResponse {
  fullBody: string;
  imageUrl: string;
  publishedAtMs: number | null;
  sourceName: string;
  supported: boolean;
  error?: string;
}

export async function fetchFullPostContent(
  sourceUrl: string,
  sourceName = '',
): Promise<FullPostContentResponse> {
  const qs = new URLSearchParams({ url: sourceUrl, source: sourceName });
  const response = await fetch(getApiUrl(`/api/agent/post-content?${qs.toString()}`));
  return parseJsonOrThrow<FullPostContentResponse>(
    response,
    'Failed to load full article',
    ['supported'],
  );
}

