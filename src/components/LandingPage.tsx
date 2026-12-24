import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  FileCheck2,
  GalleryHorizontal,
  Globe,
  HardHat,
  Home,
  Layers,
  LayoutGrid,
  MapPin,
  Menu,
  Pause,
  Phone,
  Play,
  ShieldCheck,
  Tag,
  TrendingUp,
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
import { isSafeImageUrl, type Plot, type ProgramSettings, type SiteContent, type UserProfile } from '../lib/types';
import { BrandIdentitySection } from './BrandIdentitySection';
import { EdrLogo } from './EdrLogo';
import { EdrStoryVideo } from './EdrStoryVideo';
import { PlotMasterplan3D } from './PlotMasterplan3D';
import { ProjectDetailsModal } from './ProjectDetailsModal';
import { ReturnCalculator } from './ReturnCalculator';
import { ScrollReveal } from './ScrollReveal';
import { ScrollingMarquee } from './ScrollingMarquee';
import { Tilt3DCard } from './Tilt3DCard';

interface LandingPageProps {
  settings: ProgramSettings;
  siteContent?: SiteContent;
  profile: UserProfile | null;
  onOpenAuth: (mode?: 'login' | 'signup', prefillAmount?: number) => void;
  onOpenDashboard: (prefillAmount?: number) => void;
}

