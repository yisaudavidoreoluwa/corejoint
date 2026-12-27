import { useEffect, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { runPitchRoast } from '../services/aiClient';
import type { AiLabMode, FeedPost, RoastResponse } from '../types/platform';

interface RoastModalProps {
  post: FeedPost | null;
  onClose: () => void;
  onSaveOutput: (entry: {
    mode: AiLabMode;
    title: string;
    promptSummary: string;
    resultSummary: string;
  }) => Promise<void>;
}

export function RoastModal({ post, onClose, onSaveOutput }: RoastModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RoastResponse | null>(null);

  useEffect(() => {
    if (!post) return;
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);

    runPitchRoast({
      title: post.title,
      pitch: `${post.body}${post.traction ? ` Traction: ${post.traction}.` : ''}${
        post.fundingTarget ? ` Raising: ${post.fundingTarget}.` : ''
      }`,
      stage: post.stage || 'Early',
    })
      .then((data) => {
        if (!active) return;
        setResult(data);
        onSaveOutput({
          mode: 'roast',
          title: post.title,
          promptSummary: post.body.slice(0, 200),
          resultSummary: `${data.headlineRoast} — Glow-up: ${data.glowUpPitch}`,
        }).catch(() => {});
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to generate AI take.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [post]);

  if (!post) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0B0B]/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="roast-modal-title"
    >
      <div className="bg-white w-full max-w-xl rounded-xl border border-zinc-200 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-[#B3001B] shrink-0" aria-hidden="true" />
            <h2 id="roast-modal-title" className="font-display font-bold text-base text-[#0B0B0B] truncate">
              AI Take · {post.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI roast modal"
            className="p-1.5 text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading && (
            <div className="py-10 text-center space-y-2">
              <p className="font-display font-bold text-sm text-[#0B0B0B]">
                Putting on the skeptical partner glasses...
              </p>
              <p className="text-xs text-zinc-500">Crafting the roast, blindspot, and rewrite.</p>
            </div>
          )}

          {error && (
            <div className="p-4 border border-[#B3001B]/30 bg-[#FDF2F4] rounded-lg">
              <p className="text-sm text-[#B3001B]">{error}</p>
            </div>
          )}

          {result && (
            <>
              <div>
                <p className="text-xs font-semibold text-[#B3001B] mb-1">The Roast</p>
                <p className="font-display font-bold text-xl text-[#0B0B0B] leading-snug">
                  "{result.headlineRoast}"
                </p>
                <p className="text-xs text-zinc-500 italic mt-1">
                  Parody tagline: {result.memeTagline}
                </p>
              </div>
              <div className="border-t border-zinc-100 pt-4">
                <p className="text-xs font-semibold text-zinc-500 mb-1">Blindspot to Address</p>
                <p className="text-sm text-zinc-700 leading-relaxed">{result.blindspot}</p>
              </div>
              <div className="bg-[#0B0B0B] text-white p-4 rounded-lg">
                <p className="text-xs font-semibold text-[#FF6B7F] mb-1">Glow-Up Rewrite</p>
                <p className="text-sm leading-relaxed text-zinc-100">{result.glowUpPitch}</p>
              </div>
              <div className="border-t border-zinc-100 pt-4">
                <p className="text-xs font-semibold text-zinc-500 mb-1">Tough Partner Question</p>
                <p className="text-sm font-medium text-[#0B0B0B]">{result.investorQuestion}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
