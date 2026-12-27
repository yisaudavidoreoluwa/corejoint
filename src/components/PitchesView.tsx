import { useState } from 'react';
import { Bookmark, Flame, Plus } from 'lucide-react';
import { PostCard } from './PostCard';
import { filterPitches } from '../utils/platformLogic';
import type { FeedPost, FundingStage, PostComment, UserRole } from '../types/platform';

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
  onRoastPitch: (post: FeedPost) => void;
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
  onRoastPitch,
}: PitchesViewProps) {
  const [stage, setStage] = useState<FundingStage | 'all'>('all');
  const [watchlistOnly, setWatchlistOnly] = useState(false);

  const pitches = filterPitches(posts, stage, searchQuery, watchlistOnly, bookmarkedIds);
  const allPitchesCount = posts.filter((p) => p.category === 'pitch').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStage(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stage === s ? 'bg-[#0B0B0B] text-white' : 'text-zinc-600 hover:text-[#0B0B0B]'
              }`}
            >
              {s === 'all' ? 'All Stages' : s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWatchlistOnly((prev) => !prev)}
            aria-pressed={watchlistOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              watchlistOnly
                ? 'bg-[#0B0B0B] text-white border-[#0B0B0B]'
                : 'border-zinc-200 text-zinc-700 hover:border-[#0B0B0B]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            Watchlist
          </button>
          <button
            type="button"
            onClick={onNewPitch}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Submit Pitch
          </button>
        </div>
      </div>

      {/* Deal flow summary row */}
      <div className="grid grid-cols-3 gap-6 py-3 border-b border-zinc-100">
        <div>
          <p className="text-xs text-zinc-500 mb-0.5">Active Pitches</p>
          <p className="font-display font-extrabold text-2xl text-[#0B0B0B] tabular-nums">
            {allPitchesCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 mb-0.5">Saved Watchlist</p>
          <p className="font-display font-extrabold text-2xl text-[#B3001B] tabular-nums">
            {bookmarkedIds.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 mb-0.5">Showing Now</p>
          <p className="font-display font-extrabold text-2xl text-[#0B0B0B] tabular-nums">
            {pitches.length}
          </p>
        </div>
      </div>

      {pitches.length === 0 ? (
        <div className="py-16 text-center border border-zinc-200 rounded-xl space-y-3">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B0B0B] text-white rounded-md hover:bg-[#B3001B] cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Filters
          </button>
        </div>
      ) : (
        <div>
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
              onRoastPitch={onRoastPitch}
            />
          ))}
        </div>
      )}
    </div>
  );
}
