import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, X } from 'lucide-react';
import type { FeedPost } from '../types/platform';
import { buildPostShareUrl, CATEGORY_LABELS, formatExactDateTime, ROLE_LABELS } from '../utils/platformLogic';

interface SharePostModalProps {
  post: FeedPost | null;
  onClose: () => void;
}

export function SharePostModal({ post, onClose }: SharePostModalProps) {
  const [copied, setCopied] = useState(false);

  if (!post) return null;

  const shareUrl = buildPostShareUrl(post.postId);
  const encodedUrl = encodeURIComponent(shareUrl);
  const shareSummary = `${post.title} — ${post.authorName} on Core Joint`;
  const encodedText = encodeURIComponent(shareSummary);
  const previewImage = post.mediaUrl || post.imageUrl || '';
  const hasVideo = post.mediaType === 'video' && Boolean(previewImage);
  const exactTime = formatExactDateTime(post.createdAtMs);
  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: post.title,
        text: shareSummary,
        url: shareUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const socialTargets = [
    {
      label: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      className: 'bg-[#0A66C2] text-white hover:opacity-90',
    },
    {
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      className: 'bg-[#0B0B0B] text-white hover:bg-[#B3001B]',
    },
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
      className: 'bg-[#16A34A] text-white hover:opacity-90',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Share post"
      onClick={onClose}
    >
      <div
        data-testid="share-post-modal"
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-[28px] bg-white shadow-rupal-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#B3001B]">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0B0B0B]">
                Share Post
              </h2>
              <p className="text-xs text-[#71717A]">
                Includes full thumbnail preview card
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F5F7] text-[#52525B] transition hover:bg-[#EBEBF0] hover:text-[#0B0B0B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Rich Thumbnail Social Preview Card */}
        <div className="px-4 pb-4 sm:px-6">
          <div className="overflow-hidden rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
            {previewImage && !hasVideo ? (
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#0B0B0B]">
                <img
                  src={previewImage}
                  alt={post.title}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[16/8] w-full flex-col justify-between bg-[#0B0B0B] p-5 text-white">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-white/80">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B3001B]" />
                    Core Joint
                  </span>
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                    {CATEGORY_LABELS[post.category]}
                  </span>
                </div>
                <p className="line-clamp-2 text-lg font-extrabold leading-snug">
                  {post.title}
                </p>
              </div>
            )}

            <div className="p-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#71717A]">
                <span className="font-bold text-[#0B0B0B]">{post.authorName}</span>
                <span>·</span>
                <span>{ROLE_LABELS[post.authorRole]}</span>
                {exactTime && (
                  <>
                    <span>·</span>
                    <span>{exactTime}</span>
                  </>
                )}
              </div>
              <h3 className="mt-1.5 line-clamp-2 text-sm font-extrabold text-[#0B0B0B] break-words">
                {post.title}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52525B] break-words">
                {post.body}
              </p>
            </div>
          </div>
        </div>

        {/* Copy link bar */}
        <div className="px-4 pb-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F5F5F7] p-1.5 pl-3.5">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Share link"
              className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[#52525B] outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0B0B0B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#B3001B]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 px-4 pb-5 sm:px-6 sm:pb-6">
          {supportsNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#B3001B] px-4 py-2 text-xs font-bold text-white shadow-rupal-crimson transition hover:bg-[#900016]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share via device
            </button>
          )}
          {socialTargets.map((target) => (
            <a
              key={target.label}
              href={target.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${target.className}`}
            >
              {target.label}
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
