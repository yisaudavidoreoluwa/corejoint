import { useState } from 'react';
import {
  Check,
  Handshake,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { validatePartnerInquiry } from '../utils/platformLogic';
import type { MemberProfile, PartnerPlan } from '../types/platform';

interface MonetizationViewProps {
  currentUser: MemberProfile;
  userEmail: string;
  isSignedIn: boolean;
  onSubmitInquiry: (payload: {
    contactName: string;
    contactEmail: string;
    companyName: string;
    plan: PartnerPlan;
    message: string;
  }) => Promise<void>;
  onOpenAuth: () => void;
}

const TIERS: Array<{
  id: 'free' | PartnerPlan;
  name: string;
  price: string;
  period: string;
  summary: string;
  perks: string[];
  accent?: boolean;
}> = [
  {
    id: 'free',
    name: 'Core Member',
    price: '$0',
    period: 'forever',
    summary: 'Everything essential for productive, positive connections.',
    perks: [
      'Endless community feed & pitch browsing',
      'Unlimited direct messaging & file sharing',
      'Founder, Investor & Beginner networking',
      'Zero intrusive popups or forced upgrades',
    ],
  },
  {
    id: 'founder_studio',
    name: 'Founder Studio',
    price: '$19',
    period: '/month',
    summary: 'Optional boost tools for founders actively raising or launching.',
    perks: [
      'Featured pitch badge in Pitch Deck Directory',
      'Expanded AI Roast & investor rewrite sessions',
      'Early access to investor office hours',
      'Priority verification review',
    ],
    accent: true,
  },
  {
    id: 'investor_syndicate',
    name: 'Investor Syndicate',
    price: '$49',
    period: '/month',
    summary: 'Structured deal flow tools for angels, scouts, and funds.',
    perks: [
      'Curated weekly thesis-matched startup digest',
      'Direct warm-intro desk from Rupal team',
      'Verified Investor credential on profile',
      'Exportable diligence shortlist',
    ],
  },
  {
    id: 'ecosystem_sponsor',
    name: 'Ecosystem Sponsor',
    price: 'Custom',
    period: 'per month',
    summary: 'Transparent, respectful placement for tools builders genuinely use.',
    perks: [
      'Single clearly labeled "Sponsored · Partner" card',
      'Never interrupts posts, chat, or onboarding',
      'Co-hosted beginner builder workshops',
      'Direct brand link managed in Admin console',
    ],
  },
];

export function MonetizationView({
  currentUser,
  userEmail,
  isSignedIn,
  onSubmitInquiry,
  onOpenAuth,
}: MonetizationViewProps) {
  const [selectedPlan, setSelectedPlan] = useState<PartnerPlan>('founder_studio');
  const [contactName, setContactName] = useState(currentUser.displayName);
  const [contactEmail, setContactEmail] = useState(userEmail || '');
  const [companyName, setCompanyName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    const check = validatePartnerInquiry({
      contactName,
      contactEmail,
      plan: selectedPlan,
      message,
    });
    if (!check.ok) {
      setError(check.error || 'Please review your inquiry.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmitInquiry({
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        companyName: companyName.trim(),
        plan: selectedPlan,
        message: message.trim(),
      });
      setSubmitted(true);
      setMessage('');
      setCompanyName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send inquiry right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-[#0B0B0B] text-white rounded-3xl shadow-rupal-lg p-4 sm:p-10 space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-300">
          <ShieldCheck className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
          <span>Rupal Technologies Limited · Sustainable Revenue Model</span>
        </div>
        <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight">
          Built to stay productive, never inconvenient.
        </h1>
        <p className="text-sm sm:text-base text-zinc-300 max-w-[65ch] leading-relaxed">
          Core Joint stays free for founders, investors, entrepreneurs, and beginners connecting for the first time. Optional Pro memberships and transparent partner placements fund Rupal Technologies Limited without popups, paywalled messaging, or feed interruptions.
        </p>
      </section>

      {/* Tiers Grid */}
      <section className="grid sm:grid-cols-2 gap-4">
        {TIERS.map((tier) => {
          const isSelected = tier.id !== 'free' && selectedPlan === tier.id;
          return (
            <div
              key={tier.id}
              className={`rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-5 transition-all ${
                tier.accent
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-lg'
                  : 'bg-white text-[#0B0B0B] shadow-rupal-sm hover:shadow-rupal-md'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-lg">{tier.name}</span>
                  {tier.accent && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#B3001B] text-white text-[10px] font-bold">
                      Optional Pro
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-display font-extrabold text-3xl tabular-nums">{tier.price}</span>
                  <span className={`text-xs ${tier.accent ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {tier.period}
                  </span>
                </div>
                <p className={`text-xs leading-relaxed ${tier.accent ? 'text-zinc-300' : 'text-zinc-600'}`}>
                  {tier.summary}
                </p>
                <ul className="space-y-2 pt-2">
                  {tier.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-xs">
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          tier.accent ? 'text-[#B3001B]' : 'text-[#B3001B]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className={tier.accent ? 'text-zinc-200' : 'text-zinc-700'}>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {tier.id === 'free' ? (
                <div className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 text-center">
                  Included for every member
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan(tier.id as PartnerPlan);
                    setSubmitted(false);
                    document.getElementById('partner-inquiry-form')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    tier.accent
                      ? 'bg-[#B3001B] text-white shadow-rupal-crimson hover:bg-[#900016]'
                      : isSelected
                        ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                        : 'bg-[#F5F5F7] text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white'
                  }`}
                >
                  Request {tier.name}
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Inquiry Form */}
      <section
        id="partner-inquiry-form"
        className="bg-white rounded-3xl shadow-rupal-md p-4 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-xl text-[#0B0B0B] flex items-center gap-2">
              <Handshake className="w-5 h-5 text-[#B3001B]" aria-hidden="true" />
              Partner & Early-Access Request
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Requests go straight to the Rupal Technologies Limited admin console. No payment card is charged here.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
            <Sparkles className="w-3.5 h-3.5 text-[#B3001B]" aria-hidden="true" />
            <span>Human-reviewed</span>
          </div>
        </div>

        {submitted ? (
          <div className="p-5 rounded-2xl bg-[#FDF2F4] text-sm text-[#0B0B0B] space-y-2">
            <p className="font-display font-bold text-[#B3001B] flex items-center gap-2">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
              Request received
            </p>
            <p className="text-xs text-zinc-700 leading-relaxed">
              Thank you! Our team at Rupal Technologies Limited will review your request and follow up by email.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-1 px-4 py-2 rounded-xl bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs cursor-pointer"
            >
              Submit another inquiry
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 bg-[#F5F5F7] rounded-2xl">
              {([
                ['founder_studio', 'Founder Studio'],
                ['investor_syndicate', 'Investor Syndicate'],
                ['ecosystem_sponsor', 'Ecosystem Sponsor'],
              ] as Array<[PartnerPlan, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedPlan(id)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    selectedPlan === id ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#0B0B0B]">Your Name</span>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#0B0B0B]">Email</span>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#0B0B0B]">Company (optional)</span>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Startup or fund name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#0B0B0B]">Tell us what you are looking for</span>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your stage, campaign goals, or sponsorship timeline..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs resize-none"
              />
            </label>

            {error && <p role="alert" className="text-xs font-medium text-[#B3001B]">{error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-zinc-500">
                {isSignedIn
                  ? 'Signed in — submits directly to Rupal Admin Console.'
                  : 'Sign in first so we can tie this inquiry to your verified account.'}
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Sending...' : isSignedIn ? 'Send Request' : 'Sign In & Request'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
