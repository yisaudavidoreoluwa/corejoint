interface BrandMarkProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
}

export function BrandMark({ inverted = false, size = 'md' }: BrandMarkProps) {
  const iconSize = size === 'sm' ? 24 : 28;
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
        <path
          d="M5 6H21.5C27.299 6 31 9.486 31 14.5C31 18.698 28.431 21.65 24.31 22.58L31.5 30H24.2L17.9 23.1H11.2V30H5V6ZM11.2 11.4V17.7H20.8C23.34 17.7 24.8 16.54 24.8 14.55C24.8 12.56 23.34 11.4 20.8 11.4H11.2Z"
          fill="#B3001B"
        />
        <path
          d="M4 27.5C11.5 21.8 19.5 18.5 32 16.8C21.5 19.8 12.8 23.9 5.5 30.2L4 27.5Z"
          fill={inverted ? '#FFFFFF' : '#0B0B0B'}
        />
      </svg>
      <span
        className={`font-display font-extrabold tracking-tight ${
          size === 'sm' ? 'text-lg' : 'text-xl'
        } ${inverted ? 'text-white' : 'text-[#0B0B0B]'}`}
      >
        Rupal
      </span>
    </span>
  );
}
