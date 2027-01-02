import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bookmark,
  Download,
  FileText,
  Loader2,
  MessageSquare,
  Reply,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatFileSize, resolveMedia, triggerSafeDownload } from '../utils/mediaUtils';
import { fetchPostAttachment } from '../services/firestoreService';
import {
  formatExactDateTime,
  formatRelativeTime,
  resolveCanonicalAuthorId,
  ROLE_LABELS,
  sortCommentsChronological,
  validateCommentPayload,
} from '../utils/platformLogic';
import { fetchFullPostContent } from '../services/aiClient';
import type {
  ExternalComment,
  FeedPost,
  MemberProfile,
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
  onAddComment: (
    postId: string,
    body: string,
    replyMeta?: { parentCommentId?: string; replyToAuthorId?: string; replyToAuthorName?: string },
  ) => Promise<void>;
  onExpandComments: (postId: string) => void;
  onCollapseComments?: (postId: string) => void;
  onRoastPitch: (post: FeedPost) => void;
  onConnectAuthor?: (post: FeedPost) => void;
  onMessageAuthor?: (post: FeedPost) => void;
  onOpenProfile?: (userId: string) => void;
  onOpenDetail?: (post: FeedPost) => void;
  onSharePost?: (post: FeedPost) => void;
  members?: MemberProfile[];
  isNewSinceLastVisit?: boolean;
  resolvedMediaBlobUrl?: string;
  externalComments?: ExternalComment[];
  externalCommentsLoading?: boolean;
  onSyncExternalComments?: (post: FeedPost) => void;
}

