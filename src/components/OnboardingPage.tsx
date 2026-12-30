import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Handshake,
  Rocket,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { GENERATED_ASSETS } from '../data/seedData';
import type { OnboardingPreferences, UserRole } from '../types/platform';

interface OnboardingPageProps {
  initialRole?: UserRole;
  initialInterests?: string[];
  onFinishToFeed: (prefs: OnboardingPreferences) => void;
  onFinishToAuth: (prefs: OnboardingPreferences) => void;
  onSkip: () => void;
}

const PERSONA_OPTIONS: {
  id: string;
  role: UserRole;
  title: string;
  subtitle: string;
  icon: typeof Rocket;
}[] = [
  {
    id: 'founder',
    role: 'founder',
    title: 'Startup Founder',
    subtitle: 'Pitch ideas, seek co-builders, and structure joint ventures.',
    icon: Rocket,
  },
  {
    id: 'developer',
    role: 'founder',
    title: 'Developer & Builder',
    subtitle: 'Ship products, swap code feedback, and earn equity or rev-share.',
    icon: Code2,
  },
  {
    id: 'investor',
    role: 'investor',
    title: 'Investor & Capital Partner',
    subtitle: 'Discover high-signal teams, pool capital, and share theses.',
    icon: TrendingUp,
  },
  {
    id: 'beginner',
    role: 'beginner',
    title: 'Tech Beginner',
    subtitle: 'Learn by doing, decode jargon, and join real build teams.',
    icon: Sparkles,
  },
];

const FOCUS_TRACKS = [
  'Joint Ventures',
  'Wealth Pools',
  'SaaS & DevTools',
  'Fintech & Payments',
  'AI & Automation',
  'Co-Founder Search',
  'Hardware & Climate',
  'First Product',
];

const HIGHLIGHTS = [
  {
    icon: Handshake,
    title: 'Built for collaboration',
    copy: 'Back promising builds, raise your hand to co-build, and start wealth-joint conversations directly.',
  },
  {
    icon: Users,
    title: 'Real builders first',
    copy: 'Developers, founders, investors, and tech beginners share live progress, pitches, and candid feedback.',
  },
  {
    icon: Sparkles,
    title: 'AI tools built in',
    copy: 'Sharpen pitches with AI Roast, spin new startup mashups, and decode investor jargon in seconds.',
  },
];

