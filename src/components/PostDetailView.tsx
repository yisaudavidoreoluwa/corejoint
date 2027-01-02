import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  Download,
  FileText,
  Flame,
  Handshake,
  Loader2,
  MessageCircle,
  MessageSquare,
  Reply,
  Send,
  Share2,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { fetchExternalComments, fetchFullPostContent } from '../services/aiClient';
import { fetchPostAttachment } from '../services/firestoreService';
import { formatFileSize, resolveMedia, triggerSafeDownload } from '../utils/mediaUtils';
import {
  buildPostShareUrl,
  CATEGORY_LABELS,
  formatExactDateTime,
  formatRelativeTime,
  isSafeHttpsUrl,
  resolveCanonicalAuthorId,
  ROLE_LABELS,
  sortCommentsChronological,
  validateCommentPayload,
} from '../utils/platformLogic';
import type {
  ExternalComment,
  FeedPost,
  MemberProfile,
  PostComment,
  UserRole,
} from '../types/platform';

interface PostDetailViewProps {
  post: FeedPost;
  allPosts: FeedPost[];
  comments: PostComment[];
  isLiked: boolean;
  isBacked: boolean;
  isCollabing: boolean;
  isBookmarked: boolean;
  currentUserId: string;
  currentUserRole: UserRole;
  connectionStatus: 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted' | 'declined';
  resolvedMediaBlobUrl?: string;
  externalComments?: ExternalComment[];
  externalCommentsLoading?: boolean;
  externalCommentsSyncedAtMs?: number | null;
  externalCommentsError?: string;
  onRefreshExternalComments?: (post: FeedPost) => void;
  onBack: () => void;
  onSelectPost: (post: FeedPost) => void;
  onToggleLike: (post: FeedPost) => void;
  onToggleBack: (post: FeedPost) => void;
  onToggleCollab: (post: FeedPost) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (
    postId: string,
    body: string,
    replyMeta?: { parentCommentId?: string; replyToAuthorId?: string; replyToAuthorName?: string },
  ) => Promise<void>;
  onRoastPitch: (post: FeedPost) => void;
  onConnectAuthor: (post: FeedPost) => void;
  onMessageAuthor: (post: FeedPost) => void;
  onOpenProfile: (userId: string) => void;
  onSharePost?: (post: FeedPost) => void;
  members?: MemberProfile[];
  onToast: (message: string, tone?: 'dark' | 'crimson') => void;
}

