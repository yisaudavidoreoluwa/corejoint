import { useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Handshake,
  MessageCircle,
  MessageSquare,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatFileSize, resolveMedia, triggerSafeDownload } from '../utils/mediaUtils';
import { fetchPostAttachment } from '../services/firestoreService';
import {
  CATEGORY_LABELS,
  formatRelativeTime,
  ROLE_LABELS,
  sortCommentsChronological,
  validateCommentPayload,
} from '../utils/platformLogic';
import { runReplyWingman } from '../services/aiClient';
import type {
  ExternalComment,
  FeedPost,
  PostCategory,
  PostComment,
  UserRole,
} from '../types/platform';

interface PostCardProps {
  post: FeedPost;
  isLiked: boolean;
  isBacked?: boolean;
  isCollabing?: boolean;
  isBookmarked: boolean;
  comments: PostComment[];
  currentUserId: string;
  currentUserRole: UserRole;
  connectionStatus?: 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted' | 'declined';
  onToggleLike: (post: FeedPost) => void;
  onToggleBack?: (post: FeedPost) => void;
  onToggleCollab?: (post: FeedPost) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, body: string) => Promise<void>;
  onExpandComments: (postId: string) => void;
  onCollapseComments?: (postId: string) => void;
  onRoastPitch: (post: FeedPost) => void;
  onConnectAuthor?: (post: FeedPost) => void;
  onMessageAuthor?: (post: FeedPost) => void;
  onOpenProfile?: (userId: string) => void;
  onOpenDetail?: (post: FeedPost) => void;
  isNewSinceLastVisit?: boolean;
  resolvedMediaBlobUrl?: string;
  externalComments?: ExternalComment[];
  externalCommentsLoading?: boolean;
  onSyncExternalComments?: (post: FeedPost) => void;
}

const REPLY_STARTERS: Record<PostCategory, string[]> = {
  pitch: [
    'Who are your first paying customers?',
    'Open to exploring a joint build or intro.',
    'What is the biggest bottleneck right now?',
  ],
  build_log: [
    'Clean update — happy to test this week.',
    'Interested in collaborating on this module.',
    'What did you learn from early users?',
  ],
  question: [
    'Keep it simple for MVP, then iterate.',
    'Happy to pair on a quick code review.',
    'Great question — following the replies.',
  ],
  thesis: [
    'Solid take — how do you structure milestones?',
    'Interested in joining a wealth-joint thread on this.',
    'What metric matters most before a first check?',
  ],
};

