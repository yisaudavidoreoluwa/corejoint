import type {
  AiLabRecord,
  AnalyticsSummary,
  CategoryMetric,
  ChatConversation,
  ConnectionRecord,
  EcosystemPresenceState,
  FeedPost,
  FundingStage,
  MemberProfile,
  NotificationItem,
  PartnerPlan,
  PlatformSettings,
  PostCategory,
  PostComment,
  RecentInteractionSignal,
  RoleMetric,
  SponsorTier,
  TimelineBucket,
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
  category: PostCategory | 'all' | 'web',
  queryText: string,
): FeedPost[] {
  const q = queryText.trim().toLowerCase();
  return posts.filter((post) => {
    if (category === 'web') {
      if (post.source !== 'web') return false;
    } else if (category !== 'all' && post.category !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      post.title,
      post.body,
      post.authorName,
      post.authorRole,
      post.stage,
      post.sourceName ?? '',
      post.originalPoster ?? '',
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

export function isPostInYearRange(
  createdAtMs: number,
  minYear = 2026,
  maxYear = 2027,
): boolean {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return false;
  const year = new Date(createdAtMs).getUTCFullYear();
  return year >= minYear && year <= maxYear;
}

export function isBoilerplateStubBody(body?: string | null): boolean {
  if (!body) return false;
  return /(open this post to read|open to read the full thread|engineering and product thread shared by|shared by @?[\w.-]+ in the founder network|startup discussion shared by @?[\w.-]+\.|open-source saas project actively built by)/i.test(
    body,
  );
}

export function validatePostPayload(input: {
  category: PostCategory;
  title: string;
  body: string;
  codeSnippet?: string;
  stage?: FundingStage;
  fundingTarget?: string;
  traction?: string;
  hasMedia?: boolean;
  hasAttachment?: boolean;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  const hasAnyContent =
    title.length > 0 ||
    body.length > 0 ||
    Boolean(input.hasMedia) ||
    Boolean(input.hasAttachment) ||
    (input.codeSnippet ?? '').trim().length > 0;

  if (!hasAnyContent) {
    return { ok: false, error: 'Add text, an image, a video, or a document before posting.' };
  }
  if (title.length > BLUEPRINT_LIMITS.postTitleMax) {
    return { ok: false, error: `Title cannot exceed ${BLUEPRINT_LIMITS.postTitleMax} characters.` };
  }
  if (body.length > BLUEPRINT_LIMITS.postBodyMax) {
    return { ok: false, error: `Post body cannot exceed ${BLUEPRINT_LIMITS.postBodyMax} characters.` };
  }
  if ((input.codeSnippet ?? '').length > BLUEPRINT_LIMITS.codeSnippetMax) {
    return { ok: false, error: `Code snippet cannot exceed ${BLUEPRINT_LIMITS.codeSnippetMax} characters.` };
  }
  if (input.category === 'pitch') {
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

/**
 * Formats the exact original creation date and time (e.g. "Jan 1, 2027 · 2:15 PM")
 * so Core Joint timestamps always match the original third-party or member post.
 */
export function formatExactDateTime(timestampMs: number): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return '';
  const date = new Date(timestampMs);
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'C';
}

export function computeAnalyticsSummary(params: {
  posts: FeedPost[];
  members: MemberProfile[];
  connections: ConnectionRecord[];
  aiHistory: AiLabRecord[];
  commentsByPost: Record<string, PostComment[]>;
  currentUserId: string;
  nowMs?: number;
}): AnalyticsSummary {
  const { posts, members, connections, aiHistory, commentsByPost, currentUserId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const DAY = 24 * 60 * 60 * 1000;

  const totalPosts = posts.length;
  const totalPitches = posts.filter((p) => p.category === 'pitch').length;
  const totalLikes = posts.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0), 0);
  const totalComments = posts.reduce((acc, p) => {
    const loadedCount = commentsByPost[p.postId]?.length ?? 0;
    return acc + Math.max(p.commentsCount || 0, loadedCount);
  }, 0);
  const totalEngagement = totalLikes + totalComments;
  const avgEngagementPerPost = totalPosts > 0 ? Math.round((totalEngagement / totalPosts) * 10) / 10 : 0;

  const myPosts = posts.filter((p) => p.authorId === currentUserId);
  const myPostsCount = myPosts.length;
  const myLikesReceived = myPosts.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0), 0);
  const myCommentsReceived = myPosts.reduce((acc, p) => {
    const loadedCount = commentsByPost[p.postId]?.length ?? 0;
    return acc + Math.max(p.commentsCount || 0, loadedCount);
  }, 0);

  const acceptedConnections = connections.filter(
    (c) => c.status === 'accepted' && (c.fromUserId === currentUserId || c.toUserId === currentUserId),
  ).length;
  const pendingIncoming = connections.filter(
    (c) => c.status === 'pending' && c.toUserId === currentUserId,
  ).length;
  const pendingOutgoing = connections.filter(
    (c) => c.status === 'pending' && c.fromUserId === currentUserId,
  ).length;

  const categoryOrder: PostCategory[] = ['pitch', 'build_log', 'question', 'thesis'];
  const categories: CategoryMetric[] = categoryOrder.map((category) => {
    const matching = posts.filter((p) => p.category === category);
    const likes = matching.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0), 0);
    const comments = matching.reduce((acc, p) => {
      const loadedCount = commentsByPost[p.postId]?.length ?? 0;
      return acc + Math.max(p.commentsCount || 0, loadedCount);
    }, 0);
    const engagement = likes + comments;
    return {
      category,
      label: CATEGORY_LABELS[category],
      posts: matching.length,
      likes,
      comments,
      engagement,
      sharePct: totalEngagement > 0 ? Math.round((engagement / totalEngagement) * 100) : 0,
    };
  });

  const roleOrder: UserRole[] = ['investor', 'founder', 'beginner'];
  const totalMembers = members.length;
  const roles: RoleMetric[] = roleOrder.map((role) => {
    const roleMembers = members.filter((m) => m.role === role);
    const rolePosts = posts.filter((p) => p.authorRole === role);
    const likesReceived = rolePosts.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0), 0);
    return {
      role,
      label: ROLE_LABELS[role],
      members: roleMembers.length,
      posts: rolePosts.length,
      likesReceived,
      sharePct: totalMembers > 0 ? Math.round((roleMembers.length / totalMembers) * 100) : 0,
    };
  });

  // 7-day rolling timeline keyed in UTC day boundaries so tests are deterministic
  const toDayKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  };
  const timelineMap = new Map<string, TimelineBucket>();
  for (let i = 6; i >= 0; i -= 1) {
    const dayMs = nowMs - i * DAY;
    const key = toDayKey(dayMs);
    const d = new Date(dayMs);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    timelineMap.set(key, {
      dayKey: key,
      label,
      posts: 0,
      comments: 0,
      likes: 0,
      totalActivity: 0,
    });
  }

  for (const post of posts) {
    const key = toDayKey(post.createdAtMs);
    const bucket = timelineMap.get(key);
    if (bucket) {
      bucket.posts += 1;
      bucket.likes += Math.max(0, post.likesCount || 0);
      bucket.totalActivity += 1 + Math.max(0, post.likesCount || 0);
    }
  }

  for (const list of Object.values(commentsByPost)) {
    for (const comment of list) {
      const key = toDayKey(comment.createdAtMs);
      const bucket = timelineMap.get(key);
      if (bucket) {
        bucket.comments += 1;
        bucket.totalActivity += 1;
      }
    }
  }

  const timeline = Array.from(timelineMap.values());

  const topPosts = [...posts]
    .sort((a, b) => {
      const scoreA = (a.likesCount || 0) + Math.max(a.commentsCount || 0, commentsByPost[a.postId]?.length ?? 0) * 2;
      const scoreB = (b.likesCount || 0) + Math.max(b.commentsCount || 0, commentsByPost[b.postId]?.length ?? 0) * 2;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAtMs - a.createdAtMs;
    })
    .slice(0, 5);

  const stageNames: FundingStage[] = ['Idea', 'Pre-Seed', 'Seed', 'Series A'];
  const stageBreakdown = stageNames
    .map((stage) => {
      const stagePosts = posts.filter((p) => p.category === 'pitch' && p.stage === stage);
      return {
        stage,
        count: stagePosts.length,
        likes: stagePosts.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0), 0),
      };
    })
    .filter((entry) => entry.count > 0);

  return {
    totalPosts,
    totalPitches,
    totalLikes,
    totalComments,
    totalEngagement,
    avgEngagementPerPost,
    activeMembers: totalMembers,
    acceptedConnections,
    pendingIncoming,
    pendingOutgoing,
    aiOutputsCount: aiHistory.length,
    myPostsCount,
    myLikesReceived,
    myCommentsReceived,
    categories,
    roles,
    timeline,
    topPosts,
    stageBreakdown,
  };
}

