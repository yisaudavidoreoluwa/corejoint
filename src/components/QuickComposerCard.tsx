import { useState } from 'react';
import { Code2, Handshake, HelpCircle, Image as ImageIcon, Rocket, Send, Video } from 'lucide-react';
import { Avatar } from './Avatar';
import type { MemberProfile, PostCategory } from '../types/platform';

interface QuickComposerCardProps {
  profile: MemberProfile;
  onQuickPost: (text: string, category: PostCategory) => Promise<void>;
  onOpenFullComposer: (category: PostCategory, opts?: { initialMediaTab?: 'upload' | 'link' }) => void;
}

const PROMPT_MODES: { category: PostCategory; label: string; shortLabel: string; icon: typeof Rocket }[] = [
  { category: 'build_log', label: 'Build', shortLabel: 'Build', icon: Code2 },
  { category: 'pitch', label: 'Pitch', shortLabel: 'Pitch', icon: Rocket },
  { category: 'question', label: 'Ask', shortLabel: 'Ask', icon: HelpCircle },
  { category: 'thesis', label: 'Wealth', shortLabel: 'Wealth', icon: Handshake },
];

export function QuickComposerCard({
  profile,
  onQuickPost,
  onOpenFullComposer,
}: QuickComposerCardProps) {
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (cleaned.length < 10 || posting) return;
    setPosting(true);
    try {
      await onQuickPost(cleaned, 'build_log');
      setText('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-3.5 sm:p-5 space-y-3">
      <form onSubmit={handleSubmit} className="flex items-center gap-2.5 sm:gap-3">
        <Avatar
          name={profile.displayName}
          src={profile.avatarUrl}
          role={profile.role}
          size="md"
        />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Share a build, pitch, photo, or question..."
          aria-label="Share a quick post on Core Joint"
          className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 text-sm rounded-2xl bg-[#F5F5F7] text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:shadow-rupal-xs outline-none transition-all"
        />
        {text.trim().length > 0 && (
          <button
            type="submit"
            disabled={text.trim().length < 10 || posting}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{posting ? 'Posting' : 'Post'}</span>
          </button>
        )}
      </form>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
        <button
          type="button"
          onClick={() => onOpenFullComposer('build_log', { initialMediaTab: 'upload' })}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF2F4] text-[11px] sm:text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Photo</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenFullComposer('pitch', { initialMediaTab: 'link' })}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-[11px] sm:text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Video className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Video</span>
        </button>
        {PROMPT_MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <button
              key={mode.category}
              type="button"
              onClick={() => onOpenFullComposer(mode.category)}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-[11px] sm:text-xs font-medium text-zinc-700 hover:bg-[#0B0B0B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
