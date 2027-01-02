import { useState } from 'react';
import { Flame, Lightbulb, Shuffle, Trash2, BookOpen } from 'lucide-react';
import { GENERATED_ASSETS, JARGON_PRESETS, MASHUP_DOMAINS } from '../data/seedData';
import { runJargonDecode, runPitchRoast, runStartupMashup } from '../services/aiClient';
import { formatRelativeTime } from '../utils/platformLogic';
import type {
  AiLabMode,
  AiLabRecord,
  DecodeResponse,
  MashupResponse,
  PostCategory,
  RoastResponse,
} from '../types/platform';

interface AiLabViewProps {
  history: AiLabRecord[];
  onSaveOutput: (entry: {
    mode: AiLabMode;
    title: string;
    promptSummary: string;
    resultSummary: string;
  }) => Promise<void>;
  onDeleteOutput: (outputId: string) => Promise<void>;
  onShareToFeed: (prefill: { title: string; body: string; category: PostCategory; tags: string }) => void;
}

const TABS: { id: AiLabMode; label: string }[] = [
  { id: 'roast', label: 'Pitch Roast' },
  { id: 'mashup', label: 'Startup Mashup' },
  { id: 'decode', label: 'Jargon Decoder' },
];

export function AiLabView({
  history,
  onSaveOutput,
  onDeleteOutput,
  onShareToFeed,
}: AiLabViewProps) {
  const [activeTab, setActiveTab] = useState<AiLabMode>('roast');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Roast state
  const [roastTitle, setRoastTitle] = useState('');
  const [roastPitch, setRoastPitch] = useState('');
  const [roastStage, setRoastStage] = useState('Pre-Seed');
  const [roastLoading, setRoastLoading] = useState(false);
  const [roastError, setRoastError] = useState('');
  const [roastResult, setRoastResult] = useState<RoastResponse | null>(null);

  // Mashup state
  const [domainA, setDomainA] = useState(MASHUP_DOMAINS[0]);
  const [domainB, setDomainB] = useState(MASHUP_DOMAINS[2]);
  const [vibe, setVibe] = useState('bold but surprisingly viable');
  const [mashupLoading, setMashupLoading] = useState(false);
  const [mashupError, setMashupError] = useState('');
  const [mashupResult, setMashupResult] = useState<MashupResponse | null>(null);

  // Decoder state
  const [term, setTerm] = useState('');
  const [context, setContext] = useState('');
  const [decodeLoading, setDecodeLoading] = useState(false);
  const [decodeError, setDecodeError] = useState('');
  const [decodeResult, setDecodeResult] = useState<DecodeResponse | null>(null);

  const handleRunRoast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roastPitch.trim().length < 12) {
      setRoastError('Paste at least one full sentence describing your startup pitch.');
      return;
    }
    setRoastError('');
    setRoastLoading(true);
    try {
      const data = await runPitchRoast({
        title: roastTitle.trim(),
        pitch: roastPitch.trim(),
        stage: roastStage,
      });
      setRoastResult(data);
      await onSaveOutput({
        mode: 'roast',
        title: roastTitle.trim() || 'Pitch Roast',
        promptSummary: roastPitch.trim().slice(0, 200),
        resultSummary: `${data.headlineRoast} — Glow-up: ${data.glowUpPitch}`,
      });
    } catch (err) {
      setRoastError(err instanceof Error ? err.message : 'Unable to run Pitch Roast.');
    } finally {
      setRoastLoading(false);
    }
  };

  const handleRandomizeDomains = () => {
    const firstIdx = Math.floor(Math.random() * MASHUP_DOMAINS.length);
    let secondIdx = Math.floor(Math.random() * MASHUP_DOMAINS.length);
    if (secondIdx === firstIdx) secondIdx = (firstIdx + 1) % MASHUP_DOMAINS.length;
    setDomainA(MASHUP_DOMAINS[firstIdx]);
    setDomainB(MASHUP_DOMAINS[secondIdx]);
  };

  const handleRunMashup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainA.trim() || !domainB.trim()) {
      setMashupError('Select two domains to remix.');
      return;
    }
    setMashupError('');
    setMashupLoading(true);
    try {
      const data = await runStartupMashup({ domainA, domainB, vibe });
      setMashupResult(data);
      await onSaveOutput({
        mode: 'mashup',
        title: data.startupName,
        promptSummary: `${domainA} + ${domainB} (${vibe})`,
        resultSummary: `${data.elevatorPitch} Milestone: ${data.absurdMilestone}`,
      });
    } catch (err) {
      setMashupError(err instanceof Error ? err.message : 'Unable to generate mashup.');
    } finally {
      setMashupLoading(false);
    }
  };

  const handleRunDecode = async (e?: React.FormEvent, presetTerm?: string) => {
    if (e) e.preventDefault();
    const targetTerm = (presetTerm ?? term).trim();
    if (targetTerm.length < 2) {
      setDecodeError('Enter a startup or developer term to decode.');
      return;
    }
    if (presetTerm) setTerm(presetTerm);
    setDecodeError('');
    setDecodeLoading(true);
    try {
      const data = await runJargonDecode({ term: targetTerm, context: context.trim() });
      setDecodeResult(data);
      await onSaveOutput({
        mode: 'decode',
        title: targetTerm,
        promptSummary: `Explain ${targetTerm}`,
        resultSummary: `${data.plainEnglish} Analogy: ${data.analogy}`,
      });
    } catch (err) {
      setDecodeError(err instanceof Error ? err.message : 'Unable to decode jargon.');
    } finally {
      setDecodeLoading(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-8">
      {/* Editorial Hero Split */}
      <section className="grid lg:grid-cols-12 rounded-2xl sm:rounded-3xl overflow-hidden bg-[#0B0B0B] text-white shadow-rupal-dark items-stretch">
        <div className="lg:col-span-7 p-4 sm:p-9 flex flex-col justify-between gap-5 sm:gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B7F] mb-2">Interactive Playground</p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight leading-tight mb-3">
              Sharp feedback, wild ideas, and zero-jargon answers.
            </h2>
            <p className="text-sm text-zinc-300 max-w-xl leading-relaxed">
              Test a pitch before talking to partners, spin a ridiculous startup concept with your friends, or translate investor slang into plain English.
            </p>
          </div>
          <div className="flex items-center gap-1.5 p-1.5 bg-white/10 rounded-2xl w-full sm:w-auto self-start overflow-x-auto no-scrollbar">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                    : 'text-zinc-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 relative min-h-[160px] sm:min-h-[200px] lg:min-h-0 bg-zinc-900">
          {!heroImgFailed && (
            <img
              src={GENERATED_ASSETS.aiLabSculpture}
              alt="Sculptural glass and crimson optical prism"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      </section>

      {/* Active Tool Workspace */}
      {activeTab === 'roast' && (
        <section className="grid lg:grid-cols-12 gap-3 sm:gap-7 items-stretch">
          <form onSubmit={handleRunRoast} className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
              <h3 className="font-display font-bold text-lg text-[#0B0B0B]">Pitch Roast &amp; Glow-Up</h3>
            </div>
            <p className="text-sm text-zinc-600">
              Get one ruthless venture partner laugh, your blindspot, and a crisp two-sentence rewrite.
            </p>
            <div>
              <label htmlFor="roast-title" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Startup Name (Optional)
              </label>
              <input
                id="roast-title"
                type="text"
                value={roastTitle}
                onChange={(e) => setRoastTitle(e.target.value)}
                placeholder="e.g. Kiln Grid"
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              />
            </div>
            <div>
              <label htmlFor="roast-stage" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Stage
              </label>
              <select
                id="roast-stage"
                value={roastStage}
                onChange={(e) => setRoastStage(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              >
                <option value="Idea">Idea</option>
                <option value="Pre-Seed">Pre-Seed</option>
                <option value="Seed">Seed</option>
                <option value="Series A">Series A</option>
              </select>
            </div>
            <div>
              <label htmlFor="roast-pitch" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Your Pitch
              </label>
              <textarea
                id="roast-pitch"
                rows={5}
                value={roastPitch}
                onChange={(e) => setRoastPitch(e.target.value)}
                placeholder="We are building an AI-powered platform that helps small coffee shops predict pastry waste using weather and local foot traffic..."
                className="w-full px-4 py-3 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none resize-y transition-all"
              />
            </div>
            {roastError && <p role="alert" className="text-xs text-[#B3001B]">{roastError}</p>}
            <button
              type="submit"
              disabled={roastLoading}
              className="w-full px-5 py-3 text-sm font-semibold bg-[#B3001B] text-white rounded-2xl shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-60"
            >
              {roastLoading ? 'Roasting pitch...' : 'Roast My Pitch'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 min-h-[280px] sm:min-h-[360px] h-full flex flex-col justify-between">
            {roastResult ? (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-semibold text-[#B3001B] mb-1">The Roast</p>
                  <p className="font-display font-bold text-xl leading-snug text-[#0B0B0B]">
                    "{roastResult.headlineRoast}"
                  </p>
                  <p className="text-xs text-zinc-500 mt-1.5 italic">
                    Whispered tagline: {roastResult.memeTagline}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                  <p className="text-xs font-semibold text-zinc-500 mb-1">Real Blindspot</p>
                  <p className="text-sm text-zinc-700 leading-relaxed">{roastResult.blindspot}</p>
                </div>
                <div className="bg-[#0B0B0B] text-white p-5 rounded-2xl shadow-rupal-dark">
                  <p className="text-xs font-semibold text-[#FF6B7F] mb-1">Investor-Ready Glow-Up</p>
                  <p className="text-sm leading-relaxed text-zinc-100">{roastResult.glowUpPitch}</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                  <p className="text-xs font-semibold text-zinc-500 mb-1">Toughest Follow-Up Question</p>
                  <p className="text-sm font-medium text-[#0B0B0B]">{roastResult.investorQuestion}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onShareToFeed({
                      category: 'pitch',
                      title: roastTitle.trim() || 'Refined pitch after AI Roast',
                      body: roastResult.glowUpPitch,
                      tags: 'Pitch, Feedback',
                    })
                  }
                  className="px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer"
                >
                  Share Glow-Up to Feed
                </button>
              </div>
            ) : (
              <div className="m-auto text-center max-w-sm py-8">
                <p className="font-display font-bold text-base text-[#0B0B0B] mb-1.5">
                  Ready for honest feedback
                </p>
                <p className="text-sm text-zinc-500">
                  Submit a rough one-liner on the left to see the roast, blindspot, and rewritten pitch here.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'mashup' && (
        <section className="grid lg:grid-cols-12 gap-3 sm:gap-7 items-stretch">
          <form onSubmit={handleRunMashup} className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                <h3 className="font-display font-bold text-lg text-[#0B0B0B]">Startup Mashup</h3>
              </div>
              <button
                type="button"
                onClick={handleRandomizeDomains}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:text-[#B3001B] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                Randomize
              </button>
            </div>
            <p className="text-sm text-zinc-600">
              Collide two industries to generate a strangely fundable weekend startup idea.
            </p>
            <div>
              <label htmlFor="domain-a" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                First Domain
              </label>
              <select
                id="domain-a"
                value={domainA}
                onChange={(e) => setDomainA(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none"
              >
                {MASHUP_DOMAINS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="domain-b" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Second Domain
              </label>
              <select
                id="domain-b"
                value={domainB}
                onChange={(e) => setDomainB(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none"
              >
                {MASHUP_DOMAINS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mashup-vibe" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Direction
              </label>
              <select
                id="mashup-vibe"
                value={vibe}
                onChange={(e) => setVibe(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none"
              >
                <option value="bold but surprisingly viable">Bold but surprisingly viable</option>
                <option value="chaotic weekend hackathon project">Weekend hackathon project</option>
                <option value="profitable solo developer micro-SaaS">Solo dev micro-SaaS</option>
                <option value="dead-serious enterprise software">Dead-serious enterprise</option>
              </select>
            </div>
            {mashupError && <p role="alert" className="text-xs text-[#B3001B]">{mashupError}</p>}
            <button
              type="submit"
              disabled={mashupLoading}
              className="w-full px-5 py-3 text-sm font-semibold bg-[#B3001B] text-white rounded-2xl shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-60"
            >
              {mashupLoading ? 'Spinning concept...' : 'Generate Startup Mashup'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 min-h-[280px] sm:min-h-[360px] h-full flex flex-col justify-between">
            {mashupResult ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#B3001B] mb-1 break-words">
                      {domainA} · {domainB}
                    </p>
                    <h4 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B0B0B] break-words">
                      {mashupResult.startupName}
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-zinc-600 sm:text-right max-w-[200px]">
                    {mashupResult.mockValuation}
                  </span>
                </div>
                <p className="text-[15px] text-zinc-700 leading-relaxed">{mashupResult.elevatorPitch}</p>
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                    <p className="text-xs font-semibold text-zinc-500 mb-1">First Paying User</p>
                    <p className="text-[#0B0B0B]">{mashupResult.targetUser}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                    <p className="text-xs font-semibold text-zinc-500 mb-1">Week 1 Milestone</p>
                    <p className="text-[#0B0B0B]">{mashupResult.absurdMilestone}</p>
                  </div>
                </div>
                <div className="bg-[#0B0B0B] text-white p-5 rounded-2xl shadow-rupal-dark text-sm">
                  <p className="text-xs font-semibold text-[#FF6B7F] mb-1">Draft Launch Post</p>
                  <p className="text-zinc-100">{mashupResult.firstPost}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onShareToFeed({
                      category: 'pitch',
                      title: `${mashupResult.startupName}: ${domainA} meets ${domainB}`,
                      body: `${mashupResult.elevatorPitch}\n\nTarget user: ${mashupResult.targetUser}\nWeek 1 milestone: ${mashupResult.absurdMilestone}`,
                      tags: `${domainA}, ${domainB}, AI Mashup`,
                    })
                  }
                  className="px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer"
                >
                  Post Concept to Feed
                </button>
              </div>
            ) : (
              <div className="m-auto text-center max-w-sm py-8">
                <p className="font-display font-bold text-base text-[#0B0B0B] mb-1.5">
                  No blank-page syndrome
                </p>
                <p className="text-sm text-zinc-500">
                  Pick any two sectors and spin a fun concept you can laugh at — or actually build this weekend.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'decode' && (
        <section className="grid lg:grid-cols-12 gap-3 sm:gap-7 items-stretch">
          <form onSubmit={(e) => handleRunDecode(e)} className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
              <h3 className="font-display font-bold text-lg text-[#0B0B0B]">Jargon Decoder</h3>
            </div>
            <p className="text-sm text-zinc-600">
              Translate intimidating VC and engineering buzzwords into plain English with one memorable analogy.
            </p>
            <div>
              <label htmlFor="decode-term" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Term or Phrase
              </label>
              <input
                id="decode-term"
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="e.g. SAFE with MFN clause"
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {JARGON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleRunDecode(undefined, preset)}
                  className="px-3 py-1.5 text-xs font-medium bg-[#F5F5F7] shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white text-zinc-700 rounded-xl transition-all cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="decode-context" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                Where did you hear it? (Optional)
              </label>
              <input
                id="decode-context"
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="e.g. An investor email or backend README"
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
              />
            </div>
            {decodeError && <p role="alert" className="text-xs text-[#B3001B]">{decodeError}</p>}
            <button
              type="submit"
              disabled={decodeLoading}
              className="w-full px-5 py-3 text-sm font-semibold bg-[#B3001B] text-white rounded-2xl shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-60"
            >
              {decodeLoading ? 'Decoding...' : 'Decode Term'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7 min-h-[280px] sm:min-h-[360px] h-full flex flex-col justify-between">
            {decodeResult ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#B3001B] mb-1">Plain English</p>
                  <p className="text-[15px] leading-relaxed text-[#0B0B0B] font-medium">
                    {decodeResult.plainEnglish}
                  </p>
                </div>
                <div className="bg-[#F5F5F7] p-5 rounded-2xl">
                  <p className="text-xs font-semibold text-zinc-500 mb-1">Everyday Analogy</p>
                  <p className="text-sm text-zinc-700 leading-relaxed">{decodeResult.analogy}</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                    <p className="text-xs font-semibold text-zinc-500 mb-1">Say This at Demo Day</p>
                    <p className="text-[#0B0B0B] italic">"{decodeResult.demoDayLine}"</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F5F5F7]">
                    <p className="text-xs font-semibold text-zinc-500 mb-1">Rookie Mistake</p>
                    <p className="text-zinc-700">{decodeResult.rookieMistake}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="m-auto text-center max-w-sm py-8">
                <p className="font-display font-bold text-base text-[#0B0B0B] mb-1.5">
                  No dumb questions on Core Joint
                </p>
                <p className="text-sm text-zinc-500">
                  Pick a quick preset or paste any term you pretended to understand in a meeting.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Saved Lab History */}
      <section className="space-y-4">
        <h3 className="font-display font-bold text-base text-[#0B0B0B]">
          Recent Lab Creations
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-zinc-500 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6">
            Run any AI Lab tool above to save creations here.
          </p>
        ) : (
          <div className="space-y-3">
            {history.map((item) => (
              <div key={item.outputId} className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-5 flex items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1">
                    <span className="font-semibold text-[#B3001B] capitalize">{item.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeTime(item.createdAtMs)}</span>
                  </div>
                  <p className="font-display font-bold text-sm text-[#0B0B0B]">{item.title}</p>
                  <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{item.resultSummary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteOutput(item.outputId)}
                  aria-label={`Delete saved item ${item.title}`}
                  className="p-2 rounded-xl bg-[#F5F5F7] text-zinc-500 hover:text-[#B3001B] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
