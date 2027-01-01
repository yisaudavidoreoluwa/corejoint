import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/platform';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'icon' | 'sidebar' | 'pill';
  className?: string;
}

export function ThemeToggle({
  theme,
  onToggle,
  variant = 'icon',
  className = '',
}: ThemeToggleProps) {
  const isDark = theme === 'dark';

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={onToggle}
        data-testid="theme-toggle-sidebar"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white ${className}`}
      >
        <span className="flex items-center gap-3">
          {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </span>
        <span
          className={`flex h-5 w-9 items-center rounded-full p-0.5 transition ${
            isDark ? 'bg-[#B3001B]' : 'bg-white/20'
          }`}
        >
          <span
            className={`h-4 w-4 rounded-full bg-white transition-transform ${
              isDark ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </span>
      </button>
    );
  }

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={onToggle}
        data-testid="theme-toggle-pill"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`inline-flex items-center gap-2 rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs transition hover:bg-[#EBEBF0] ${className}`}
      >
        {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
        <span>{isDark ? 'Light' : 'Dark'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid="theme-toggle-btn"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#0B0B0B] shadow-rupal-xs transition hover:bg-[#EBEBF0] ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
