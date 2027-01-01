import { useRef, useState } from 'react';
import {
  Code2,
  Handshake,
  HelpCircle,
  Image as ImageIcon,
  Link2,
  Rocket,
  Send,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { compressImageFile, resolveMedia } from '../utils/mediaUtils';
import type { PublishPostPayload } from './ComposerModal';
import type { MediaType, MemberProfile, PostCategory } from '../types/platform';

interface QuickComposerCardProps {
  profile: MemberProfile;
  isSignedIn?: boolean;
  onQuickPost: (payload: PublishPostPayload) => Promise<void>;
  onOpenFullComposer: (category: PostCategory, opts?: { initialMediaTab?: 'upload' | 'link' }) => void;
}

const POST_MODES: {
  category: PostCategory;
  label: string;
  placeholder: string;
  icon: typeof Rocket;
}[] = [
  {
    category: 'build_log',
    label: 'Build',
    placeholder: 'Share what you built, shipped, or learned...',
    icon: Code2,
  },
  {
    category: 'pitch',
    label: 'Pitch',
    placeholder: 'Pitch your venture or idea in a few lines...',
    icon: Rocket,
  },
  {
    category: 'question',
    label: 'Ask',
    placeholder: 'Ask founders, investors, or builders a question...',
    icon: HelpCircle,
  },
  {
    category: 'thesis',
    label: 'Wealth',
    placeholder: 'Share a wealth update, insight, or opportunity...',
    icon: Handshake,
  },
];

export function QuickComposerCard({
  profile,
  isSignedIn = false,
  onQuickPost,
  onOpenFullComposer,
}: QuickComposerCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<PostCategory>('build_log');
  const [text, setText] = useState('');
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState('');
  const [uploadedImageMime, setUploadedImageMime] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [localVideoObjectUrl, setLocalVideoObjectUrl] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [error, setError] = useState('');
  const [posting, setPosting] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  const activeMode = POST_MODES.find((m) => m.category === selectedCategory) || POST_MODES[0];

  const activeMediaSrc = uploadedImageDataUrl || localVideoObjectUrl || videoUrlInput.trim();
  const preview = resolveMedia(
    activeMediaSrc,
    localVideoObjectUrl ? 'video' : uploadedImageDataUrl ? 'image' : undefined,
  );
  const hasMedia = preview.kind !== 'none';
  const canPost = (text.trim().length > 0 || hasMedia) && !posting && !mediaBusy;

  const clearMedia = () => {
    if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
    setUploadedImageDataUrl('');
    setLocalVideoObjectUrl('');
    setVideoUrlInput('');
    setShowVideoInput(false);
    setError('');
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoFileInputRef.current) videoFileInputRef.current.value = '';
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    setMediaBusy(true);
    try {
      const compressed = await compressImageFile(file);
      if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
      setLocalVideoObjectUrl('');
      setVideoUrlInput('');
      setShowVideoInput(false);
      setUploadedImageDataUrl(compressed.dataUrl);
      setUploadedImageMime(compressed.mimeType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach image.');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('video/')) {
      setError('Choose an MP4 or WebM video.');
      return;
    }
    if (isSignedIn) {
      setShowVideoInput(true);
      setError('Paste a YouTube, Vimeo, Loom, or direct MP4 URL below for synced videos.');
      if (videoFileInputRef.current) videoFileInputRef.current.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('Local video preview must be under 20 MB.');
      return;
    }
    if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
    setUploadedImageDataUrl('');
    setVideoUrlInput('');
    setShowVideoInput(false);
    setLocalVideoObjectUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned && !hasMedia) {
      setError('Write something or attach a photo or video.');
      return;
    }
    if (videoUrlInput.trim() && !/^https?:\/\//i.test(videoUrlInput.trim())) {
      setError('Video link must start with https:// or http://.');
      return;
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
    } else if (videoUrlInput.trim()) {
      const resolved = resolveMedia(videoUrlInput.trim());
      finalMediaType = resolved.kind === 'video' || resolved.kind === 'embed' ? 'video' : 'image';
      finalMediaUrl = videoUrlInput.trim();
      finalImageUrl = finalMediaType === 'image' ? finalMediaUrl : '';
    }

    setError('');
    setPosting(true);
    try {
      await onQuickPost({
        category: selectedCategory,
        title: '',
        body: cleaned,
        codeSnippet: '',
        tags: [],
        stage: selectedCategory === 'pitch' ? 'Idea' : '',
        fundingTarget: '',
        traction: '',
        imageUrl: finalImageUrl,
        mediaUrl: finalMediaUrl,
        mediaType: finalMediaType,
        mediaBlobDataUrl: uploadedImageDataUrl || undefined,
        mediaBlobMimeType: uploadedImageDataUrl ? uploadedImageMime : undefined,
      });
      setText('');
      clearMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish right now.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl shadow-rupal-sm p-3.5 sm:p-4">
      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Straight category selector */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {POST_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = selectedCategory === mode.category;
            return (
              <button
                key={mode.category}
                type="button"
                onClick={() => setSelectedCategory(mode.category)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0B0B0B] text-white'
                    : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Clean inline post input */}
        <div className="flex items-start gap-2.5">
          <div className="pt-0.5 shrink-0">
            <Avatar
              name={profile.displayName}
              src={profile.avatarUrl}
              role={profile.role}
              size="sm"
            />
          </div>
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={activeMode.placeholder}
            aria-label={`Post a ${activeMode.label} update on Core Joint`}
            className="flex-1 min-w-0 px-3 py-2 text-[13px] leading-relaxed rounded-xl bg-[#F5F5F7] text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:shadow-rupal-xs outline-none resize-none transition-all"
          />
        </div>

        {/* Optional Video URL input */}
        {showVideoInput && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={videoUrlInput}
                onChange={(e) => {
                  setUploadedImageDataUrl('');
                  if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
                  setLocalVideoObjectUrl('');
                  setVideoUrlInput(e.target.value);
                }}
                placeholder="Paste YouTube, Vimeo, Loom, MP4, or image URL..."
                aria-label="Video or media URL"
                className="w-full pl-9 pr-3 py-2 text-[12px] rounded-xl bg-[#F5F5F7] text-[#0B0B0B] placeholder:text-zinc-400 outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setVideoUrlInput('');
                setShowVideoInput(false);
              }}
              aria-label="Hide media link"
              className="p-2 rounded-xl bg-[#F5F5F7] text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Inline media preview */}
        {preview.kind !== 'none' && (
          <div className="relative rounded-xl overflow-hidden bg-[#0B0B0B]">
            {preview.kind === 'image' && (
              <img
                src={preview.src}
                alt="Post image preview"
                className="w-full max-h-[260px] object-cover"
              />
            )}
            {preview.kind === 'video' && (
              <video
                src={preview.src}
                controls
                playsInline
                className="w-full max-h-[260px] bg-[#0B0B0B]"
              />
            )}
            {preview.kind === 'embed' && (
              <div className="aspect-[16/9] w-full">
                <iframe
                  src={preview.src}
                  title="Video preview"
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}
            <button
              type="button"
              onClick={clearMedia}
              aria-label="Remove attached media"
              className="absolute top-2 right-2 p-1.5 rounded-full bg-[#0B0B0B]/80 text-white hover:bg-[#B3001B] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-[11px] font-medium text-[#B3001B]">
            {error}
          </p>
        )}

        {/* Bottom bar: media shortcuts + direct Post button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImagePick}
              className="hidden"
              id="quick-post-image-input"
            />
            <label
              htmlFor="quick-post-image-input"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F5F7] text-[12px] font-medium text-zinc-600 hover:text-[#0B0B0B] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{mediaBusy ? '...' : 'Image'}</span>
            </label>

            <input
              ref={videoFileInputRef}
              type="file"
              accept="video/*"
              onChange={handleVideoPick}
              className="hidden"
              id="quick-post-video-input"
            />
            <button
              type="button"
              onClick={() => {
                if (isSignedIn) {
                  setShowVideoInput((prev) => !prev);
                } else {
                  setShowVideoInput((prev) => !prev);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F5F7] text-[12px] font-medium text-zinc-600 hover:text-[#0B0B0B] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Video</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenFullComposer(selectedCategory)}
              className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-zinc-500 hover:text-[#0B0B0B] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              More options
            </button>
          </div>

          <button
            type="submit"
            disabled={!canPost}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#B3001B] text-white text-[12px] font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{posting ? 'Posting...' : `Post ${activeMode.label}`}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
