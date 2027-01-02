import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Link2,
  Paperclip,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { parseTagsInput, validatePostPayload } from '../utils/platformLogic';
import {
  compressImageFile,
  formatFileSize,
  readDocumentAttachment,
  resolveMedia,
  SAFE_DOC_ACCEPT,
} from '../utils/mediaUtils';
import { runReplyWingman } from '../services/aiClient';
import type {
  FileAttachmentPayload,
  FundingStage,
  MediaType,
  PostCategory,
  UserRole,
} from '../types/platform';

export interface PublishPostPayload {
  category: PostCategory;
  title: string;
  body: string;
  codeSnippet: string;
  tags: string[];
  stage: FundingStage;
  fundingTarget: string;
  traction: string;
  imageUrl: string;
  mediaUrl: string;
  mediaType: MediaType;
  mediaBlobDataUrl?: string;
  mediaBlobMimeType?: 'image/jpeg' | 'image/webp' | 'image/png';
  attachment?: FileAttachmentPayload | null;
}

interface ComposerModalProps {
  open: boolean;
  defaultCategory?: PostCategory;
  initialMediaTab?: 'none' | 'upload' | 'link';
  prefill?: { title?: string; body?: string; category?: PostCategory; tags?: string } | null;
  currentUserRole: UserRole;
  isSignedIn: boolean;
  onClose: () => void;
  onPublish: (payload: PublishPostPayload) => Promise<void>;
}

const CATEGORIES: { value: PostCategory; label: string }[] = [
  { value: 'pitch', label: 'Startup Pitch' },
  { value: 'build_log', label: 'Build Log' },
  { value: 'question', label: 'Beginner Q&A' },
  { value: 'thesis', label: 'Investor Thesis' },
];

const STAGES: FundingStage[] = ['Idea', 'Pre-Seed', 'Seed', 'Series A'];