export function PostCard({
  post,
  isLiked,
  isBacked = false,
  isCollabing = false,
  isBookmarked,
  comments,
  currentUserId,
  currentUserRole,
  connectionStatus = 'none',
  onToggleLike,
  onToggleBack,
  onToggleCollab,
  onToggleBookmark,
  onAddComment,
  onExpandComments,
  onCollapseComments,
  onRoastPitch,
  onConnectAuthor,
  onMessageAuthor,
  onOpenProfile,
  onOpenDetail,
  isNewSinceLastVisit = false,
  resolvedMediaBlobUrl,
  externalComments = [],
  externalCommentsLoading = false,
  onSyncExternalComments,
}: PostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [wingmanLoading, setWingmanLoading] = useState(false);
  const [wingmanTip, setWingmanTip] = useState<{ suggestion: string; punchyAlternative: string } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState(false);

  const handleDownloadAttachment = async () => {
    if (!post.hasAttachment || downloadingDoc) return;
    if (post.localAttachmentUrl) {
      triggerSafeDownload(post.localAttachmentUrl, post.attachmentName || 'document');
      return;
    }
    setDownloadingDoc(true);
    try {
      const record = await fetchPostAttachment(post.postId);
      if (record?.dataUrl) {
        triggerSafeDownload(record.dataUrl, record.fileName || post.attachmentName || 'document');
      }
    } finally {
      setDownloadingDoc(false);
    }
  };

  const effectiveMediaUrl = resolvedMediaBlobUrl || post.mediaUrl || post.imageUrl;
  const media = resolveMedia(effectiveMediaUrl, post.mediaType);

  const isOwnPost = post.authorId === currentUserId;
  const isWebPost = post.source === 'web' && Boolean(post.sourceUrl);
  const safeExternalUrl =
    isWebPost && post.sourceUrl && /^https?:\/\//i.test(post.sourceUrl)
      ? post.sourceUrl
      : '';
  const sortedComments = sortCommentsChronological(comments);
  const unifiedComments = [
    ...sortedComments.map((c) => ({
      id: c.commentId,
      authorId: c.authorId,
      authorName: c.authorName,
      authorRole: c.authorRole,
      body: c.body,
      createdAtMs: c.createdAtMs,
      sourceLabel: '' as string,
      depth: 0,
    })),
    ...externalComments.map((ext) => {
      const handle = ext.authorName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 22) || 'member';
      return {
        id: ext.commentId,
        authorId: `web_comment_${handle}`,
        authorName: ext.authorName,
        authorRole: 'founder' as UserRole,
        body: ext.body,
        createdAtMs: ext.createdAtMs,
        sourceLabel: ext.sourceName || post.sourceName || 'Community',
        depth: Math.min(ext.depth || 0, 2),
      };
    }),
  ].sort((a, b) => a.createdAtMs - b.createdAtMs);
  const totalCommentCount = Math.max(post.commentsCount, sortedComments.length + externalComments.length);
  const starterPrompts = REPLY_STARTERS[post.category] || REPLY_STARTERS.build_log;

  const handleToggleComments = () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next) {
      onExpandComments(post.postId);
      if (isWebPost && onSyncExternalComments) {
        onSyncExternalComments(post);
      }
    } else if (onCollapseComments) {
      onCollapseComments(post.postId);
    }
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
    <article className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm hover:shadow-rupal-md transition-shadow p-4 sm:p-7">
      {/* Author Row */}
      <div className="flex items-start justify-between gap-2.5 sm:gap-4 mb-3 sm:mb-4">
        <button
          type="button"
          onClick={() => onOpenProfile?.(post.authorId)}
          disabled={!onOpenProfile}
          className={`flex items-center gap-3 min-w-0 text-left ${
            onOpenProfile ? 'cursor-pointer group' : 'cursor-default'
          }`}
        >
          <Avatar
            name={post.authorName}
            src={post.authorAvatarUrl}
            role={post.authorRole}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-display font-bold text-[15px] text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                {post.authorName}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 whitespace-nowrap">
                <span>{ROLE_LABELS[post.authorRole]}</span>
                <span className="text-zinc-300" aria-hidden="true">·</span>
                <span className="tabular-nums">{formatRelativeTime(post.createdAtMs)}</span>
              </span>
            </div>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              {safeExternalUrl ? `${post.authorHeadline}` : post.authorHeadline}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {isNewSinceLastVisit && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF2F4] text-[10px] font-bold text-[#B3001B] whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B3001B]" aria-hidden="true" />
              New
            </span>
          )}
          {!isOwnPost && onMessageAuthor && (
            <button
              type="button"
              onClick={() => onMessageAuthor(post)}
              className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-[#F5F5F7] text-[11px] sm:text-xs font-semibold text-[#0B0B0B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={`Message ${post.authorName}`}
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {!isOwnPost && onConnectAuthor && connectionStatus === 'none' && (
            <button
              type="button"
              onClick={() => onConnectAuthor(post)}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-[11px] sm:text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={`Connect with ${post.authorName}`}
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Connect</span>
            </button>
          )}
          {connectionStatus === 'outgoing_pending' && (
            <span className="text-[11px] sm:text-xs text-zinc-500 whitespace-nowrap">Pending</span>
          )}
          {connectionStatus === 'accepted' && (
            <span className="text-[11px] sm:text-xs font-semibold text-[#B3001B] whitespace-nowrap">Connected</span>
          )}
          <span
            className={`hidden sm:inline text-xs font-semibold whitespace-nowrap ${
              post.category === 'pitch' ? 'text-[#B3001B]' : 'text-zinc-500'
            }`}
          >
            {CATEGORY_LABELS[post.category]}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-wrap items-center gap-2 mb-1.5">
        {post.isFeatured && (
          <span className="px-2 py-0.5 rounded-full bg-[#FDF2F4] text-[10px] font-bold text-[#B3001B]">
            Featured
          </span>
        )}
        {post.source === 'seed' && (
          <span className="text-[11px] font-medium text-zinc-400">
            Sample profile thread
          </span>
        )}
        {post.source === 'web' && post.sourceName && (
          <span className="text-[11px] font-medium text-zinc-400">
            {post.sourceName}
          </span>
        )}
      </div>

      {onOpenDetail ? (
        <button
          type="button"
          onClick={() => onOpenDetail(post)}
          className="block text-left group cursor-pointer mb-2 sm:mb-2.5"
        >
          <h2 className="font-display font-bold text-[17px] sm:text-xl leading-snug tracking-tight text-[#0B0B0B] group-hover:text-[#B3001B] transition-colors">
            {post.title}
          </h2>
        </button>
      ) : (
        <h2 className="font-display font-bold text-[17px] sm:text-xl leading-snug tracking-tight text-[#0B0B0B] mb-2 sm:mb-2.5">
          {post.title}
        </h2>
      )}

      <p className="text-[14px] sm:text-[15px] leading-relaxed text-zinc-700 whitespace-pre-line mb-3 sm:mb-4 max-w-[68ch] line-clamp-6">
        {post.body}
      </p>

      {/* Pitch metrics strip — soft elevated tonal band */}
      {post.category === 'pitch' && (post.stage || post.fundingTarget || post.traction) && (
        <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-1.5 px-3 py-2.5 sm:px-4 sm:py-3 mb-3 sm:mb-4 rounded-xl sm:rounded-2xl bg-[#F5F5F7] text-xs">
          {post.stage && (
            <div>
              <span className="text-zinc-500 mr-1.5">Stage</span>
              <span className="font-semibold text-[#0B0B0B]">{post.stage}</span>
            </div>
          )}
          {post.fundingTarget && (
            <div>
              <span className="text-zinc-500 mr-1.5">Raising</span>
              <span className="font-mono font-semibold text-[#B3001B] tabular-nums">{post.fundingTarget}</span>
            </div>
          )}
          {post.traction && (
            <div>
              <span className="text-zinc-500 mr-1.5">Traction</span>
              <span className="font-semibold text-[#0B0B0B] tabular-nums">{post.traction}</span>
            </div>
          )}
        </div>
      )}

      {/* Optional code snippet */}
      {post.codeSnippet && (
        <pre className="bg-[#0B0B0B] text-zinc-100 font-mono text-xs leading-relaxed p-3 sm:p-4 rounded-xl sm:rounded-2xl shadow-rupal-dark overflow-x-auto mb-3 sm:mb-4">
          <code>{post.codeSnippet}</code>
        </pre>
      )}

      {/* Rich Media (image with lightbox, direct video, or YouTube/Vimeo/Loom embed) */}
      {media.kind === 'image' && !imgFailed && (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Expand image for ${post.title}`}
          className="block mb-3 sm:mb-4 overflow-hidden rounded-xl sm:rounded-2xl bg-[#F5F5F7] shadow-rupal-xs max-h-[380px] aspect-[16/9] w-full cursor-zoom-in"
        >
          <img
            src={media.src}
            alt={post.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover hover:scale-[1.01] transition-transform duration-300"
          />
        </button>
      )}
      {media.kind === 'video' && (
        <div className="mb-3 sm:mb-4 overflow-hidden rounded-xl sm:rounded-2xl bg-[#0B0B0B] shadow-rupal-xs w-full">
          <video
            src={media.src}
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[380px] bg-[#0B0B0B]"
          />
        </div>
      )}
      {media.kind === 'embed' && (
        <div className="mb-3 sm:mb-4 overflow-hidden rounded-xl sm:rounded-2xl bg-[#0B0B0B] shadow-rupal-xs aspect-[16/9] w-full">
          <iframe
            src={media.src}
            title={post.title}
            loading="lazy"
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      {/* Optional attached document / pitch deck */}
      {post.hasAttachment && post.attachmentName && (
        <div className="mb-3 sm:mb-4 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-rupal-xs">
              <FileText className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0B0B0B] truncate">{post.attachmentName}</p>
              <p className="text-[10px] text-zinc-500">
                Document · {formatFileSize(post.attachmentSizeBytes || 0)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadAttachment}
            disabled={downloadingDoc}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloadingDoc ? '...' : 'Get'}</span>
          </button>
        </div>
      )}

      {/* Quiet inline metadata tags + optional ecosystem source link (Zero-Pill) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 mb-3.5 sm:mb-5">
        <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
          <span className="sm:hidden font-medium text-[#B3001B]">{CATEGORY_LABELS[post.category]}</span>
          {post.tags.map((tag, idx) => (
            <span key={tag} className="inline-flex items-center gap-2">
              {(idx > 0) && <span aria-hidden="true" className="text-zinc-300">·</span>}
              <span>{tag}</span>
            </span>
          ))}
        </div>
        {safeExternalUrl && (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-zinc-500 hover:text-[#B3001B] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Original link</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>

      {/* Interactive Action Bar */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-pressed={isLiked}
            aria-label={isLiked ? `Remove upvote from ${post.title}` : `Upvote ${post.title}`}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isLiked
                ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{post.likesCount}</span>
          </button>

          {onToggleBack && (
            <button
              type="button"
              onClick={() => onToggleBack(post)}
              aria-pressed={isBacked}
              aria-label={isBacked ? `Remove backing for ${post.title}` : `Back ${post.title}`}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isBacked
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                  : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{isBacked ? 'Backed' : 'Back'}</span>
            </button>
          )}

          {onToggleCollab && (
            <button
              type="button"
              onClick={() => onToggleCollab(post)}
              aria-pressed={isCollabing}
              aria-label={isCollabing ? `Cancel collaboration interest on ${post.title}` : `Collaborate on ${post.title}`}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isCollabing
                  ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                  : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
              }`}
            >
              <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{isCollabing ? 'Joined' : 'Collab'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleComments}
            aria-expanded={commentsOpen}
            aria-label={`Comments on ${post.title}`}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              commentsOpen
                ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{totalCommentCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onRoastPitch(post)}
            aria-label={`Roast ${post.title} with AI`}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{post.category === 'pitch' ? 'AI Roast' : 'AI Take'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenDetail && (
            <button
              type="button"
              onClick={() => onOpenDetail(post)}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={`Open full post details for ${post.title}`}
            >
              <span className="hidden sm:inline">Full post</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleBookmark(post.postId)}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? `Remove bookmark for ${post.title}` : `Bookmark ${post.title}`}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isBookmarked
                ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-white' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">{isBookmarked ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Expandable Comments */}
      {commentsOpen && (
        <div className="mt-4 rounded-2xl bg-[#F5F5F7] p-3.5 sm:p-4 space-y-3.5">
          {externalCommentsLoading && unifiedComments.length === 0 && (
            <p className="text-xs text-zinc-500 px-1">Loading synced replies...</p>
          )}
          {!externalCommentsLoading && unifiedComments.length === 0 ? (
            <p className="text-xs text-zinc-500 px-1">No replies yet. Start the conversation below.</p>
          ) : (
            <div className="space-y-3">
              {unifiedComments.map((comment) => (
                <div
                  key={comment.id}
                  className={`flex gap-2.5 sm:gap-3 text-sm ${
                    comment.depth === 1 ? 'ml-4 sm:ml-6' : comment.depth >= 2 ? 'ml-7 sm:ml-10' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(comment.authorId)}
                    className={onOpenProfile ? 'cursor-pointer shrink-0' : 'shrink-0'}
                  >
                    <Avatar name={comment.authorName} role={comment.authorRole} size="sm" />
                  </button>
                  <div className="min-w-0 flex-1 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl shadow-rupal-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-1">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(comment.authorId)}
                        className={`font-semibold text-[#0B0B0B] ${onOpenProfile ? 'hover:text-[#B3001B] cursor-pointer' : ''}`}
                      >
                        {comment.authorName}
                      </button>
                      <span className="text-zinc-500">
                        {comment.sourceLabel || ROLE_LABELS[comment.authorRole]}
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className="text-zinc-500 tabular-nums">{formatRelativeTime(comment.createdAtMs)}</span>
                    </div>
                    <p className="text-zinc-700 leading-relaxed text-[13.5px] whitespace-pre-line">{comment.body}</p>
                  </div>
                </div>
              ))}
              {externalCommentsLoading && (
                <p className="text-[11px] text-zinc-400 px-1">Checking for new replies...</p>
              )}
            </div>
          )}

          {/* One-tap Quick Reply Prompts */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setDraft(prompt)}
                className="px-3 py-1.5 rounded-xl bg-white text-[11px] font-medium text-zinc-700 shadow-rupal-xs hover:text-[#B3001B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {wingmanTip && (
            <div className="bg-[#0B0B0B] text-white p-4 rounded-2xl shadow-rupal-dark text-xs space-y-2.5">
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
                className="w-full text-left p-3 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <span className="block text-[11px] text-zinc-300 mb-0.5">Thoughtful</span>
                <span>{wingmanTip.suggestion}</span>
              </button>
              <button
                type="button"
                onClick={() => setDraft(wingmanTip.punchyAlternative)}
                className="w-full text-left p-3 rounded-xl bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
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
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-xl bg-white text-[#0B0B0B] placeholder:text-zinc-400 shadow-rupal-xs focus:shadow-rupal-sm outline-none transition-all"
              />
              <button
                type="button"
                onClick={handleAiWingman}
                disabled={wingmanLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl bg-white text-[#0B0B0B] shadow-rupal-xs hover:text-[#B3001B] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Draft reply with AI"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{wingmanLoading ? 'Drafting...' : 'AI Reply'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-sm hover:bg-[#B3001B] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Send reply"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            {commentError && (
              <p role="alert" className="text-xs text-[#B3001B] px-1">{commentError}</p>
            )}
          </form>
        </div>
      )}

      {/* Full-screen borderless image lightbox */}
      {lightboxOpen && media.kind === 'image' && (
        <div
          className="fixed inset-0 z-[90] bg-[#0B0B0B]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded post image"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close image preview"
            className="fixed top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-[#B3001B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <img
            src={media.src}
            alt={post.title}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-2xl shadow-rupal-dark object-contain"
          />
        </div>
      )}
    </article>
  );
}
