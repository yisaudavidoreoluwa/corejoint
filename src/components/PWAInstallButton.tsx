import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Monitor, Share2, Smartphone, Tablet, X } from 'lucide-react';
import { usePWAInstall, type InstallPlatform } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'pill';
  label?: string;
}

const GUIDE_CONTENT: Record<
  InstallPlatform,
  { title: string; subtitle: string; steps: string[] }
> = {
  ios: {
    title: 'Install on iPhone & iPad',
    subtitle: 'Add Core Joint to your Home Screen for full-screen app access.',
    steps: [
      'Open Core Joint in Safari on your iPhone or iPad.',
      'Tap the Share button in the browser toolbar.',
      'Scroll down and choose “Add to Home Screen”.',
      'Tap “Add” in the top corner to launch like a native app.',
    ],
  },
  android: {
    title: 'Install on Android',
    subtitle: 'Put Core Joint right on your home screen or app drawer.',
    steps: [
      'Tap the menu icon (three dots) in Chrome, Edge, or Samsung Internet.',
      'Select “Install app” or “Add to Home screen”.',
      'Confirm “Install” to download Core Joint onto your device.',
    ],
  },
  mac_safari: {
    title: 'Install on Mac',
    subtitle: 'Run Core Joint as a standalone app from your Dock.',
    steps: [
      'Open the File menu in Safari’s top menu bar.',
      'Click “Add to Dock…”.',
      'Confirm “Add” to keep Core Joint one click away.',
    ],
  },
  desktop: {
    title: 'Install on Desktop',
    subtitle: 'Run Core Joint in its own app window on Windows, Mac, Linux, or ChromeOS.',
    steps: [
      'Look for the Install icon in your browser’s address bar (Chrome, Edge, Brave, or Arc).',
      'Or open the browser menu and select “Install Core Joint” / “Save and share → Install page as app”.',
      'Confirm “Install” to add Core Joint to your desktop or dock.',
    ],
  },
};

export function PWAInstallButton({
  variant = 'header',
  label = 'Install App',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'sidebar'
      ? 'w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-white/10 rounded-xl hover:bg-[#B3001B] transition-all cursor-pointer'
      : variant === 'pill'
        ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:shadow-rupal-sm transition-all cursor-pointer whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold bg-[#F5F5F7] text-[#0B0B0B] rounded-xl hover:bg-[#0B0B0B] hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer';

  const guide = GUIDE_CONTENT[platform];

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Download and install Core Joint app"
        className={buttonClasses}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className={variant === 'header' ? 'hidden md:inline' : ''}>{label}</span>
        {variant === 'header' && <span className="md:hidden sr-only">{label}</span>}
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B0B0B]/55 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 shadow-rupal-lg text-[#0B0B0B]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#0B0B0B] text-white flex items-center justify-center shrink-0 shadow-rupal-xs">
                    {platform === 'ios' ? (
                      <Share2 className="w-5 h-5" aria-hidden="true" />
                    ) : platform === 'android' ? (
                      <Smartphone className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Monitor className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <h3 id="pwa-install-title" className="font-display font-bold text-lg leading-tight">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">{guide.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="w-8 h-8 rounded-full bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-5 space-y-2.5">
                {guide.steps.map((step, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 p-3 rounded-2xl bg-[#F5F5F7] text-sm text-[#0B0B0B]"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#B3001B] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <span className="leading-snug">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-5 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-2">
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <Tablet className="w-3.5 h-3.5" aria-hidden="true" />
                  <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mobile, tablet &amp; desktop</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] transition-colors cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
