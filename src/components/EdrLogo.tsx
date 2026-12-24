export const EDR_OFFICIAL_LOGO =
  '/assets/aistudio/edr-global-summit-3d-vfx-transparent-4096px_c2e7daa4.png';

interface EdrLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  inline?: boolean;
  showWordmark?: boolean;
  markOnlySize?: number;
}

/**
 * EDR GROUPS PVT LTD Official Brand Logo
 * Interlocking 3D brushed-gold, platinum-silver, and obsidian orbital rings
 * framing the symmetrical Navy, Gold, Emerald, and Silver rising summit emblem.
 */
export function EdrLogo({
  variant = 'light',
  compact = false,
  inline = false,
  showWordmark = true,
  markOnlySize,
}: EdrLogoProps) {
  const isDark = variant === 'dark';
  const size = markOnlySize ?? (inline ? 40 : compact ? 40 : 48);

  const emblem = (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 transition-transform duration-200 group-hover:scale-105 ${
        isDark
          ? 'bg-gradient-to-br from-white via-[#F8FAFC] to-[#E2E8F0] ring-1 ring-[#DFB457]/70 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.65)] p-[2px]'
          : 'bg-white ring-1 ring-[#CBD5E1] shadow-[0_4px_12px_-4px_rgba(15,36,56,0.2)] p-[2px]'
      }`}
      style={{ width: size, height: size }}
    >
      <img
        src={EDR_OFFICIAL_LOGO}
        alt="EDR GROUPS PVT LTD emblem"
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-contain rounded-full select-none"
      />
    </span>
  );

  if (!showWordmark) {
    return <span className="inline-flex items-center justify-center group">{emblem}</span>;
  }

  if (inline) {
    return (
      <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none group">
        {emblem}
        <span className="inline-flex items-baseline gap-1.5 leading-none">
          <span
            className={`font-display font-extrabold tracking-tight text-[1.06rem] sm:text-[1.15rem] ${
              isDark ? 'text-white' : 'text-[#0F2438]'
            }`}
          >
            EDR GROUPS
          </span>
          <span
            className={`font-display font-bold tracking-[0.12em] text-[10px] sm:text-[10.5px] ${
              isDark ? 'text-[#E8C675]' : 'text-[#8E6A1E]'
            }`}
          >
            PVT LTD
          </span>
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0 select-none group">
      {emblem}
      <span className="inline-flex flex-col items-start justify-center leading-none">
        <span
          className={`font-display font-extrabold tracking-[-0.02em] ${
            compact ? 'text-[1rem]' : 'text-[1.16rem]'
          } ${isDark ? 'text-white' : 'text-[#0F2438]'}`}
        >
          EDR GROUPS
        </span>
        <span
          className={`font-display font-bold tracking-[0.18em] ${
            compact ? 'text-[8.5px] mt-[3px]' : 'text-[9.5px] mt-[4px]'
          } ${isDark ? 'text-[#E8C675]' : 'text-[#8E6A1E]'}`}
        >
          PVT LTD
        </span>
      </span>
    </span>
  );
}
