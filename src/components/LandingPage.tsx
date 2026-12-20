import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  MapPin,
  Menu,
  MessageCircle,
  Pause,
  Phone,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ESTATE_IMAGES,
  SHOWCASE_PROJECTS,
  type ProjectKey,
  type ShowcaseProject,
} from '../lib/catalog';
import { formatINRCompact } from '../lib/finance';
import { fetchPlots, submitInquiry } from '../lib/firestoreService';
import type { Plot, ProgramSettings, UserProfile } from '../lib/types';
import { EdrLogo } from './EdrLogo';
import { PlotMasterplan3D } from './PlotMasterplan3D';
import { ProjectDetailsModal } from './ProjectDetailsModal';
import { ReturnCalculator } from './ReturnCalculator';
import { Tilt3DCard } from './Tilt3DCard';

interface LandingPageProps {
  settings: ProgramSettings;
  profile: UserProfile | null;
  onOpenAuth: (mode?: 'login' | 'signup', prefillAmount?: number) => void;
  onOpenDashboard: () => void;
}

export function LandingPage({
  settings,
  profile,
  onOpenAuth,
  onOpenDashboard,
}: LandingPageProps) {
  const [livePlots, setLivePlots] = useState<Plot[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDetailsProject, setActiveDetailsProject] = useState<ShowcaseProject | null>(null);
  const [selected3DProject, setSelected3DProject] = useState<ProjectKey>('emerald_enclave');

  // Big horizontal auto-running projects showcase state
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [isCarouselHovered, setIsCarouselHovered] = useState(false);

  // Inquiry form state
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqRange, setInqRange] = useState('₹10 L – ₹50 L');
  const [inqProject, setInqProject] = useState('EDR Emerald Enclave');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqSuccess, setInqSuccess] = useState(false);
  const [inqError, setInqError] = useState<string | null>(null);

  // Header scroll polish & hero 3D parallax state
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeSection, setActiveSection] = useState<string>('developments');
  const [heroParallax, setHeroParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    void fetchPlots().then((items) => setLivePlots(items.slice(0, 6)));
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || 0;
      setIsScrolled(y > 24);
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setScrollProgress(Math.min(100, Math.max(0, (y / docHeight) * 100)));

      const ids = ['developments', 'masterplan-3d', 'calculator', 'referral', 'contact'];
      let current = 'developments';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 180) current = id;
        }
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setHeroParallax({ x, y });
  };

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isCarouselPaused || isCarouselHovered) return;

    let rafId = 0;
    let lastTime = performance.now();
    const speedPxPerSec = 42;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0) {
          el.scrollLeft += speedPxPerSec * dt;
          if (el.scrollLeft >= halfWidth) {
            el.scrollLeft -= halfWidth;
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isCarouselPaused, isCarouselHovered]);

  const scrollCarouselBy = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    const cardStep = window.innerWidth >= 1024 ? 564 : window.innerWidth >= 640 ? 484 : 340;
    if (direction === -1 && el.scrollLeft <= 12 && halfWidth > 0) {
      el.scrollLeft = halfWidth;
    }
    el.scrollBy({ left: direction * cardStep, behavior: 'smooth' });
  };

  const scrollTo3DProject = (key: ProjectKey) => {
    setSelected3DProject(key);
    const el = document.getElementById('masterplan-3d');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInqError(null);
    if (inqName.trim().length < 2) {
      setInqError('Please enter your full name.');
      return;
    }
    if (inqPhone.trim().length < 8) {
      setInqError('Please enter a valid contact phone number.');
      return;
    }
    setInqSubmitting(true);
    try {
      await submitInquiry({
        name: inqName,
        phone: inqPhone,
        email: inqEmail,
        investmentRange: inqRange,
        preferredProject: inqProject,
        message: inqMessage || 'Requested consultation on limited-time 100% cashback plot plan.',
        source: 'landing',
      });
      setInqSuccess(true);
      setInqName('');
      setInqPhone('');
      setInqEmail('');
      setInqMessage('');
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setInqSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#0F1D1B]">
      {/* Slim Executive Utility Strip */}
      <div className="bg-[#0B1917] text-[#C8DBD7] border-b border-white/10 text-[11px] hidden sm:block">
        <div className="max-w-7xl mx-auto px-6 h-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[#E8C675] font-medium whitespace-nowrap">
              <MapPin className="w-3 h-3 shrink-0" />
              Tirupathi, Andhra Pradesh
            </span>
            <span className="text-white/20" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              DTCP · HMDA · RERA Approved Plotted Developments
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <a
              href="tel:+919160232405"
              className="inline-flex items-center gap-1.5 font-mono-num text-white hover:text-[#E8C675] transition-colors whitespace-nowrap"
            >
              <Phone className="w-3 h-3 text-[#E8C675]" />
              +91 91602 32405
            </a>
            <span className="text-white/20" aria-hidden="true">|</span>
            <a
              href="https://wa.me/919160232405"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#6EE7B7] hover:text-white transition-colors whitespace-nowrap font-medium"
            >
              <MessageCircle className="w-3 h-3" />
              WhatsApp Desk
            </a>
          </div>
        </div>
      </div>

      {/* Executive Sticky Glass Navigation Header */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          isScrolled
            ? 'bg-white/95 backdrop-blur-xl shadow-[0_14px_34px_-22px_rgba(11,25,23,0.35)] border-b border-[#DCE5E1]'
            : 'bg-white/90 backdrop-blur-md border-b border-[#E2E8E5]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-[74px] flex items-center justify-between gap-6">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 transition-transform duration-200 hover:scale-[1.02]"
            aria-label="EDR Groups Home"
          >
            <EdrLogo variant="light" />
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-[13.5px] font-medium text-[#4A5A56]" aria-label="Primary navigation">
            {[
              { id: 'developments', label: 'Projects' },
              { id: 'masterplan-3d', label: '3D Brochure' },
              { id: 'calculator', label: 'Cashback Table' },
              { id: 'referral', label: '2% Referral' },
              { id: 'contact', label: 'Contact' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                data-active={activeSection === item.id}
                className={`edr-nav-link whitespace-nowrap shrink-0 transition-colors ${
                  activeSection === item.id
                    ? 'text-[#0B1917] font-semibold'
                    : 'hover:text-[#0B1917]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="#contact"
              className="hidden md:inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#DCE5E1] text-[#0F1D1B] hover:border-[#0D6B57] hover:bg-[#E9F4F1]/70 transition-colors whitespace-nowrap shrink-0"
            >
              Site Visit
            </a>
            <button
              type="button"
              onClick={() => (profile ? onOpenDashboard() : onOpenAuth('login'))}
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl edr-btn-primary edr-btn-shimmer whitespace-nowrap shrink-0 cursor-pointer"
            >
              {profile ? 'Open Console' : 'Client Portal'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Toggle menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2.5 rounded-xl border border-[#E2E8E5] text-[#0F1D1B] hover:bg-[#F4F6F5] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Hairline scroll progress indicator */}
        <div className="h-[2px] w-full bg-transparent overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-gradient-to-r from-[#0D6B57] via-[#14B88A] to-[#DFB457] transition-[width] duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#E2E8E5] px-6 py-4 space-y-1.5 shadow-xl">
            <a href="#developments" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Projects
            </a>
            <a href="#masterplan-3d" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              3D Brochure
            </a>
            <a href="#calculator" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Cashback Table
            </a>
            <a href="#referral" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              2% Referral
            </a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Contact &amp; Site Visit
            </a>
            <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between text-xs text-[#51615D] px-3 py-2">
              <a href="tel:+919160232405" className="font-mono-num font-semibold text-[#0D6B57]">+91 91602 32405</a>
              <span>Tirupathi, AP</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                if (profile) onOpenDashboard();
                else onOpenAuth('login');
              }}
              className="w-full mt-1 py-3 text-sm font-semibold rounded-xl edr-btn-primary edr-btn-shimmer"
            >
              {profile ? 'Open Console' : 'Client Portal / Sign In'}
            </button>
          </div>
        )}
      </header>

      {/* Architectural 3D Parallax Hero Section */}
      <section
        id="top"
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setHeroParallax({ x: 0, y: 0 })}
        className="relative edr-hero-dark text-white overflow-hidden"
      >
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-[-3%] transition-transform duration-300 ease-out will-change-transform"
            style={{
              transform: `translate3d(${heroParallax.x * -14}px, ${heroParallax.y * -10}px, 0) scale(1.04)`,
            }}
          >
            <img
              src={ESTATE_IMAGES.hero}
              alt="EDR Groups aerial master-planned gated plotted community at golden hour"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-42 edr-kenburns"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#071211]/95 via-[#0E1F1D]/80 to-[#0B1917]/50" />
          <div className="absolute inset-0 edr-grid-overlay opacity-45 pointer-events-none" />
          <div className="absolute -top-28 right-6 w-[34rem] h-[34rem] rounded-full bg-[#C49A3F]/18 blur-3xl edr-aurora pointer-events-none" />
          <div className="absolute bottom-[-8rem] left-[-6rem] w-[28rem] h-[28rem] rounded-full bg-[#14B88A]/18 blur-3xl edr-aurora pointer-events-none" />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-20 lg:py-28 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold tracking-[0.16em] uppercase text-[#E8C675] mb-5">
              <Sparkles className="w-4 h-4 text-[#DFB457]" />
              Welcome to EDR Groups · Tirupathi
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[4rem] font-bold leading-[1.06] tracking-tight text-white mb-6">
              Landmark plotted developments, paired with our{' '}
              <span className="edr-gold-text-live">100% return offer.</span>
            </h1>
            <p className="text-base text-[#D3E0DD] leading-relaxed max-w-2xl mb-9">
              Clear-title DTCP, HMDA &amp; RERA approved communities built for long-term value. For a limited
              time, eligible plot purchases qualify for our flagship 100% monthly cashback schedule—1 cooling
              month followed by {settings.payoutMonths} monthly payouts—plus a{' '}
              <strong className="text-[#F0D284] font-semibold">
                {settings.referralL1Rate}% referral bonus open to everyone
              </strong>
              .
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <a
                href="#calculator"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl edr-btn-gold edr-btn-shimmer whitespace-nowrap shrink-0"
              >
                Explore 100% Offer Table
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#masterplan-3d"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl bg-white/10 hover:bg-white/18 border border-white/25 backdrop-blur-sm text-white transition-all whitespace-nowrap shrink-0"
              >
                <Layers className="w-4 h-4 text-[#E8C675]" />
                Open 3D Plot Brochure
              </a>
              <a
                href="tel:+919160232405"
                className="inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium text-[#E8C675] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" />
                +91 91602 32405
              </a>
            </div>
          </div>

          {/* Right 3D Interactive Executive Snapshot Card */}
          <div className="lg:col-span-5 relative">
            {/* Subtle floating 3D depth glass badges */}
            <div className="hidden xl:flex items-center gap-2 absolute -top-6 -left-8 z-20 rounded-xl bg-[#0D6B57]/90 border border-[#6EE7B7]/35 px-3.5 py-2 text-[11px] font-semibold text-white shadow-2xl backdrop-blur-md edr-float-slow">
              <Compass className="w-3.5 h-3.5 text-[#FDE047]" />
              108 Plots · Live 3D View
            </div>
            <div className="hidden xl:flex items-center gap-2 absolute -bottom-5 -right-5 z-20 rounded-xl bg-[#0B1917]/90 border border-[#DFB457]/45 px-3.5 py-2 text-[11px] font-semibold text-[#F0D284] shadow-2xl backdrop-blur-md edr-float-delayed">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
              Clear-Title Verified
            </div>

            <Tilt3DCard maxTilt={8} glare="gold" className="rounded-3xl">
              <div className="edr-glass-3d rounded-3xl p-7 sm:p-8 space-y-6">
                <div className="flex items-start justify-between gap-4 border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs text-[#E8C675] font-medium">Active Seasonal Offer</p>
                    <p className="font-display text-2xl font-bold text-white mt-1">
                      100% Monthly Return
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#0E1F1D] bg-gradient-to-br from-[#F3D48B] to-[#C49A3F] px-3 py-1.5 rounded-lg shadow-md">
                    1 + 24 Mo
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-white/[0.06] border border-white/12 p-4 shadow-inner">
                    <p className="text-[11px] text-[#B8CCC7]">Cooling Period</p>
                    <p className="font-mono-num text-xl font-bold text-white mt-1">
                      {settings.coolingMonths} Month
                    </p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">Registration &amp; setup</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] border border-white/12 p-4 shadow-inner">
                    <p className="text-[11px] text-[#B8CCC7]">Referral Bonus</p>
                    <p className="font-mono-num text-xl font-bold text-[#F0D284] mt-1">
                      {settings.referralL1Rate}% Flat
                    </p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">Open to everyone</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#CFE0DC] pt-1">
                  <span>Eligible purchase plans</span>
                  <span className="font-mono-num font-bold text-white">₹10,000 – ₹10 Crore</span>
                </div>

                <button
                  type="button"
                  onClick={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
                  className="w-full py-3.5 rounded-xl text-sm font-semibold edr-btn-primary edr-btn-shimmer cursor-pointer"
                >
                  {profile ? 'Enter Your Portal' : 'Create Free Account & Get Referral Link'}
                </button>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </section>

      {/* 3D Floating 4-Card Key Highlights Strip */}
      <section className="max-w-7xl mx-auto px-6 -mt-12 relative z-10 pb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <Tilt3DCard maxTilt={6} className="rounded-2xl">
            <div className="edr-bevel-card rounded-2xl p-6 h-full">
              <p className="text-xs font-medium text-[#51615D]">Return Structure</p>
              <p className="font-mono-num text-3xl font-bold text-[#0D6B57] mt-2">100%</p>
              <p className="text-xs text-[#51615D] mt-1.5">Limited-time seasonal offer; future plans may vary</p>
            </div>
          </Tilt3DCard>
          <Tilt3DCard maxTilt={6} className="rounded-2xl">
            <div className="edr-bevel-card rounded-2xl p-6 h-full">
              <p className="text-xs font-medium text-[#51615D]">Payout Schedule</p>
              <p className="font-mono-num text-3xl font-bold text-[#0F1D1B] mt-2">1 + 24</p>
              <p className="text-xs text-[#51615D] mt-1.5">1 cooling month followed by 24 monthly payouts</p>
            </div>
          </Tilt3DCard>
          <Tilt3DCard maxTilt={6} className="rounded-2xl">
            <div className="edr-bevel-card rounded-2xl p-6 h-full">
              <p className="text-xs font-medium text-[#51615D]">Referral Reward</p>
              <p className="font-mono-num text-3xl font-bold text-[#A67C23] mt-2">
                {settings.referralL1Rate}% Bonus
              </p>
              <p className="text-xs text-[#51615D] mt-1.5">Anyone can share &amp; earn on approved purchases</p>
            </div>
          </Tilt3DCard>
          <Tilt3DCard maxTilt={6} className="rounded-2xl">
            <div className="edr-bevel-card rounded-2xl p-6 h-full">
              <p className="text-xs font-medium text-[#51615D]">Eligible Plans</p>
              <p className="font-mono-num text-2xl xl:text-3xl font-bold text-[#0F1D1B] mt-2">₹10K – ₹10Cr</p>
              <p className="text-xs text-[#51615D] mt-1.5">Settled accurately to the exact paisa</p>
            </div>
          </Tilt3DCard>
        </div>
      </section>

      {/* Signature Projects — Big Horizontal Auto-Running Showcase */}
      <section id="developments" className="py-20 lg:py-24 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6B57] mb-2">
              Featured Developments · {SHOWCASE_PROJECTS.length} Projects
            </p>
            <h2 className="font-display text-3xl lg:text-5xl font-bold tracking-tight text-[#0F1D1B]">
              Signature plotted communities
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-[#51615D] max-w-sm leading-relaxed hidden sm:block mr-2">
              Hover to pause, drag to browse, or tap any project for full layout details &amp; 3D plots.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCarouselBy(-1)}
                aria-label="Previous projects"
                className="w-11 h-11 rounded-full bg-white border border-[#DCE5E1] hover:border-[#0D6B57] hover:bg-[#E9F4F1] text-[#0F1D1B] flex items-center justify-center transition-colors cursor-pointer shadow-xs"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setIsCarouselPaused((v) => !v)}
                aria-label={isCarouselPaused ? 'Play auto-scroll' : 'Pause auto-scroll'}
                className="w-11 h-11 rounded-full bg-white border border-[#DCE5E1] hover:border-[#0D6B57] hover:bg-[#E9F4F1] text-[#0F1D1B] flex items-center justify-center transition-colors cursor-pointer shadow-xs"
              >
                {isCarouselPaused ? <Play className="w-4 h-4 ml-0.5" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => scrollCarouselBy(1)}
                aria-label="Next projects"
                className="w-11 h-11 rounded-full bg-[#0D6B57] hover:bg-[#095243] text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Full-Width Big Horizontal Running Track */}
        <div
          ref={carouselRef}
          onMouseEnter={() => setIsCarouselHovered(true)}
          onMouseLeave={() => setIsCarouselHovered(false)}
          onTouchStart={() => setIsCarouselHovered(true)}
          onTouchEnd={() => setIsCarouselHovered(false)}
          className="no-scrollbar flex gap-6 overflow-x-auto px-6 lg:px-10 pb-4 select-none"
          aria-label="Auto-scrolling projects gallery"
        >
          {[...SHOWCASE_PROJECTS, ...SHOWCASE_PROJECTS].map((proj, idx) => (
            <article
              key={`${proj.id}-${idx}`}
              className="group edr-carousel-card-3d relative shrink-0 w-[86vw] sm:w-[460px] lg:w-[540px] h-[430px] sm:h-[470px] rounded-3xl overflow-hidden bg-[#0E1F1D] shadow-[0_22px_50px_-24px_rgba(14,31,29,0.5)] border border-white/15"
            >
              <img
                src={proj.image}
                alt={proj.name}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover edr-photo-zoom"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071110] via-[#0B1B19]/65 to-transparent" />

              {/* Top minimal tag row */}
              <div className="relative z-10 flex items-center justify-between gap-3 p-6">
                <span className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-wide bg-[#0D6B57] text-white shadow-sm">
                  {proj.statusTag}
                </span>
                <span className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-black/45 backdrop-blur-sm text-white/95 border border-white/15">
                  {proj.approval}
                </span>
              </div>

              {/* Bottom flagship overlay content */}
              <div className="absolute inset-x-0 bottom-0 z-10 p-6 sm:p-8 text-white">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E8C675] mb-2">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  {proj.location}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2">
                  {proj.name}
                </h3>
                <p className="text-sm text-[#D3E0DD] leading-relaxed line-clamp-2 mb-5">
                  {proj.description}
                </p>

                <div className="grid grid-cols-3 gap-3 py-3.5 mb-5 border-y border-white/15 text-xs">
                  <div>
                    <p className="text-[#9DB6B0] text-[11px]">Extent</p>
                    <p className="font-semibold text-white mt-0.5">{proj.totalAcres}</p>
                  </div>
                  <div>
                    <p className="text-[#9DB6B0] text-[11px]">Plots</p>
                    <p className="font-semibold text-white mt-0.5">{proj.totalPlots}</p>
                  </div>
                  <div>
                    <p className="text-[#9DB6B0] text-[11px]">Guide Rate</p>
                    <p className="font-mono-num font-semibold text-[#F0D284] mt-0.5">
                      {proj.pricePerSqFtRange.replace(' / sq.ft', '/sft')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => scrollTo3DProject(proj.map3DKey)}
                    className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 border border-white/25 text-white backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    3D Plots
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDetailsProject(proj)}
                    className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold edr-btn-gold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                  >
                    Full Details
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="max-w-7xl mx-auto px-6">

          {livePlots.length > 0 && (
            <div className="mt-14">
              <div className="flex items-baseline justify-between gap-4 mb-5">
                <h3 className="font-display text-2xl font-semibold text-[#0F1D1B]">
                  Live Catalog Inventory
                </h3>
                <button
                  type="button"
                  onClick={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
                  className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                >
                  Open Portal Inventory
                </button>
              </div>
              <div className="edr-surface rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAF9] border-b border-[#E2E8E5] text-xs font-semibold text-[#51615D]">
                        <th className="py-3.5 px-5">Plot</th>
                        <th className="py-3.5 px-4">Project</th>
                        <th className="py-3.5 px-4">Area · Facing</th>
                        <th className="py-3.5 px-4 text-right">Total Cost</th>
                        <th className="py-3.5 px-4 text-right">Monthly Return (×24)</th>
                        <th className="py-3.5 px-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF0EE]">
                      {livePlots.map((p) => (
                        <tr key={p.id} className="hover:bg-[#F4F6F5]/70 transition-colors">
                          <td className="py-3.5 px-5 font-mono-num font-semibold text-[#0F1D1B]">{p.plotNumber}</td>
                          <td className="py-3.5 px-4 text-[#0F1D1B]">{p.projectName}</td>
                          <td className="py-3.5 px-4 text-[#51615D]">{p.areaSqYds} Sq.Yds · {p.facing}</td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#0F1D1B]">
                            {formatINRCompact(p.price)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num font-medium text-[#0D6B57]">
                            {formatINRCompact(p.monthlyPayout)}/mo
                          </td>
                          <td className="py-3.5 px-5 text-xs capitalize text-[#0D6B57] font-semibold">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive 3D Representation of Plots Brochure */}
      <PlotMasterplan3D
        selectedProjectKey={selected3DProject}
        onChangeProject={setSelected3DProject}
        onOpenProjectDetails={(proj) => setActiveDetailsProject(proj)}
        referralRate={settings.referralL1Rate}
        onBookPlotAmount={(amt) => {
          if (profile) onOpenDashboard();
          else onOpenAuth('signup', amt);
        }}
      />

      {/* Exact Monthly Proposed Cashback Comparison Table */}
      <ReturnCalculator
        settings={settings}
        onStartBooking={(amt) => {
          if (profile) onOpenDashboard();
          else onOpenAuth('signup', amt);
        }}
      />

      {/* Highlighted 2% Referral Bonus Section (Agent Commission Intentionally Hidden Publicly) */}
      <section id="referral" className="py-20 lg:py-24 bg-[#F4F6F5]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="relative overflow-hidden rounded-3xl edr-hero-dark text-white p-8 sm:p-12 lg:p-14 grid lg:grid-cols-12 gap-10 items-center mb-12 shadow-[0_28px_60px_-24px_rgba(14,31,29,0.6)] border border-white/10">
            <div className="absolute inset-0 edr-grid-overlay opacity-35 pointer-events-none" />
            <div className="absolute -top-24 right-8 w-80 h-80 rounded-full bg-[#C49A3F]/20 blur-3xl edr-aurora pointer-events-none" />
            <div className="absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-[#14B88A]/18 blur-3xl edr-aurora pointer-events-none" />
            <div className="relative lg:col-span-8">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-3">
                Referral Cashback · Open to Everyone
              </p>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.95rem] font-bold tracking-tight text-white mb-4">
                Share EDR Groups. Earn{' '}
                <span className="edr-gold-text-live">{settings.referralL1Rate}%</span> on every qualifying purchase.
              </h2>
              <p className="text-sm sm:text-base text-[#D3E0DD] leading-relaxed max-w-2xl">
                Anyone can refer—friends, family, or existing buyers. Create a free account to unlock your
                personal referral link and earn a direct{' '}
                <strong className="text-[#F0D284]">{settings.referralL1Rate}%</strong> reward straight to
                your bank account or UPI when a referred purchase is approved.
              </p>
            </div>
            <div className="relative lg:col-span-4">
              <Tilt3DCard maxTilt={8} glare="gold" className="rounded-2xl">
                <div className="edr-glass-3d rounded-2xl p-6 space-y-4">
                  <div>
                    <p className="font-mono-num text-5xl font-bold text-[#F0D284]">
                      {settings.referralL1Rate}%
                    </p>
                    <p className="text-xs text-[#D3E0DD] mt-1">Direct reward · Example: ₹20,000 on ₹10 L</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold rounded-xl edr-btn-gold edr-btn-shimmer cursor-pointer"
                  >
                    {profile ? 'Open My Referral Link' : 'Get Free Referral Link'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </Tilt3DCard>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <Tilt3DCard maxTilt={5} className="rounded-2xl">
              <div className="edr-bevel-card rounded-2xl p-7 h-full">
                <p className="font-mono-num text-xs font-semibold text-[#A67C23] mb-3">01</p>
                <h3 className="font-display text-xl font-bold text-[#0F1D1B] mb-2">
                  Current Limited-Time Offer
                </h3>
                <p className="text-sm text-[#51615D] leading-relaxed">
                  This 1-month cooling plus 24-month 100% monthly cashback plan is a limited-time launch offer.
                  Upcoming EDR Groups projects will feature new seasonal offers with independent terms.
                </p>
              </div>
            </Tilt3DCard>

            <Tilt3DCard maxTilt={5} className="rounded-2xl">
              <div className="edr-bevel-card rounded-2xl p-7 h-full">
                <p className="font-mono-num text-xs font-semibold text-[#0D6B57] mb-3">02</p>
                <h3 className="font-display text-xl font-bold text-[#0F1D1B] mb-2">
                  Anyone Can Earn 2%
                </h3>
                <p className="text-sm text-[#51615D] leading-relaxed">
                  Sign in, copy your personal link, and share it over WhatsApp or phone. Track every verified
                  referral bonus, approval status, and bank UTR payout live inside your dashboard.
                </p>
              </div>
            </Tilt3DCard>

            <Tilt3DCard maxTilt={5} className="rounded-2xl">
              <div className="edr-bevel-card rounded-2xl p-7 h-full">
                <p className="font-mono-num text-xs font-semibold text-[#51615D] mb-3">03</p>
                <h3 className="font-display text-xl font-bold text-[#0F1D1B] mb-2">
                  Full Buyer Transparency
                </h3>
                <p className="text-sm text-[#51615D] leading-relaxed">
                  Every customer receives a clear 25-month schedule (Month 1 cooling + 24 monthly installments
                  adjusted to the exact paisa), UTR verification, and downloadable CSV ledgers.
                </p>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </section>

      {/* Contact / Consultation Form */}
      <section id="contact" className="py-20 lg:py-24 bg-white border-t border-[#E2E8E5]">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wider text-[#0D6B57] mb-2">
              Private Consultation
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#0F1D1B] mb-4">
              Request site visit or full brochure
            </h2>
            <p className="text-sm text-[#51615D] leading-relaxed mb-8">
              Speak directly with our Tirupathi advisory desk for legal documentation checklists, layout
              blueprints, and corporate escrow details before booking your plot.
            </p>

            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F4F6F5] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#51615D]">Call / WhatsApp Advisory</p>
                  <a
                    href="tel:+919160232405"
                    className="font-mono-num text-lg font-bold text-[#0F1D1B] hover:text-[#0D6B57]"
                  >
                    +91 91602 32405
                  </a>
                </div>
                <a
                  href="https://wa.me/919160232405"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              </div>

              <div className="rounded-2xl bg-[#F4F6F5] p-5 grid sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-[#51615D]">Email</p>
                  <p className="text-[#0F1D1B] font-medium mt-0.5 break-all">{settings.supportEmail}</p>
                </div>
                <div>
                  <p className="text-xs text-[#51615D]">Head Office</p>
                  <p className="inline-flex items-center gap-1.5 text-[#0F1D1B] font-semibold mt-0.5">
                    <MapPin className="w-4 h-4 text-[#0D6B57] shrink-0" />
                    Tirupathi, AP
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#F4F6F5] border border-[#E2E8E5] p-7 sm:p-8">
            {inqSuccess ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="w-11 h-11 text-[#0D6B57] mx-auto mb-4" />
                <h3 className="font-display text-2xl font-semibold text-[#0F1D1B] mb-2">
                  Inquiry Received
                </h3>
                <p className="text-sm text-[#51615D] max-w-md mx-auto mb-6">
                  Our EDR Groups desk has logged your request and will share available plot numbers, the 3D
                  layout sheet, and active limited-time offer details.
                </p>
                <button
                  type="button"
                  onClick={() => setInqSuccess(false)}
                  className="text-sm font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                >
                  Submit another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Full Name</label>
                    <input
                      type="text"
                      required
                      value={inqName}
                      onChange={(e) => setInqName(e.target.value)}
                      placeholder="Rajesh Reddy"
                      className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={inqPhone}
                      onChange={(e) => setInqPhone(e.target.value)}
                      placeholder="+91 91602 32405"
                      className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none font-mono-num"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Email (Optional)</label>
                    <input
                      type="email"
                      value={inqEmail}
                      onChange={(e) => setInqEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Investment Range</label>
                    <select
                      value={inqRange}
                      onChange={(e) => setInqRange(e.target.value)}
                      className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    >
                      <option>₹10,000 – ₹1 Lakh</option>
                      <option>₹1 L – ₹10 L</option>
                      <option>₹10 L – ₹50 L</option>
                      <option>₹50 L – ₹1 Cr</option>
                      <option>₹1 Cr – ₹10 Cr</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Preferred Project</label>
                  <select
                    value={inqProject}
                    onChange={(e) => setInqProject(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  >
                    {SHOWCASE_PROJECTS.map((proj) => (
                      <option key={proj.id}>{proj.name}</option>
                    ))}
                    <option>Custom Plot Allocation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Notes / Questions</label>
                  <textarea
                    rows={3}
                    value={inqMessage}
                    onChange={(e) => setInqMessage(e.target.value)}
                    placeholder="Share preferred plot number, facing, visit date, or referral question..."
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none resize-none"
                  />
                </div>

                {inqError && <p className="text-xs text-[#B91C1C] font-medium">{inqError}</p>}

                <button
                  type="submit"
                  disabled={inqSubmitting}
                  className="px-6 py-3 text-sm font-semibold rounded-xl edr-btn-primary disabled:opacity-60 cursor-pointer"
                >
                  {inqSubmitting ? 'Submitting...' : 'Request Consultation'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Deep Forest Slate Footer */}
      <footer className="bg-[#0E1F1D] text-[#CFE0DC] py-14 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between gap-10">
          <div className="max-w-sm">
            <div className="mb-4">
              <EdrLogo variant="dark" />
            </div>
            <p className="text-xs leading-relaxed text-[#A7BDB7]">
              Master-planned plotted developments. The 100% monthly cashback scheme (1 cooling month + 24
              payments) is a limited-time promotional offer; future projects may carry different terms.
              The 2% referral reward is open to everyone on qualifying approved purchases.
            </p>
            <p className="text-xs text-[#E8C675] font-semibold mt-4">
              Tirupathi, Andhra Pradesh · Call / WhatsApp: +91 91602 32405
            </p>
            <div className="flex items-center gap-3 mt-5" aria-label="EDR Groups social links">
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR Groups on Facebook"
                className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/15 hover:bg-[#1877F2] hover:border-[#1877F2] text-white flex items-center justify-center transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR Groups on Instagram"
                className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/15 hover:bg-gradient-to-tr hover:from-[#F58529] hover:via-[#DD2A7B] hover:to-[#8134AF] hover:border-transparent text-white flex items-center justify-center transition-all"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
                </svg>
              </a>
              <a
                href="https://wa.me/919160232405"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR Groups on WhatsApp"
                className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/15 hover:bg-[#25D366] hover:border-[#25D366] text-white flex items-center justify-center transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.72.97.99-3.63-.24-.37a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.86-9.89 9.86zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                </svg>
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-10 text-xs">
            <div className="space-y-2.5">
              <p className="text-white font-semibold mb-2">Explore</p>
              <a href="#developments" className="block hover:text-[#E8C675]">Projects</a>
              <a href="#masterplan-3d" className="block hover:text-[#E8C675]">3D Plot Brochure</a>
              <a href="#calculator" className="block hover:text-[#E8C675]">Cashback Table</a>
              <a href="#referral" className="block hover:text-[#E8C675]">2% Referral Program</a>
            </div>
            <div className="space-y-2.5">
              <p className="text-white font-semibold mb-2">Contact</p>
              <a href="tel:+919160232405" className="block font-mono-num hover:text-[#E8C675]">+91 91602 32405</a>
              <a href="https://wa.me/919160232405" target="_blank" rel="noreferrer" className="block hover:text-[#E8C675]">WhatsApp Advisory</a>
              <span className="block text-[#A7BDB7]">Tirupathi, AP</span>
            </div>
            <div className="space-y-2.5">
              <p className="text-white font-semibold mb-2">Portal Access</p>
              <button
                type="button"
                onClick={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
                className="block hover:text-[#E8C675] cursor-pointer"
              >
                Member Sign Up
              </button>
              <button
                type="button"
                onClick={() => (profile ? onOpenDashboard() : onOpenAuth('login'))}
                className="block hover:text-[#E8C675] cursor-pointer"
              >
                Sign In to Console
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-10 pt-6 border-t border-white/10 text-xs text-[#8FA8A2] flex flex-col sm:flex-row justify-between gap-2">
          <span>© {new Date().getFullYear()} EDR Groups Infrastructures · Tirupathi. All rights reserved.</span>
          <span>Clear-Title Plotted Developments</span>
        </div>
      </footer>

      {activeDetailsProject && (
        <ProjectDetailsModal
          project={activeDetailsProject}
          onClose={() => setActiveDetailsProject(null)}
          onExplore3D={scrollTo3DProject}
          onBookProject={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
        />
      )}
    </div>
  );
}
