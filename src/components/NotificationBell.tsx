import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  MessageSquare,
  Reply,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type { NotificationItem } from '../types/platform';
import { formatRelativeTime } from '../utils/platformLogic';

interface NotificationBellProps {
  notifications: NotificationItem[];
  onSelectNotification: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
}

export function NotificationBell({
  notifications,
  onSelectNotification,
  onMarkAllRead,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const renderIcon = (kind: NotificationItem['kind']) => {
    if (kind === 'connection') return <UserPlus className="h-4 w-4 text-[#B3001B]" />;
    if (kind === 'message') return <MessageSquare className="h-4 w-4 text-[#0B0B0B]" />;
    if (kind === 'reply' || kind === 'comment') return <Reply className="h-4 w-4 text-[#B3001B]" />;
    return <Sparkles className="h-4 w-4 text-[#0B0B0B]" />;
  };

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="notification-bell-btn"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#0B0B0B] shadow-rupal-xs transition hover:bg-[#EBEBF0]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B3001B] px-1 text-[10px] font-extrabold text-white shadow-rupal-crimson"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-dropdown"
          className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-3xl bg-white shadow-rupal-lg max-w-[calc(100vw-1.5rem)] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#0B0B0B]">
                Live Notifications
              </h3>
              <p className="text-[11px] text-[#71717A]">
                {unreadCount > 0
                  ? `${unreadCount} unread update${unreadCount > 1 ? 's' : ''}`
                  : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#0B0B0B] transition hover:bg-[#EBEBF0]"
                >
                  <CheckCheck className="h-3.5 w-3.5 text-[#B3001B]" />
                  Mark read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F5F7] text-[#52525B] sm:hidden"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[calc(100dvh-5.5rem)] overflow-y-auto px-3 pb-3 sm:max-h-[420px]">
            {notifications.length === 0 ? (
              <div className="rounded-2xl bg-[#F5F5F7] px-4 py-8 text-center">
                <p className="text-sm font-bold text-[#0B0B0B]">No updates yet</p>
                <p className="mt-1 text-xs text-[#71717A]">
                  Requests, messages, replies, and fresh live posts will appear here automatically.
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {notifications.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNotification(item);
                        setOpen(false);
                      }}
                      className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition hover:bg-[#F5F5F7] ${
                        item.read ? 'opacity-75' : 'bg-[#FDF2F4]/60'
                      }`}
                    >
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white shadow-rupal-xs">
                        {renderIcon(item.kind)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#0B0B0B]">
                            {item.title}
                          </p>
                          {!item.read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#B3001B]" />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#52525B]">
                          {item.body}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
                          {formatRelativeTime(item.createdAtMs)}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
