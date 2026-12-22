import React, { useEffect, useRef, useState } from 'react';

export type RevealVariant =
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-pop'
  | 'rise'
  | 'mask-rise'
  | 'left'
  | 'right';

interface ScrollRevealProps {
  children: React.ReactNode;
  variant?: RevealVariant;
  delay?: number;
  className?: string;
}

/**
 * Smooth, GPU-composited scroll-triggered zoom-in / zoom-out & directional reveal.
 * Strictly respects prefers-reduced-motion and settles cleanly once visible.
 */
export function ScrollReveal({
  children,
  variant = 'zoom-in',
  delay = 0,
  className = '',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)
    );
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      data-reveal={variant}
      data-visible={visible ? 'true' : 'false'}
      style={delay > 0 ? { transitionDelay: `${delay}ms` } : undefined}
      className={className}
    >
      {children}
    </div>
  );
}

interface ScrollDriftTextProps {
  text: string;
  direction?: 'left' | 'right';
  tone?: 'light' | 'dark';
  className?: string;
}

/**
 * Subtle architectural display typography that drifts smoothly across the viewport
 * in direct response to vertical scrolling (transform-only, rAF throttled).
 */
export function ScrollDriftText({
  text,
  direction = 'left',
  tone = 'light',
  className = '',
}: ScrollDriftTextProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId = 0;

    const update = () => {
      const container = containerRef.current;
      const el = textRef.current;
      if (!container || !el) return;
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const progress = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)));
      const distance = (progress - 0.5) * 140 * (direction === 'left' ? -1 : 1);
      el.style.transform = `translate3d(${distance.toFixed(1)}px, 0, 0)`;
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [direction]);

  const colorCls =
    tone === 'dark'
      ? 'edr-outline-text-dark opacity-70'
      : 'edr-outline-text opacity-65';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`w-full overflow-hidden pointer-events-none select-none ${className}`}
    >
      <p
        ref={textRef}
        className={`font-display text-[2.4rem] sm:text-[4rem] lg:text-[5.5rem] font-extrabold uppercase tracking-[0.06em] whitespace-nowrap text-center will-change-transform leading-none ${colorCls}`}
      >
        {text}
      </p>
    </div>
  );
}