export function ComposerModal({
  open,
  defaultCategory = 'pitch',
  initialMediaTab = 'none',
  prefill,
  currentUserRole,
  isSignedIn,
  onClose,
  onPublish,
}: ComposerModalProps) {
  const [category, setCategory] = useState<PostCategory>(defaultCategory);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [stage, setStage] = useState<FundingStage>('Pre-Seed');
  const [fundingTarget, setFundingTarget] = useState('');
  const [traction, setTraction] = useState('');

  // Media attachment state
  const [mediaTab, setMediaTab] = useState<'none' | 'upload' | 'link'>(initialMediaTab);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState('');
  const [uploadedImageMime, setUploadedImageMime] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [uploadedSizeLabel, setUploadedSizeLabel] = useState('');
  const [localVideoObjectUrl, setLocalVideoObjectUrl] = useState('');
  const [mediaProcessing, setMediaProcessing] = useState(false);
  const [docAttachment, setDocAttachment] = useState<FileAttachmentPayload | null>(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [polishing, setPolishing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(prefill?.category ?? defaultCategory);
    setTitle(prefill?.title ?? '');
    setBody(prefill?.body ?? '');
    setTagsRaw(prefill?.tags ?? '');
    setCodeSnippet('');
    setFundingTarget('');
    setTraction('');
    setMediaTab(initialMediaTab);
    setMediaUrlInput('');
    setUploadedImageDataUrl('');
    setUploadedSizeLabel('');
    setLocalVideoObjectUrl('');
    setDocAttachment(null);
    setError('');
  }, [open, defaultCategory, initialMediaTab, prefill]);

  if (!open) return null;

  const clearMedia = () => {
    if (localVideoObjectUrl) {
      URL.revokeObjectURL(localVideoObjectUrl);
    }
    setUploadedImageDataUrl('');
    setUploadedSizeLabel('');
    setLocalVideoObjectUrl('');
    setMediaUrlInput('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (file.type.startsWith('image/')) {
      setMediaProcessing(true);
      try {
        const compressed = await compressImageFile(file);
        if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
        setLocalVideoObjectUrl('');
        setMediaUrlInput('');
        setUploadedImageDataUrl(compressed.dataUrl);
        setUploadedImageMime(compressed.mimeType);
        setUploadedSizeLabel(`${Math.max(1, Math.round(compressed.sizeBytes / 1024))} KB`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to attach this image.');
      } finally {
        setMediaProcessing(false);
      }
      return;
    }

    if (file.type.startsWith('video/')) {
      if (isSignedIn) {
        setError(
          'For cloud-synced videos, paste a YouTube, Vimeo, Loom, or direct MP4 URL in the Link tab.',
        );
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setError('Local video preview must be under 20 MB.');
        return;
      }
      if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
      const url = URL.createObjectURL(file);
      setUploadedImageDataUrl('');
      setUploadedSizeLabel(`${(file.size / (1024 * 1024)).toFixed(1)} MB video`);
      setMediaUrlInput('');
      setLocalVideoObjectUrl(url);
      return;
    }

    setError('Supported files: JPG, PNG, WebP, GIF images, or MP4/WebM videos.');
  };

  const activePreviewUrl = uploadedImageDataUrl || localVideoObjectUrl || mediaUrlInput.trim();
  const previewMedia = resolveMedia(
    activePreviewUrl,
    localVideoObjectUrl ? 'video' : uploadedImageDataUrl ? 'image' : undefined,
  );

  const handlePolishWithAi = async () => {
    if (body.trim().length < 6) {
      setError('Write a few words in the post body first so AI can sharpen it.');
      return;
    }
    setError('');
    setPolishing(true);
    try {
      const result = await runReplyWingman({
        draft: body.trim(),
        mode: 'polish',
        role: currentUserRole,
      });
      setBody(result.suggestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI right now.');
    } finally {
      setPolishing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveStage: FundingStage = category === 'pitch' ? stage : '';
    const hasMedia = Boolean(uploadedImageDataUrl || localVideoObjectUrl || mediaUrlInput.trim());
    const validation = validatePostPayload({
      category,
      title,
      body,
      codeSnippet,
      stage: effectiveStage,
      fundingTarget,
      traction,
      hasMedia,
      hasAttachment: Boolean(docAttachment),
    });
    if (!validation.ok) {
      setError(validation.error || 'Please review your post.');
      return;
    }

    const cleanUrl = mediaUrlInput.trim();
    if (cleanUrl && !uploadedImageDataUrl && !localVideoObjectUrl) {
      if (!/^https?:\/\//i.test(cleanUrl)) {
        setError('Media link must start with https:// or http://.');
        return;
      }
      if (cleanUrl.length > 500) {
        setError('Media link must be 500 characters or fewer.');
        return;
      }
    }

    let finalMediaType: MediaType = '';
    let finalMediaUrl = '';
    let finalImageUrl = '';

    if (uploadedImageDataUrl) {
      finalMediaType = 'image';
      finalImageUrl = uploadedImageDataUrl;
      finalMediaUrl = uploadedImageDataUrl;
    } else if (localVideoObjectUrl) {
      finalMediaType = 'video';
      finalMediaUrl = localVideoObjectUrl;
    } else if (cleanUrl) {
      const resolved = resolveMedia(cleanUrl);
      finalMediaType = resolved.kind === 'video' || resolved.kind === 'embed' ? 'video' : 'image';
      finalMediaUrl = cleanUrl;
      finalImageUrl = finalMediaType === 'image' ? cleanUrl : '';
    }

    setError('');
    setSubmitting(true);
    try {
      await onPublish({
        category,
        title: title.trim(),
        body: body.trim(),
        codeSnippet: codeSnippet.trim(),
        tags: parseTagsInput(tagsRaw),
        stage: effectiveStage,
        fundingTarget: category === 'pitch' ? fundingTarget.trim() : '',
        traction: category === 'pitch' ? traction.trim() : '',
        imageUrl: finalImageUrl,
        mediaUrl: finalMediaUrl,
        mediaType: finalMediaType,
        mediaBlobDataUrl: uploadedImageDataUrl || undefined,
        mediaBlobMimeType: uploadedImageDataUrl ? uploadedImageMime : undefined,
        attachment: docAttachment,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0B0B]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="composer-title"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-2xl sm:rounded-3xl shadow-rupal-lg max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-4 sm:px-7 sm:py-5">
          <h2 id="composer-title" className="font-display font-bold text-lg text-[#0B0B0B]">
            Publish to Core Joint
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close post composer"
            className="p-2 rounded-full bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-7 space-y-4 sm:space-y-5">
          {/* Category segmented control */}
          <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F5F5F7] rounded-2xl shadow-rupal-xs">
            {CATEGORIES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={`flex-1 min-w-[calc(50%-0.25rem)] sm:min-w-[110px] px-3 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                  category === item.value
                    ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                    : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="post-title" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
              Headline <span className="font-normal text-zinc-500">(optional)</span>
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'pitch'
                  ? 'ClearFloat: Automated invoice reconciliation for exporters'
                  : category === 'question'
                    ? 'How do early startups handle API rate limits?'
                    : 'What we shipped this week and what broke'
              }
              className="w-full px-4 py-3 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
              <label htmlFor="post-body" className="text-xs font-semibold text-[#0B0B0B]">
                Details <span className="font-normal text-zinc-500">(optional if adding photo, video, or doc)</span>
              </label>
              <button
                type="button"
                onClick={handlePolishWithAi}
                disabled={polishing}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B3001B] hover:text-[#900016] cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {polishing ? 'Sharpening...' : 'Sharpen with AI'}
              </button>
            </div>
            <textarea
              id="post-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Explain the problem, what you built or learned, and the kind of feedback or intros you want..."
              className="w-full px-4 py-3 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none resize-y transition-all"
            />
          </div>

          {/* Media Attachment Panel */}
          <div className="rounded-2xl bg-[#F5F5F7] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B0B0B]">Attach Media (Optional)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMediaTab(mediaTab === 'upload' ? 'none' : 'upload')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                    mediaTab === 'upload'
                      ? 'bg-[#0B0B0B] text-white shadow-rupal-xs'
                      : 'bg-white text-zinc-700 hover:text-[#0B0B0B]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMediaTab(mediaTab === 'link' ? 'none' : 'link')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                    mediaTab === 'link'
                      ? 'bg-[#0B0B0B] text-white shadow-rupal-xs'
                      : 'bg-white text-zinc-700 hover:text-[#0B0B0B]'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Video / URL</span>
                </button>
              </div>
            </div>

            {mediaTab === 'upload' && (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={isSignedIn ? 'image/*' : 'image/*,video/*'}
                  onChange={handleFileChange}
                  className="hidden"
                  id="post-media-file"
                />
                <label
                  htmlFor="post-media-file"
                  className="flex flex-col items-center justify-center gap-1.5 py-5 px-4 rounded-2xl bg-white shadow-rupal-xs hover:shadow-rupal-sm transition-all cursor-pointer text-center"
                >
                  <Upload className="w-5 h-5 text-[#B3001B]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#0B0B0B]">
                    {mediaProcessing
                      ? 'Optimizing image...'
                      : isSignedIn
                        ? 'Choose a photo from your device'
                        : 'Choose a photo or short video'}
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {isSignedIn
                      ? 'JPG, PNG, WebP · Auto-compressed for fast loading'
                      : 'Photos (auto-compressed) or MP4/WebM preview'}
                  </span>
                </label>
              </div>
            )}

            {mediaTab === 'link' && (
              <div className="relative">
                <Link2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={mediaUrlInput}
                  onChange={(e) => {
                    setUploadedImageDataUrl('');
                    if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
                    setLocalVideoObjectUrl('');
                    setMediaUrlInput(e.target.value);
                  }}
                  placeholder="Paste YouTube, Vimeo, Loom, MP4, or image URL..."
                  aria-label="Media URL"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-white shadow-rupal-xs outline-none transition-all"
                />
              </div>
            )}

            {previewMedia.kind !== 'none' && (
              <div className="relative rounded-2xl overflow-hidden bg-[#0B0B0B] shadow-rupal-xs">
                {previewMedia.kind === 'image' && (
                  <img
                    src={previewMedia.src}
                    alt="Attachment preview"
                    className="w-full max-h-[220px] object-cover"
                  />
                )}
                {previewMedia.kind === 'video' && (
                  <video
                    src={previewMedia.src}
                    controls
                    playsInline
                    className="w-full max-h-[220px] bg-[#0B0B0B]"
                  />
                )}
                {previewMedia.kind === 'embed' && (
                  <div className="aspect-[16/9] w-full">
                    <iframe
                      src={previewMedia.src}
                      title="Embedded video preview"
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  {uploadedSizeLabel && (
                    <span className="px-2.5 py-1 rounded-full bg-[#0B0B0B]/80 text-white text-[10px] font-semibold">
                      {uploadedSizeLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={clearMedia}
                    aria-label="Remove attached media"
                    className="p-1.5 rounded-full bg-[#0B0B0B]/85 text-white hover:bg-[#B3001B] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Safe Document / Pitch Deck Attachment */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <input
                ref={docInputRef}
                type="file"
                accept={SAFE_DOC_ACCEPT}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError('');
                  try {
                    const loaded = await readDocumentAttachment(file, { isSignedIn });
                    setDocAttachment(loaded);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to attach file.');
                  } finally {
                    if (docInputRef.current) docInputRef.current.value = '';
                  }
                }}
                className="hidden"
                id="post-doc-file"
              />
              <label
                htmlFor="post-doc-file"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[11px] font-semibold text-[#0B0B0B] shadow-rupal-xs hover:text-[#B3001B] transition-colors cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-[#B3001B]" aria-hidden="true" />
                <span>Attach Deck / Doc</span>
              </label>
              <span className="text-[10px] text-zinc-500">
                PDF, DOC, PPTX, XLSX, TXT, CSV {isSignedIn ? '(≤280 KB)' : '(≤5 MB preview)'}
              </span>
            </div>

            {docAttachment && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white shadow-rupal-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#B3001B] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#0B0B0B] truncate">
                    {docAttachment.fileName}
                  </span>
                  <span className="text-[10px] text-zinc-500 shrink-0">
                    {formatFileSize(docAttachment.sizeBytes)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDocAttachment(null)}
                  aria-label="Remove document attachment"
                  className="p-1 rounded-lg text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {category === 'pitch' && (
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pitch-stage" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                  Stage
                </label>
                <select
                  id="pitch-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as FundingStage)}
                  className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pitch-target" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                  Raising
                </label>
                <input
                  id="pitch-target"
                  type="text"
                  value={fundingTarget}
                  onChange={(e) => setFundingTarget(e.target.value)}
                  placeholder="$750K"
                  className="w-full px-4 py-2.5 text-sm font-mono rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
                />
              </div>
              <div>
                <label htmlFor="pitch-traction" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                  Traction
                </label>
                <input
                  id="pitch-traction"
                  type="text"
                  value={traction}
                  onChange={(e) => setTraction(e.target.value)}
                  placeholder="12 pilots · $8K MRR"
                  className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
                />
              </div>
            </div>
          )}

          {(category === 'build_log' || category === 'question') && (
            <div>
              <label htmlFor="post-code" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Code Snippet (Optional)
              </label>
              <textarea
                id="post-code"
                rows={3}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder="Paste a short snippet if you want technical feedback..."
                className="w-full px-4 py-3 text-xs font-mono rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              />
            </div>
          )}

          <div>
            <label htmlFor="post-tags" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
              Topics (comma-separated, up to 5)
            </label>
            <input
              id="post-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Fintech, AI, Pre-Seed"
              className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B3001B]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || mediaProcessing}
              className="px-6 py-2.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
