import { useState } from 'react';
import { Bookmark, Flame, Plus } from 'lucide-react';
import { PostCard } from './PostCard';
import { filterPitches } from '../utils/platformLogic';
import type { ExternalComment, FeedPost, FundingStage, PostComment, UserRole } from '../types/platform';

interface PitchesViewProps {
  posts: FeedPost[];
  likedIds: string[];
  bookmarkedIds: string[];
  commentsByPost: Record<string, PostComment[]>;
  currentUserId: string;
  currentUserRole: UserRole;
  searchQuery: string;
  onNewPitch: () => void;
  onToggleLike: (post: FeedPost) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, body: string) => Promise<void>;
  onExpandComments: (postId: string) => void;
  onCollapseComments?: (postId: string) => void;
  onRoastPitch: (post: FeedPost) => void;
  onOpenProfile?: (userId: string) => void;
  onOpenDetail?: (post: FeedPost) => void;
  externalCommentsByPost?: Record<string, ExternalComment[]>;
  externalCommentsLoadingMap?: Record<string, boolean>;
  onSyncExternalComments?: (post: FeedPost) => void;
}

const STAGES: (FundingStage | 'all')[] = ['all', 'Idea', 'Pre-Seed', 'Seed', 'Series A'];

export function PitchesView({
  posts,
  likedIds,
  bookmarkedIds,
  commentsByPost,
  currentUserId,
  currentUserRole,
  searchQuery,
  onNewPitch,
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onExpandComments,
  onCollapseComments,
  onRoastPitch,
  onOpenProfile,
  onOpenDetail,
  externalCommentsByPost = {},
  externalCommentsLoadingMap = {},
  onSyncExternalComments,
}: PitchesViewProps) {
  const [stage, setStage] = useState<FundingStage | 'all'>('all');
  const [watchlistOnly, setWatchlistOnly] = useState(false);

  const pitches = filterPitches(posts, stage, searchQuery, watchlistOnly, bookmarkedIds);
  const allPitchesCount = posts.filter((p) => p.category === 'pitch').length;

  return (
    <div className="space-y-3 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-1 p-1 sm:p-1.5 bg-white rounded-2xl shadow-rupal-sm overflow-x-auto no-scrollbar max-w-full">
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStage(s)}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                stage === s
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                  : 'text-zinc-600 hover:text-[#0B0B0B]'
              }`}
            >
              {s === 'all' ? 'All' : s}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setWatchlistOnly((prev) => !prev)}
            aria-pressed={watchlistOnly}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              watchlistOnly
                ? 'bg-[#0B0B0B] text-white shadow-rupal-dark'
                : 'bg-white text-[#0B0B0B] shadow-rupal-sm hover:shadow-rupal-md'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            Watchlist
          </button>
          <button
            type="button"
            onClick={onNewPitch}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-2.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Submit Pitch
          </button>
        </div>
      </div>

      {/* Elevated KPI Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="bg-white rounded-2xl shadow-rupal-sm px-2.5 py-2.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-500 mb-0.5 sm:mb-1 truncate">Pitches</p>
          <p className="font-display font-extrabold text-xl sm:text-3xl text-[#0B0B0B] tabular-nums">
            {allPitchesCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl shadow-rupal-sm px-2.5 py-2.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-500 mb-0.5 sm:mb-1 truncate">Watchlist</p>
          <p className="font-display font-extrabold text-xl sm:text-3xl text-[#B3001B] tabular-nums">
            {bookmarkedIds.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl shadow-rupal-sm px-2.5 py-2.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-500 mb-0.5 sm:mb-1 truncate">Showing</p>
          <p className="font-display font-extrabold text-xl sm:text-3xl text-[#0B0B0B] tabular-nums">
            {pitches.length}
          </p>
        </div>
      </div>

      {pitches.length === 0 ? (
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm py-14 px-4 sm:px-6 text-center space-y-3">
          <p className="font-display font-bold text-[#0B0B0B]">
            {watchlistOnly ? 'No bookmarked pitches yet' : 'No pitches match this filter'}
          </p>
          <p className="text-sm text-zinc-500">
            {watchlistOnly
              ? 'Save any startup pitch to track it in your watchlist.'
              : 'Try another funding stage or share your own startup pitch.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStage('all');
              setWatchlistOnly(false);
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-5">
          {pitches.map((post) => (
            <PostCard
              key={post.postId}
              post={post}
              isLiked={likedIds.includes(post.postId)}
              isBookmarked={bookmarkedIds.includes(post.postId)}
              comments={commentsByPost[post.postId] || []}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
              onToggleLike={onToggleLike}
              onToggleBookmark={onToggleBookmark}
              onAddComment={onAddComment}
              onExpandComments={onExpandComments}
              onCollapseComments={onCollapseComments}
              onRoastPitch={onRoastPitch}
              onOpenProfile={onOpenProfile}
              onOpenDetail={onOpenDetail}
              externalComments={externalCommentsByPost[post.postId] || []}
              externalCommentsLoading={Boolean(externalCommentsLoadingMap[post.postId])}
              onSyncExternalComments={onSyncExternalComments}
            />
          ))}
        </div>
      )}
    </div>
  );
}
