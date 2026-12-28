interface BrandMarkProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
  showSubline?: boolean;
}

export function BrandMark({ inverted = false, size = 'md', showSubline = false }: BrandMarkProps) {
  const iconSize = size === 'sm' ? 24 : 28;
  const strokeMain = inverted ? '#FFFFFF' : '#0B0B0B';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Interlocking Core Joint emblem */}
        <rect
          x="3"
          y="3"
          width="30"
          height="30"
          rx="10"
          fill={inverted ? 'rgba(255,255,255,0.08)' : '#0B0B0B'}
        />
        <path
          d="M21.8 11.4C18.3 8.9 13.3 9.7 10.8 13.2C8.3 16.7 9.1 21.7 12.6 24.2C15.5 26.3 19.4 26.1 22.1 23.9"
          stroke={inverted ? '#FFFFFF' : '#FFFFFF'}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="23.2" cy="18" r="4.6" fill="#B3001B" />
        <circle cx="23.2" cy="18" r="1.6" fill={inverted ? strokeMain : '#FFFFFF'} />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-tight ${
            size === 'sm' ? 'text-[17px]' : 'text-xl'
          } ${inverted ? 'text-white' : 'text-[#0B0B0B]'}`}
        >
          Core Joint
        </span>
        {showSubline && (
          <span
            className={`text-[10px] font-medium tracking-wide mt-0.5 ${
              inverted ? 'text-zinc-400' : 'text-zinc-500'
            }`}
          >
            by Rupal Technologies Ltd.
          </span>
        )}
      </span>
    </span>
  );
}