export function sortCommentsChronological(comments: PostComment[]): PostComment[] {
  return [...comments].sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export function makeConversationId(userA: string, userB: string): string {
  const safeA = sanitizeIdSegment(userA);
  const safeB = sanitizeIdSegment(userB);
  const [first, second] = [safeA, safeB].sort();
  return `${first}__${second}`.slice(0, 260);
}

export function validateChatMessagePayload(
  body: string,
  mediaUrl: string = '',
  hasAttachment: boolean = false,
): { ok: boolean; error?: string } {
  const cleanBody = body.trim();
  const cleanMedia = mediaUrl.trim();
  if (!cleanBody && !cleanMedia && !hasAttachment) {
    return { ok: false, error: 'Type a message or attach an image/file.' };
  }
  if (cleanBody.length > 1500) {
    return { ok: false, error: 'Message cannot exceed 1,500 characters.' };
  }
  if (cleanMedia.length > 500) {
    return { ok: false, error: 'Image URL is too long.' };
  }
  if (cleanMedia && !/^https?:\/\//i.test(cleanMedia) && !/^data:image\//i.test(cleanMedia)) {
    return { ok: false, error: 'Enter a valid https:// image URL.' };
  }
  return { ok: true };
}

export function getUnreadCountForConversation(
  conversation: ChatConversation,
  userId: string,
): number {
  if (conversation.participantAId === userId) return Math.max(0, conversation.unreadForA || 0);
  if (conversation.participantBId === userId) return Math.max(0, conversation.unreadForB || 0);
  return 0;
}

export function getUnreadMessagesCount(
  conversations: ChatConversation[],
  userId: string,
): number {
  return conversations.reduce(
    (total, convo) => total + getUnreadCountForConversation(convo, userId),
    0,
  );
}

export function filterPostsByRole(
  posts: FeedPost[],
  roleFilter: UserRole | 'entrepreneur' | 'all',
): FeedPost[] {
  if (roleFilter === 'all') return posts;
  if (roleFilter === 'entrepreneur') {
    return posts.filter(
      (p) =>
        p.authorRole === 'founder' &&
        (p.category === 'pitch' ||
          p.category === 'thesis' ||
          /wealth|joint|venture|revenue|startup|entrepreneur|business|mrr/i.test(
            `${p.title} ${p.body} ${p.tags.join(' ')}`,
          )),
    );
  }
  return posts.filter((p) => p.authorRole === roleFilter);
}

export interface AlgorithmicRankParams {
  userRole: UserRole;
  personaLabel?: string;
  interests?: string[];
  lastViewedPostMs: number;
  recentInteractions?: RecentInteractionSignal[];
  nowMs?: number;
}

const ROLE_CATEGORY_WEIGHTS: Record<
  UserRole | 'entrepreneur',
  Record<PostCategory, number>
> = {
  investor: { pitch: 48, thesis: 36, build_log: 20, question: 10 },
  founder: { build_log: 42, thesis: 34, pitch: 32, question: 18 },
  beginner: { question: 46, build_log: 38, thesis: 20, pitch: 18 },
  entrepreneur: { pitch: 44, thesis: 40, build_log: 28, question: 16 },
};

const ROLE_AUTHOR_AFFINITY: Record<
  UserRole | 'entrepreneur',
  Record<UserRole, number>
> = {
  investor: { founder: 26, investor: 16, beginner: 8 },
  founder: { investor: 24, founder: 22, beginner: 12 },
  beginner: { founder: 22, beginner: 24, investor: 18 },
  entrepreneur: { investor: 24, founder: 24, beginner: 10 },
};

/**
 * Ranks Core Joint feed so that:
 * 1) Unseen posts created strictly AFTER the user's lastViewedPostMs appear FIRST (newest first, role-weighted ties).
 * 2) Remaining posts are scored by user signup role/persona, onboarding interests, freshness, engagement, and
 *    lightly interleaved so founders, investors, entrepreneurs, and beginners all stay represented.
 */
export function rankFeedAlgorithmically(
  posts: FeedPost[],
  params: AlgorithmicRankParams,
): { ranked: FeedPost[]; unseenIds: Set<string> } {
  const nowMs = params.nowMs ?? Date.now();
  const personaKey: UserRole | 'entrepreneur' =
    /entrepreneur|wealth/i.test(params.personaLabel || '')
      ? 'entrepreneur'
      : params.userRole;
  const normalizedInterests = (params.interests || [])
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  // Build dynamic affinity maps from the user's recently interacted posts
  const interactedCategoryScore = new Map<PostCategory, number>();
  const interactedAuthorScore = new Map<string, number>();
  const interactedTagScore = new Map<string, number>();
  const interactedPostIds = new Set<string>();
  const recent = (params.recentInteractions || []).slice(0, 25);
  recent.forEach((sig, index) => {
    interactedPostIds.add(sig.postId);
    const recencyDecay = Math.max(0.25, 1 - index * 0.05);
    const w = Math.max(1, sig.weight || 1) * recencyDecay;
    interactedCategoryScore.set(sig.category, (interactedCategoryScore.get(sig.category) || 0) + w * 4);
    if (sig.authorId) {
      interactedAuthorScore.set(sig.authorId, (interactedAuthorScore.get(sig.authorId) || 0) + w * 5);
    }
    for (const t of sig.tags || []) {
      const key = t.trim().toLowerCase();
      if (key) {
        interactedTagScore.set(key, (interactedTagScore.get(key) || 0) + w * 6);
      }
    }
  });

  const scorePost = (post: FeedPost): number => {
    const categoryBoost = ROLE_CATEGORY_WEIGHTS[personaKey][post.category] ?? 15;
    const authorBoost = ROLE_AUTHOR_AFFINITY[personaKey][post.authorRole] ?? 10;

    // Interest keyword boost
    const haystack = `${post.title} ${post.body} ${post.tags.join(' ')}`.toLowerCase();
    let interestBoost = 0;
    for (const term of normalizedInterests) {
      const tokens = term.split(/[\s&,/-]+/).filter((t) => t.length >= 3);
      if (tokens.some((tok) => haystack.includes(tok))) {
        interestBoost += 14;
      }
    }
    interestBoost = Math.min(interestBoost, 42);

    // Recent-interaction affinity boost (only promotes OTHER related discussions, never self-boosts)
    const isAlreadyInteracted = interactedPostIds.has(post.postId);
    let interactionBoost = 0;
    if (!isAlreadyInteracted) {
      interactionBoost = interactedCategoryScore.get(post.category) || 0;
      interactionBoost += interactedAuthorScore.get(post.authorId) || 0;
      for (const tag of post.tags) {
        const key = tag.trim().toLowerCase();
        interactionBoost += interactedTagScore.get(key) || 0;
      }
      interactionBoost = Math.min(interactionBoost, 45);
    }
    // Lightly lower already-interacted exact post so fresh related discussions rise up
    const alreadyInteractedPenalty = isAlreadyInteracted ? 8 : 0;

    // Engagement signal (log-scaled so viral web threads don't drown out fresh community posts)
    const engagementRaw = Math.max(0, post.likesCount) + Math.max(0, post.commentsCount) * 2.2;
    const engagementBoost = Math.min(28, Math.log10(engagementRaw + 1) * 16);

    // Native Core Joint posts get a gentle boost over external passive web signals
    const sourceBoost = post.source === 'web' ? 0 : 18;

    // Freshness decay (hours since posted)
    const ageHours = Math.max(0, (nowMs - post.createdAtMs) / (1000 * 60 * 60));
    const recencyBoost = 40 / (1 + ageHours / 18);

    return (
      categoryBoost +
      authorBoost +
      interestBoost +
      interactionBoost +
      engagementBoost +
      sourceBoost +
      recencyBoost -
      alreadyInteractedPenalty
    );
  };

  const unseenIds = new Set<string>();
  const unseen: FeedPost[] = [];
  const seen: FeedPost[] = [];

  for (const post of posts) {
    if (params.lastViewedPostMs > 0 && post.createdAtMs > params.lastViewedPostMs) {
      unseenIds.add(post.postId);
      unseen.push(post);
    } else {
      seen.push(post);
    }
  }

  // Unseen posts strictly pinned to top: newest first, role-affinity score breaks close ties
  unseen.sort((a, b) => {
    const timeDiff = b.createdAtMs - a.createdAtMs;
    if (Math.abs(timeDiff) > 60 * 1000) return timeDiff;
    return scorePost(b) - scorePost(a);
  });

  // Rank seen pool by algorithmic score
  const scoredSeen = seen
    .map((post) => ({ post, score: scorePost(post) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.post.createdAtMs - a.post.createdAtMs;
    });

  // Light diversity pass: avoid showing 3 identical-source or identical-role posts back-to-back
  const interleaved: FeedPost[] = [];
  const remaining = [...scoredSeen];
  while (remaining.length > 0) {
    let pickIdx = 0;
    if (interleaved.length >= 2) {
      const prev1 = interleaved[interleaved.length - 1];
      const prev2 = interleaved[interleaved.length - 2];
      const sameRoleStreak = prev1.authorRole === prev2.authorRole;
      const sameSourceStreak = prev1.source === prev2.source;
      if (sameRoleStreak || sameSourceStreak) {
        let altIdx = remaining.findIndex(
          (cand, idx) =>
            idx <= 6 &&
            (!sameRoleStreak || cand.post.authorRole !== prev1.authorRole) &&
            (!sameSourceStreak || cand.post.source !== prev1.source),
        );
        if (altIdx === -1 && sameRoleStreak) {
          altIdx = remaining.findIndex(
            (cand, idx) => idx <= 6 && cand.post.authorRole !== prev1.authorRole,
          );
        }
        if (altIdx === -1 && sameSourceStreak) {
          altIdx = remaining.findIndex(
            (cand, idx) => idx <= 6 && cand.post.source !== prev1.source,
          );
        }
        if (altIdx !== -1) pickIdx = altIdx;
      }
    }
    const [chosen] = remaining.splice(pickIdx, 1);
    interleaved.push(chosen.post);
  }

  return {
    ranked: [...unseen, ...interleaved],
    unseenIds,
  };
}

export const ADMIN_EMAIL = 'rupalinvestor@gmail.com';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  autoSunsetThreshold: 5000,
  curatedProfilesEnabled: true,
  curatedThreadsEnabled: true,
  sponsoredSlotsEnabled: true,
  maintenanceBanner: '',
};

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function isSafeHttpsUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Smoothly tapers curated sample profiles/threads as verified real members grow,
 * retiring them automatically once realUsersCount >= settings.autoSunsetThreshold (default 5,000).
 */
export function computeEcosystemPresence(
  realUsersCount: number,
  settings: PlatformSettings = DEFAULT_PLATFORM_SETTINGS,
): EcosystemPresenceState {
  const threshold = Math.max(100, Math.floor(settings.autoSunsetThreshold || 5000));
  const safeReal = Math.max(0, Math.floor(realUsersCount || 0));
  const progressPct = Math.min(100, Math.round((safeReal / threshold) * 1000) / 10);

  if (!settings.curatedProfilesEnabled && !settings.curatedThreadsEnabled) {
    return {
      realUsersCount: safeReal,
      threshold,
      progressPct,
      sampleVisibilityRatio: 0,
      sunsetComplete: safeReal >= threshold,
      stageLabel: 'Sample accounts paused by admin',
    };
  }

  if (safeReal >= threshold) {
    return {
      realUsersCount: safeReal,
      threshold,
      progressPct: 100,
      sampleVisibilityRatio: 0,
      sunsetComplete: true,
      stageLabel: '100% Organic Community (Sample accounts retired)',
    };
  }

  const fraction = safeReal / threshold;
  let ratio = 1;
  let stageLabel = 'Seeded Launch — Curated sample profiles active';

  if (fraction >= 0.8) {
    ratio = 0.15;
    stageLabel = 'Final Taper — 85% sample accounts retired';
  } else if (fraction >= 0.5) {
    ratio = 0.4;
    stageLabel = 'Growth Taper — 60% sample accounts retired';
  } else if (fraction >= 0.2) {
    ratio = 0.7;
    stageLabel = 'Early Traction — 30% sample accounts retired';
  }

  return {
    realUsersCount: safeReal,
    threshold,
    progressPct,
    sampleVisibilityRatio: ratio,
    sunsetComplete: false,
    stageLabel,
  };
}

export function validateSponsorSlot(input: {
  sponsorName: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  tier: SponsorTier;
}): { ok: boolean; error?: string } {
  if (input.sponsorName.trim().length < 2) {
    return { ok: false, error: 'Sponsor name must be at least 2 characters.' };
  }
  if (input.headline.trim().length < 3 || input.headline.trim().length > 120) {
    return { ok: false, error: 'Headline must be 3 to 120 characters.' };
  }
  if (input.description.trim().length < 10 || input.description.trim().length > 320) {
    return { ok: false, error: 'Description must be 10 to 320 characters.' };
  }
  if (input.ctaLabel.trim().length < 2 || input.ctaLabel.trim().length > 40) {
    return { ok: false, error: 'CTA label must be 2 to 40 characters.' };
  }
  if (!isSafeHttpsUrl(input.ctaUrl)) {
    return { ok: false, error: 'Sponsor link must start with https://.' };
  }
  return { ok: true };
}

export function validatePartnerInquiry(input: {
  contactName: string;
  contactEmail: string;
  plan: PartnerPlan;
  message: string;
}): { ok: boolean; error?: string } {
  if (input.contactName.trim().length < 2) {
    return { ok: false, error: 'Please enter your name.' };
  }
  const email = input.contactEmail.trim();
  if (!email.includes('@') || !email.includes('.') || email.length < 5) {
    return { ok: false, error: 'Please enter a valid contact email.' };
  }
  if (input.message.trim().length < 5) {
    return { ok: false, error: 'Add a short note about what you want to build or sponsor.' };
  }
  return { ok: true };
}

export function buildPostShareUrl(postId: string): string {
  const configuredOrigin =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_URL
      ? String(import.meta.env.VITE_APP_URL).trim()
      : '';
  if (configuredOrigin) {
    try {
      const url = new URL(configuredOrigin);
      url.searchParams.set('post', postId);
      return url.toString();
    } catch {
      // Fall back to window location
    }
  }
  if (typeof window === 'undefined') return `?post=${encodeURIComponent(postId)}`;
  const url = new URL(window.location.href);
  url.searchParams.set('post', postId);
  return url.toString();
}

export function isVirtualUserId(userId?: string | null): boolean {
  if (!userId) return false;
  return userId.startsWith('seed_') || userId.startsWith('web_');
}

export function synthesizeVirtualMembersFromPosts(
  posts: FeedPost[],
  existingMembers: MemberProfile[],
): MemberProfile[] {
  const existingIds = new Set(existingMembers.map((m) => m.userId));
  const synthesized: MemberProfile[] = [];
  const seen = new Set<string>();

  for (const post of posts) {
    if (post.source !== 'web') continue;
    const authorId = post.authorId || '';
    if (!authorId || existingIds.has(authorId) || seen.has(authorId)) continue;
    seen.add(authorId);

    const handleBase = (post.originalPoster || post.authorName || 'member')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 22);
    const handle = handleBase.length >= 2 ? handleBase : `member_${synthesized.length + 1}`;
    const roleLabel = ROLE_LABELS[post.authorRole] || 'Founder';
    const focus = post.tags[0] || (post.authorRole === 'investor' ? 'Early-stage' : 'Product');
    const sourceLabel = post.sourceName || 'Community';

    synthesized.push({
      userId: authorId,
      visibility: 'public',
      displayName: post.authorName,
      handle,
      role: post.authorRole,
      headline: post.authorHeadline || `${roleLabel} · ${sourceLabel}`,
      bio: `Active ${roleLabel.toLowerCase()} participating in Core Joint discussions around ${post.tags.slice(0, 3).join(', ') || 'startups and technology'}.`,
      focus,
      seeking:
        post.authorRole === 'investor'
          ? 'Early traction teams & clear milestones'
          : post.authorRole === 'beginner'
            ? 'Feedback, mentors, and starter projects'
            : 'Design partners, collaborators, and honest feedback',
      offering:
        post.authorRole === 'investor'
          ? 'Capital, intros, and thesis notes'
          : post.authorRole === 'beginner'
            ? 'Curiosity, testing help, and learning logs'
            : 'Build lessons, product insights, and collaboration',
      location: 'Global',
      avatarUrl: post.authorAvatarUrl || '',
      createdAtMs: post.createdAtMs,
      updatedAtMs: post.updatedAtMs,
    });
  }

  return synthesized;
}

