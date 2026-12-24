export const EDR_OFFICIAL_LOGO =
  '/assets/aistudio/edr-global-summit-3d-vfx-transparent-4096px_c2e7daa4.png';

interface EdrLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  showWordmark?: boolean;
  markOnlySize?: number;
}

/**
 * EDR GROUPS PVT LTD Official Brand Logo
 * Uses the official interlocking 3D brushed-gold, platinum-silver, and obsidian orbital rings
 * framing the symmetrical Navy, Gold, Emerald, and Silver rising summit emblem.
 */
export function EdrLogo({
  variant = 'light',
  compact = false,
  showWordmark = true,
  markOnlySize,
}: EdrLogoProps) {
  const isDark = variant === 'dark';
  const size = markOnlySize ?? (compact ? 42 : 54);

  const emblem = (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 transition-transform duration-300 group-hover:scale-105 ${
        isDark
          ? 'bg-gradient-to-br from-white via-[#F8FAFC] to-[#E2E8F0] ring-1 ring-[#DFB457]/65 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.6)] p-[3px]'
          : 'bg-white ring-1 ring-[#CFD8E2] shadow-[0_4px_14px_-4px_rgba(15,36,56,0.22)] p-[2.5px]'
      }`}
      style={{ width: size, height: size }}
    >
      <img
        src={EDR_OFFICIAL_LOGO}
        alt="EDR GROUPS PVT LTD official 3D summit emblem"
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-contain rounded-full select-none"
      />
    </span>
  );

  if (!showWordmark) {
    return <span className="inline-flex items-center justify-center group">{emblem}</span>;
  }

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none group">
      {emblem}
      <span className="inline-flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-tight ${
            compact ? 'text-[1.02rem]' : 'text-[1.18rem]'
          } ${isDark ? 'text-white' : 'text-[#0F2438]'}`}
        >
          EDR GROUPS
        </span>
        <span
          className={`font-display font-semibold tracking-[0.2em] ${
            compact ? 'text-[8.5px] mt-[2px]' : 'text-[9.5px] mt-[3px]'
          } ${isDark ? 'text-[#E8C675]' : 'text-[#8E6A1E]'}`}
        >
          PVT LTD
        </span>
      </span>
    </span>
  );
}
