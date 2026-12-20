interface EdrLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function EdrLogo({ variant = 'light', compact = false }: EdrLogoProps) {
  const isDark = variant === 'dark';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 32 : 38}
        height={compact ? 32 : 38}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <linearGradient id="edrEmerald" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B88A" />
            <stop offset="55%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>
          <linearGradient id="edrGold" x1="8" y1="4" x2="40" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id="edrCoral" x1="22" y1="18" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
        </defs>

        {/* Rounded hexagonal architectural shield */}
        <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#edrEmerald)" />
        <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="10.25" stroke="url(#edrGold)" strokeWidth="1.5" strokeOpacity="0.85" />

        {/* Rising gold sun / crown chevron */}
        <path d="M24 9L38 19.5H31.8L24 13.7L16.2 19.5H10L24 9Z" fill="url(#edrGold)" />

        {/* Stylized architectural plot parcels / skyline towers */}
        <path d="M11 36V22.5L18.5 18V36H11Z" fill="#FFFFFF" fillOpacity="0.96" />
        <path d="M20.5 36V19.5L27.5 19.5V36H20.5Z" fill="url(#edrGold)" />
        <path d="M29.5 36V23.5L37 20V36H29.5Z" fill="url(#edrCoral)" />

        {/* Crisp base terrace line */}
        <path d="M9.5 37.5H38.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      </svg>

      <span className="inline-flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight ${
            compact ? 'text-lg' : 'text-[1.28rem]'
          } ${isDark ? 'text-white' : 'text-[#0C1716]'}`}
        >
          <span>EDR</span>{' '}
          <span className={isDark ? 'text-[#F6C85F]' : 'text-[#0F5C4D]'}>Groups</span>
        </span>
      </span>
    </span>
  );
}
