import type {
  DecodeResponse,
  MashupResponse,
  RoastResponse,
  UserRole,
  WingmanResponse,
} from '../types/platform';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export function runPitchRoast(payload: { title?: string; pitch: string; stage?: string }) {
  return postJson<RoastResponse>('/api/ai/roast', payload);
}

export function runStartupMashup(payload: { domainA: string; domainB: string; vibe?: string }) {
  return postJson<MashupResponse>('/api/ai/mashup', payload);
}

export function runJargonDecode(payload: { term: string; context?: string }) {
  return postJson<DecodeResponse>('/api/ai/decode', payload);
}

export function runReplyWingman(payload: {
  draft: string;
  mode: 'polish' | 'comment';
  role: UserRole;
}) {
  return postJson<WingmanResponse>('/api/ai/wingman', payload);
}

export async function fetchAgentPosts() {
  const response = await fetch('/api/agent/posts');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to load web feed (${response.status}).`);
  }
  return data as import('../types/platform').AgentPostsResponse;
}

export async function triggerAgentSync(topic?: string) {
  const response = await fetch('/api/agent/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: topic || '' }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Web sync failed (${response.status}).`);
  }
  return data as import('../types/platform').AgentPostsResponse & { addedCount: number };
}
