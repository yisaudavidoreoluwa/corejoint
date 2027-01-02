import { useMemo } from 'react';
import { ArrowUp, Flame, MessageSquare, Sparkles, TrendingUp, Users } from 'lucide-react';
import { CATEGORY_LABELS, computeAnalyticsSummary, formatRelativeTime, ROLE_LABELS } from '../utils/platformLogic';
import type {
  AiLabRecord,
  ConnectionRecord,
  FeedPost,
  MemberProfile,
  PostComment,
} from '../types/platform';

interface AnalyticsViewProps {
  posts: FeedPost[];
  members: MemberProfile[];
  connections: ConnectionRecord[];
  aiHistory: AiLabRecord[];
  commentsByPost: Record<string, PostComment[]>;
  currentUserId: string;
  isSignedIn: boolean;
  onRoastPitch: (post: FeedPost) => void;
  onOpenAuth: () => void;
  onOpenFeed: () => void;
  onOpenProfile?: (userId: string) => void;
}

export function AnalyticsView({
  posts,
  members,
  connections,
  aiHistory,
  commentsByPost,
  currentUserId,
  isSignedIn,
  onRoastPitch,
  onOpenAuth,
  onOpenFeed,
  onOpenProfile,
}: AnalyticsViewProps) {
  const summary = useMemo(
    () =>
      computeAnalyticsSummary({
        posts,
        members,
        connections,
        aiHistory,
        commentsByPost,
        currentUserId,
      }),
    [posts, members, connections, aiHistory, commentsByPost, currentUserId],
  );

  const maxTimelineActivity = Math.max(1, ...summary.timeline.map((b) => b.totalActivity));
  const maxCategoryEngagement = Math.max(1, ...summary.categories.map((c) => c.engagement));
  const maxRoleMembers = Math.max(1, ...summary.roles.map((r) => r.members));

  return (
    <div className="space-y-3 sm:space-y-7">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="space-y-1">
          <h2 className="font-display font-extrabold text-2xl tracking-tight text-[#0B0B0B]">
            Community Analytics
          </h2>
          <p className="text-sm text-zinc-600">
            {isSignedIn
              ? 'Overview of posts, replies, upvotes, and connections across Core Joint.'
              : 'Sign in to view community activity metrics.'}
          </p>
        </div>

        {!isSignedIn && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        )}
      </div>

      {/* Top KPI Cards — Borderless Elevated Grid */}
      <section aria-label="Key metrics" className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-3.5 sm:p-6 space-y-1 sm:space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Total Posts</span>
            <TrendingUp className="w-4 h-4 text-[#0B0B0B]" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
            {summary.totalPosts}
          </p>
          <p className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
            {summary.totalPitches} startup {summary.totalPitches === 1 ? 'pitch' : 'pitches'}
          </p>
        </div>

        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-3.5 sm:p-6 space-y-1 sm:space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Total Upvotes</span>
            <ArrowUp className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#B3001B] tabular-nums">
            {summary.totalLikes}
          </p>
          <p className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
            {summary.myLikesReceived} on your posts
          </p>
        </div>

        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-3.5 sm:p-6 space-y-1 sm:space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Total Replies</span>
            <MessageSquare className="w-4 h-4 text-[#0B0B0B]" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
            {summary.totalComments}
          </p>
          <p className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
            {summary.myCommentsReceived} on your threads
          </p>
        </div>

        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-3.5 sm:p-6 space-y-1 sm:space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Engagement / Post</span>
            <Users className="w-4 h-4 text-[#0B0B0B]" aria-hidden="true" />
          </div>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
            {summary.avgEngagementPerPost}
          </p>
          <p className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
            {summary.activeMembers} visible members
          </p>
        </div>
      </section>

      {/* Primary Charts Grid */}
      <div className="grid lg:grid-cols-12 gap-3 sm:gap-6 items-stretch">
        {/* 7-Day Activity Pulse */}
        <section className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 flex flex-col justify-between space-y-4 sm:space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#0B0B0B]">
                7-Day Engagement Pulse
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Combined posts, replies, and upvotes grouped by day (UTC)
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#B3001B]" aria-hidden="true" />
                Upvotes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0B0B0B]" aria-hidden="true" />
                Posts &amp; Replies
              </span>
            </div>
          </div>

          <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            className="grid grid-cols-7 gap-1 sm:gap-4 items-end h-48 pt-4 min-w-[260px]"
            role="img"
            aria-label="Bar chart showing daily engagement over the past seven days"
          >
            {summary.timeline.map((bucket) => {
              const totalPct = Math.round((bucket.totalActivity / maxTimelineActivity) * 100);
              const likesShare =
                bucket.totalActivity > 0 ? Math.round((bucket.likes / bucket.totalActivity) * 100) : 0;
              const postsRepliesShare = bucket.totalActivity > 0 ? 100 - likesShare : 0;
              const barHeight = bucket.totalActivity > 0 ? Math.max(12, totalPct) : 4;

              return (
                <div
                  key={bucket.dayKey}
                  className="flex flex-col items-center justify-end h-full gap-2"
                  title={`${bucket.label}: ${bucket.posts} posts, ${bucket.comments} replies, ${bucket.likes} upvotes`}
                >
                  <span className="text-[10px] sm:text-[11px] font-mono text-zinc-500 tabular-nums">
                    {bucket.totalActivity}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-xl overflow-hidden flex flex-col justify-end bg-[#F5F5F7] transition-all duration-300"
                      style={{ height: `${barHeight}%` }}
                    >
                      {bucket.totalActivity > 0 && (
                        <>
                          {postsRepliesShare > 0 && (
                            <div
                              className="w-full bg-[#0B0B0B]"
                              style={{ height: `${postsRepliesShare}%`, minHeight: '6px' }}
                            />
                          )}
                          {likesShare > 0 && (
                            <div
                              className="w-full bg-[#B3001B]"
                              style={{ height: `${likesShare}%`, minHeight: '4px' }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium text-zinc-600">{bucket.label}</span>
                </div>
              );
            })}
          </div>
          </div>
        </section>

        {/* Category Engagement Breakdown */}
        <section className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4 sm:space-y-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-[#0B0B0B]">
              Engagement by Post Type
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Where investors, founders, and beginners interact most
            </p>
          </div>

          <div className="space-y-4">
            {summary.categories.map((cat) => {
              const widthPct = cat.engagement > 0 ? Math.max(5, Math.round((cat.engagement / maxCategoryEngagement) * 100)) : 0;
              const isPitch = cat.category === 'pitch';
              return (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                    <span className={`font-semibold ${isPitch ? 'text-[#B3001B]' : 'text-[#0B0B0B]'}`}>
                      {cat.label}
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      {cat.posts} {cat.posts === 1 ? 'post' : 'posts'} · {cat.likes}↑ · {cat.comments} replies
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F5F5F7] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isPitch ? 'bg-[#B3001B]' : 'bg-[#0B0B0B]'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-4 py-3 rounded-2xl bg-[#F5F5F7] flex items-center justify-between text-xs text-zinc-600">
            <span>Total interactions</span>
            <span className="font-mono font-bold text-[#0B0B0B] tabular-nums">
              {summary.totalEngagement}
            </span>
          </div>
        </section>
      </div>

      {/* Role Composition & Personal Snapshot */}
      <div className="grid lg:grid-cols-12 gap-3 sm:gap-6">
        <section className="lg:col-span-6 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4 sm:space-y-5">
          <div>
            <h3 className="font-display font-bold text-base text-[#0B0B0B]">
              Community Mix
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Distribution across Investors, Founders, and Tech Beginners
            </p>
          </div>

          <div className="space-y-4">
            {summary.roles.map((role) => {
              const barPct = role.members > 0 ? Math.max(8, Math.round((role.members / maxRoleMembers) * 100)) : 0;
              return (
                <div key={role.role} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-semibold text-[#0B0B0B]">{role.label}s</span>
                    <span className="text-zinc-500 tabular-nums">
                      {role.members} ({role.sharePct}%) · {role.posts} posts · {role.likesReceived}↑
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F5F5F7] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        role.role === 'investor'
                          ? 'bg-[#B3001B]'
                          : role.role === 'founder'
                            ? 'bg-[#0B0B0B]'
                            : 'bg-zinc-500'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {summary.stageBreakdown.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#F5F5F7] space-y-2">
              <p className="text-xs font-semibold text-[#0B0B0B]">Pitches by Stage</p>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
                {summary.stageBreakdown.map((item) => (
                  <div key={item.stage} className="flex items-center gap-1.5">
                    <span className="text-zinc-500">{item.stage}</span>
                    <span className="font-mono font-bold text-[#0B0B0B] tabular-nums">
                      {item.count}
                    </span>
                    <span className="text-zinc-400 tabular-nums">({item.likes}↑)</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Personal Account Activity Card — Deep Black Obsidian Anchor */}
        <section className="lg:col-span-6 bg-[#0B0B0B] text-white rounded-2xl sm:rounded-3xl shadow-rupal-dark p-4 sm:p-7 flex flex-col justify-between space-y-5 sm:space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#FF6B7F]">Your Activity</p>
            <h3 className="font-display font-bold text-xl text-white">
              Personal Snapshot
            </h3>
            <p className="text-xs text-zinc-400">
              {isSignedIn
                ? 'Calculated live from your Core Joint account and public posts.'
                : 'Previewing your local session activity before signing in.'}
            </p>
          </div>

          <div className="grid grid-cols-2 min-[520px]:grid-cols-3 gap-2.5 sm:gap-4">
            {[
              { label: 'Posts Shared', value: summary.myPostsCount, accent: false },
              { label: 'Upvotes Earned', value: summary.myLikesReceived, accent: true },
              { label: 'Connections', value: summary.acceptedConnections, accent: false },
              { label: 'Pending Invites', value: summary.pendingIncoming, accent: false },
              { label: 'Sent Requests', value: summary.pendingOutgoing, accent: false },
              { label: 'Saved AI Takes', value: summary.aiOutputsCount, accent: false, sparkles: true },
            ].map((stat) => (
              <div key={stat.label} className="p-3 sm:p-4 rounded-2xl bg-white/8 min-w-0">
                <p
                  className={`font-display font-extrabold text-2xl tabular-nums inline-flex items-center gap-1.5 ${
                    stat.accent ? 'text-[#FF6B7F]' : 'text-white'
                  }`}
                >
                  {stat.value}
                  {stat.sparkles && <Sparkles className="w-4 h-4 text-[#FF6B7F]" aria-hidden="true" />}
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Top Performing Posts */}
      <section className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-[#0B0B0B]">
              Top Performing Posts
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Ranked live by upvotes and weighted reply activity
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenFeed}
            className="px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Feed
          </button>
        </div>

        {summary.topPosts.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">
            No posts yet. Publish a pitch or build log to start tracking analytics.
          </p>
        ) : (
          <div className="space-y-3">
            {summary.topPosts.map((post, idx) => {
              const replyCount = Math.max(
                post.commentsCount,
                commentsByPost[post.postId]?.length ?? 0,
              );
              return (
                <div
                  key={post.postId}
                  className="p-4 rounded-2xl bg-[#F5F5F7] hover:bg-white hover:shadow-rupal-sm transition-all flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <span className="font-mono text-xs font-bold text-zinc-400 w-5 tabular-nums">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B0B0B] truncate">
                        {post.title}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5 truncate">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(post.authorId)}
                          className={onOpenProfile ? 'hover:text-[#B3001B] cursor-pointer font-medium' : ''}
                        >
                          {post.authorName}
                        </button>
                        {' · '}
                        {ROLE_LABELS[post.authorRole]} · {formatRelativeTime(post.createdAtMs)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-5 shrink-0">
                    <span className={`hidden sm:inline text-xs font-semibold ${post.category === 'pitch' ? 'text-[#B3001B]' : 'text-zinc-600'}`}>
                      {CATEGORY_LABELS[post.category]}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#0B0B0B] tabular-nums">
                      {post.likesCount}↑
                    </span>
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {replyCount} replies
                    </span>
                    <button
                      type="button"
                      onClick={() => onRoastPitch(post)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white shadow-rupal-xs text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden md:inline">{post.category === 'pitch' ? 'AI Roast' : 'AI Take'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