/**
 * Resolves a comment/reply author to the exact same canonical profile ID as the post author
 * (handles matching names/handles from synced third-party author replies and native comments).
 */
export function resolveCanonicalAuthorId(
  comment: { authorId?: string; authorName?: string },
  post: FeedPost,
  members: MemberProfile[] = [],
): string {
  const rawName = (comment.authorName || '').trim().toLowerCase();
  const postAuthorName = (post.authorName || '').trim().toLowerCase();
  const postOriginalPoster = (post.originalPoster || '').trim().toLowerCase();

  // Exact match to the post author (native or synced third-party reply)
  if (
    (comment.authorId && comment.authorId === post.authorId) ||
    (rawName && (rawName === postAuthorName || (postOriginalPoster && rawName === postOriginalPoster)))
  ) {
    return post.authorId;
  }

  // Known member match by id
  if (comment.authorId && !comment.authorId.startsWith('ext_')) {
    const exactMember = members.find((m) => m.userId === comment.authorId);
    if (exactMember) return exactMember.userId;
    return comment.authorId;
  }

  // Match by displayName or handle across existing members
  if (rawName) {
    const cleanHandle = rawName.replace(/[^a-z0-9_]/g, '');
    const byName = members.find(
      (m) =>
        m.displayName.trim().toLowerCase() === rawName ||
        (cleanHandle.length >= 2 && m.handle.trim().toLowerCase() === cleanHandle),
    );
    if (byName) return byName.userId;
  }

  // Deterministic virtual member ID fallback
  const fallbackSlug = (comment.authorName || 'member')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  return comment.authorId || `web_author_${fallbackSlug || 'member'}`;
}

