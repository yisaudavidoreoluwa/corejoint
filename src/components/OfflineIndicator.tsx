import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-6 left-3 lg:left-6 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-dark"
    >
      <span className="w-2 h-2 rounded-full bg-[#B3001B] animate-pulse shrink-0" />
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline — showing cached Core Joint</span>
    </div>
  );
}
