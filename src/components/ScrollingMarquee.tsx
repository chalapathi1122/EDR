interface ScrollingMarqueeProps {
  items: string[];
  variant?: 'dark' | 'light' | 'gold-band';
  direction?: 'left' | 'right';
  speed?: 'normal' | 'slow';
  className?: string;
}

/**
 * Seamless infinite horizontal scrolling ticker ribbon.
 * Pauses gently on hover and uses GPU-composited translate3d transforms.
 */
export function ScrollingMarquee({
  items,
  variant = 'dark',
  direction = 'left',
  speed = 'normal',
  className = '',
}: ScrollingMarqueeProps) {
  const repeated = [...items, ...items, ...items, ...items];

  const containerCls =
    variant === 'dark'
      ? 'bg-gradient-to-r from-[#0B1726] via-[#0F2438] to-[#0A2923] text-[#E8C675] border-y border-[#C9A24B]/30 py-3.5'
      : variant === 'gold-band'
      ? 'bg-gradient-to-r from-[#C9A24B] via-[#E5C572] to-[#C9A24B] text-[#0B1726] border-y border-[#B28B34]/40 py-3'
      : 'bg-[#F8FAFC] text-[#0F2438] border-y border-[#DCE3EA] py-4';

  const trackCls = [
    'edr-marquee-track items-center gap-8 sm:gap-12 whitespace-nowrap select-none',
    direction === 'right' ? 'edr-marquee-reverse' : '',
    speed === 'slow' ? 'edr-marquee-slow' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const textCls =
    variant === 'dark'
      ? 'font-display text-xs sm:text-[13px] font-bold uppercase tracking-[0.2em] text-[#E8C675]'
      : variant === 'gold-band'
      ? 'font-display text-xs sm:text-[13px] font-extrabold uppercase tracking-[0.18em] text-[#0B1726]'
      : 'font-display text-xl sm:text-2xl lg:text-3xl font-extrabold uppercase tracking-[0.06em] edr-outline-text';

  const dotCls =
    variant === 'dark'
      ? 'text-[#14B88A] text-[10px]'
      : variant === 'gold-band'
      ? 'text-[#0F2438]/55 text-[10px]'
      : 'text-[#C9A24B] text-sm';

  return (
    <div className={`w-full overflow-hidden ${containerCls} ${className}`} aria-hidden="true">
      <div className={trackCls}>
        {repeated.map((label, idx) => (
          <span key={`${label}-${idx}`} className="inline-flex items-center gap-8 sm:gap-12 shrink-0">
            <span className={textCls}>{label}</span>
            <span className={dotCls}>◆</span>
          </span>
        ))}
      </div>
    </div>
  );
}
