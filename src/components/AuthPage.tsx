import { useState } from 'react';
import {
  Check,
  Code2,
  Globe2,
  Handshake,
  Lightbulb,
  Mail,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { GlobalAuthGuide } from './GlobalAuthGuide';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { GENERATED_ASSETS } from '../data/seedData';
import type { ThemeMode, UserRole } from '../types/platform';

interface AuthPageProps {
  isConfigured: boolean;
  initialRole?: UserRole;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onGoogleSignIn: (preferredRole: UserRole) => Promise<void>;
  onEmailSignIn: (email: string, password: string, preferredRole: UserRole) => Promise<void>;
  onEmailSignUp: (
    name: string,
    email: string,
    password: string,
    preferredRole: UserRole,
  ) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onOpenOnboarding?: () => void;
}

const ROLE_OPTIONS: {
  value: UserRole;
  title: string;
  summary: string;
}[] = [
  {
    value: 'founder',
    title: 'Startup Founder / Developer',
    summary: 'Ship products, pitch joint ventures, and get candid peer feedback.',
  },
  {
    value: 'investor',
    title: 'Investor / Capital Partner',
    summary: 'Back builders early, join wealth-joint pools, and share theses.',
  },
  {
    value: 'beginner',
    title: 'Tech Beginner',
    summary: 'Ask plain-English questions, decode jargon, and team up on first builds.',
  },
];

const PLATFORM_PILLARS = [
  { icon: Handshake, label: 'Direct founder, dev & investor collaboration' },
  { icon: Code2, label: 'Live discussions, reactions & co-builder replies' },
  { icon: Lightbulb, label: 'AI Pitch Roast, Mashups & Jargon Decoder' },
  { icon: TrendingUp, label: 'Personalized feed tuned to your interests' },
];

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to complete authentication.';
  const lower = raw.toLowerCase();
  if (lower.includes('popup-closed')) return '';
  if (lower.includes('invalid-credential') || lower.includes('wrong-password') || lower.includes('user-not-found')) {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (lower.includes('email-already-in-use')) {
    return 'That email already has an account. Switch to Sign In to continue.';
  }
  if (lower.includes('weak-password')) {
    return 'Choose a password with at least 6 characters.';
  }
  if (lower.includes('invalid-email')) {
    return 'Enter a valid email address.';
  }
  if (lower.includes('unauthorized-domain')) {
    return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'this site'}) is not authorized in Firebase Auth. Add it under Firebase Console > Authentication > Settings > Authorized domains.`;
  }
  if (lower.includes('popup-blocked')) {
    return 'Sign-in popup was blocked by your browser. Allow popups for this site or use Email sign-in below.';
  }
  if (lower.includes('network-request-failed')) {
    return 'Network error while connecting to Firebase Auth. Check your connection and try again.';
  }
  if (lower.includes('api-key-not-valid') || lower.includes('invalid-api-key')) {
    return 'Firebase API key is invalid or restricted for this domain. Check your VITE_FIREBASE_API_KEY and Google Cloud key referrer restrictions.';
  }
  if (lower.includes('operation-not-allowed')) {
    return 'Email sign-in is not enabled on this project yet. Use Google sign-in above.';
  }
  return raw;
}

export function AuthPage({
  isConfigured,
  initialRole = 'founder',
  theme,
  onToggleTheme,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  onOpenOnboarding,
}: AuthPageProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [showGlobalGuide, setShowGlobalGuide] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleGoogle = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      await onGoogleSignIn(selectedRole);
    } catch (err) {
      const friendly = formatAuthError(err);
      if (friendly) setErrorMsg(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (showResetForm) {
      if (!email.trim().includes('@')) {
        setErrorMsg('Enter the email address for your account.');
        return;
      }
      setSubmitting(true);
      try {
        await onResetPassword(email);
        setSuccessMsg('Password reset link sent. Check your inbox and spam folder.');
      } catch (err) {
        const friendly = formatAuthError(err);
        if (friendly) setErrorMsg(friendly);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (authMode === 'signup' && fullName.trim().length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.trim().includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      if (authMode === 'signin') {
        await onEmailSignIn(email, password, selectedRole);
      } else {
        await onEmailSignUp(fullName, email, password, selectedRole);
      }
    } catch (err) {
      const friendly = formatAuthError(err);
      if (friendly) setErrorMsg(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F5F7] text-[#0B0B0B] flex flex-col justify-between p-3 sm:p-8">
      {/* Top Bar */}
      <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-2 py-1 sm:py-0">
        <BrandMark showSubline />
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="pill" label="Install" />
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="icon" />
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white shadow-rupal-xs text-xs font-semibold text-zinc-600 hover:text-[#0B0B0B] hover:shadow-rupal-sm transition-all cursor-pointer"
            >
              <span>Intro tour</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating Borderless Split Card */}
      <div className="w-full max-w-6xl mx-auto my-3 sm:my-8 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-lg overflow-hidden grid lg:grid-cols-12 items-stretch flex-1 sm:flex-none">
        {/* Left Brand Showcase — Deep Black (#0B0B0B) */}
        <section className="relative hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#0B0B0B] text-white p-12 overflow-hidden">
          <img
            src={GENERATED_ASSETS.featuredPitchStudio}
            alt="Founders, developers, and investors collaborating in a modern studio"
            className="absolute inset-0 w-full h-full object-cover opacity-28 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B] via-[#0B0B0B]/80 to-[#0B0B0B]/55 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-[0.18em] text-[#FF6B7F]">
              Core Joint
            </span>
            <span className="text-zinc-400">
              Build · Connect · Grow Wealth
            </span>
          </div>

          <div className="relative z-10 max-w-md space-y-6 py-10">
            <h1 className="font-display font-extrabold text-4xl xl:text-5xl leading-[1.08] tracking-tight text-white text-balance">
              Building Tomorrow. <span className="text-[#FF6B7F]">Today.</span>
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Your dedicated workspace where developers, entrepreneurs, founders, investors, and tech beginners build ventures, share opportunities, and collaborate in real time.
            </p>

            <ul className="space-y-3 pt-2">
              {PLATFORM_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label} className="flex items-center gap-3 text-sm text-zinc-200">
                    <span className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#FF6B7F]" aria-hidden="true" />
                    </span>
                    <span>{item.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="relative z-10 text-xs text-zinc-400">
            Built and developed by Rupal Technologies Limited.
          </p>
        </section>

        {/* Right Authentication Form Panel — Premium White (#FFFFFF) */}
        <section className="lg:col-span-6 px-4 py-6 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
          <div className="w-full max-w-md mx-auto space-y-5">
            {/* Sign In / Sign Up Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#F5F5F7] rounded-2xl shadow-rupal-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setErrorMsg('');
                }}
                aria-pressed={authMode === 'signin'}
                className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  authMode === 'signin'
                    ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                    : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMsg('');
                }}
                aria-pressed={authMode === 'signup'}
                className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                    : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B0B0B]">
                {authMode === 'signin' ? 'Welcome back' : 'Join Core Joint'}
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {authMode === 'signin'
                  ? 'Sign in to join founder discussions, share updates, and message builders directly.'
                  : 'Create your member profile in seconds. Pick your primary role below.'}
              </p>
            </div>

            {/* Role Selection */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-[#0B0B0B]">
                {authMode === 'signup' ? 'Choose your role' : 'Default role (for new accounts)'}
              </legend>
              <div className="space-y-2">
                {ROLE_OPTIONS.map((option) => {
                  const selected = selectedRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSelectedRole(option.value)}
                      aria-pressed={selected}
                      className={`w-full text-left px-4 py-3 rounded-2xl transition-all flex items-start justify-between gap-3 cursor-pointer ${
                        selected
                          ? 'bg-[#0B0B0B] text-white shadow-rupal-dark'
                          : 'bg-[#F5F5F7] text-[#0B0B0B] hover:shadow-rupal-xs'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block font-display font-bold text-sm">
                          {option.title}
                        </span>
                        <span
                          className={`block text-xs mt-0.5 leading-snug ${
                            selected ? 'text-zinc-300' : 'text-zinc-500'
                          }`}
                        >
                          {option.summary}
                        </span>
                      </span>
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${
                          selected
                            ? 'bg-[#B3001B] text-white'
                            : 'bg-white shadow-rupal-xs'
                        }`}
                        aria-hidden="true"
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {!isConfigured && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-[#FDF2F4] text-xs text-[#B3001B] leading-relaxed shadow-rupal-xs"
              >
                Firebase configuration is missing in this environment. Add your <span className="font-mono">VITE_FIREBASE_*</span> variables or local <span className="font-mono">firebase-applet-config.json</span> to enable authentication.
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-[#FDF2F4] text-xs text-[#B3001B] leading-relaxed shadow-rupal-xs"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="p-3.5 rounded-2xl bg-emerald-50 text-xs text-emerald-700 leading-relaxed shadow-rupal-xs"
              >
                {successMsg}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={submitting || !isConfigured}
                className="w-full h-12 inline-flex items-center justify-center gap-2.5 px-5 rounded-2xl bg-[#B3001B] text-white text-sm font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.4-.04-.79-.23-1.18Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.88"
                    d="M12.17 22c2.65 0 4.88-.88 6.51-2.38l-3.17-2.48c-.88.59-2.01.94-3.34.94-2.56 0-4.74-1.73-5.51-4.06H3.38v2.56A9.83 9.83 0 0 0 12.17 22Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.72"
                    d="M6.66 14.02A5.9 5.9 0 0 1 6.35 12c0-.7.12-1.38.31-2.02V7.42H3.38A9.83 9.83 0 0 0 2.34 12c0 1.59.38 3.09 1.04 4.58l3.28-2.56Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.95"
                    d="M12.17 5.92c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 2.98 14.82 2 12.17 2 8.33 2 5 4.2 3.38 7.42l3.28 2.56c.77-2.33 2.95-4.06 5.51-4.06Z"
                  />
                </svg>
                <span>
                  {submitting
                    ? 'Connecting...'
                    : authMode === 'signin'
                      ? 'Continue with Google'
                      : 'Sign Up with Google'}
                </span>
              </button>

              {/* Expandable Email & Password Form */}
              {!showEmailForm ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowEmailForm(true);
                    setShowResetForm(false);
                  }}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-2xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:shadow-rupal-xs transition-all cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{authMode === 'signin' ? 'Sign in with Email' : 'Sign up with Email'}</span>
                </button>
              ) : (
                <form
                  onSubmit={handleEmailSubmit}
                  className="p-4 rounded-2xl bg-[#F5F5F7] space-y-2.5"
                >
                  {!showResetForm && authMode === 'signup' && (
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      aria-label="Full name"
                      autoComplete="name"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white text-[#0B0B0B] placeholder:text-zinc-400 shadow-rupal-xs outline-none"
                    />
                  )}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    aria-label="Email address"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white text-[#0B0B0B] placeholder:text-zinc-400 shadow-rupal-xs outline-none"
                  />
                  {!showResetForm && (
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (6+ characters)"
                      aria-label="Password"
                      autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white text-[#0B0B0B] placeholder:text-zinc-400 shadow-rupal-xs outline-none"
                    />
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={submitting || !isConfigured}
                      className="flex-1 h-10 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-sm hover:bg-[#B3001B] transition-all cursor-pointer disabled:opacity-50"
                    >
                      {submitting
                        ? 'Please wait...'
                        : showResetForm
                          ? 'Send Reset Link'
                          : authMode === 'signin'
                            ? 'Sign In'
                            : 'Create Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmailForm(false);
                        setShowResetForm(false);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="px-3.5 h-10 rounded-xl bg-white text-xs font-semibold text-zinc-600 shadow-rupal-xs hover:text-[#0B0B0B] cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetForm((prev) => !prev);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="w-full text-center text-[11px] font-semibold text-[#B3001B] hover:underline pt-0.5 cursor-pointer"
                    >
                      {showResetForm ? 'Back to password sign-in' : 'Forgot password?'}
                    </button>
                  )}
                </form>
              )}

              <button
                type="button"
                onClick={() => setShowGlobalGuide(true)}
                data-testid="open-global-auth-guide-btn"
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-2xl text-[11px] font-semibold text-zinc-600 hover:text-[#0B0B0B] transition-all cursor-pointer"
              >
                <Globe2 className="w-3.5 h-3.5 text-[#B3001B]" aria-hidden="true" />
                <span>Global sign-in setup guide</span>
              </button>
            </div>

            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#F5F5F7] text-[11px] text-zinc-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#0B0B0B] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Verified member sign-in is required to protect every post, comment, message, and connection. Your email stays private and is never shown publicly.
              </p>
            </div>
          </div>
        </section>
      </div>

      <p className="w-full max-w-6xl mx-auto text-center text-[11px] text-zinc-500 pt-1">
        Core Joint · Built and developed by Rupal Technologies Limited
      </p>

      {showGlobalGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Global authentication setup guide"
          onClick={() => setShowGlobalGuide(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-rupal-lg sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B0B0B]">
                  Global Authentication Setup
                </h2>
                <p className="text-xs text-[#71717A]">
                  Enable seamless Google & Email sign-in across every domain worldwide.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGlobalGuide(false)}
                aria-label="Close setup guide"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F5F7] text-[#52525B] hover:text-[#0B0B0B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <GlobalAuthGuide compact />
          </div>
        </div>
      )}
    </div>
  );
}
