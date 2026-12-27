import type {
  ConnectionRecord,
  FeedPost,
  FundingStage,
  MemberProfile,
  PostCategory,
  PostComment,
  UserRole,
} from '../types/platform';

export const BLUEPRINT_LIMITS = {
  displayNameMin: 2,
  displayNameMax: 80,
  handleMin: 2,
  handleMax: 40,
  handlePattern: /^[a-zA-Z0-9_]+$/,
  headlineMax: 140,
  bioMax: 600,
  focusMax: 100,
  seekingMax: 160,
  offeringMax: 160,
  locationMax: 80,
  postTitleMin: 3,
  postTitleMax: 140,
  postBodyMin: 10,
  postBodyMax: 3000,
  codeSnippetMax: 1200,
  tagsMax: 5,
  fundingTargetMax: 40,
  tractionMax: 120,
  commentBodyMin: 1,
  commentBodyMax: 800,
  connectionNoteMax: 300,
} as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  investor: 'Investor',
  founder: 'Founder',
  beginner: 'Beginner',
};

export const CATEGORY_LABELS: Record<PostCategory, string> = {
  pitch: 'Pitch',
  build_log: 'Build Log',
  question: 'Beginner Q&A',
  thesis: 'Thesis',
};

export function sanitizeIdSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = sanitizeIdSegment(prefix) || 'item';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now()}_${rand}`.slice(0, 128);
}

export function makeConnectionId(fromUserId: string, toUserId: string): string {
  return `${sanitizeIdSegment(fromUserId)}_${sanitizeIdSegment(toUserId)}`.slice(0, 260);
}

export function filterPosts(
  posts: FeedPost[],
  category: PostCategory | 'all',
  queryText: string,
): FeedPost[] {
  const q = queryText.trim().toLowerCase();
  return posts.filter((post) => {
    if (category !== 'all' && post.category !== category) return false;
    if (!q) return true;
    const haystack = [
      post.title,
      post.body,
      post.authorName,
      post.authorRole,
      post.stage,
      ...post.tags,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterPitches(
  posts: FeedPost[],
  stage: FundingStage | 'all',
  queryText: string,
  bookmarkedOnly: boolean,
  bookmarkedIds: string[],
): FeedPost[] {
  const q = queryText.trim().toLowerCase();
  return posts.filter((post) => {
    if (post.category !== 'pitch') return false;
    if (stage !== 'all' && post.stage !== stage) return false;
    if (bookmarkedOnly && !bookmarkedIds.includes(post.postId)) return false;
    if (!q) return true;
    const haystack = [
      post.title,
      post.body,
      post.authorName,
      post.stage,
      post.fundingTarget,
      post.traction,
      ...post.tags,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterMembers(
  members: MemberProfile[],
  role: UserRole | 'all',
  queryText: string,
): MemberProfile[] {
  const q = queryText.trim().toLowerCase();
  return members.filter((member) => {
    if (role !== 'all' && member.role !== role) return false;
    if (!q) return true;
    const haystack = [
      member.displayName,
      member.handle,
      member.role,
      member.headline,
      member.focus,
      member.seeking,
      member.offering,
      member.location,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => tag.trim().slice(0, 24))
    .filter((tag) => tag.length > 0)
    .slice(0, BLUEPRINT_LIMITS.tagsMax);
}

export function validatePostPayload(input: {
  category: PostCategory;
  title: string;
  body: string;
  codeSnippet?: string;
  stage?: FundingStage;
  fundingTarget?: string;
  traction?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length < BLUEPRINT_LIMITS.postTitleMin) {
    return { ok: false, error: `Title must be at least ${BLUEPRINT_LIMITS.postTitleMin} characters.` };
  }
  if (title.length > BLUEPRINT_LIMITS.postTitleMax) {
    return { ok: false, error: `Title cannot exceed ${BLUEPRINT_LIMITS.postTitleMax} characters.` };
  }
  if (body.length < BLUEPRINT_LIMITS.postBodyMin) {
    return { ok: false, error: `Post body must be at least ${BLUEPRINT_LIMITS.postBodyMin} characters.` };
  }
  if (body.length > BLUEPRINT_LIMITS.postBodyMax) {
    return { ok: false, error: `Post body cannot exceed ${BLUEPRINT_LIMITS.postBodyMax} characters.` };
  }
  if ((input.codeSnippet ?? '').length > BLUEPRINT_LIMITS.codeSnippetMax) {
    return { ok: false, error: `Code snippet cannot exceed ${BLUEPRINT_LIMITS.codeSnippetMax} characters.` };
  }
  if (input.category === 'pitch') {
    if (!input.stage) {
      return { ok: false, error: 'Select a funding stage for your pitch.' };
    }
    if ((input.fundingTarget ?? '').trim().length > BLUEPRINT_LIMITS.fundingTargetMax) {
      return { ok: false, error: 'Funding target is too long.' };
    }
  }
  return { ok: true };
}

export function validateCommentPayload(body: string): { ok: boolean; error?: string } {
  const trimmed = body.trim();
  if (trimmed.length < BLUEPRINT_LIMITS.commentBodyMin) {
    return { ok: false, error: 'Write a short reply before posting.' };
  }
  if (trimmed.length > BLUEPRINT_LIMITS.commentBodyMax) {
    return { ok: false, error: `Reply cannot exceed ${BLUEPRINT_LIMITS.commentBodyMax} characters.` };
  }
  return { ok: true };
}

export function validateProfilePayload(input: {
  displayName: string;
  handle: string;
  headline: string;
  bio: string;
}): { ok: boolean; error?: string } {
  const displayName = input.displayName.trim();
  const handle = input.handle.trim();
  if (displayName.length < BLUEPRINT_LIMITS.displayNameMin || displayName.length > BLUEPRINT_LIMITS.displayNameMax) {
    return { ok: false, error: 'Display name must be between 2 and 80 characters.' };
  }
  if (
    handle.length < BLUEPRINT_LIMITS.handleMin ||
    handle.length > BLUEPRINT_LIMITS.handleMax ||
    !BLUEPRINT_LIMITS.handlePattern.test(handle)
  ) {
    return { ok: false, error: 'Handle must use 2-40 letters, numbers, or underscores.' };
  }
  if (input.headline.trim().length > BLUEPRINT_LIMITS.headlineMax) {
    return { ok: false, error: 'Headline must be 140 characters or fewer.' };
  }
  if (input.bio.trim().length > BLUEPRINT_LIMITS.bioMax) {
    return { ok: false, error: 'Bio must be 600 characters or fewer.' };
  }
  return { ok: true };
}

export function getConnectionStateForMember(
  connections: ConnectionRecord[],
  currentUserId: string,
  otherUserId: string,
): { status: 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted' | 'declined'; record?: ConnectionRecord } {
  const record = connections.find(
    (c) =>
      (c.fromUserId === currentUserId && c.toUserId === otherUserId) ||
      (c.fromUserId === otherUserId && c.toUserId === currentUserId),
  );
  if (!record) return { status: 'none' };
  if (record.status === 'accepted') return { status: 'accepted', record };
  if (record.status === 'declined') return { status: 'declined', record };
  if (record.fromUserId === currentUserId) return { status: 'outgoing_pending', record };
  return { status: 'incoming_pending', record };
}

export function computeCommunityStats(
  posts: FeedPost[],
  members: MemberProfile[],
  connections: ConnectionRecord[],
  currentUserId: string,
): {
  totalPosts: number;
  totalPitches: number;
  totalInvestors: number;
  totalFounders: number;
  totalBeginners: number;
  acceptedConnections: number;
  pendingIncoming: number;
} {
  return {
    totalPosts: posts.length,
    totalPitches: posts.filter((p) => p.category === 'pitch').length,
    totalInvestors: members.filter((m) => m.role === 'investor').length,
    totalFounders: members.filter((m) => m.role === 'founder').length,
    totalBeginners: members.filter((m) => m.role === 'beginner').length,
    acceptedConnections: connections.filter(
      (c) => c.status === 'accepted' && (c.fromUserId === currentUserId || c.toUserId === currentUserId),
    ).length,
    pendingIncoming: connections.filter(
      (c) => c.status === 'pending' && c.toUserId === currentUserId,
    ).length,
  };
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'R';
}

export function sortCommentsChronological(comments: PostComment[]): PostComment[] {
  return [...comments].sort((a, b) => a.createdAtMs - b.createdAtMs);
}
