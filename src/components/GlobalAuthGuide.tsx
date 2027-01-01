import { useState } from 'react';
import { Check, CheckCircle2, Copy, Globe2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { isFirebaseConfigured } from '../lib/firebase';

interface GlobalAuthGuideProps {
  compact?: boolean;
}

const REQUIRED_ENV_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID',
  'VITE_API_BASE_URL',
];

const SETUP_STEPS = [
  {
    id: 'domains',
    title: 'Authorize your global domains in Firebase',
    detail:
      'Open Firebase Console -> Authentication -> Settings -> Authorized domains. Add localhost, your Vercel/Netlify production domain, and any custom domain (for example corejoint.com and www.corejoint.com).',
    icon: Globe2,
  },
  {
    id: 'providers',
    title: 'Enable Google Sign-In & Email/Password',
    detail:
      'Go to Firebase Console -> Authentication -> Sign-in method. Enable both Google (set public project name "Core Joint" and support email rupalinvestor@gmail.com) and Email/Password.',
    icon: ShieldCheck,
  },
  {
    id: 'consent',
    title: 'Publish Google OAuth consent screen',
    detail:
      'In Google Cloud Console -> APIs & Services -> OAuth consent screen, fill out App Name, Support Email, and Authorized Domains, then click "Publish App" so anyone worldwide can sign in instead of test users only.',
    icon: CheckCircle2,
  },
  {
    id: 'apikey',
    title: 'Allow production HTTP referrers on API key',
    detail:
      'In Google Cloud Console -> APIs & Services -> Credentials, open your browser API key and allow HTTP referrers for every deployed domain (e.g. https://*.vercel.app/* and https://your-domain.com/*).',
    icon: KeyRound,
  },
  {
    id: 'emails',
    title: 'Verify email & password reset templates',
    detail:
      'In Firebase Console -> Authentication -> Templates, customize Email address verification and Password reset templates and confirm the action URL matches your live domain.',
    icon: Mail,
  },
];

export function GlobalAuthGuide({ compact = false }: GlobalAuthGuideProps) {
  const [copiedHost, setCopiedHost] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const copyText = async (value: string, target: 'host' | 'env') => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'host') {
        setCopiedHost(true);
        setTimeout(() => setCopiedHost(false), 1800);
      } else {
        setCopiedEnv(true);
        setTimeout(() => setCopiedEnv(false), 1800);
      }
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  return (
    <div
      data-testid="global-auth-guide"
      className={compact ? 'space-y-4' : 'space-y-6'}
    >
      <div className="rounded-2xl bg-[#F5F5F7] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B3001B]">
              Global Authentication Checklist
            </p>
            <h3 className="mt-1 text-base font-extrabold text-[#0B0B0B] sm:text-lg">
              {isFirebaseConfigured
                ? 'Firebase Auth is connected — complete these 5 steps for worldwide access'
                : 'Connect Firebase credentials and authorize domains for global sign-in'}
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              isFirebaseConfigured
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isFirebaseConfigured ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isFirebaseConfigured ? 'Auth SDK Active' : 'Config Needed'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-rupal-xs">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#71717A]">
              Current Domain to Authorize
            </p>
            <p className="truncate font-mono text-xs font-medium text-[#0B0B0B]">
              {currentHost}
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(currentHost, 'host')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0B0B0B] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#B3001B]"
          >
            {copiedHost ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedHost ? 'Copied' : 'Copy domain'}
          </button>
        </div>
      </div>

      <ol className="space-y-3">
        {SETUP_STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <li
              key={step.id}
              className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-rupal-xs"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#B3001B]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#0B0B0B]">
                  {index + 1}. {step.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B] sm:text-sm">
                  {step.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="rounded-2xl bg-white p-4 shadow-rupal-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-[#0B0B0B]">
              Production Environment Variables
            </p>
            <p className="text-xs text-[#71717A]">
              Add these in Vercel / Netlify / hosting settings so authentication works globally.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(REQUIRED_ENV_VARS.join('\n'), 'env')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#0B0B0B] transition hover:bg-[#EBEBF0]"
          >
            {copiedEnv ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedEnv ? 'Copied list' : 'Copy keys'}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {REQUIRED_ENV_VARS.map((envName) => (
            <code
              key={envName}
              className="rounded-lg bg-[#F5F5F7] px-2.5 py-1 font-mono text-[11px] font-medium text-[#0B0B0B]"
            >
              {envName}
            </code>
          ))}
        </div>
      </div>
    </div>
  );
}
