import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { parseTagsInput, validatePostPayload } from '../utils/platformLogic';
import { runReplyWingman } from '../services/aiClient';
import type { FundingStage, PostCategory, UserRole } from '../types/platform';

interface ComposerModalProps {
  open: boolean;
  defaultCategory?: PostCategory;
  prefill?: { title?: string; body?: string; category?: PostCategory; tags?: string } | null;
  currentUserRole: UserRole;
  onClose: () => void;
  onPublish: (payload: {
    category: PostCategory;
    title: string;
    body: string;
    codeSnippet: string;
    tags: string[];
    stage: FundingStage;
    fundingTarget: string;
    traction: string;
    imageUrl: string;
  }) => Promise<void>;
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
  prefill,
  currentUserRole,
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
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [polishing, setPolishing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory(prefill?.category ?? defaultCategory);
    setTitle(prefill?.title ?? '');
    setBody(prefill?.body ?? '');
    setTagsRaw(prefill?.tags ?? '');
    setCodeSnippet('');
    setFundingTarget('');
    setTraction('');
    setError('');
  }, [open, defaultCategory, prefill]);

  if (!open) return null;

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
    const validation = validatePostPayload({
      category,
      title,
      body,
      codeSnippet,
      stage: effectiveStage,
      fundingTarget,
      traction,
    });
    if (!validation.ok) {
      setError(validation.error || 'Please review your post.');
      return;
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
        imageUrl: '',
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
      className="fixed inset-0 z-50 bg-[#0B0B0B]/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="composer-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-xl border border-zinc-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <h2 id="composer-title" className="font-display font-bold text-lg text-[#0B0B0B]">
            Publish to Rupal
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close post composer"
            className="p-2 text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Category segmented control */}
          <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-100 rounded-lg">
            {CATEGORIES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={`flex-1 min-w-[110px] px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  category === item.value
                    ? 'bg-[#0B0B0B] text-white'
                    : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="post-title" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
              Headline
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
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="post-body" className="text-xs font-semibold text-[#0B0B0B]">
                Details
              </label>
              <button
                type="button"
                onClick={handlePolishWithAi}
                disabled={polishing}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B3001B] hover:text-[#900016] cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {polishing ? 'Sharpening...' : 'Sharpen with AI'}
              </button>
            </div>
            <textarea
              id="post-body"
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Explain the problem, what you built or learned, and the kind of feedback or intros you want..."
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none resize-y"
            />
          </div>

          {category === 'pitch' && (
            <div className="grid sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label htmlFor="pitch-stage" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                  Stage
                </label>
                <select
                  id="pitch-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as FundingStage)}
                  className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-md bg-white focus:border-[#0B0B0B] outline-none"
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
                  className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-md font-mono focus:border-[#0B0B0B] outline-none"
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
                  className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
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
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-zinc-200 rounded-md bg-zinc-50 focus:border-[#0B0B0B] outline-none"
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
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B3001B]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