export function OnboardingPage({
  initialRole = 'founder',
  initialInterests = ['Joint Ventures', 'SaaS & DevTools'],
  onFinishToFeed,
  onFinishToAuth,
  onSkip,
}: OnboardingPageProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(() => {
    if (initialRole === 'investor') return 'investor';
    if (initialRole === 'beginner') return 'beginner';
    return 'founder';
  });
  const [selectedInterests, setSelectedInterests] = useState<string[]>(initialInterests);

  const selectedPersona =
    PERSONA_OPTIONS.find((p) => p.id === selectedPersonaId) || PERSONA_OPTIONS[0];

  const toggleInterest = (topic: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(topic)) return prev.filter((item) => item !== topic);
      if (prev.length >= 4) return [...prev.slice(1), topic];
      return [...prev, topic];
    });
  };

  const buildPrefs = (): OnboardingPreferences => ({
    completed: true,
    role: selectedPersona.role,
    personaLabel: selectedPersona.title,
    interests: selectedInterests.length > 0 ? selectedInterests : ['Joint Ventures'],
  });

  return (
    <div className="min-h-screen w-full bg-[#F5F5F7] text-[#0B0B0B] flex flex-col justify-between p-3 sm:p-8">
      {/* Header */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-3 py-1 sm:py-0">
        <BrandMark showSubline />
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="pill" label="Install" />
          <button
            type="button"
            onClick={onSkip}
            className="px-4 py-2 rounded-full bg-white text-xs font-semibold text-zinc-600 shadow-rupal-xs hover:text-[#0B0B0B] hover:shadow-rupal-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Skip to space
          </button>
        </div>
      </header>

      {/* Main Borderless Elevated Onboarding Card */}
      <main className="w-full max-w-6xl mx-auto my-3 sm:my-8 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-lg overflow-hidden grid lg:grid-cols-12 items-stretch flex-1 sm:flex-none">
        {/* Left Brand Editorial Panel */}
        <section className="relative hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B0B0B] text-white p-10 xl:p-12 overflow-hidden">
          <img
            src={GENERATED_ASSETS.featuredPitchStudio}
            alt="Developers, founders, and investors working together"
            className="absolute inset-0 w-full h-full object-cover opacity-28 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B] via-[#0B0B0B]/82 to-[#0B0B0B]/55 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between text-xs">
            <span className="font-semibold tracking-[0.14em] uppercase text-[#FF6B7F]">
              Core Joint
            </span>
            <span className="text-zinc-400 tabular-nums">
              Step {step + 1} of 3
            </span>
          </div>

          <div className="relative z-10 space-y-5 py-8">
            <h1 className="font-display font-extrabold text-3xl xl:text-4xl leading-[1.08] tracking-tight text-white text-balance">
              Build products, ventures & shared wealth <span className="text-[#FF6B7F]">together.</span>
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed max-w-sm">
              Core Joint is a living workspace for developers, entrepreneurs, founders, investors, and tech beginners to collaborate directly — not a passive news feed.
            </p>
            <div className="pt-2 space-y-2.5 text-xs text-zinc-300">
              <p>Joint ventures · Co-founder matching · Live pitch critiques</p>
              <p className="text-zinc-400">Built and developed by Rupal Technologies Limited.</p>
            </div>
          </div>

          {/* Step progress rail */}
          <div className="relative z-10 flex items-center gap-2" aria-hidden="true">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === step
                    ? 'w-10 bg-[#B3001B]'
                    : idx < step
                      ? 'w-6 bg-white/70'
                      : 'w-6 bg-white/20'
                }`}
              />
            ))}
          </div>
        </section>

        {/* Right Interactive Onboarding Content */}
        <section className="lg:col-span-7 px-4 py-6 sm:p-10 lg:p-12 flex flex-col justify-between bg-white">
          {/* Mobile step bar */}
          <div className="flex lg:hidden items-center justify-between mb-5">
            <span className="text-xs font-semibold text-[#B3001B] tabular-nums">
              Step {step + 1} of 3
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === step
                      ? 'w-8 bg-[#B3001B]'
                      : idx < step
                        ? 'w-4 bg-[#0B0B0B]'
                        : 'w-4 bg-zinc-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center max-w-xl w-full mx-auto">
            {step === 0 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#B3001B]">
                    Welcome to Core Joint
                  </p>
                  <h2 className="font-display font-extrabold text-2xl sm:text-4xl leading-tight tracking-tight text-[#0B0B0B] text-balance">
                    A home for builders, founders, investors & wealth partners
                  </h2>
                  <p className="text-sm sm:text-[15px] text-zinc-600 leading-relaxed">
                    Share what you are shipping, back high-potential ventures, find technical or business co-founders, and grow from beginner to founder in one interactive space.
                  </p>
                </div>

                <div className="space-y-3">
                  {HIGHLIGHTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F5F5F7]"
                      >
                        <span className="w-10 h-10 rounded-xl bg-[#0B0B0B] text-white flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-[#FF6B7F]" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-sm text-[#0B0B0B]">
                            {item.title}
                          </h3>
                          <p className="text-xs text-zinc-600 leading-relaxed mt-0.5">
                            {item.copy}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B0B0B]">
                    How are you joining?
                  </h2>
                  <p className="text-sm text-zinc-600">
                    We tailor prompts, matches, and community highlights to what you want to build.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {PERSONA_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = selectedPersonaId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setSelectedPersonaId(option.id)}
                        aria-pressed={active}
                        className={`text-left p-4 rounded-2xl transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                          active
                            ? 'bg-[#0B0B0B] text-white shadow-rupal-dark'
                            : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <Icon
                            className={`w-4 h-4 ${active ? 'text-[#FF6B7F]' : 'text-[#B3001B]'}`}
                            aria-hidden="true"
                          />
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center ${
                              active ? 'bg-[#B3001B] text-white' : 'bg-white shadow-rupal-xs'
                            }`}
                            aria-hidden="true"
                          >
                            {active && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                        <div>
                          <span className="block font-display font-bold text-sm">
                            {option.title}
                          </span>
                          <span
                            className={`block text-xs mt-1 leading-snug ${
                              active ? 'text-zinc-300' : 'text-zinc-600'
                            }`}
                          >
                            {option.subtitle}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#0B0B0B]">
                      Pick up to 4 focus areas
                    </p>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {selectedInterests.length} selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {FOCUS_TRACKS.map((topic) => {
                      const active = selectedInterests.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => toggleInterest(topic)}
                          aria-pressed={active}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                              : 'bg-[#F5F5F7] text-zinc-700 hover:text-[#0B0B0B]'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#B3001B]">
                    Space Personalized
                  </p>
                  <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B0B0B] text-balance">
                    You’re set to build with Core Joint
                  </h2>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    Sign in or create an account to publish live updates, vote on community polls, back joint ventures, and connect in real time across devices.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#F5F5F7] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-500">Joining as</span>
                    <span className="font-display font-bold text-sm text-[#0B0B0B]">
                      {selectedPersona.title}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-zinc-500 shrink-0">Focus tracks</span>
                    <span className="text-xs font-semibold text-[#B3001B] text-right">
                      {(selectedInterests.length > 0 ? selectedInterests : ['Joint Ventures']).join(' · ')}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onFinishToAuth(buildPrefs())}
                    className="w-full h-12 inline-flex items-center justify-center gap-2 px-5 rounded-2xl bg-[#B3001B] text-white text-sm font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer"
                  >
                    <span>Create Account / Sign In</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onFinishToFeed(buildPrefs())}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-dark hover:bg-zinc-800 transition-all cursor-pointer"
                  >
                    <span>Enter Live Space as Guest</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Step Navigation Footer */}
          {step < 2 && (
            <div className="max-w-xl w-full mx-auto pt-8 flex items-center justify-between gap-3">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep((prev) => (prev > 0 ? ((prev - 1) as 0 | 1 | 2) : prev))}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:shadow-rupal-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onFinishToAuth(buildPrefs())}
                  className="text-xs font-semibold text-zinc-600 hover:text-[#B3001B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="sm:hidden">Have an account? Sign in</span>
                  <span className="hidden sm:inline">Already have an account? Sign in</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setStep((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev))}
                className="inline-flex items-center gap-1.5 px-5 sm:px-6 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{step === 0 ? 'Get Started' : 'Continue'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="max-w-xl w-full mx-auto pt-6 flex items-center justify-start">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-700 hover:text-[#0B0B0B] transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Adjust role & focus</span>
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto text-center text-[11px] text-zinc-500 pt-1">
        Core Joint · Built and developed by Rupal Technologies Limited
      </footer>
    </div>
  );
}