export function buildNotificationItems(params: {
  currentUserId: string;
  connections: ConnectionRecord[];
  conversations: ChatConversation[];
  posts: FeedPost[];
  commentsByPost: Record<string, PostComment[]>;
  readIds: string[];
}): NotificationItem[] {
  const { currentUserId, connections, conversations, posts, commentsByPost, readIds } = params;
  const readSet = new Set(readIds);
  const items: NotificationItem[] = [];

  // Incoming pending connection requests
  for (const conn of connections) {
    if (conn.status === 'pending' && conn.toUserId === currentUserId) {
      const id = `conn_req_${conn.connectionId}`;
      items.push({
        id,
        kind: 'connection',
        title: `${conn.fromName} wants to connect`,
        body: conn.note || `${ROLE_LABELS[conn.fromRole]} invited you to connect on Core Joint.`,
        createdAtMs: conn.updatedAtMs || conn.createdAtMs,
        read: readSet.has(id),
        targetView: 'connections',
        userId: conn.fromUserId,
      });
    } else if (conn.status === 'accepted' && conn.fromUserId === currentUserId) {
      const id = `conn_acc_${conn.connectionId}`;
      items.push({
        id,
        kind: 'connection',
        title: `${conn.toName} accepted your request`,
        body: 'You can now exchange direct messages and files.',
        createdAtMs: conn.updatedAtMs || conn.createdAtMs,
        read: readSet.has(id),
        targetView: 'messages',
        userId: conn.toUserId,
      });
    }
  }

  // Unread direct messages
  for (const convo of conversations) {
    const unread = getUnreadCountForConversation(convo, currentUserId);
    if (unread > 0) {
      const isA = convo.participantAId === currentUserId;
      const otherName = isA ? convo.participantBName : convo.participantAName;
      const otherId = isA ? convo.participantBId : convo.participantAId;
      const id = `msg_${convo.conversationId}_${convo.lastMessageAtMs}`;
      items.push({
        id,
        kind: 'message',
        title: `${otherName} sent ${unread} message${unread > 1 ? 's' : ''}`,
        body: convo.lastMessageText || 'Open direct messages to read.',
        createdAtMs: convo.lastMessageAtMs,
        read: readSet.has(id),
        targetView: 'messages',
        conversationId: convo.conversationId,
        userId: otherId,
      });
    }
  }

  // Comments & direct replies on user's posts or user's comments
  for (const [postId, comments] of Object.entries(commentsByPost)) {
    const post = posts.find((p) => p.postId === postId);
    if (!post) continue;
    for (const c of comments) {
      if (c.authorId === currentUserId) continue;
      const isReplyToMe = c.replyToAuthorId === currentUserId;
      const isCommentOnMyPost = post.authorId === currentUserId;
      if (!isReplyToMe && !isCommentOnMyPost) continue;
      const id = `cmt_${c.commentId}`;
      items.push({
        id,
        kind: isReplyToMe ? 'reply' : 'comment',
        title: isReplyToMe
          ? `${c.authorName} replied to your comment`
          : `${c.authorName} commented on your post`,
        body: c.body.slice(0, 120),
        createdAtMs: c.createdAtMs,
        read: readSet.has(id),
        targetView: 'post-detail',
        postId,
        userId: c.authorId,
      });
    }
  }

  // Fresh third-party discovered posts (top 5 newest)
  const freshWeb = posts
    .filter((p) => p.source === 'web')
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 5);
  for (const post of freshWeb) {
    const id = `web_${post.postId}`;
    items.push({
      id,
      kind: 'post',
      title: `New from ${post.authorName}`,
      body: post.title,
      createdAtMs: post.createdAtMs,
      read: readSet.has(id),
      targetView: 'post-detail',
      postId: post.postId,
      userId: post.authorId,
    });
  }

  return items.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 30);
}