export function PostDetailView({
  post,
  comments,
  isLiked,
  isBacked,
  isCollabing,
  isBookmarked,
  currentUserId,
  currentUserRole: _currentUserRole,
  connectionStatus,
  resolvedMediaBlobUrl,
  externalComments: externalCommentsProp,
  externalCommentsLoading: externalCommentsLoadingProp,
  externalCommentsError: externalCommentsErrorProp,
  onRefreshExternalComments,
  onBack,
  onToggleLike,
  onToggleBack,
  onToggleCollab,
  onToggleBookmark,
  onAddComment,
  onRoastPitch,
  onConnectAuthor,
  onMessageAuthor,
  onOpenProfile,
  onSharePost,
  members = [],
  onToast,
}: PostDetailViewProps) {
  const isWebPost = post.source === 'web' && isSafeHttpsUrl(post.sourceUrl);
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    parentCommentId: string;
    authorId: string;
    authorName: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState(false);
  const [fullArticleBody, setFullArticleBody] = useState('');
  const [fullArticleImage, setFullArticleImage] = useState('');
  const [fullArticlePublishedMs, setFullArticlePublishedMs] = useState<number | null>(null);
  const [fullArticleLoading, setFullArticleLoading] = useState(false);

  // Local fallback external comments state when parent cache isn't supplied
  const [localExtComments, setLocalExtComments] = useState<ExternalComment[]>([]);
  const [localExtLoading, setLocalExtLoading] = useState(false);
  const [localExtError, setLocalExtError] = useState('');
  const [localExtMessage, setLocalExtMessage] = useState('');

  const usesParentCache = externalCommentsProp !== undefined;

  const loadLocalExternalComments = useCallback(async (silent = false) => {
    if (!isWebPost || !post.sourceUrl || usesParentCache) return;
    if (!silent) setLocalExtLoading(true);
    setLocalExtError('');
    try {
      const res = await fetchExternalComments(post.sourceUrl, post.sourceName || '');
      setLocalExtComments(res.comments || []);
      setLocalExtMessage(res.message || '');
    } catch (err) {
      setLocalExtError(err instanceof Error ? err.message : 'Unable to load replies right now.');
    } finally {
      if (!silent) setLocalExtLoading(false);
    }
  }, [isWebPost, post.sourceUrl, post.sourceName, usesParentCache]);

  useEffect(() => {
    if (!isWebPost) return;
    if (usesParentCache && onRefreshExternalComments) {
      onRefreshExternalComments(post);
      const timer = window.setInterval(() => onRefreshExternalComments(post), 15_000);
      return () => window.clearInterval(timer);
    }
    setLocalExtComments([]);
    setLocalExtError('');
    setLocalExtMessage('');
    loadLocalExternalComments(false);
    const timer = window.setInterval(() => loadLocalExternalComments(true), 15_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.postId, isWebPost, usesParentCache, loadLocalExternalComments]);

  useEffect(() => {
    if (!isWebPost || !post.sourceUrl) {
      setFullArticleBody('');
      setFullArticleImage('');
      setFullArticlePublishedMs(null);
      return;
    }
    let cancelled = false;
    setFullArticleLoading(true);
    setFullArticleBody('');
    setFullArticleImage('');
    setFullArticlePublishedMs(null);
    fetchFullPostContent(post.sourceUrl, post.sourceName || '')
      .then((res) => {
        if (cancelled) return;
        if (res.fullBody) setFullArticleBody(res.fullBody);
        if (res.imageUrl) setFullArticleImage(res.imageUrl);
        if (res.publishedAtMs) setFullArticlePublishedMs(res.publishedAtMs);
      })
      .catch(() => {
        // Keep original post body on failure
      })
      .finally(() => {
        if (!cancelled) setFullArticleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [post.postId, isWebPost, post.sourceUrl, post.sourceName]);

  const extComments = usesParentCache ? (externalCommentsProp || []) : localExtComments;
  const extLoading = usesParentCache ? Boolean(externalCommentsLoadingProp) : localExtLoading;
  const extError = usesParentCache ? (externalCommentsErrorProp || '') : localExtError;

  const displayCreatedAtMs = fullArticlePublishedMs || post.createdAtMs;
  const effectiveMediaUrl = resolvedMediaBlobUrl || fullArticleImage || post.mediaUrl || post.imageUrl;
  const media = resolveMedia(effectiveMediaUrl, post.mediaType);
  const sortedComments = useMemo(() => sortCommentsChronological(comments), [comments]);
  const unifiedComments = useMemo(() => {
    return [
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
      ...extComments.map((ext) => {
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
  }, [sortedComments, extComments, post, members]);
  const isOwnPost = post.authorId === currentUserId;

  const handleShare = async () => {
    if (onSharePost) {
      onSharePost(fullArticleImage ? { ...post, imageUrl: fullArticleImage, mediaUrl: fullArticleImage } : post);
      return;
    }
    const shareUrl = buildPostShareUrl(post.postId);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      onToast('Post link copied to clipboard.');
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      onToast(shareUrl, 'dark');
    }
  };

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
      } else {
        onToast('Document could not be loaded right now.', 'crimson');
      }
    } finally {
      setDownloadingDoc(false);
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
      setCommentError(check.error || 'Write a reply first.');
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
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-sm hover:shadow-rupal-md transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Feed</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer"
          >
            {copiedShare ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Main Article Card */}
      <article className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md p-4 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                post.category === 'pitch'
                  ? 'bg-[#FDF2F4] text-[#B3001B]'
                  : 'bg-[#F5F5F7] text-[#0B0B0B]'
              }`}
            >
              {CATEGORY_LABELS[post.category]}
            </span>
            {post.isFeatured && (
              <span className="px-2.5 py-1 rounded-full bg-[#0B0B0B] text-white text-[11px] font-semibold">
                Featured
              </span>
            )}
            {post.source === 'seed' && (
              <span className="text-xs font-medium text-zinc-400">Sample profile thread</span>
            )}
            {post.source === 'web' && post.sourceName && (
              <span className="text-xs font-medium text-zinc-500">{post.sourceName}</span>
            )}
          </div>
          <span className="text-xs text-zinc-500 tabular-nums">
            {formatExactDateTime(displayCreatedAtMs)} · {formatRelativeTime(displayCreatedAtMs)}
          </span>
        </div>

        {post.title.trim() && (
          <h1 className="font-display font-extrabold text-xl sm:text-3xl tracking-tight leading-tight text-[#0B0B0B] break-words">
            {post.title}
          </h1>
        )}

        {/* Author Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#F5F5F7]">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
          >
            <Avatar name={post.authorName} src={post.authorAvatarUrl} role={post.authorRole} size="lg" />
            <div className="min-w-0">
              <p className="font-display font-bold text-base text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                {post.authorName}
              </p>
              <p className="text-xs text-zinc-600 truncate">
                {ROLE_LABELS[post.authorRole]} {post.authorHeadline ? `· ${post.authorHeadline}` : ''}
              </p>
            </div>
          </button>

          {!isOwnPost && (
            <div className="flex items-center gap-2 shrink-0">
              {connectionStatus === 'none' && (
                <button
                  type="button"
                  onClick={() => onConnectAuthor(post)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Connect</span>
                </button>
              )}
              {connectionStatus === 'outgoing_pending' && (
                <span className="px-3.5 py-2 rounded-xl bg-white text-xs font-semibold text-zinc-600">
                  Request Sent
                </span>
              )}
              {connectionStatus === 'accepted' && (
                <span className="px-3.5 py-2 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B]">
                  Connected
                </span>
              )}
              <button
                type="button"
                onClick={() => onMessageAuthor(post)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Message</span>
              </button>
            </div>
          )}
        </div>

        {/* Pitch Metrics */}
        {post.category === 'pitch' && (post.stage || post.fundingTarget || post.traction) && (
          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Stage</p>
              <p className="font-display font-bold text-sm sm:text-base text-[#0B0B0B] mt-0.5">
                {post.stage || 'Early'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Raising</p>
              <p className="font-mono font-bold text-sm sm:text-base text-[#B3001B] mt-0.5 tabular-nums">
                {post.fundingTarget || 'TBD'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Traction</p>
              <p className="font-display font-bold text-sm sm:text-base text-[#0B0B0B] mt-0.5 truncate">
                {post.traction || 'Pre-launch'}
              </p>
            </div>
          </div>
        )}

        {/* Wide Edge-to-Edge Full Media Viewer */}
        {media.kind === 'image' && (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="block -mx-4 sm:-mx-8 w-[calc(100%+2rem)] sm:w-[calc(100%+4rem)] overflow-hidden bg-[#F5F5F7] cursor-zoom-in"
          >
            <img
              src={media.src}
              alt={post.title || post.body.slice(0, 60) || 'Post image'}
              referrerPolicy="no-referrer"
              className="w-full max-h-[540px] object-cover bg-[#F5F5F7]"
            />
          </button>
        )}
        {media.kind === 'video' && (
          <div className="-mx-4 sm:-mx-8 w-[calc(100%+2rem)] sm:w-[calc(100%+4rem)] overflow-hidden bg-[#0B0B0B]">
            <video src={media.src} controls playsInline className="w-full max-h-[520px]" />
          </div>
        )}
        {media.kind === 'embed' && (
          <div className="-mx-4 sm:-mx-8 w-[calc(100%+2rem)] sm:w-[calc(100%+4rem)] overflow-hidden bg-[#0B0B0B] aspect-[16/9]">
            <iframe
              src={media.src}
              title={post.title}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

        {(fullArticleLoading || (fullArticleBody || post.body).trim()) && (
          <div className="space-y-3">
            {fullArticleLoading && (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-zinc-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B3001B]" aria-hidden="true" />
                <span>Loading full article inside Core Joint...</span>
              </div>
            )}
            {(fullArticleBody || post.body).trim() && (
              <div className="text-[15px] sm:text-base leading-relaxed text-zinc-800 whitespace-pre-line max-w-[74ch]">
                {fullArticleBody || post.body}
              </div>
            )}
          </div>
        )}

        {post.codeSnippet && (
          <pre className="bg-[#0B0B0B] text-zinc-100 font-mono text-xs sm:text-[13px] leading-relaxed p-4 sm:p-5 rounded-2xl shadow-rupal-dark overflow-x-auto">
            <code>{post.codeSnippet}</code>
          </pre>
        )}

        {/* Attached Document / Pitch Deck Card */}
        {post.hasAttachment && post.attachmentName && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-10 h-10 rounded-xl bg-white shadow-rupal-xs flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-[#B3001B]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0B0B0B] truncate">{post.attachmentName}</p>
                <p className="text-xs text-zinc-500">
                  Attached document · {formatFileSize(post.attachmentSizeBytes || 0)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadAttachment}
              disabled={downloadingDoc}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{downloadingDoc ? 'Loading...' : 'Download'}</span>
            </button>
          </div>
        )}

        {/* Topics */}
        {post.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            {post.tags.map((tag, i) => (
              <span key={tag} className="inline-flex items-center gap-2">
                {i > 0 && <span className="text-zinc-300">·</span>}
                <span className="font-medium text-zinc-600">{tag}</span>
              </span>
            ))}
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(post)}
              aria-pressed={isLiked}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isLiked ? 'bg-[#B3001B] text-white shadow-rupal-crimson' : 'bg-[#F5F5F7] text-[#0B0B0B]'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">{post.likesCount}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleBack(post)}
              aria-pressed={isBacked}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isBacked ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'bg-[#F5F5F7] text-[#0B0B0B]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBacked ? 'Backed' : 'Back'}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleCollab(post)}
              aria-pressed={isCollabing}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isCollabing ? 'bg-[#B3001B] text-white shadow-rupal-crimson' : 'bg-[#F5F5F7] text-[#0B0B0B]'
              }`}
            >
              <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isCollabing ? 'Joined' : 'Collab'}</span>
            </button>
            <button
              type="button"
              onClick={() => onRoastPitch(post)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{post.category === 'pitch' ? 'AI Roast' : 'AI Take'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onToggleBookmark(post.postId)}
            aria-pressed={isBookmarked}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              isBookmarked ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'bg-[#F5F5F7] text-zinc-700'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-white' : ''}`} aria-hidden="true" />
            <span>{isBookmarked ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </article>

      {/* Unified Core Joint Discussion Section */}
      <section className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md p-4 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-sm">
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Discussion ({unifiedComments.length})</span>
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <form onSubmit={handleSubmitComment} className="space-y-2">
            {replyTarget && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FDF2F4] px-3.5 py-2 text-xs">
                <span className="text-zinc-700">
                  Replying to <strong className="text-[#B3001B]">@{replyTarget.authorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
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
                    : 'Share thoughtful feedback, a question, or an intro...'
                }
                className="flex-1 min-w-0 px-4 py-3 text-sm rounded-2xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              />
              <button
                type="submit"
                disabled={submitting}
                aria-label="Send reply"
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-sm hover:bg-[#B3001B] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden min-[380px]:inline">{submitting ? '...' : 'Reply'}</span>
              </button>
            </div>
            {commentError && <p role="alert" className="text-xs text-[#B3001B]">{commentError}</p>}
          </form>

          {extError && (
            <p role="alert" className="text-xs font-medium text-[#B3001B] bg-[#FDF2F4] px-4 py-3 rounded-2xl">
              {extError}
            </p>
          )}

          {extLoading && unifiedComments.length === 0 && (
            <p className="text-sm text-zinc-500 py-4">Loading replies...</p>
          )}

          {!extLoading && unifiedComments.length === 0 && (
            <p className="text-sm text-zinc-500 py-4">
              {localExtMessage || 'No replies yet. Be the first to weigh in on Core Joint.'}
            </p>
          )}

          {unifiedComments.length > 0 && (
            <div className="space-y-3">
              {unifiedComments.map((comment) => (
                <div
                  key={comment.id}
                  className={`flex gap-2.5 sm:gap-3 p-3 sm:p-4 rounded-2xl bg-[#F5F5F7] ${
                    comment.depth === 1 ? 'ml-2.5 sm:ml-8' : comment.depth >= 2 ? 'ml-5 sm:ml-14' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(comment.authorId)}
                    className="shrink-0 cursor-pointer"
                    aria-label={`View ${comment.authorName}'s profile`}
                  >
                    <Avatar name={comment.authorName} role={comment.authorRole} size="sm" />
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(comment.authorId)}
                        className="font-bold text-[#0B0B0B] hover:text-[#B3001B] transition-colors cursor-pointer"
                      >
                        {comment.authorName}
                      </button>
                      {comment.isPostAuthor && (
                        <span className="rounded bg-[#FDF2F4] px-1.5 py-0.5 text-[10px] font-bold text-[#B3001B]">
                          Author
                        </span>
                      )}
                      <span className="text-zinc-500">
                        {comment.sourceLabel || ROLE_LABELS[comment.authorRole]}
                      </span>
                      <span className="text-zinc-300">·</span>
                      <span className="text-zinc-500 tabular-nums" title={formatExactDateTime(comment.createdAtMs)}>
                        {formatExactDateTime(comment.createdAtMs)}
                      </span>
                    </div>
                    {comment.replyToAuthorName && (
                      <p className="text-[11px] font-semibold text-[#B3001B]">
                        Replying to @{comment.replyToAuthorName}
                      </p>
                    )}
                    <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-line break-words">{comment.body}</p>
                    <button
                      type="button"
                      onClick={() => handleStartReply(comment)}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-[#B3001B] transition-colors cursor-pointer"
                    >
                      <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reply</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {lightboxOpen && media.kind === 'image' && (
        <div
          className="fixed inset-0 z-[90] bg-[#0B0B0B]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close expanded image"
            className="fixed top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-[#B3001B] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <img
            src={media.src}
            alt={post.title || post.body.slice(0, 60) || 'Expanded post image'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-2xl shadow-rupal-dark object-contain"
          />
        </div>
      )}
    </div>
  );
}
