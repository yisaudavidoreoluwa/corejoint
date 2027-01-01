import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  buildNotificationItems,
  buildPostShareUrl,
  computeAnalyticsSummary,
  computeCommunityStats,
  computeEcosystemPresence,
  DEFAULT_PLATFORM_SETTINGS,
  filterMembers,
  filterPitches,
  filterPosts,
  filterPostsByRole,
  formatExactDateTime,
  formatRelativeTime,
  getConnectionStateForMember,
  getInitials,
  getUnreadCountForConversation,
  getUnreadMessagesCount,
  isAdminEmail,
  isBoilerplateStubBody,
  isPostInYearRange,
  isSafeHttpsUrl,
  isVirtualUserId,
  makeConversationId,
  parseTagsInput,
  rankFeedAlgorithmically,
  resolveCanonicalAuthorId,
  synthesizeVirtualMembersFromPosts,
  validateChatMessagePayload,
  validateCommentPayload,
  validatePartnerInquiry,
  validatePostPayload,
  validateProfilePayload,
  validateSponsorSlot,
} from './platformLogic';
import type {
  AiLabRecord,
  ChatConversation,
  ConnectionRecord,
  FeedPost,
  MemberProfile,
  PostComment,
} from '../types/platform';

const samplePosts: FeedPost[] = [
  {
    postId: 'p1',
    visibility: 'public',
    authorId: 'u1',
    authorName: 'Aarav Mehta',
    authorRole: 'founder',
    authorHeadline: 'Founder at GridPulse',
    authorAvatarUrl: '',
    category: 'pitch',
    title: 'GridPulse: Solar sensor mesh',
    body: 'Low-cost sensors predicting transformer faults 48 hours early.',
    codeSnippet: '',
    tags: ['Hardware', 'Climate'],
    stage: 'Pre-Seed',
    fundingTarget: '$750K',
    traction: '14 paid pilots',
    imageUrl: '',
    likesCount: 12,
    commentsCount: 2,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
  {
    postId: 'p2',
    visibility: 'public',
    authorId: 'u2',
    authorName: 'Nadia Patel',
    authorRole: 'investor',
    authorHeadline: 'Partner at Northline',
    authorAvatarUrl: '',
    category: 'thesis',
    title: 'Why developer ergonomics win enterprise deals',
    body: 'Teams adopt the tool that feels obvious inside ten minutes.',
    codeSnippet: '',
    tags: ['DevTools', 'B2B'],
    stage: '',
    fundingTarget: '',
    traction: '',
    imageUrl: '',
    likesCount: 30,
    commentsCount: 5,
    createdAtMs: 2000,
    updatedAtMs: 2000,
  },
  {
    postId: 'p3',
    visibility: 'public',
    authorId: 'u3',
    authorName: 'Kofi Mensah',
    authorRole: 'beginner',
    authorHeadline: 'Learning TypeScript and APIs',
    authorAvatarUrl: '',
    category: 'question',
    title: 'What is a SAFE note in plain English?',
    body: 'Reading term sheets for fun and got completely lost on caps.',
    codeSnippet: '',
    tags: ['Fundraising'],
    stage: '',
    fundingTarget: '',
    traction: '',
    imageUrl: '',
    likesCount: 8,
    commentsCount: 3,
    createdAtMs: 3000,
    updatedAtMs: 3000,
  },
];

const sampleMembers: MemberProfile[] = [
  {
    userId: 'u1',
    visibility: 'public',
    displayName: 'Aarav Mehta',
    handle: 'aarav_builds',
    role: 'founder',
    headline: 'Founder at GridPulse',
    bio: '',
    focus: 'Industrial IoT',
    seeking: 'Pre-seed lead',
    offering: 'Firmware teardowns',
    location: 'London',
    avatarUrl: '',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
  {
    userId: 'u2',
    visibility: 'public',
    displayName: 'Nadia Patel',
    handle: 'nadiapatel',
    role: 'investor',
    headline: 'Seed partner',
    bio: '',
    focus: 'DevTools',
    seeking: 'Technical founders',
    offering: 'First checks',
    location: 'London',
    avatarUrl: '',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
];

const sampleConnections: ConnectionRecord[] = [
  {
    connectionId: 'u2_me',
    fromUserId: 'u2',
    toUserId: 'me',
    fromName: 'Nadia Patel',
    fromRole: 'investor',
    toName: 'Guest Builder',
    toRole: 'founder',
    note: 'Love to chat',
    status: 'pending',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
  {
    connectionId: 'me_u1',
    fromUserId: 'me',
    toUserId: 'u1',
    fromName: 'Guest Builder',
    fromRole: 'founder',
    toName: 'Aarav Mehta',
    toRole: 'founder',
    note: '',
    status: 'accepted',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
];

test('filterPosts narrows by category, web source, and search text', () => {
  assert.equal(filterPosts(samplePosts, 'pitch', '').length, 1);
  assert.equal(filterPosts(samplePosts, 'all', 'safe note')[0]?.postId, 'p3');
  assert.equal(filterPosts(samplePosts, 'thesis', 'solar').length, 0);
  const withWeb: FeedPost[] = [
    ...samplePosts,
    {
      ...samplePosts[0],
      postId: 'web_1',
      source: 'web',
      sourceName: 'Founder Forum',
      originalPoster: 'yc_founder',
      sourceUrl: 'https://news.ycombinator.com/item?id=1',
    },
  ];
  assert.equal(filterPosts(withWeb, 'web', '').length, 1);
  assert.equal(filterPosts(withWeb, 'web', 'founder forum')[0]?.postId, 'web_1');
});

test('isVirtualUserId and synthesizeVirtualMembersFromPosts deduplicate and populate profiles', () => {
  assert.equal(isVirtualUserId('seed_1'), true);
  assert.equal(isVirtualUserId('web_alex'), true);
  assert.equal(isVirtualUserId('firebase_uid_123'), false);

  const webPosts: FeedPost[] = [
    {
      ...samplePosts[0],
      postId: 'web_p1',
      authorId: 'web_alex',
      authorName: 'Alex Rivera',
      source: 'web',
      sourceName: 'Founder Forum',
      originalPoster: 'alex_r',
      tags: ['AI', 'SaaS'],
    },
    {
      ...samplePosts[0],
      postId: 'web_p2',
      authorId: 'web_alex',
      authorName: 'Alex Rivera',
      source: 'web',
      sourceName: 'Founder Forum',
      originalPoster: 'alex_r',
      tags: ['AI'],
    },
    {
      ...samplePosts[0],
      postId: 'web_p3',
      authorId: 'u1',
      authorName: 'Existing Member',
      source: 'web',
      sourceName: 'Builder Community',
    },
  ];

  const synthesized = synthesizeVirtualMembersFromPosts(webPosts, sampleMembers);
  assert.equal(synthesized.length, 1);
  assert.equal(synthesized[0]?.userId, 'web_alex');
  assert.equal(synthesized[0]?.handle, 'alex_r');
  assert.equal(synthesized[0]?.focus, 'AI');
  assert.ok(synthesized[0]?.bio.includes('AI, SaaS'));
});

test('filterPitches handles stage and bookmarked watchlists', () => {
  assert.equal(filterPitches(samplePosts, 'Pre-Seed', '', false, []).length, 1);
  assert.equal(filterPitches(samplePosts, 'Seed', '', false, []).length, 0);
  assert.equal(filterPitches(samplePosts, 'all', '', true, ['p1']).length, 1);
  assert.equal(filterPitches(samplePosts, 'all', '', true, []).length, 0);
});

test('filterMembers filters by role and focus query', () => {
  assert.equal(filterMembers(sampleMembers, 'investor', '').length, 1);
  assert.equal(filterMembers(sampleMembers, 'all', 'iot')[0]?.userId, 'u1');
});

test('validatePostPayload allows text-only, media-only, document-only, and combined posts', () => {
  assert.equal(validatePostPayload({ category: 'build_log', title: '', body: '   ' }).ok, false);
  assert.equal(validatePostPayload({ category: 'build_log', title: '', body: 'Short' }).ok, true);
  assert.equal(validatePostPayload({ category: 'build_log', title: '', body: '', hasMedia: true }).ok, true);
  assert.equal(validatePostPayload({ category: 'pitch', title: '', body: '', hasAttachment: true }).ok, true);
  assert.equal(validatePostPayload({ category: 'pitch', title: 'New Pitch', body: 'We automate cold chain monitoring.', stage: '' }).ok, true);
  assert.equal(validatePostPayload({ category: 'build_log', title: 'T'.repeat(141), body: 'Valid body.' }).ok, false);
  assert.equal(validatePostPayload({ category: 'build_log', title: '', body: 'B'.repeat(3001) }).ok, false);
});

test('validateCommentPayload and validateProfilePayload enforce limits', () => {
  assert.equal(validateCommentPayload('   ').ok, false);
  assert.equal(validateCommentPayload('Great build update!').ok, true);
  assert.equal(validateProfilePayload({ displayName: 'A', handle: 'good_handle', headline: '', bio: '' }).ok, false);
  assert.equal(validateProfilePayload({ displayName: 'Aarav', handle: 'bad handle!', headline: '', bio: '' }).ok, false);
  assert.equal(validateProfilePayload({ displayName: 'Aarav', handle: 'aarav_99', headline: 'Builder', bio: 'Hello' }).ok, true);
});

test('connection helpers and stats compute accurate state', () => {
  assert.equal(getConnectionStateForMember(sampleConnections, 'me', 'u2').status, 'incoming_pending');
  assert.equal(getConnectionStateForMember(sampleConnections, 'me', 'u1').status, 'accepted');
  assert.equal(getConnectionStateForMember(sampleConnections, 'me', 'u9').status, 'none');

  const stats = computeCommunityStats(samplePosts, sampleMembers, sampleConnections, 'me');
  assert.equal(stats.totalPitches, 1);
  assert.equal(stats.totalInvestors, 1);
  assert.equal(stats.acceptedConnections, 1);
  assert.equal(stats.pendingIncoming, 1);
});

test('parseTagsInput, getInitials, and formatRelativeTime behave deterministically', () => {
  assert.deepEqual(parseTagsInput('AI, Fintech, , Seed, Hardware, Extra, Ignored'), ['AI', 'Fintech', 'Seed', 'Hardware', 'Extra']);
  assert.equal(getInitials('Nadia Patel'), 'NP');
  assert.equal(formatRelativeTime(1000, 30000), 'Just now');
  assert.equal(formatRelativeTime(1000, 1000 + 3 * 60 * 60 * 1000), '3h ago');
});

test('computeAnalyticsSummary handles empty data safely', () => {
  const summary = computeAnalyticsSummary({
    posts: [],
    members: [],
    connections: [],
    aiHistory: [],
    commentsByPost: {},
    currentUserId: 'me',
    nowMs: Date.UTC(2026, 11, 28, 12, 0, 0),
  });
  assert.equal(summary.totalPosts, 0);
  assert.equal(summary.totalEngagement, 0);
  assert.equal(summary.avgEngagementPerPost, 0);
  assert.equal(summary.timeline.length, 7);
  assert.equal(summary.topPosts.length, 0);
  assert.equal(summary.categories.length, 4);
  assert.equal(summary.roles.length, 3);
});

test('computeAnalyticsSummary aggregates engagement, timeline, roles, and top posts accurately', () => {
  const baseNow = Date.UTC(2026, 11, 28, 12, 0, 0);
  const DAY = 24 * 60 * 60 * 1000;
  const timedPosts: FeedPost[] = [
    { ...samplePosts[0], authorId: 'me', createdAtMs: baseNow - DAY, likesCount: 10, commentsCount: 1 },
    { ...samplePosts[1], createdAtMs: baseNow, likesCount: 30, commentsCount: 2 },
    { ...samplePosts[2], createdAtMs: baseNow, likesCount: 5, commentsCount: 4 },
  ];
  const comments: Record<string, PostComment[]> = {
    p1: [
      { commentId: 'c1', postId: 'p1', authorId: 'u2', authorName: 'Nadia', authorRole: 'investor', body: 'Nice!', createdAtMs: baseNow },
      { commentId: 'c2', postId: 'p1', authorId: 'u3', authorName: 'Kofi', authorRole: 'beginner', body: 'Agreed', createdAtMs: baseNow },
    ],
  };
  const aiRecords: AiLabRecord[] = [
    { outputId: 'a1', ownerId: 'me', mode: 'roast', title: 'Test', promptSummary: '', resultSummary: '', createdAtMs: baseNow },
  ];

  const summary = computeAnalyticsSummary({
    posts: timedPosts,
    members: sampleMembers,
    connections: sampleConnections,
    aiHistory: aiRecords,
    commentsByPost: comments,
    currentUserId: 'me',
    nowMs: baseNow,
  });

  assert.equal(summary.totalPosts, 3);
  assert.equal(summary.totalPitches, 1);
  assert.equal(summary.totalLikes, 45);
  // p1 uses loaded comments length (2) > stored commentsCount (1)
  assert.equal(summary.totalComments, 8);
  assert.equal(summary.totalEngagement, 53);
  assert.equal(summary.avgEngagementPerPost, 17.7);
  assert.equal(summary.myPostsCount, 1);
  assert.equal(summary.myLikesReceived, 10);
  assert.equal(summary.myCommentsReceived, 2);
  assert.equal(summary.acceptedConnections, 1);
  assert.equal(summary.pendingIncoming, 1);
  assert.equal(summary.aiOutputsCount, 1);
  // Top post: p2 score = 30 + 2*2 = 34 vs p1 score = 10 + 2*2 = 14 vs p3 score = 5 + 4*2 = 13
  assert.equal(summary.topPosts[0]?.postId, 'p2');
  assert.equal(summary.topPosts[1]?.postId, 'p1');
  // Today bucket has 2 posts and 2 comments
  const todayBucket = summary.timeline[summary.timeline.length - 1];
  assert.equal(todayBucket?.posts, 2);
  assert.equal(todayBucket?.comments, 2);
  // Yesterday bucket has 1 post
  assert.equal(summary.timeline[summary.timeline.length - 2]?.posts, 1);
  assert.equal(summary.stageBreakdown[0]?.stage, 'Pre-Seed');
  assert.equal(summary.stageBreakdown[0]?.count, 1);
});

test('makeConversationId is deterministic regardless of participant order', () => {
  assert.equal(makeConversationId('alice', 'bob'), makeConversationId('bob', 'alice'));
  assert.equal(makeConversationId('user_B', 'user_A'), 'user_A__user_B');
});

test('validateChatMessagePayload rejects empty or unsafe URLs and accepts valid messages', () => {
  assert.equal(validateChatMessagePayload('   ', '').ok, false);
  assert.equal(validateChatMessagePayload('x'.repeat(1501), '').ok, false);
  assert.equal(validateChatMessagePayload('hi', 'javascript:alert(1)').ok, false);
  assert.equal(validateChatMessagePayload('Let us connect!').ok, true);
  assert.equal(validateChatMessagePayload('', 'https://example.com/demo.png').ok, true);
});

test('getUnreadCountForConversation and getUnreadMessagesCount track per-user unread totals', () => {
  const convos: ChatConversation[] = [
    {
      conversationId: 'a__b',
      participantIds: ['a', 'b'],
      participantAId: 'a',
      participantBId: 'b',
      participantAName: 'Alice',
      participantARole: 'founder',
      participantAAvatarUrl: '',
      participantBName: 'Bob',
      participantBRole: 'investor',
      participantBAvatarUrl: '',
      lastMessageText: 'Ping',
      lastMessageSenderId: 'b',
      lastMessageAtMs: 2000,
      unreadForA: 3,
      unreadForB: 0,
      createdAtMs: 1000,
      updatedAtMs: 2000,
    },
    {
      conversationId: 'a__c',
      participantIds: ['a', 'c'],
      participantAId: 'a',
      participantBId: 'c',
      participantAName: 'Alice',
      participantARole: 'founder',
      participantAAvatarUrl: '',
      participantBName: 'Cara',
      participantBRole: 'beginner',
      participantBAvatarUrl: '',
      lastMessageText: 'Deck sent',
      lastMessageSenderId: 'c',
      lastMessageAtMs: 3000,
      unreadForA: 2,
      unreadForB: 1,
      createdAtMs: 1000,
      updatedAtMs: 3000,
    },
  ];
  assert.equal(getUnreadCountForConversation(convos[0], 'a'), 3);
  assert.equal(getUnreadCountForConversation(convos[0], 'b'), 0);
  assert.equal(getUnreadCountForConversation(convos[0], 'z'), 0);
  assert.equal(getUnreadMessagesCount(convos, 'a'), 5);
  assert.equal(getUnreadMessagesCount(convos, 'c'), 1);
});

test('filterPostsByRole separates founders, investors, entrepreneurs, and beginners', () => {
  assert.equal(filterPostsByRole(samplePosts, 'all').length, 3);
  assert.equal(filterPostsByRole(samplePosts, 'founder').length, 1);
  assert.equal(filterPostsByRole(samplePosts, 'investor').length, 1);
  assert.equal(filterPostsByRole(samplePosts, 'beginner').length, 1);
  assert.equal(filterPostsByRole(samplePosts, 'entrepreneur')[0]?.postId, 'p1');
});

test('rankFeedAlgorithmically pins unseen posts first and adapts ranking to signup role', () => {
  const now = 1_000_000_000;
  const HOUR = 60 * 60 * 1000;
  const feed: FeedPost[] = [
    { ...samplePosts[0], postId: 'pitch_old', category: 'pitch', authorRole: 'founder', createdAtMs: now - 4 * HOUR, likesCount: 10, commentsCount: 2 },
    { ...samplePosts[2], postId: 'qa_old', category: 'question', authorRole: 'beginner', createdAtMs: now - 4 * HOUR, likesCount: 10, commentsCount: 2 },
    { ...samplePosts[1], postId: 'newest_unseen', category: 'thesis', authorRole: 'investor', createdAtMs: now - 1000, likesCount: 0, commentsCount: 0 },
  ];

  // Unseen post strictly pinned to top regardless of lower engagement
  const investorRank = rankFeedAlgorithmically(feed, {
    userRole: 'investor',
    interests: [],
    lastViewedPostMs: now - 2 * HOUR,
    nowMs: now,
  });
  assert.equal(investorRank.ranked[0]?.postId, 'newest_unseen');
  assert.equal(investorRank.unseenIds.has('newest_unseen'), true);
  assert.equal(investorRank.unseenIds.size, 1);
  // Investors prefer pitches ahead of beginner Q&A
  assert.equal(investorRank.ranked[1]?.postId, 'pitch_old');

  // Beginners prefer Q&A ahead of pitches when no unseen cutoff
  const beginnerRank = rankFeedAlgorithmically(feed, {
    userRole: 'beginner',
    interests: [],
    lastViewedPostMs: 0,
    nowMs: now,
  });
  assert.equal(beginnerRank.unseenIds.size, 0);
  const qaIdx = beginnerRank.ranked.findIndex((p) => p.postId === 'qa_old');
  const pitchIdx = beginnerRank.ranked.findIndex((p) => p.postId === 'pitch_old');
  assert.ok(qaIdx < pitchIdx, 'Expected beginner feed to rank Q&A above pitch');
});

test('rankFeedAlgorithmically interleaves long same-role streaks for diversity', () => {
  const now = 1_000_000_000;
  const diverseInput: FeedPost[] = [
    { ...samplePosts[0], postId: 'f1', authorRole: 'founder', category: 'pitch', createdAtMs: now - 1000, likesCount: 50 },
    { ...samplePosts[0], postId: 'f2', authorRole: 'founder', category: 'pitch', createdAtMs: now - 2000, likesCount: 49 },
    { ...samplePosts[0], postId: 'f3', authorRole: 'founder', category: 'pitch', createdAtMs: now - 3000, likesCount: 48 },
    { ...samplePosts[1], postId: 'i1', authorRole: 'investor', category: 'thesis', createdAtMs: now - 4000, likesCount: 20 },
  ];
  const res = rankFeedAlgorithmically(diverseInput, {
    userRole: 'investor',
    lastViewedPostMs: 0,
    nowMs: now,
  });
  const firstThreeRoles = res.ranked.slice(0, 3).map((p) => p.authorRole);
  assert.ok(firstThreeRoles.includes('investor'), 'Expected diversity pass to break up 3 identical founder posts');
});

test('computeEcosystemPresence tapers sample profiles and retires them at 5k real users', () => {
  assert.equal(computeEcosystemPresence(0, DEFAULT_PLATFORM_SETTINGS).sampleVisibilityRatio, 1);
  assert.equal(computeEcosystemPresence(1200, DEFAULT_PLATFORM_SETTINGS).sampleVisibilityRatio, 0.7);
  assert.equal(computeEcosystemPresence(3000, DEFAULT_PLATFORM_SETTINGS).sampleVisibilityRatio, 0.4);
  assert.equal(computeEcosystemPresence(4500, DEFAULT_PLATFORM_SETTINGS).sampleVisibilityRatio, 0.15);
  const sunset = computeEcosystemPresence(5000, DEFAULT_PLATFORM_SETTINGS);
  assert.equal(sunset.sampleVisibilityRatio, 0);
  assert.equal(sunset.sunsetComplete, true);
  assert.equal(computeEcosystemPresence(10000, DEFAULT_PLATFORM_SETTINGS).sampleVisibilityRatio, 0);
  assert.equal(
    computeEcosystemPresence(10, { ...DEFAULT_PLATFORM_SETTINGS, curatedProfilesEnabled: false, curatedThreadsEnabled: false }).sampleVisibilityRatio,
    0,
  );
});

test('isAdminEmail and isSafeHttpsUrl strictly validate privilege and link schemes', () => {
  assert.equal(isAdminEmail(ADMIN_EMAIL), true);
  assert.equal(isAdminEmail('  RUPALINVESTOR@GMAIL.COM  '), true);
  assert.equal(isAdminEmail('other@example.com'), false);
  assert.equal(isAdminEmail(null), false);

  assert.equal(isSafeHttpsUrl('https://corejoint.app/pitch'), true);
  assert.equal(isSafeHttpsUrl('http://insecure.example.com'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpsUrl(''), false);
});

test('validateSponsorSlot, validatePartnerInquiry, attachment chat validation, and share URLs', () => {
  assert.equal(
    validateSponsorSlot({
      sponsorName: 'Acme',
      headline: 'Cloud credits for founders',
      description: 'Get started fast with zero setup.',
      ctaLabel: 'Claim',
      ctaUrl: 'http://insecure.example.com',
      tier: 'partner',
    }).ok,
    false,
  );
  assert.equal(
    validateSponsorSlot({
      sponsorName: 'Acme',
      headline: 'Cloud credits for founders',
      description: 'Get started fast with zero setup.',
      ctaLabel: 'Claim',
      ctaUrl: 'https://acme.example.com/founders',
      tier: 'partner',
    }).ok,
    true,
  );

  assert.equal(
    validatePartnerInquiry({
      contactName: 'David',
      contactEmail: 'invalid-email',
      plan: 'founder_studio',
      message: 'We would love to join Founder Studio.',
    }).ok,
    false,
  );
  assert.equal(
    validatePartnerInquiry({
      contactName: 'David',
      contactEmail: 'david@rupal.example',
      plan: 'ecosystem_sponsor',
      message: 'Interested in sponsoring founder workshops.',
    }).ok,
    true,
  );

  assert.equal(validateChatMessagePayload('', '', true).ok, true);
  assert.ok(buildPostShareUrl('post_123').includes('post=post_123'));
});

test('formatExactDateTime formats valid timestamps and returns empty for invalid inputs', () => {
  assert.equal(formatExactDateTime(0), '');
  assert.equal(formatExactDateTime(NaN), '');
  const formatted = formatExactDateTime(Date.UTC(2026, 5, 15, 14, 30, 0));
  assert.ok(formatted.includes('2026'));
  assert.ok(formatted.includes('Jun'));
});

test('resolveCanonicalAuthorId links author replies back to the exact post author profile', () => {
  const webPost: FeedPost = {
    ...samplePosts[0],
    postId: 'web_hn_1',
    authorId: 'web_dan',
    authorName: 'Dan Abramov',
    originalPoster: 'gaearon',
    source: 'web',
  };
  assert.equal(
    resolveCanonicalAuthorId({ authorId: 'ext_gaearon', authorName: 'gaearon' }, webPost, sampleMembers),
    'web_dan',
  );
  assert.equal(
    resolveCanonicalAuthorId({ authorId: 'ext_other', authorName: 'Dan Abramov' }, webPost, sampleMembers),
    'web_dan',
  );
  assert.equal(
    resolveCanonicalAuthorId({ authorId: 'ext_nadia', authorName: 'Nadia Patel' }, webPost, sampleMembers),
    'u2',
  );
  assert.equal(
    resolveCanonicalAuthorId({ authorId: 'u1', authorName: 'Someone Else' }, webPost, sampleMembers),
    'u1',
  );
});

test('buildNotificationItems aggregates connections, messages, replies, and fresh web posts', () => {
  const webPost: FeedPost = {
    ...samplePosts[1],
    postId: 'web_fresh',
    source: 'web',
    createdAtMs: 9000,
  };
  const convos: ChatConversation[] = [
    {
      conversationId: 'me__u2',
      participantIds: ['me', 'u2'],
      participantAId: 'me',
      participantBId: 'u2',
      participantAName: 'Me',
      participantARole: 'founder',
      participantAAvatarUrl: '',
      participantBName: 'Nadia Patel',
      participantBRole: 'investor',
      participantBAvatarUrl: '',
      lastMessageText: 'Sent the term sheet summary.',
      lastMessageSenderId: 'u2',
      lastMessageAtMs: 8000,
      unreadForA: 2,
      unreadForB: 0,
      createdAtMs: 1000,
      updatedAtMs: 8000,
    },
  ];
  const comments: Record<string, PostComment[]> = {
    p1: [
      {
        commentId: 'c_reply',
        postId: 'p1',
        authorId: 'u2',
        authorName: 'Nadia Patel',
        authorRole: 'investor',
        body: 'Great progress on pilots!',
        replyToAuthorId: 'me',
        createdAtMs: 7000,
      },
    ],
  };

  const items = buildNotificationItems({
    currentUserId: 'me',
    connections: sampleConnections,
    conversations: convos,
    posts: [...samplePosts, webPost],
    commentsByPost: comments,
    readIds: ['web_web_fresh'],
  });

  assert.equal(items[0]?.id, 'web_web_fresh');
  assert.equal(items[0]?.read, true);
  assert.ok(items.some((i) => i.kind === 'message' && !i.read));
  assert.ok(items.some((i) => i.kind === 'reply' && !i.read));
  assert.ok(items.some((i) => i.kind === 'connection' && i.id === 'conn_req_u2_me'));
});

test('rankFeedAlgorithmically refreshes feed using recentInteractions affinity signals', () => {
  const now = 2_000_000_000;
  const HOUR = 60 * 60 * 1000;
  const feed: FeedPost[] = [
    {
      ...samplePosts[0],
      postId: 'interacted_post',
      authorId: 'u_climate',
      authorRole: 'founder',
      category: 'build_log',
      tags: ['Climate', 'Hardware'],
      createdAtMs: now - 3 * HOUR,
      likesCount: 5,
      commentsCount: 1,
    },
    {
      ...samplePosts[0],
      postId: 'related_fresh',
      authorId: 'u_climate',
      authorRole: 'founder',
      category: 'build_log',
      tags: ['Climate', 'Energy'],
      createdAtMs: now - 3 * HOUR,
      likesCount: 5,
      commentsCount: 1,
    },
    {
      ...samplePosts[1],
      postId: 'unrelated_post',
      authorId: 'u_other',
      authorRole: 'investor',
      category: 'thesis',
      tags: ['Crypto'],
      createdAtMs: now - 3 * HOUR,
      likesCount: 5,
      commentsCount: 1,
    },
  ];

  const ranked = rankFeedAlgorithmically(feed, {
    userRole: 'investor',
    interests: [],
    lastViewedPostMs: 0,
    nowMs: now,
    recentInteractions: [
      {
        postId: 'interacted_post',
        category: 'build_log',
        authorId: 'u_climate',
        tags: ['Climate', 'Hardware'],
        interactedAtMs: now - 10 * 60 * 1000,
        weight: 2,
      },
    ],
  }).ranked;

  assert.equal(ranked[0]?.postId, 'related_fresh');
  const relatedIdx = ranked.findIndex((p) => p.postId === 'related_fresh');
  const interactedIdx = ranked.findIndex((p) => p.postId === 'interacted_post');
  assert.ok(relatedIdx < interactedIdx, 'Related un-interacted post should outrank already-interacted post');
});

test('isPostInYearRange accepts only 2026-2027 timestamps', () => {
  assert.equal(isPostInYearRange(Date.UTC(2025, 11, 31, 23, 59, 59)), false);
  assert.equal(isPostInYearRange(Date.UTC(2026, 0, 1, 0, 0, 0)), true);
  assert.equal(isPostInYearRange(Date.UTC(2026, 6, 15, 12, 0, 0)), true);
  assert.equal(isPostInYearRange(Date.UTC(2027, 0, 1, 0, 0, 0)), true);
  assert.equal(isPostInYearRange(Date.UTC(2027, 11, 31, 23, 59, 59)), true);
  assert.equal(isPostInYearRange(Date.UTC(2028, 0, 1, 0, 0, 0)), false);
  assert.equal(isPostInYearRange(0), false);
});

test('isBoilerplateStubBody detects placeholder stub text and keeps real content', () => {
  assert.equal(
    isBoilerplateStubBody('Engineering and product thread shared by @abhin4v. Open this post to read the full article and replies.'),
    true,
  );
  assert.equal(
    isBoilerplateStubBody('Shared by @jane in the founder network. Open to read the full thread.'),
    true,
  );
  assert.equal(
    isBoilerplateStubBody('Startup discussion shared by @alex.'),
    true,
  );
  assert.equal(
    isBoilerplateStubBody('Open-source SaaS project actively built by @team.'),
    true,
  );
  assert.equal(
    isBoilerplateStubBody('We cut inference latency by 62% by batching KV-cache reads across workers in Rust.'),
    false,
  );
});
