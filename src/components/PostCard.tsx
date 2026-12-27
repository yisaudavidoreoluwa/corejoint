import { useState } from 'react';
import {
  ArrowUp,
  Bookmark,
  Flame,
  MessageSquare,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  CATEGORY_LABELS,
  formatRelativeTime,
  ROLE_LABELS,
  sortCommentsChronological,
  validateCommentPayload,
} from '../utils/platformLogic';
import { runReplyWingman } from '../services/aiClient';
import type { FeedPost, PostComment, UserRole } from '../types/platform';

interface PostCardProps {
  post: FeedPost;
  isLiked: boolean;
  isBookmarked: boolean;
  comments: PostComment[];
  currentUserId: string;
  currentUserRole: UserRole;
  connectionStatus?: 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted' | 'declined';
  onToggleLike: (post: FeedPost) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, body: string) => Promise<void>;
  onExpandComments: (postId: string) => void;
  onRoastPitch: (post: FeedPost) => void;
  onConnectAuthor?: (post: FeedPost) => void;
}

export function PostCard({
  post,
  isLiked,
  isBookmarked,
  comments,
  currentUserId,
  currentUserRole,
  connectionStatus = 'none',
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onExpandComments,
  onRoastPitch,
  onConnectAuthor,
}: PostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [wingmanLoading, setWingmanLoading] = useState(false);
  const [wingmanTip, setWingmanTip] = useState<{ suggestion: string; punchyAlternative: string } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const isOwnPost = post.authorId === currentUserId;
  const sortedComments = sortCommentsChronological(comments);

  const handleToggleComments = () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next) onExpandComments(post.postId);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCommentPayload(draft);
    if (!check.ok) {
      setCommentError(check.error || 'Enter a reply.');
      return;
    }
    setCommentError('');
    setSubmitting(true);
    try {
      await onAddComment(post.postId, draft.trim());
      setDraft('');
      setWingmanTip(null);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiWingman = async () => {
    const seed = draft.trim() || `Replying to "${post.title}" as a ${currentUserRole}. Give a helpful question or reaction.`;
    setWingmanLoading(true);
    setCommentError('');
    try {
      const result = await runReplyWingman({
        draft: seed,
        mode: 'comment',
        role: currentUserRole,
      });
      setWingmanTip(result);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'AI helper unavailable right now.');
    } finally {
      setWingmanLoading(false);
    }
  };

  return (
    <article className="border-b border-zinc-200 py-7 first:pt-2">
      {/* Author Row */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            name={post.authorName}
            src={post.authorAvatarUrl}
            role={post.authorRole}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-bold text-[15px] text-[#0B0B0B] truncate">
                {post.authorName}
              </span>
              <span className="text-xs text-zinc-500 whitespace-nowrap">
                {ROLE_LABELS[post.authorRole]}
              </span>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <span className="text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                {formatRelativeTime(post.createdAtMs)}
              </span>
            </div>
            <p className="text-xs text-zinc-500 truncate mt-0.5">{post.authorHeadline}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {!isOwnPost && onConnectAuthor && connectionStatus === 'none' && (
            <button
              type="button"
              onClick={() => onConnectAuthor(post)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#0B0B0B] hover:text-[#B3001B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={`Connect with ${post.authorName}`}
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Connect
            </button>
          )}
          {connectionStatus === 'outgoing_pending' && (
            <span className="hidden sm:inline text-xs text-zinc-500 whitespace-nowrap">Pending</span>
          )}
          {connectionStatus === 'accepted' && (
            <span className="hidden sm:inline text-xs font-medium text-[#B3001B] whitespace-nowrap">Connected</span>
          )}
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              post.category === 'pitch' ? 'text-[#B3001B]' : 'text-zinc-600'
            }`}
          >
            {CATEGORY_LABELS[post.category]}
          </span>
        </div>
      </div>

      {/* Content */}
      <h2 className="font-display font-bold text-xl leading-snug tracking-tight text-[#0B0B0B] mb-2.5">
        {post.title}
      </h2>

      <p className="text-[15px] leading-relaxed text-zinc-700 whitespace-pre-line mb-4 max-w-[68ch]">
        {post.body}
      </p>

      {/* Pitch metrics strip — clean unboxed tabular figures */}
      {post.category === 'pitch' && (post.stage || post.fundingTarget || post.traction) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 mb-4 border-y border-zinc-100 text-xs">
          {post.stage && (
            <div>
              <span className="text-zinc-500 mr-1.5">Stage</span>
              <span className="font-semibold text-[#0B0B0B]">{post.stage}</span>
            </div>
          )}
          {post.fundingTarget && (
            <div>
              <span className="text-zinc-500 mr-1.5">Raising</span>
              <span className="font-mono font-medium text-[#B3001B] tabular-nums">{post.fundingTarget}</span>
            </div>
          )}
          {post.traction && (
            <div>
              <span className="text-zinc-500 mr-1.5">Traction</span>
              <span className="font-medium text-[#0B0B0B] tabular-nums">{post.traction}</span>
            </div>
          )}
        </div>
      )}

      {/* Optional code snippet for build logs / beginner questions */}
      {post.codeSnippet && (
        <pre className="bg-[#0B0B0B] text-zinc-100 font-mono text-xs leading-relaxed p-4 rounded-lg overflow-x-auto mb-4">
          <code>{post.codeSnippet}</code>
        </pre>
      )}

      {/* Optional generated editorial image */}
      {post.imageUrl && !imgFailed && (
        <div className="mb-4 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 max-h-[320px] aspect-[16/9] w-full">
          <img
            src={post.imageUrl}
            alt={post.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Quiet inline metadata tags (Zero-Pill) */}
      {post.tags.length > 0 && (
        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-zinc-500 mb-4">
          {post.tags.map((tag, idx) => (
            <span key={tag} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="text-zinc-300">·</span>}
              <span>{tag}</span>
            </span>
          ))}
        </div>
      )}

      {/* Action bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-pressed={isLiked}
            aria-label={isLiked ? `Remove upvote from ${post.title}` : `Upvote ${post.title}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLiked
                ? 'bg-[#B3001B] text-white'
                : 'text-zinc-700 hover:bg-zinc-100 hover:text-[#0B0B0B]'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{post.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleComments}
            aria-expanded={commentsOpen}
            aria-label={`Comments on ${post.title}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-[#0B0B0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{Math.max(post.commentsCount, comments.length)}</span>
            <span className="hidden sm:inline">Replies</span>
          </button>

          <button
            type="button"
            onClick={() => onRoastPitch(post)}
            aria-label={`Roast ${post.title} with AI`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-[#B3001B] hover:bg-[#FDF2F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{post.category === 'pitch' ? 'AI Roast' : 'AI Take'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(post.postId)}
          aria-pressed={isBookmarked}
          aria-label={isBookmarked ? `Remove bookmark for ${post.title}` : `Bookmark ${post.title}`}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isBookmarked ? 'text-[#0B0B0B] bg-zinc-100' : 'text-zinc-500 hover:text-[#0B0B0B] hover:bg-zinc-100'
          }`}
        >
          <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#0B0B0B]' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">{isBookmarked ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* Expandable Comments */}
      {commentsOpen && (
        <div className="mt-5 pt-4 border-t border-zinc-100 space-y-4">
          {sortedComments.length === 0 ? (
            <p className="text-xs text-zinc-500">No replies yet. Start the discussion below.</p>
          ) : (
            <div className="space-y-3">
              {sortedComments.map((comment) => (
                <div key={comment.commentId} className="flex gap-3 text-sm">
                  <Avatar name={comment.authorName} role={comment.authorRole} size="sm" />
                  <div className="min-w-0 flex-1 bg-zinc-50 px-3.5 py-2.5 rounded-lg">
                    <div className="flex items-center gap-2 text-xs mb-1">
                      <span className="font-semibold text-[#0B0B0B]">{comment.authorName}</span>
                      <span className="text-zinc-500">{ROLE_LABELS[comment.authorRole]}</span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className="text-zinc-500 tabular-nums">{formatRelativeTime(comment.createdAtMs)}</span>
                    </div>
                    <p className="text-zinc-700 leading-relaxed text-[13.5px]">{comment.body}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {wingmanTip && (
            <div className="bg-[#0B0B0B] text-white p-3.5 rounded-lg text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">AI Reply Suggestions</span>
                <button
                  type="button"
                  onClick={() => setWingmanTip(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDraft(wingmanTip.suggestion)}
                className="w-full text-left p-2.5 rounded bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <span className="block text-[11px] text-zinc-300 mb-0.5">Thoughtful</span>
                <span>{wingmanTip.suggestion}</span>
              </button>
              <button
                type="button"
                onClick={() => setDraft(wingmanTip.punchyAlternative)}
                className="w-full text-left p-2.5 rounded bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <span className="block text-[11px] text-zinc-300 mb-0.5">Witty</span>
                <span>{wingmanTip.punchyAlternative}</span>
              </button>
            </div>
          )}

          <form onSubmit={handleSubmitComment} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a reply, question, or feedback..."
                aria-label={`Reply to ${post.title}`}
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-[#0B0B0B] placeholder:text-zinc-400 focus:border-[#0B0B0B] outline-none"
              />
              <button
                type="button"
                onClick={handleAiWingman}
                disabled={wingmanLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 rounded-md text-[#0B0B0B] hover:border-[#B3001B] hover:text-[#B3001B] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Draft reply with AI"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{wingmanLoading ? 'Drafting...' : 'AI Reply'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0B0B0B] text-white rounded-md hover:bg-[#B3001B] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Send reply"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
            {commentError && (
              <p role="alert" className="text-xs text-[#B3001B]">{commentError}</p>
            )}
          </form>
        </div>
      )}
    </article>
  );
}
