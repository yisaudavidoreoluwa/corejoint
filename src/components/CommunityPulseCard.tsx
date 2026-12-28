import { useState } from 'react';
import { BarChart2, Check } from 'lucide-react';

const POLL_STORAGE_KEY = 'core_joint_weekly_poll_v1';

interface PollOption {
  id: string;
  label: string;
  baseVotes: number;
}

const POLL_OPTIONS: PollOption[] = [
  { id: 'cofounder', label: 'Finding a co-founder', baseVotes: 29 },
  { id: 'joint', label: 'Wealth-joint & rev-share builds', baseVotes: 41 },
  { id: 'capital', label: 'First-check angels & pre-seed leads', baseVotes: 24 },
  { id: 'feedback', label: 'Real user feedback on my MVP', baseVotes: 18 },
];

export function CommunityPulseCard({ onPromptPost }: { onPromptPost?: (prompt: string) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(POLL_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const handleVote = (id: string) => {
    setSelectedId(id);
    try {
      window.localStorage.setItem(POLL_STORAGE_KEY, id);
    } catch {
      // ignore quota issues
    }
  };

  const totalVotes =
    POLL_OPTIONS.reduce((sum, opt) => sum + opt.baseVotes, 0) + (selectedId ? 1 : 0);

  return (
    <section className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
          <h3 className="font-display font-bold text-sm text-[#0B0B0B]">
            Weekly Builder Check-in
          </h3>
        </div>
        <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
          {totalVotes} votes
        </span>
      </div>

      <p className="text-xs text-zinc-600 leading-relaxed">
        What are you prioritizing inside Core Joint this week?
      </p>

      <div className="space-y-2">
        {POLL_OPTIONS.map((opt) => {
          const votes = opt.baseVotes + (selectedId === opt.id ? 1 : 0);
          const pct = Math.round((votes / totalVotes) * 100);
          const active = selectedId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleVote(opt.id)}
              aria-pressed={active}
              className={`relative w-full text-left px-3.5 py-2.5 rounded-xl overflow-hidden transition-all cursor-pointer ${
                active
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                  : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
              }`}
            >
              {selectedId && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    active ? 'bg-[#B3001B]/85' : 'bg-zinc-200/75'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative z-10 flex items-center justify-between gap-2 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{opt.label}</span>
                </span>
                {selectedId && (
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    {pct}%
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {selectedId && onPromptPost && (
        <button
          type="button"
          onClick={() => {
            const picked = POLL_OPTIONS.find((o) => o.id === selectedId);
            onPromptPost(
              picked
                ? `This week I'm focused on: ${picked.label}. Who wants to connect or collaborate?`
                : 'Looking to collaborate with builders and investors this week.',
            );
          }}
          className="w-full py-2 text-xs font-semibold text-[#B3001B] hover:text-[#900016] cursor-pointer text-center"
        >
          Share your goal in the feed →
        </button>
      )}
    </section>
  );
}
