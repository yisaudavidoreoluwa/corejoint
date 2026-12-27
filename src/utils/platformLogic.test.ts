import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCommunityStats,
  filterMembers,
  filterPitches,
  filterPosts,
  formatRelativeTime,
  getConnectionStateForMember,
  getInitials,
  parseTagsInput,
  validateCommentPayload,
  validatePostPayload,
  validateProfilePayload,
} from './platformLogic';
import type { ConnectionRecord, FeedPost, MemberProfile } from '../types/platform';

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

test('filterPosts narrows by category and search text', () => {
  assert.equal(filterPosts(samplePosts, 'pitch', '').length, 1);
  assert.equal(filterPosts(samplePosts, 'all', 'safe note')[0]?.postId, 'p3');
  assert.equal(filterPosts(samplePosts, 'thesis', 'solar').length, 0);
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
