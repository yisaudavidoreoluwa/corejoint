import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnalyticsSummary,
  computeCommunityStats,
  filterMembers,
  filterPitches,
  filterPosts,
  filterPostsByRole,
  formatRelativeTime,
  getConnectionStateForMember,
  getInitials,
  getUnreadCountForConversation,
  getUnreadMessagesCount,
  makeConversationId,
  parseTagsInput,
  rankFeedAlgorithmically,
  validateChatMessagePayload,
  validateCommentPayload,
  validatePostPayload,
  validateProfilePayload,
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
      sourceName: 'Hacker News',
      originalPoster: 'yc_founder',
      sourceUrl: 'https://news.ycombinator.com/item?id=1',
    },
  ];
  assert.equal(filterPosts(withWeb, 'web', '').length, 1);
  assert.equal(filterPosts(withWeb, 'web', 'hacker news')[0]?.postId, 'web_1');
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

test('validatePostPayload enforces blueprint rules', () => {
  assert.equal(validatePostPayload({ category: 'build_log', title: 'Hi', body: 'Valid post body content.' }).ok, false);
  assert.equal(validatePostPayload({ category: 'build_log', title: 'Shipped v1', body: 'Short' }).ok, false);
  assert.equal(validatePostPayload({ category: 'pitch', title: 'New Pitch', body: 'We automate cold chain monitoring.', stage: '' }).ok, false);
  assert.equal(validatePostPayload({ category: 'pitch', title: 'New Pitch', body: 'We automate cold chain monitoring.', stage: 'Seed' }).ok, true);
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