export function PostCard({
  post,
  isLiked,
  isBookmarked,
  comments,
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onExpandComments,
  onCollapseComments,
  onOpenProfile,
  onOpenDetail,
  onSharePost,
  members = [],
  resolvedMediaBlobUrl,
  externalComments = [],
  externalCommentsLoading = false,
  onSyncExternalComments,
}: PostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    parentCommentId: string;
    authorId: string;
    authorName: string;
  } | null>(null);
  const [commentError, setCommentError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState(false);
  const [expandedBody, setExpandedBody] = useState(false);
  const [fullText, setFullText] = useState<string>('');
  const [fullImage, setFullImage] = useState<string>('');
  const [fullPublishedAtMs, setFullPublishedAtMs] = useState<number | null>(null);
  const [loadingFullText, setLoadingFullText] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const bodyRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el || expandedBody) return;
    const measure = () => {
      setIsTruncated(el.scrollHeight > el.clientHeight + 2);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [post.body, expandedBody]);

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

  const handleReadFullInline = async () => {
    if (expandedBody) {
      setExpandedBody(false);
      return;
    }
    setExpandedBody(true);
    if (!isWebPost || !post.sourceUrl || fullText) return;
    setLoadingFullText(true);
    try {
      const res = await fetchFullPostContent(post.sourceUrl, post.sourceName || '');
      if (res.fullBody) setFullText(res.fullBody);
      if (res.imageUrl) setFullImage(res.imageUrl);
      if (res.publishedAtMs) setFullPublishedAtMs(res.publishedAtMs);
    } catch {
      // Keep original excerpt visible on error
    } finally {
      setLoadingFullText(false);
    }
  };

  const displayCreatedAtMs = fullPublishedAtMs || post.createdAtMs;
  const effectiveMediaUrl = resolvedMediaBlobUrl || fullImage || post.mediaUrl || post.imageUrl;
  const media = resolveMedia(effectiveMediaUrl, post.mediaType);

  const isWebPost = post.source === 'web' && Boolean(post.sourceUrl);
  const sortedComments = sortCommentsChronological(comments);
  const unifiedComments = [
    ...sortedComments.map((c) => {
      const canonicalAuthorId = resolveCanonicalAuthorId(c, post, members);
      return {
        id: c.commentId,
        authorId: canonicalAuthorId,
        authorName: c.authorName,
        authorRole: c.authorRole,
        body: c.body,
        createdAtMs: c.createdAtMs,
        sourceLabel: '' as string,
        replyToAuthorName: c.replyToAuthorName || '',
        parentCommentId: c.parentCommentId || '',
        isPostAuthor: canonicalAuthorId === post.authorId,
        depth: c.parentCommentId ? 1 : 0,
      };
    }),
    ...externalComments.map((ext) => {
      const canonicalAuthorId = resolveCanonicalAuthorId(
        { authorName: ext.authorName },
        post,
        members,
      );
      return {
        id: ext.commentId,
        authorId: canonicalAuthorId,
        authorName: ext.authorName,
        authorRole: (canonicalAuthorId === post.authorId ? post.authorRole : 'founder') as UserRole,
        body: ext.body,
        createdAtMs: ext.createdAtMs,
        sourceLabel: ext.sourceName || post.sourceName || 'Community',
        replyToAuthorName: '',
        parentCommentId: '',
        isPostAuthor: canonicalAuthorId === post.authorId,
        depth: Math.min(ext.depth || 0, 2),
      };
    }),
  ].sort((a, b) => a.createdAtMs - b.createdAtMs);
  const totalCommentCount = Math.max(post.commentsCount, sortedComments.length + externalComments.length);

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

  const handleStartReply = (comment: {
    id: string;
    authorId: string;
    authorName: string;
    parentCommentId?: string;
  }) => {
    setReplyTarget({
      parentCommentId: comment.parentCommentId || comment.id,
      authorId: comment.authorId,
      authorName: comment.authorName,
    });
    const mention = `@${comment.authorName.split(' ')[0]} `;
    setDraft((prev) => (prev.startsWith('@') ? prev : `${mention}${prev}`));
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
      await onAddComment(
        post.postId,
        draft.trim(),
        replyTarget
          ? {
              parentCommentId: replyTarget.parentCommentId,
              replyToAuthorId: replyTarget.authorId,
              replyToAuthorName: replyTarget.authorName,
            }
          : undefined,
      );
      setDraft('');
      setReplyTarget(null);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post reply.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="bg-white rounded-2xl shadow-rupal-sm p-4 sm:p-5">
      {/* Plain Author Row */}
      <div className="flex items-center gap-2.5 mb-2.5">
        <button
          type="button"
          onClick={() => onOpenProfile?.(post.authorId)}
          disabled={!onOpenProfile}
          className={`flex items-center gap-2.5 min-w-0 text-left ${
            onOpenProfile ? 'cursor-pointer group' : 'cursor-default'
          }`}
        >
          <Avatar
            name={post.authorName}
            src={post.authorAvatarUrl}
            role={post.authorRole}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className="font-display font-bold text-[13px] text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                {post.authorName}
              </span>
              <span className="text-[11px] text-zinc-500">
                {ROLE_LABELS[post.authorRole]}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 truncate tabular-nums" title={formatExactDateTime(displayCreatedAtMs)}>
              {formatExactDateTime(displayCreatedAtMs)}
            </p>
          </div>
        </button>
      </div>

      {/* Content */}
      {post.title.trim() && (
        onOpenDetail ? (
          <button
            type="button"
            onClick={() => onOpenDetail(post)}
            className="block text-left group cursor-pointer mb-1.5"
          >
            <h2 className="font-display font-bold text-[15px] leading-snug text-[#0B0B0B] group-hover:text-[#B3001B] transition-colors break-words">
              {post.title}
            </h2>
          </button>
        ) : (
          <h2 className="font-display font-bold text-[15px] leading-snug text-[#0B0B0B] mb-1.5 break-words">
            {post.title}
          </h2>
        )
      )}

      {post.body.trim() && (
        <>
          <p
            ref={bodyRef}
            className={`text-[13px] leading-relaxed text-zinc-700 whitespace-pre-line break-words mb-1.5 max-w-[70ch] ${
              expandedBody ? '' : 'line-clamp-4'
            }`}
          >
            {fullText && expandedBody ? fullText : post.body}
          </p>
          {loadingFullText && (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 mb-2">
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              Loading...
            </p>
          )}
          {(isTruncated || expandedBody) && (
            <button
              type="button"
              onClick={handleReadFullInline}
              className="text-[12px] font-semibold text-[#B3001B] hover:underline mb-3 cursor-pointer"
            >
              {expandedBody ? 'See less' : 'See more...'}
            </button>
          )}
        </>
      )}

      {/* Optional code snippet */}
      {post.codeSnippet && (
        <pre className="bg-[#0B0B0B] text-zinc-100 font-mono text-[11.5px] leading-relaxed p-3 rounded-xl overflow-x-auto mb-3">
          <code>{post.codeSnippet}</code>
        </pre>
      )}

      {/* Wide Edge-to-Edge Rich Media Display */}
      {media.kind === 'image' && !imgFailed && (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Expand image for ${post.title}`}
          className="block -mx-4 sm:-mx-5 mb-3 overflow-hidden bg-[#F5F5F7] max-h-[460px] aspect-[16/9] w-[calc(100%+2rem)] sm:w-[calc(100%+2.5rem)] cursor-zoom-in"
        >
          <img
            src={media.src}
            alt={post.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </button>
      )}
      {media.kind === 'video' && (
        <div className="-mx-4 sm:-mx-5 mb-3 overflow-hidden bg-[#0B0B0B] w-[calc(100%+2rem)] sm:w-[calc(100%+2.5rem)]">
          <video
            src={media.src}
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[440px] bg-[#0B0B0B]"
          />
        </div>
      )}
      {media.kind === 'embed' && (
        <div className="-mx-4 sm:-mx-5 mb-3 overflow-hidden bg-[#0B0B0B] aspect-[16/9] w-[calc(100%+2rem)] sm:w-[calc(100%+2.5rem)]">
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
        <div className="mb-3 sm:mb-4 flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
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

      {/* Plain Action Bar: Like, Comment, Share, Save */}
      <div className="flex flex-wrap items-center justify-between gap-2 gap-y-2 pt-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-pressed={isLiked}
            aria-label={isLiked ? `Remove upvote from ${post.title}` : `Upvote ${post.title}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isLiked
                ? 'bg-[#B3001B] text-white'
                : 'bg-[#F5F5F7] text-[#0B0B0B] hover:opacity-85'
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              commentsOpen
                ? 'bg-[#0B0B0B] text-white'
                : 'bg-[#F5F5F7] text-[#0B0B0B] hover:opacity-85'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{totalCommentCount}</span>
          </button>

          {onSharePost && (
            <button
              type="button"
              onClick={() => onSharePost(post)}
              aria-label={`Share ${post.title}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-[12px] font-semibold text-[#0B0B0B] hover:opacity-85 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Share</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(post.postId)}
          aria-pressed={isBookmarked}
          aria-label={isBookmarked ? `Remove bookmark for ${post.title}` : `Bookmark ${post.title}`}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            isBookmarked
              ? 'bg-[#0B0B0B] text-white'
              : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
          }`}
        >
          <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-white' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Expandable Comments */}
      {commentsOpen && (
        <div className="mt-3 rounded-2xl bg-[#F5F5F7] p-3 space-y-2.5">
          {externalCommentsLoading && unifiedComments.length === 0 && (
            <p className="text-[11px] text-zinc-500 px-1">Loading replies...</p>
          )}
          {!externalCommentsLoading && unifiedComments.length === 0 ? (
            <p className="text-[11px] text-zinc-500 px-1">No replies yet. Start the conversation below.</p>
          ) : (
            <div className="space-y-2.5">
              {unifiedComments.map((comment) => (
                <div
                  key={comment.id}
                  className={`flex gap-2 text-[12.5px] ${
                    comment.depth === 1 ? 'ml-2.5 sm:ml-6' : comment.depth >= 2 ? 'ml-4 sm:ml-10' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(comment.authorId)}
                    className={onOpenProfile ? 'cursor-pointer shrink-0' : 'shrink-0'}
                  >
                    <Avatar name={comment.authorName} role={comment.authorRole} size="sm" />
                  </button>
                  <div className="min-w-0 flex-1 bg-white px-3 py-2 rounded-2xl shadow-rupal-xs">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] mb-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(comment.authorId)}
                        className={`font-semibold text-[#0B0B0B] ${onOpenProfile ? 'hover:text-[#B3001B] cursor-pointer' : ''}`}
                      >
                        {comment.authorName}
                      </button>
                      {comment.isPostAuthor && (
                        <span className="rounded bg-[#FDF2F4] px-1.5 py-0.5 text-[10px] font-bold text-[#B3001B]">
                          Author
                        </span>
                      )}
                      <span className="text-zinc-400">·</span>
                      <span className="text-zinc-500 tabular-nums" title={formatExactDateTime(comment.createdAtMs)}>
                        {formatRelativeTime(comment.createdAtMs)}
                      </span>
                    </div>
                    {comment.replyToAuthorName && (
                      <p className="text-[11px] font-semibold text-[#B3001B] mb-0.5">
                        Replying to @{comment.replyToAuthorName}
                      </p>
                    )}
                    <p className="text-zinc-700 leading-relaxed text-[12.5px] whitespace-pre-line break-words">{comment.body}</p>
                    <button
                      type="button"
                      onClick={() => handleStartReply(comment)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-[#B3001B] transition-colors cursor-pointer"
                    >
                      <Reply className="w-3 h-3" aria-hidden="true" />
                      <span>Reply</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmitComment} className="space-y-2 pt-1">
            {replyTarget && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-1.5 text-[11px] shadow-rupal-xs">
                <span className="text-zinc-600">
                  Replying to <strong className="text-[#B3001B]">@{replyTarget.authorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="text-zinc-400 hover:text-[#0B0B0B] cursor-pointer"
                  aria-label="Cancel reply"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  replyTarget
                    ? `Reply to ${replyTarget.authorName}...`
                    : 'Write a reply...'
                }
                aria-label={`Reply to ${post.title}`}
                className="flex-1 min-w-0 px-3 py-2 text-[12.5px] rounded-xl bg-white text-[#0B0B0B] placeholder:text-zinc-400 shadow-rupal-xs focus:shadow-rupal-sm outline-none transition-all"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 px-3 py-2 text-[12px] font-semibold bg-[#0B0B0B] text-white rounded-xl hover:bg-[#B3001B] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Send reply"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {commentError && (
              <p role="alert" className="text-[11px] text-[#B3001B] px-1">{commentError}</p>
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