export function LandingPage({
  settings,
  siteContent,
  profile,
  onOpenAuth,
  onOpenDashboard,
}: LandingPageProps) {
  const heroImage =
    siteContent?.heroImageUrl && isSafeImageUrl(siteContent.heroImageUrl)
      ? siteContent.heroImageUrl
      : ESTATE_IMAGES.hero;
  const buySellImage =
    siteContent?.buySellImageUrl && isSafeImageUrl(siteContent.buySellImageUrl)
      ? siteContent.buySellImageUrl
      : ESTATE_IMAGES.buy_sell_handover;
  const clubhouseImage =
    siteContent?.clubhouseImageUrl && isSafeImageUrl(siteContent.clubhouseImageUrl)
      ? siteContent.clubhouseImageUrl
      : ESTATE_IMAGES.clubhouse_lifestyle;
  const siteVisitImage =
    siteContent?.siteVisitImageUrl && isSafeImageUrl(siteContent.siteVisitImageUrl)
      ? siteContent.siteVisitImageUrl
      : ESTATE_IMAGES.family_site_visit;
  const clearTitleImage =
    siteContent?.clearTitleImageUrl && isSafeImageUrl(siteContent.clearTitleImageUrl)
      ? siteContent.clearTitleImageUrl
      : ESTATE_IMAGES.clear_title_docs;

  const displayProjects = useMemo<ShowcaseProject[]>(() => {
    const overrides = siteContent?.projectOverrides;
    if (!overrides) return SHOWCASE_PROJECTS;
    return SHOWCASE_PROJECTS.map((proj) => {
      const ov = overrides[proj.id];
      if (!ov) return proj;
      return {
        ...proj,
        image: ov.imageUrl && isSafeImageUrl(ov.imageUrl) ? ov.imageUrl : proj.image,
        name: ov.name || proj.name,
        location: ov.location || proj.location,
        pricePerSqFtRange: ov.pricePerSqFtRange || proj.pricePerSqFtRange,
        description: ov.description || proj.description,
      };
    });
  }, [siteContent]);

  const [livePlots, setLivePlots] = useState<Plot[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDetailsProject, setActiveDetailsProject] = useState<ShowcaseProject | null>(null);
  const [selected3DProject, setSelected3DProject] = useState<ProjectKey>('emerald_enclave');

  // Big horizontal auto-running projects showcase state
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [isCarouselHovered, setIsCarouselHovered] = useState(false);
  const [isDraggingCarousel, setIsDraggingCarousel] = useState(false);
  const [activeProjectIdx, setActiveProjectIdx] = useState(0);
  const [projectsViewMode, setProjectsViewMode] = useState<'carousel' | 'grid'>('carousel');
  const [projectApprovalFilter, setProjectApprovalFilter] = useState<'ALL' | 'DTCP' | 'HMDA' | 'TUDA' | 'RERA'>('ALL');

  // Inquiry form state
  const [inquiryType, setInquiryType] = useState<'buy' | 'sell' | 'visit'>('buy');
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

      const ids = ['developments', 'why-edr', 'gallery', 'masterplan-3d', 'calculator', 'referral', 'buy-sell', 'foundation', 'contact'];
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
    if (!el || projectsViewMode !== 'carousel') return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isCarouselPaused || isCarouselHovered || isDraggingCarousel) return;

    let rafId = 0;
    let lastTime = performance.now();
    const speedPxPerSec = 46;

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
          const cardSpan = halfWidth / displayProjects.length;
          if (cardSpan > 0) {
            setActiveProjectIdx(Math.floor(el.scrollLeft / cardSpan) % displayProjects.length);
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isCarouselPaused, isCarouselHovered, isDraggingCarousel, projectsViewMode, displayProjects.length]);

  const handleCarouselPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    setIsDraggingCarousel(true);
  };

  const handleCarouselPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el || !dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    el.scrollLeft = dragStateRef.current.startScrollLeft - dx * 1.15;
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth > 0) {
      if (el.scrollLeft >= halfWidth) {
        dragStateRef.current.startScrollLeft -= halfWidth;
        el.scrollLeft -= halfWidth;
      } else if (el.scrollLeft <= 0) {
        dragStateRef.current.startScrollLeft += halfWidth;
        el.scrollLeft += halfWidth;
      }
      const cardSpan = halfWidth / displayProjects.length;
      if (cardSpan > 0) {
        setActiveProjectIdx(Math.floor(el.scrollLeft / cardSpan) % displayProjects.length);
      }
    }
  };

  const handleCarouselPointerUp = () => {
    dragStateRef.current.active = false;
    setIsDraggingCarousel(false);
    // Reset moved flag on next tick so click handler knows whether gesture was a drag
    setTimeout(() => {
      dragStateRef.current.moved = false;
    }, 40);
  };

  const handleCarouselWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.shiftKey) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
  };

  const handleCardOpen = (proj: ShowcaseProject) => {
    if (dragStateRef.current.moved) return;
    setActiveDetailsProject(proj);
  };

  const jumpToCarouselProject = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    const cardSpan = halfWidth / displayProjects.length;
    el.scrollTo({ left: idx * cardSpan, behavior: 'smooth' });
    setActiveProjectIdx(idx);
  };

  const scrollCarouselBy = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    const cardStep = halfWidth > 0 ? halfWidth / displayProjects.length : 520;
    if (direction === -1 && el.scrollLeft <= 12 && halfWidth > 0) {
      el.scrollLeft = halfWidth;
    }
    el.scrollBy({ left: direction * cardStep, behavior: 'smooth' });
  };

  const filteredGridProjects = displayProjects.filter((proj) => {
    if (projectApprovalFilter === 'ALL') return true;
    return proj.approval.toUpperCase().includes(projectApprovalFilter);
  });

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
      const tag =
        inquiryType === 'sell'
          ? '[SELL PROPERTY]'
          : inquiryType === 'visit'
          ? '[SITE VISIT]'
          : '[BUY PLOT]';
      const defaultMsg =
        inquiryType === 'sell'
          ? 'Looking to sell property / land through EDR GROUPS PVT LTD.'
          : inquiryType === 'visit'
          ? 'Requested a guided site visit for EDR GROUPS PVT LTD layouts.'
          : 'Requested consultation regarding EDR GROUPS PVT LTD plots, constructions, or investments.';
      await submitInquiry({
        name: inqName,
        phone: inqPhone,
        email: inqEmail,
        investmentRange: inqRange,
        preferredProject: inquiryType === 'sell' ? 'Property Sale / Valuation' : inqProject,
        message: `${tag} ${inqMessage.trim() || defaultMsg}`,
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
    <div className="min-h-screen bg-[#F4F6F8] text-[#0F1F2E]">
      {/* Slim Executive Utility Strip */}
      <div className="bg-gradient-to-r from-[#0A1624] via-[#0F2438] to-[#0A2622] text-[#CBD5E1] border-b border-[#C9A24B]/25 text-[11px] hidden sm:block">
        <div className="max-w-7xl mx-auto px-6 h-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[#E8C675] font-medium whitespace-nowrap">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              International Multi-Business Group · Land, Constructions &amp; Gold
            </span>
            <span className="text-white/20" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              Verified Clear-Title &amp; Global Advisory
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
              className="inline-flex items-center gap-1.5 text-white hover:text-[#6EE7B7] transition-colors whitespace-nowrap font-medium"
            >
              <span className="w-4 h-4 rounded-full bg-[#25D366] text-white inline-flex items-center justify-center shrink-0">
                <svg className="w-2.5 h-2.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.72.97.99-3.63-.24-.37a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.86-9.89 9.86zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                </svg>
              </span>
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
            aria-label="EDR GROUPS PVT LTD Home"
          >
            <EdrLogo variant="light" />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-[13.5px] font-medium text-[#4A5A56]" aria-label="Primary navigation">
            {[
              { id: 'foundation', label: 'Divisions' },
              { id: 'developments', label: 'Projects' },
              { id: 'why-edr', label: 'Why EDR' },
              { id: 'masterplan-3d', label: '3D Brochure' },
              { id: 'buy-sell', label: 'Buy / Sell' },
              { id: 'contact', label: 'Contact' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                data-active={activeSection === item.id}
                className={`edr-nav-link whitespace-nowrap shrink-0 transition-colors ${
                  activeSection === item.id
                    ? 'text-[#0F2438] font-semibold'
                    : 'hover:text-[#0F2438]'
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
            className="h-full bg-gradient-to-r from-[#0F2438] via-[#C9A24B] to-[#14B88A] transition-[width] duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#E2E8E5] px-6 py-4 space-y-1.5 shadow-xl">
            <a href="#developments" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Projects
            </a>
            <a href="#why-edr" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Why Choose EDR (Video)
            </a>
            <a href="#masterplan-3d" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              3D Brochure
            </a>
            <a href="#foundation" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Our Divisions
            </a>
            <a href="#calculator" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Optional Return Plan
            </a>
            <a href="#buy-sell" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Buy or Sell Property
            </a>
            <a href="#referral" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              2% Referral
            </a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 text-sm font-medium rounded-xl px-3 hover:bg-[#F4F6F5]">
              Contact &amp; Site Visit
            </a>
            <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between text-xs text-[#51615D] px-3 py-2">
              <a href="tel:+919160232405" className="font-mono-num font-semibold text-[#0D6B57]">+91 91602 32405</a>
              <span>Global &amp; India Desk</span>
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
              src={heroImage}
              alt="EDR GROUPS PVT LTD aerial master-planned gated plotted community at golden hour"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-42 edr-kenburns"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#071321]/95 via-[#0D2133]/82 to-[#092924]/56" />
          <div className="absolute inset-0 edr-grid-overlay opacity-45 pointer-events-none" />
          <div className="absolute -top-28 right-6 w-[34rem] h-[34rem] rounded-full bg-[#C9A24B]/20 blur-3xl edr-aurora pointer-events-none" />
          <div className="absolute bottom-[-8rem] left-[-6rem] w-[28rem] h-[28rem] rounded-full bg-[#14B88A]/18 blur-3xl edr-aurora pointer-events-none" />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-20 lg:py-28 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <p className="edr-hero-place edr-delay-1 text-xs sm:text-sm font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-5">
              EDR GROUPS PVT LTD · International Multi-Business Enterprise
            </p>
            <h1 className="edr-hero-place edr-delay-2 font-display text-4xl sm:text-5xl lg:text-[3.7rem] font-bold leading-[1.07] tracking-tight text-white text-balance mb-6">
              Building enduring value across{' '}
              <span className="edr-gold-text-live">land, constructions &amp; gold.</span>
            </h1>
            <p className="edr-hero-place edr-delay-3 text-base text-[#D3E0DD] leading-relaxed max-w-2xl mb-9">
              An international multi-business group uniting Land Promoters, Constructions, Gold &amp; Silver,
              Digital Assets, and Global Trading. Backed by clear-title DTCP, HMDA &amp; RERA approvals,
              quality delivery, and transparent long-term advisory across borders.
            </p>

            <div className="edr-hero-place edr-delay-4 flex flex-wrap items-center gap-3.5">
              <a
                href="#foundation"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl edr-btn-gold edr-btn-shimmer whitespace-nowrap shrink-0"
              >
                Explore Our Divisions
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#masterplan-3d"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl bg-white/10 hover:bg-white/18 border border-white/25 backdrop-blur-sm text-white transition-all hover:scale-[1.04] whitespace-nowrap shrink-0"
              >
                <Layers className="w-4 h-4 text-[#E8C675]" />
                Open 3D Plot Brochure
              </a>
              <a
                href="tel:+919160232405"
                className="inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium text-[#E8C675] hover:text-white transition-all hover:scale-[1.04] whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" />
                +91 91602 32405
              </a>
            </div>
          </div>

          {/* Right 3D Interactive Executive Portfolio Card */}
          <div className="lg:col-span-5 relative edr-hero-place edr-delay-3">
            <Tilt3DCard maxTilt={8} glare="gold" className="rounded-3xl">
              <div className="edr-glass-3d rounded-3xl p-7 sm:p-8 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-white/15 pb-4">
                  <div>
                    <p className="text-xs text-[#E8C675] font-medium">Group Portfolio</p>
                    <p className="font-display text-2xl font-bold text-white mt-1">
                      Core Business Divisions
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-[#0B1726] bg-gradient-to-br from-[#F3D48B] to-[#C9A24B] px-3 py-1.5 rounded-lg shadow-md whitespace-nowrap">
                    Global Desk
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <a href="#developments" className="group edr-tile-zoom block rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 hover:border-[#E8C675]/60 p-4 shadow-inner">
                    <MapPin className="w-4 h-4 text-[#34D399] mb-2 edr-icon-pop" />
                    <p className="text-sm font-bold text-white">Land Promoters</p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">DTCP, HMDA &amp; RERA plots</p>
                  </a>
                  <a href="#foundation" className="group edr-tile-zoom block rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 hover:border-[#E8C675]/60 p-4 shadow-inner">
                    <HardHat className="w-4 h-4 text-[#60A5FA] mb-2 edr-icon-pop" />
                    <p className="text-sm font-bold text-white">Constructions</p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">Villas &amp; commercial builds</p>
                  </a>
                  <a href="#foundation" className="group edr-tile-zoom block rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 hover:border-[#E8C675]/60 p-4 shadow-inner">
                    <Coins className="w-4 h-4 text-[#F0D284] mb-2 edr-icon-pop" />
                    <p className="text-sm font-bold text-white">Gold &amp; Silver</p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">Precious metals &amp; bullion</p>
                  </a>
                  <a href="#foundation" className="group edr-tile-zoom block rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 hover:border-[#E8C675]/60 p-4 shadow-inner">
                    <TrendingUp className="w-4 h-4 text-[#A7F3D0] mb-2 edr-icon-pop" />
                    <p className="text-sm font-bold text-white">Crypto &amp; Trading</p>
                    <p className="text-[11px] text-[#94B0A9] mt-0.5">Bitcoin &amp; global markets</p>
                  </a>
                </div>

                <a
                  href="#calculator"
                  className="flex items-center justify-between gap-3 text-xs text-[#CFE0DC] hover:text-[#F0D284] transition-colors pt-1"
                >
                  <span>Select plot offer: optional 100% return plan</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#F0D284] shrink-0">
                    View
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => (profile ? onOpenDashboard() : onOpenAuth('signup'))}
                  className="w-full py-3.5 rounded-xl text-sm font-semibold edr-btn-primary edr-btn-shimmer cursor-pointer"
                >
                  {profile ? 'Enter Your Portal' : 'Access Client & Partner Portal'}
                </button>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </section>

      {/* 3D Floating 4-Card Group Highlights Strip */}
      <section className="max-w-7xl mx-auto px-6 -mt-12 relative z-10 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <ScrollReveal variant="zoom-pop" delay={0}>
            <a href="#developments" className="block h-full edr-card-zoom rounded-2xl">
              <Tilt3DCard maxTilt={6} className="rounded-2xl h-full">
                <div className="edr-bevel-card rounded-2xl p-6 h-full">
                  <p className="text-xs font-medium text-[#51615D]">Land Promoters</p>
                  <p className="font-mono-num text-3xl font-bold text-[#0D6B57] mt-2">684+</p>
                  <p className="text-xs text-[#51615D] mt-1.5">Verified clear-title plots across 6 approved layouts</p>
                </div>
              </Tilt3DCard>
            </a>
          </ScrollReveal>
          <ScrollReveal variant="zoom-pop" delay={80}>
            <a href="#foundation" className="block h-full edr-card-zoom rounded-2xl">
              <Tilt3DCard maxTilt={6} className="rounded-2xl h-full">
                <div className="edr-bevel-card rounded-2xl p-6 h-full">
                  <p className="text-xs font-medium text-[#51615D]">Constructions</p>
                  <p className="font-display text-2xl xl:text-3xl font-bold text-[#0F1D1B] mt-2">Turnkey</p>
                  <p className="text-xs text-[#51615D] mt-1.5">Residential villas, apartments &amp; commercial builds</p>
                </div>
              </Tilt3DCard>
            </a>
          </ScrollReveal>
          <ScrollReveal variant="zoom-pop" delay={160}>
            <a href="#foundation" className="block h-full edr-card-zoom rounded-2xl">
              <Tilt3DCard maxTilt={6} className="rounded-2xl h-full">
                <div className="edr-bevel-card rounded-2xl p-6 h-full">
                  <p className="text-xs font-medium text-[#51615D]">Gold, Silver &amp; Trade</p>
                  <p className="font-display text-2xl xl:text-3xl font-bold text-[#A67C23] mt-2">Multi-Asset</p>
                  <p className="text-xs text-[#51615D] mt-1.5">Precious metals, Bitcoin, crypto &amp; global markets</p>
                </div>
              </Tilt3DCard>
            </a>
          </ScrollReveal>
          <ScrollReveal variant="zoom-pop" delay={240}>
            <a href="#calculator" className="block h-full edr-card-zoom rounded-2xl">
              <Tilt3DCard maxTilt={6} className="rounded-2xl h-full">
                <div className="edr-bevel-card rounded-2xl p-6 h-full">
                  <p className="text-xs font-medium text-[#51615D]">Select Plot Offer</p>
                  <p className="font-mono-num text-2xl xl:text-3xl font-bold text-[#0F1D1B] mt-2">Optional</p>
                  <p className="text-xs text-[#51615D] mt-1.5">Limited-time 1+24 mo return plan &amp; {settings.referralL1Rate}% referral</p>
                </div>
              </Tilt3DCard>
            </a>
          </ScrollReveal>
        </div>
      </section>

      {/* Infinite Scrolling Group Ticker Ribbon */}
      <ScrollingMarquee
        variant="dark"
        items={[
          'EDR GROUPS PVT LTD',
          'Land Promoters',
          'Constructions',
          'Gold & Silver',
          'Bitcoin & Crypto',
          'Global Trading',
          'DTCP · HMDA · RERA Approved',
          'International & NRI Desk',
        ]}
      />

      {/* Signature Projects — Interactive Running Showcase + View All Grid */}
      <section id="developments" className="py-20 lg:py-24 edr-arch-grid-light overflow-hidden">
        <ScrollReveal variant="mask-rise">
          <div className="max-w-7xl mx-auto px-6 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6B57] mb-2">
                Featured Developments · {SHOWCASE_PROJECTS.length} Unique Projects
              </p>
              <h2 className="font-display text-3xl lg:text-5xl font-bold tracking-tight text-[#0F1D1B]">
                Signature plotted communities
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* View Switcher: Running Track vs 3-Column Grid */}
              <div className="inline-flex items-center p-1 rounded-2xl edr-glass-light border border-[#D4DFDB]">
                <button
                  type="button"
                  onClick={() => setProjectsViewMode('carousel')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    projectsViewMode === 'carousel'
                      ? 'bg-[#0F1D1B] text-white shadow-sm'
                      : 'text-[#51615D] hover:text-[#0F1D1B]'
                  }`}
                >
                  <GalleryHorizontal className="w-3.5 h-3.5" />
                  Running
                </button>
                <button
                  type="button"
                  onClick={() => setProjectsViewMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    projectsViewMode === 'grid'
                      ? 'bg-[#0D6B57] text-white shadow-sm'
                      : 'text-[#51615D] hover:text-[#0F1D1B]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  View All ({SHOWCASE_PROJECTS.length})
                </button>
              </div>

              {projectsViewMode === 'carousel' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollCarouselBy(-1)}
                    aria-label="Previous projects"
                    className="w-10 h-10 rounded-full edr-glass-light border border-[#CBD8D3] hover:border-[#0D6B57] text-[#0F1D1B] flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCarouselPaused((v) => !v)}
                    aria-label={isCarouselPaused ? 'Play auto-scroll' : 'Pause auto-scroll'}
                    className="w-10 h-10 rounded-full edr-glass-light border border-[#CBD8D3] hover:border-[#C49A3F] text-[#0F1D1B] flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
                  >
                    {isCarouselPaused ? <Play className="w-4 h-4 ml-0.5" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarouselBy(1)}
                    aria-label="Next projects"
                    className="w-10 h-10 rounded-full bg-[#0D6B57] hover:bg-[#095243] text-white flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-sm"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </ScrollReveal>

        {projectsViewMode === 'carousel' ? (
          <ScrollReveal variant="zoom-out" delay={60}>
            {/* Drag / Wheel / Click Auto-Running Showcase Track */}
            <div
              ref={carouselRef}
              onMouseEnter={() => setIsCarouselHovered(true)}
              onMouseLeave={() => {
                setIsCarouselHovered(false);
                handleCarouselPointerUp();
              }}
              onPointerDown={handleCarouselPointerDown}
              onPointerMove={handleCarouselPointerMove}
              onPointerUp={handleCarouselPointerUp}
              onPointerCancel={handleCarouselPointerUp}
              onWheel={handleCarouselWheel}
              onTouchStart={() => setIsCarouselHovered(true)}
              onTouchEnd={() => setIsCarouselHovered(false)}
              className={`no-scrollbar flex gap-6 overflow-x-auto px-6 lg:px-10 py-3 select-none ${
                isDraggingCarousel ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              aria-label="Auto-scrolling projects gallery — drag, scroll, or click any project"
            >
              {[...displayProjects, ...displayProjects].map((proj, idx) => (
                <article
                  key={`${proj.id}-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleCardOpen(proj)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveDetailsProject(proj);
                    }
                  }}
                  className="group edr-carousel-card-3d relative shrink-0 w-[86vw] sm:w-[460px] lg:w-[540px] h-[430px] sm:h-[470px] rounded-3xl overflow-hidden bg-[#0C1C2C] shadow-[0_22px_50px_-24px_rgba(11,23,38,0.55)] border-2 border-[#CBD5E1]/25 hover:border-[#E8C675]/85 focus:outline-none focus:ring-2 focus:ring-[#E8C675] cursor-pointer"
                >
                  <img
                    src={proj.image}
                    alt={proj.name}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover edr-photo-zoom pointer-events-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/95 via-[#0C2032]/48 to-[#071321]/42" />

                  <div className="relative z-10 flex items-center justify-between gap-3 px-6 pt-6 text-[11px] font-semibold tracking-wide text-white/95">
                    <span className="px-3 py-1 rounded-full bg-black/35 backdrop-blur-md border border-[#E8C675]/35 text-[#F0D284]">
                      {proj.statusTag} · {proj.approval}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[10px] text-white/90">
                      Click to Open
                    </span>
                  </div>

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

                    <div className="grid grid-cols-3 gap-3 py-3.5 px-4 mb-5 rounded-2xl bg-white/[0.08] backdrop-blur-md border border-white/15 text-xs">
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
                        onClick={(e) => {
                          e.stopPropagation();
                          scrollTo3DProject(proj.map3DKey);
                        }}
                        className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 border border-white/25 text-white backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        3D Plots
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDetailsProject(proj);
                        }}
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

            {/* Project Jump Indicators & View All CTA */}
            <div className="max-w-7xl mx-auto px-6 mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2" role="tablist" aria-label="Jump to project">
                {displayProjects.map((proj, idx) => (
                  <button
                    key={proj.id}
                    type="button"
                    aria-label={`View ${proj.name}`}
                    onClick={() => jumpToCarouselProject(idx)}
                    className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                      activeProjectIdx === idx
                        ? 'w-9 bg-[#0D6B57]'
                        : 'w-2.5 bg-[#C5D3CE] hover:bg-[#C49A3F]'
                    }`}
                  />
                ))}
                <span className="text-xs font-medium text-[#51615D] ml-2">
                  Drag, hold Shift + scroll, or click any card
                </span>
              </div>

              <button
                type="button"
                onClick={() => setProjectsViewMode('grid')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold edr-glass-light border border-[#0D6B57]/35 hover:border-[#0D6B57] text-[#0F1D1B] hover:bg-[#E9F4F1] transition-all cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#0D6B57]" />
                View All {SHOWCASE_PROJECTS.length} Projects in Grid
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </ScrollReveal>
        ) : (
          <div className="max-w-7xl mx-auto px-6">
            {/* Approval Filter Glass Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6 p-3 rounded-2xl edr-glass-light border border-[#D4DFDB]">
              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'DTCP', 'HMDA', 'TUDA', 'RERA'] as const).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setProjectApprovalFilter(tag)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      projectApprovalFilter === tag
                        ? 'bg-[#0D6B57] text-white border-[#0D6B57] shadow-sm'
                        : 'bg-white text-[#51615D] border-[#DCE5E1] hover:border-[#0D6B57]'
                    }`}
                  >
                    {tag === 'ALL' ? `All (${SHOWCASE_PROJECTS.length})` : tag}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setProjectsViewMode('carousel')}
                className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
              >
                ← Back to running showcase
              </button>
            </div>

            {/* 3-Column Non-Duplicate Projects CSS Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredGridProjects.map((proj, idx) => {
                const borderAccent = [
                  'edr-border-emerald',
                  'edr-border-gold',
                  'edr-border-navy',
                ][idx % 3];
                return (
                  <ScrollReveal key={proj.id} variant="zoom-pop" delay={idx * 60}>
                    <article
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveDetailsProject(proj)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveDetailsProject(proj);
                        }
                      }}
                      className={`group edr-card-zoom h-full rounded-3xl overflow-hidden bg-white border-2 ${borderAccent} flex flex-col cursor-pointer`}
                    >
                      <div className="relative h-56 overflow-hidden bg-[#0C1C2C]">
                        <img
                          src={proj.image}
                          alt={proj.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover edr-photo-zoom"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/85 via-transparent to-transparent" />
                        <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-[#E8C675]/45 text-[11px] font-semibold text-[#F0D284]">
                          {proj.statusTag}
                        </span>
                        <p className="absolute bottom-3 left-4 right-4 text-[11px] font-medium text-white/95 inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#E8C675] shrink-0" />
                          {proj.location}
                        </p>
                      </div>

                      <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                        <div>
                          <p className="text-[11px] font-semibold text-[#0D6B57] uppercase tracking-wider mb-1">
                            {proj.approval}
                          </p>
                          <h3 className="font-display text-xl font-bold text-[#0F1D1B] mb-2">
                            {proj.name}
                          </h3>
                          <p className="text-xs text-[#51615D] leading-relaxed line-clamp-2">
                            {proj.description}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E6ECE9] text-xs">
                          <div>
                            <p className="text-[10px] text-[#647470]">Extent</p>
                            <p className="font-semibold text-[#0F1D1B]">{proj.totalAcres}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[#647470]">Plots</p>
                            <p className="font-semibold text-[#0F1D1B]">{proj.totalPlots}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[#647470]">Rate</p>
                            <p className="font-mono-num font-bold text-[#A67C23]">
                              {proj.pricePerSqFtRange.replace(' / sq.ft', '/sft')}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              scrollTo3DProject(proj.map3DKey);
                            }}
                            className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold border border-[#CBD8D3] hover:border-[#0D6B57] hover:bg-[#E9F4F1] text-[#0F1D1B] transition-colors cursor-pointer"
                          >
                            3D Plots
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDetailsProject(proj);
                            }}
                            className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold edr-btn-gold cursor-pointer inline-flex items-center justify-center gap-1"
                          >
                            Details
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        )}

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

      {/* Interactive Project Explainer Video — Why Choose EDR Groups */}
      <EdrStoryVideo onSelectMode={(mode) => setInquiryType(mode)} />

      {/* Community Standards & Infrastructure — Zero-Duplicate Photo & Glass CSS Grid */}
      <section id="gallery" className="pt-10 pb-14 lg:pt-12 lg:pb-16 bg-[#F4F6F8] edr-dot-grid border-b border-[#D4DEE6] overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">
          <ScrollReveal variant="mask-rise">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6B57] mb-1.5">
                  Quality &amp; Lifestyle Standards
                </p>
                <h2 className="font-display text-3xl lg:text-[2.65rem] font-bold tracking-tight text-[#0F2438] text-balance leading-tight">
                  Infrastructure, visits &amp; legal peace of mind
                </h2>
              </div>
              <p className="text-sm text-[#4E5E6E] max-w-md leading-relaxed">
                Every EDR GROUPS PVT LTD community meets consistent engineering, hospitality, and
                title-verification standards—ready for your in-person or virtual inspection.
              </p>
            </div>
          </ScrollReveal>

          {/* 3 Unique Non-Project Editorial Photos */}
          <div className="grid md:grid-cols-3 gap-5 mb-5">
            <ScrollReveal variant="zoom-pop" delay={0} className="h-full">
              <Tilt3DCard maxTilt={6} glare="gold" className="rounded-3xl h-full">
                <div className="group edr-card-zoom relative h-full min-h-[290px] rounded-3xl overflow-hidden bg-[#0C1C2C] border-2 border-[#C9A24B]/45 hover:border-[#C9A24B] shadow-[0_20px_48px_-22px_rgba(11,23,38,0.45)]">
                  <img
                    src={clubhouseImage}
                    alt="Gated community clubhouse pavilion and infinity pool at twilight"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover edr-photo-zoom"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/92 via-[#071321]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F0D284] mb-1.5">
                      01 · Community Amenities
                    </p>
                    <h3 className="font-display text-xl font-bold text-white mb-1.5">
                      Clubhouses &amp; Evening Lounges
                    </h3>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">
                      Teak-and-travertine pavilions, pools, walking tracks, and landscaped gardens crafted for families.
                    </p>
                  </div>
                </div>
              </Tilt3DCard>
            </ScrollReveal>

            <ScrollReveal variant="zoom-pop" delay={80} className="h-full">
              <Tilt3DCard maxTilt={6} glare="light" className="rounded-3xl h-full">
                <a
                  href="#contact"
                  onClick={() => setInquiryType('visit')}
                  className="group edr-card-zoom relative h-full min-h-[290px] rounded-3xl overflow-hidden bg-[#0C1C2C] border-2 border-[#0D6B57]/50 hover:border-[#14B88A] block shadow-[0_20px_48px_-22px_rgba(11,23,38,0.45)]"
                >
                  <img
                    src={siteVisitImage}
                    alt="Family walking along a tree-lined residential layout during an EDR GROUPS PVT LTD site visit"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-top edr-photo-zoom"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/92 via-[#071321]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6EE7B7] mb-1.5">
                      02 · Guided Hospitality
                    </p>
                    <h3 className="font-display text-xl font-bold text-white mb-1.5">
                      Free Family &amp; NRI Site Visits
                    </h3>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F0D284]">
                      Book your visit or video tour
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              </Tilt3DCard>
            </ScrollReveal>

            <ScrollReveal variant="zoom-pop" delay={160} className="h-full">
              <Tilt3DCard maxTilt={6} glare="light" className="rounded-3xl h-full">
                <a
                  href="#referral"
                  className="group edr-card-zoom relative h-full min-h-[290px] rounded-3xl overflow-hidden bg-[#0C1C2C] border-2 border-[#94A3B8]/45 hover:border-[#CBD5E1] block shadow-[0_20px_48px_-22px_rgba(11,23,38,0.45)]"
                >
                  <img
                    src={clearTitleImage}
                    alt="Clear-title real estate legal review folder, rolled survey drawings, and brass compass"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover edr-photo-zoom"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/92 via-[#071321]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#CBD5E1] mb-1.5">
                      03 · Title Verification
                    </p>
                    <h3 className="font-display text-xl font-bold text-white mb-1.5">
                      30-Year EC &amp; Survey Blueprints
                    </h3>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">
                      Link deeds, encumbrance records, and statutory sanction numbers open for inspection before booking.
                    </p>
                  </div>
                </a>
              </Tilt3DCard>
            </ScrollReveal>
          </div>

          {/* Glassmorphism 4-Column Engineering Standards CSS Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { code: 'INFRA 01', title: '80 ft & 40 ft Blacktop Roads', detail: 'Curbed avenues with granite plot boundaries', cls: 'edr-border-emerald', tag: 'text-[#0D6B57]' },
              { code: 'INFRA 02', title: 'Underground Utilities', detail: 'Power, drainage & clean water lines pre-laid', cls: 'edr-border-navy', tag: 'text-[#0F2438]' },
              { code: 'INFRA 03', title: 'Solar Parks & Avenue Trees', detail: 'Low-maintenance green buffers & lighting', cls: 'edr-border-gold', tag: 'text-[#8E6A1E]' },
              { code: 'INFRA 04', title: '24×7 Gated Security', detail: 'Compound walls, entry arch & CCTV readiness', cls: 'edr-border-slate', tag: 'text-[#475569]' },
            ].map((spec, idx) => (
              <ScrollReveal key={spec.code} variant="zoom-in" delay={idx * 65} className="h-full">
                <div className={`edr-glass-light edr-card-zoom h-full rounded-2xl border ${spec.cls} p-5`}>
                  <p className={`font-mono-num text-[10px] font-bold tracking-widest uppercase ${spec.tag} mb-1.5`}>
                    {spec.code}
                  </p>
                  <p className="font-display text-base font-bold text-[#0F2438]">{spec.title}</p>
                  <p className="text-xs text-[#4E5E6E] mt-1">{spec.detail}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 3D Representation of Plots Brochure */}
      <ScrollReveal variant="zoom-in">
      <PlotMasterplan3D
        selectedProjectKey={selected3DProject}
        onChangeProject={setSelected3DProject}
        onOpenProjectDetails={(proj) => setActiveDetailsProject(proj)}
        referralRate={settings.referralL1Rate}
        onBookPlotAmount={(amt) => {
          if (profile) onOpenDashboard(amt);
          else onOpenAuth('signup', amt);
        }}
      />
      </ScrollReveal>

      {/* Exact Monthly Proposed Cashback Comparison Table */}
      <ScrollReveal variant="zoom-out">
      <ReturnCalculator
        settings={settings}
        onStartBooking={(amt) => {
          if (profile) onOpenDashboard(amt);
          else onOpenAuth('signup', amt);
        }}
      />
      </ScrollReveal>

      {/* Highlighted 2% Referral Bonus Section (Agent Commission Intentionally Hidden Publicly) */}
      <section id="referral" className="py-20 lg:py-24 bg-[#F4F6F8] overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">
          <ScrollReveal variant="zoom-in">
          <div className="relative overflow-hidden rounded-3xl edr-hero-dark text-white p-8 sm:p-12 lg:p-14 grid lg:grid-cols-12 gap-10 items-center mb-12 shadow-[0_28px_60px_-24px_rgba(11,23,38,0.65)] border border-[#CBD5E1]/20">
            <div className="absolute inset-0 edr-grid-overlay opacity-35 pointer-events-none" />
            <div className="absolute -top-24 right-8 w-80 h-80 rounded-full bg-[#C49A3F]/20 blur-3xl edr-aurora pointer-events-none" />
            <div className="absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-[#14B88A]/18 blur-3xl edr-aurora pointer-events-none" />
            <div className="relative lg:col-span-8">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-3">
                Referral Cashback · Open to Everyone
              </p>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.95rem] font-bold tracking-tight text-white mb-4">
                Share EDR GROUPS PVT LTD. Earn{' '}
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
          </ScrollReveal>

          {/* Visual 4-Step Trust & Referral Journey */}
          <div className="grid lg:grid-cols-12 gap-8 items-stretch">
            <ScrollReveal variant="left" className="lg:col-span-5">
              <div className="relative h-full rounded-3xl overflow-hidden min-h-[340px] edr-hero-dark border border-[#E8C675]/25 p-7 sm:p-8 flex flex-col justify-between gap-6 shadow-[0_24px_54px_-24px_rgba(14,31,29,0.55)]">
                <div className="absolute inset-0 edr-grid-overlay opacity-40 pointer-events-none" />
                <div className="relative">
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#F0D284] mb-2">
                    <FileCheck2 className="w-4 h-4" />
                    Buyer &amp; Seller Assurance Matrix
                  </p>
                  <h3 className="font-display text-2xl font-bold text-white leading-snug mb-2">
                    Documented transparency from booking to final closing.
                  </h3>
                  <p className="text-xs text-[#C7D8D4] leading-relaxed">
                    Verify papers in person at our India HQ or over live video call from anywhere worldwide.
                  </p>
                </div>

                <div className="relative grid grid-cols-2 gap-3.5">
                  <div className="edr-tile-zoom rounded-2xl bg-white/[0.06] backdrop-blur-md border border-[#34D399]/35 p-4">
                    <p className="font-mono-num text-xl font-bold text-[#6EE7B7]">30 Yrs</p>
                    <p className="text-[11px] text-[#CFE0DC] mt-0.5">EC Title Check</p>
                  </div>
                  <div className="edr-tile-zoom rounded-2xl bg-white/[0.06] backdrop-blur-md border border-[#E8C675]/40 p-4">
                    <p className="font-mono-num text-xl font-bold text-[#F0D284]">100%</p>
                    <p className="text-[11px] text-[#CFE0DC] mt-0.5">Escrow Logged</p>
                  </div>
                  <div className="edr-tile-zoom rounded-2xl bg-white/[0.06] backdrop-blur-md border border-[#60A5FA]/35 p-4">
                    <p className="font-display text-lg font-bold text-[#93C5FD]">4 Bodies</p>
                    <p className="text-[11px] text-[#CFE0DC] mt-0.5">DTCP · HMDA · TUDA · RERA</p>
                  </div>
                  <div className="edr-tile-zoom rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/25 p-4">
                    <p className="font-display text-lg font-bold text-white">Global</p>
                    <p className="text-[11px] text-[#CFE0DC] mt-0.5">Live Video KYC</p>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal variant="right" delay={80} className="lg:col-span-7">
            <div className="h-full bg-white rounded-3xl border border-[#E2E8E5] px-7 sm:px-9 py-4 divide-y divide-[#E8EEEC] flex flex-col justify-center">
              {[
                {
                  step: '01.',
                  title: 'Choose a Plot in 3D or Submit Property to Sell',
                  desc: 'Compare exact facing, sq.ft measurements, and road widths across 684+ live plots—or list your existing land with our international desk.',
                },
                {
                  step: '02.',
                  title: 'Free Legal File Check & Guided Site Visit',
                  desc: 'Walk the layout with your family and inspect 30-year EC records, granite boundary markers, and approval numbers directly.',
                },
                {
                  step: '03.',
                  title: 'Spot Registration & Transparent Escrow Closing',
                  desc: 'Complete your purchase or sale cleanly with clear link deeds and verified bank transfers recorded in your personal client ledger.',
                },
                {
                  step: '04.',
                  title: 'Optional Return Offer & Open 2% Referral Payouts',
                  desc: 'Select limited-time plot purchases may opt into the 1 cooling month + 24 monthly payout plan. Anyone can share a referral link to earn 2% upon approval.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="py-5 px-2 -mx-2 rounded-xl flex items-start gap-5 transition-all duration-300 ease-out hover:translate-x-2 hover:bg-[#F4F8F6]"
                >
                  <span className="font-mono-num text-sm font-bold text-[#0D6B57] shrink-0 pt-0.5 w-7">
                    {item.step}
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#0F1D1B] mb-1">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#51615D] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* Buy & Sell Real Estate Desk */}
      <section id="buy-sell" className="pt-16 pb-12 lg:pt-20 lg:pb-14 bg-[#FAF9F6] edr-arch-grid-light border-t border-[#D6E0DC] overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-8 items-center mb-12">
            <ScrollReveal variant="left" className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6B57] mb-2">
                Global Buy &amp; Sell Real Estate Desk
              </p>
              <h2 className="font-display text-3xl lg:text-5xl font-bold tracking-tight text-[#0F1D1B] mb-4">
                Buying a plot or selling property? Talk to EDR GROUPS PVT LTD.
              </h2>
              <p className="text-sm sm:text-base text-[#51615D] leading-relaxed">
                EDR GROUPS PVT LTD operates as an international real estate buying and selling partner serving
                local families, NRIs, and global investors across high-growth corridors. Whether you
                want to buy a verified residential plot or sell your existing property at fair market
                value, our team handles valuation, legal checks, and registration end to end.
              </p>
            </ScrollReveal>
            <ScrollReveal variant="zoom-out" delay={80} className="lg:col-span-6">
              <div className="group relative rounded-3xl overflow-hidden shadow-[0_24px_54px_-22px_rgba(14,31,29,0.4)] border border-[#E2E8E5] aspect-[16/9]">
                <img
                  src={buySellImage}
                  alt="EDR GROUPS PVT LTD property consultation and brass key handover"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover edr-photo-zoom"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/85 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-3 text-white">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-white drop-shadow-sm">
                    <Building2 className="w-4 h-4 text-[#E8C675]" />
                    International Buyer &amp; Seller Advisory
                  </span>
                  <a
                    href="tel:+919160232405"
                    className="font-mono-num text-xs font-bold bg-[#0D6B57] hover:bg-[#095243] px-4 py-2 rounded-xl transition-colors"
                  >
                    +91 91602 32405
                  </a>
                </div>
              </div>
            </ScrollReveal>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Buy Card */}
            <ScrollReveal variant="zoom-in">
              <div className="group edr-card-zoom edr-glass-light h-full rounded-3xl border-2 edr-border-emerald p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="w-11 h-11 rounded-2xl bg-[#0D6B57] text-white flex items-center justify-center mb-4 edr-icon-pop shadow-sm">
                    <Home className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#0F1D1B] mb-2">
                    Buy a Plot or Land
                  </h3>
                  <p className="text-sm text-[#51615D] leading-relaxed mb-4">
                    Verified DTCP, HMDA, TUDA &amp; RERA clear-title plots with guided site visits and spot registration.
                  </p>
                  <ul className="space-y-2 text-sm text-[#2A3B37] mb-6">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0D6B57] mt-0.5 shrink-0" />
                      <span>Compare 684+ plots in real-time 3D with facing &amp; dimensions</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0D6B57] mt-0.5 shrink-0" />
                      <span>30-year EC check, legal support &amp; optional buyer offers</span>
                    </li>
                  </ul>
                </div>
                <div className="flex flex-wrap gap-3">
                  <a
                    href="#contact"
                    onClick={() => setInquiryType('buy')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold edr-btn-primary"
                  >
                    Inquire to Buy
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="#masterplan-3d"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold border border-[#DCE5E1] text-[#0F1D1B] hover:border-[#0D6B57] hover:bg-[#E9F4F1]/60 transition-colors"
                  >
                    Browse 3D Plots
                  </a>
                </div>
              </div>
            </ScrollReveal>

            {/* Sell Card */}
            <ScrollReveal variant="zoom-in" delay={90}>
              <div className="group edr-card-zoom edr-glass-light h-full rounded-3xl border-2 edr-border-gold p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="w-11 h-11 rounded-2xl bg-[#B88A2E] text-white flex items-center justify-center mb-4 edr-icon-pop shadow-sm">
                    <Tag className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#0F1D1B] mb-2">
                    Sell Your Property
                  </h3>
                  <p className="text-sm text-[#51615D] leading-relaxed mb-4">
                    List plots, land, or investment property with our desk for fair valuation and direct buyer closing.
                  </p>
                  <ul className="space-y-2 text-sm text-[#2A3B37] mb-6">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#B88A2E] mt-0.5 shrink-0" />
                      <span>Direct reach to verified Indian &amp; international buyers</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#B88A2E] mt-0.5 shrink-0" />
                      <span>End-to-end paperwork, screening &amp; smooth closing</span>
                    </li>
                  </ul>
                </div>
                <div>
                  <a
                    href="#contact"
                    onClick={() => setInquiryType('sell')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold edr-btn-gold"
                  >
                    List Property to Sell
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* Five Business Divisions Showcase */}
      <BrandIdentitySection />

      {/* Contact / Consultation Form */}
      <section id="contact" className="py-20 lg:py-24 bg-white border-t border-[#E2E8E5] overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-start">
          <ScrollReveal variant="left" className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wider text-[#0D6B57] mb-2">
              Contact Advisory Desk
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#0F1D1B] mb-4">
              {inquiryType === 'sell'
                ? 'List your property with us'
                : inquiryType === 'visit'
                ? 'Schedule a site or video visit'
                : 'Get in touch with our team'}
            </h2>
            <p className="text-sm text-[#51615D] leading-relaxed mb-8">
              Reach our international desk directly for plot availability, property sales, or legal verification.
            </p>

            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-[#F4F7FA] to-[#EBF2F0] border border-[#C9D6E2] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#4E5E6E]">Global Call / WhatsApp Advisory</p>
                  <a
                    href="tel:+919160232405"
                    className="font-mono-num text-lg font-bold text-[#0F2438] hover:text-[#0D6B57]"
                  >
                    +91 91602 32405
                  </a>
                </div>
                <a
                  href="https://wa.me/919160232405"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#25D366] hover:bg-[#1FB858] text-white shadow-sm transition-colors whitespace-nowrap"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.72.97.99-3.63-.24-.37a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.86-9.89 9.86zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                  </svg>
                  WhatsApp
                </a>
              </div>

              <div className="rounded-2xl bg-[#F4F6F8] border border-[#DCE3EA] p-5 grid sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-[#4E5E6E]">Email</p>
                  <p className="text-[#0F2438] font-medium mt-0.5 break-all">{settings.supportEmail}</p>
                </div>
                <div>
                  <p className="text-xs text-[#4E5E6E]">Global Operations · India HQ</p>
                  <p className="inline-flex items-center gap-1.5 text-[#0F2438] font-semibold mt-0.5">
                    <MapPin className="w-4 h-4 text-[#0D6B57] shrink-0" />
                    Tirupathi, AP · Worldwide Desk
                  </p>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal variant="zoom-in" delay={90} className="lg:col-span-7">
          <div className="rounded-2xl bg-[#F4F6F8] border border-[#D4DEE6] p-7 sm:p-8 shadow-sm">
            {inqSuccess ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="w-11 h-11 text-[#0D6B57] mx-auto mb-4" />
                <h3 className="font-display text-2xl font-semibold text-[#0F1D1B] mb-2">
                  Inquiry Received
                </h3>
                <p className="text-sm text-[#51615D] max-w-md mx-auto mb-6">
                  Our EDR GROUPS PVT LTD desk has logged your request and will share available plot numbers, the 3D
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
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D1B] mb-2">
                    How can we help you?
                  </label>
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE5E1]">
                    {(
                      [
                        { id: 'buy', label: 'Buy a Plot' },
                        { id: 'sell', label: 'Sell Property' },
                        { id: 'visit', label: 'Site Visit' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInquiryType(opt.id)}
                        className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          inquiryType === opt.id
                            ? opt.id === 'sell'
                              ? 'bg-[#B88A2E] text-white shadow-sm'
                              : 'bg-[#0D6B57] text-white shadow-sm'
                            : 'text-[#51615D] hover:bg-[#F4F6F5] hover:text-[#0F1D1B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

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
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">
                      {inquiryType === 'sell' ? 'Expected Sale Price' : 'Investment Range'}
                    </label>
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

                {inquiryType !== 'sell' && (
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Preferred Project</label>
                    <select
                      value={inqProject}
                      onChange={(e) => setInqProject(e.target.value)}
                      className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    >
                      {displayProjects.map((proj) => (
                        <option key={proj.id}>{proj.name}</option>
                      ))}
                      <option>Custom Plot Allocation</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">
                    {inquiryType === 'sell'
                      ? 'Property Location, Extent & Details'
                      : 'Notes / Questions'}
                  </label>
                  <textarea
                    rows={3}
                    value={inqMessage}
                    onChange={(e) => setInqMessage(e.target.value)}
                    placeholder={
                      inquiryType === 'sell'
                        ? 'Example: Plot / villa / land location (city & country), area extent, asking price, title status...'
                        : 'Share preferred plot number, facing, visit date, or referral question...'
                    }
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none resize-none"
                  />
                </div>

                {inqError && <p className="text-xs text-[#B91C1C] font-medium">{inqError}</p>}

                <button
                  type="submit"
                  disabled={inqSubmitting}
                  className={`px-6 py-3 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer ${
                    inquiryType === 'sell' ? 'edr-btn-gold' : 'edr-btn-primary'
                  }`}
                >
                  {inqSubmitting
                    ? 'Submitting...'
                    : inquiryType === 'sell'
                    ? 'Submit Property to Sell'
                    : inquiryType === 'visit'
                    ? 'Book Free Site Visit'
                    : 'Request Buy Consultation'}
                </button>
              </form>
            )}
          </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Corporate Navy–Obsidian–Emerald Footer matching the summit emblem */}
      <footer className="bg-gradient-to-b from-[#0C1D2E] via-[#0B1826] to-[#08131E] text-[#CBD5E1] py-14 border-t-2 border-[#C9A24B]/45">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between gap-10">
          <div className="max-w-sm">
            <div className="mb-4">
              <EdrLogo variant="dark" />
            </div>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              Multi-business group across Land Promoters, Constructions, Gold &amp; Silver,
              Bitcoin &amp; Crypto, and Global Trading.
            </p>
            <div className="flex items-center gap-3 mt-5" aria-label="EDR GROUPS PVT LTD social links">
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR GROUPS PVT LTD on Facebook"
                className="w-10 h-10 rounded-xl bg-[#1877F2] hover:brightness-110 hover:-translate-y-0.5 text-white flex items-center justify-center shadow-md transition-all"
              >
                <svg className="w-4.5 h-4.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR GROUPS PVT LTD on Instagram"
                className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:brightness-110 hover:-translate-y-0.5 text-white flex items-center justify-center shadow-md transition-all"
              >
                <svg className="w-4.5 h-4.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
                </svg>
              </a>
              <a
                href="https://wa.me/919160232405"
                target="_blank"
                rel="noreferrer"
                aria-label="EDR GROUPS PVT LTD on WhatsApp"
                className="w-10 h-10 rounded-xl bg-[#25D366] hover:brightness-110 hover:-translate-y-0.5 text-white flex items-center justify-center shadow-md transition-all"
              >
                <svg className="w-4.5 h-4.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.72.97.99-3.63-.24-.37a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.86-9.89 9.86zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                </svg>
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-10 text-xs">
            <div className="space-y-2.5">
              <p className="text-white font-semibold mb-2">Explore</p>
              <a href="#foundation" className="block hover:text-[#E8C675]">Divisions</a>
              <a href="#developments" className="block hover:text-[#E8C675]">Projects</a>
              <a href="#masterplan-3d" className="block hover:text-[#E8C675]">3D Brochure</a>
              <a href="#buy-sell" className="block hover:text-[#E8C675]">Buy / Sell</a>
              <a href="#calculator" className="block hover:text-[#E8C675]">Return Plan</a>
              <a href="#contact" className="block hover:text-[#E8C675]">Contact</a>
            </div>
            <div className="space-y-2.5">
              <p className="text-white font-semibold mb-2">Contact</p>
              <a href="tel:+919160232405" className="block font-mono-num hover:text-[#E8C675]">+91 91602 32405</a>
              <a href="https://wa.me/919160232405" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#6EE7B7] hover:text-white">
                <span className="w-2 h-2 rounded-full bg-[#25D366]" aria-hidden="true" />
                WhatsApp Advisory
              </a>
              <span className="block text-[#A7BDB7]">HQ: Tirupathi, India · Global Desk</span>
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
          <span>© {new Date().getFullYear()} EDR GROUPS PVT LTD. All rights reserved.</span>
          <span>Land · Constructions · Gold · Global Trading</span>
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
