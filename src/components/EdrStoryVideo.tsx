import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe,
  Handshake,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ESTATE_IMAGES } from '../lib/catalog';
import { ScrollReveal } from './ScrollReveal';

interface VideoScene {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  metric: string;
  metricLabel: string;
  narration: string;
  image: string;
  accent: string;
  ctaLabel: string;
  ctaHref: string;
}

const SCENES: VideoScene[] = [
  {
    id: 'welcome',
    tag: '01 · Who We Are',
    title: 'Welcome to EDR GROUPS PVT LTD — Built on Trust',
    subtitle:
      'A diversified international group across Land Promoters, Constructions, Gold & Silver, Digital Assets, and Global Trading.',
    metric: '5',
    metricLabel: 'Core Divisions',
    narration:
      'Welcome to EDR GROUPS PVT LTD—a diversified group spanning Land Promoters, Constructions, Gold and Silver, Digital Assets, and Global Trading.',
    image: ESTATE_IMAGES.hero,
    accent: 'from-[#0D6B57] to-[#14B88A]',
    ctaLabel: 'Explore Projects',
    ctaHref: '#developments',
  },
  {
    id: 'verified',
    tag: '02 · Clear Titles',
    title: '100% Government-Approved & Clear-Title Land',
    subtitle:
      'Every community carries verified DTCP, TUDA, HMDA, or RERA sanctions with 30-year EC checks for peace of mind.',
    metric: '100%',
    metricLabel: 'Title Verified',
    narration:
      'Every EDR GROUPS PVT LTD layout is DTCP, TUDA, HMDA, or RERA approved with clear link documents verified for immediate registration.',
    image: ESTATE_IMAGES.clear_title_docs,
    accent: 'from-[#1D4ED8] to-[#0EA5E9]',
    ctaLabel: 'See Legal Process',
    ctaHref: '#gallery',
  },
  {
    id: 'cashback',
    tag: '03 · Historical Program (Gated)',
    title: 'Optional Schemes Subject to Legal Review',
    subtitle:
      'Legacy return schedules are paused for new bookings pending specialist legal approval. Existing signed agreements remain honored.',
    metric: '5-Lvl',
    metricLabel: 'Active Unilevel Plan',
    narration:
      'All active agent compensation runs on the transparent 5-Level Unilevel Plan, while optional historical return schedules remain paused for new bookings pending formal legal approval.',
    image: ESTATE_IMAGES.clubhouse_lifestyle,
    accent: 'from-[#B88A2E] to-[#DFB457]',
    ctaLabel: 'Open Calculator',
    ctaHref: '#calculator',
  },
  {
    id: '3d-brochure',
    tag: '04 · Live 3D View',
    title: 'Inspect Every Plot Number in Real-Time 3D',
    subtitle:
      'Each project has its own bespoke 3D brochure showing exact plot measurements, facing, ₹/sq.ft rate, and availability colors.',
    metric: '740',
    metricLabel: '3D Plots Live',
    narration:
      'Every project comes with its own interactive 3D brochure so you can inspect facing, measurements, pricing per square foot, and real-time availability.',
    image: ESTATE_IMAGES.tirumala_meadows,
    accent: 'from-[#0D9488] to-[#10B981]',
    ctaLabel: 'Open 3D Brochure',
    ctaHref: '#masterplan-3d',
  },
  {
    id: 'referral',
    tag: '05 · Earn Together',
    title: 'Direct 2% Referral Bonus — Open to Everyone',
    subtitle:
      'Share EDR GROUPS PVT LTD with friends, family, or investors and earn a flat 2% reward straight to your bank or UPI upon approval.',
    metric: '2%',
    metricLabel: 'Direct Bonus',
    narration:
      'Anyone can share EDR GROUPS PVT LTD and earn a direct 2 percent referral bonus upon every approved purchase, tracked clearly in your dashboard.',
    image: ESTATE_IMAGES.family_site_visit,
    accent: 'from-[#D97706] to-[#F59E0B]',
    ctaLabel: 'See Referral Plan',
    ctaHref: '#referral',
  },
  {
    id: 'buy-sell',
    tag: '06 · Direct Desk',
    title: 'Buy or Sell From Anywhere in the World',
    subtitle:
      'Speak directly with our international real estate advisory desk for virtual walkthroughs, property valuation, legal checks, and closing support.',
    metric: '24/7',
    metricLabel: 'Global Advisory',
    narration:
      'Ready to buy a plot or sell your property from anywhere in the world? Call or WhatsApp EDR GROUPS PVT LTD at +91 91602 32405.',
    image: ESTATE_IMAGES.buy_sell_handover,
    accent: 'from-[#16A34A] to-[#25D366]',
    ctaLabel: 'Buy / Sell Inquiry',
    ctaHref: '#contact',
  },
];

const SCENE_DURATION_MS = 5200;

interface EdrStoryVideoProps {
  onSelectMode?: (mode: 'buy' | 'sell') => void;
}

export function EdrStoryVideo({ onSelectMode }: EdrStoryVideoProps) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [progress, setProgress] = useState(0);

  const scene = SCENES[index];

  // Auto-advance reel timer
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!playing || prefersReduced) return;

    const tickMs = 60;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (tickMs / SCENE_DURATION_MS) * 100;
        if (next >= 100) {
          setIndex((i) => (i + 1) % SCENES.length);
          return 0;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [playing, index]);

  // Optional live browser voiceover narration when user turns sound ON
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (!soundOn || !playing) return;

    const utter = new SpeechSynthesisUtterance(scene.narration);
    utter.lang = 'en-IN';
    utter.rate = 0.98;
    utter.pitch = 1;
    window.speechSynthesis.speak(utter);

    return () => {
      window.speechSynthesis.cancel();
    };
  }, [index, soundOn, playing, scene.narration]);

  const goTo = (nextIdx: number) => {
    const wrapped = (nextIdx + SCENES.length) % SCENES.length;
    setIndex(wrapped);
    setProgress(0);
  };

  const handleCta = () => {
    if (scene.id === 'buy-sell' && onSelectMode) onSelectMode('sell');
  };

  return (
    <section
      id="why-edr"
      className="pt-16 pb-12 lg:pt-20 lg:pb-14 bg-gradient-to-b from-[#0B1826] via-[#0E2031] to-[#0A2022] text-white overflow-hidden relative"
    >
      <div className="absolute inset-0 edr-grid-overlay opacity-25 pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-6">
        <ScrollReveal variant="mask-rise">
          <div className="grid lg:grid-cols-12 gap-8 items-end mb-10">
            <div className="lg:col-span-7">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#E8C675] mb-3">
                <Globe className="w-4 h-4 text-[#34D399]" />
                International Real Estate · India &amp; Global Advisory
              </p>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white text-balance">
                Why choose <span className="edr-gold-text-live">EDR GROUPS PVT LTD?</span>
              </h2>
            </div>
            <div className="lg:col-span-5 lg:text-right">
              <p className="text-sm sm:text-base text-[#C4D6D1] leading-relaxed lg:ml-auto max-w-md">
                Built for buyers, sellers, and global NRI investors who demand clear titles, live 3D plot
                transparency, and direct human support—without hidden friction.
              </p>
            </div>
          </div>
        </ScrollReveal>

        {/* Main 16:9 Cinema Frame */}
        <ScrollReveal variant="zoom-out" delay={80}>
        <div className="rounded-3xl overflow-hidden border border-[#CBD5E1]/20 bg-[#08131E] shadow-[0_36px_80px_-24px_rgba(0,0,0,0.85)]">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] lg:aspect-[21/9] min-h-[380px] overflow-hidden">
            {/* Background Animated Ken Burns Image */}
            <img
              key={scene.id}
              src={scene.image}
              alt={scene.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                // Safe fallback to verified bundled estate image if asset hasn't loaded
                const img = e.currentTarget;
                if (img.src !== window.location.origin + ESTATE_IMAGES.hero) {
                  img.src = ESTATE_IMAGES.hero;
                }
              }}
              className="absolute inset-0 w-full h-full object-cover edr-kenburns transition-opacity duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#071321]/95 via-[#0B1F30]/76 to-[#092422]/36" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/90 via-transparent to-[#071321]/45" />

            {/* Top Segmented Video Progress Bar */}
            <div className="absolute top-0 inset-x-0 z-20 p-4 sm:p-6 flex items-center gap-1.5">
              {SCENES.map((s, i) => {
                const fill = i < index ? 100 : i === index ? progress : 0;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Jump to scene ${i + 1}: ${s.title}`}
                    onClick={() => goTo(i)}
                    className="h-1.5 flex-1 rounded-full bg-white/25 overflow-hidden cursor-pointer hover:bg-white/40 transition-colors"
                  >
                    <span
                      className={`block h-full bg-gradient-to-r ${scene.accent} transition-[width] duration-100 ease-linear`}
                      style={{ width: `${fill}%` }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Top Corner Audio & Scene Label */}
            <div className="absolute top-8 sm:top-11 left-4 sm:left-6 right-4 sm:right-6 z-20 flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold tracking-wider text-[#F0D284] drop-shadow-sm">
                {scene.tag} · {index + 1} / {SCENES.length}
              </span>
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer transition-colors"
                aria-label={soundOn ? 'Mute voice narration' : 'Enable voice narration'}
              >
                {soundOn ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
                    Voice On
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#D1DFE3]" />
                    Voice Off
                  </>
                )}
              </button>
            </div>

            {/* Main Scene Copy Overlay */}
            <div className="relative z-10 h-full flex items-end p-6 sm:p-10 lg:p-12 pt-20">
              <div className="w-full grid lg:grid-cols-12 gap-6 items-end">
                <div className="lg:col-span-8 space-y-3 sm:space-y-4">
                  <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight max-w-2xl">
                    {scene.title}
                  </h3>
                  <p className="text-sm sm:text-base text-[#D3E0DD] leading-relaxed max-w-2xl">
                    {scene.subtitle}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <a
                      href={scene.ctaHref}
                      onClick={handleCta}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold edr-btn-gold edr-btn-shimmer"
                    >
                      {scene.ctaLabel}
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <span className="hidden sm:inline-block text-xs text-[#A7BDB7] italic max-w-md truncate">
                      “{scene.narration}”
                    </span>
                  </div>
                </div>

                <div className="hidden lg:flex lg:col-span-4 justify-end">
                  <div className="rounded-2xl bg-black/50 backdrop-blur-md border border-white/20 px-6 py-4 text-right">
                    <p
                      className={`font-mono-num text-4xl font-extrabold bg-gradient-to-r ${scene.accent} bg-clip-text text-transparent`}
                    >
                      {scene.metric}
                    </p>
                    <p className="text-xs font-medium text-[#D3E0DD] mt-1">{scene.metricLabel}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Video Transport Controls + Scene Strip */}
          <div className="bg-[#0D1E2E] border-t border-[#C9A24B]/25 px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goTo(index - 1)}
                aria-label="Previous scene"
                className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="px-4 h-10 rounded-xl bg-[#0D6B57] hover:bg-[#095243] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                {playing ? (
                  <>
                    <Pause className="w-4 h-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Play Video
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => goTo(index + 1)}
                aria-label="Next scene"
                className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIndex(0);
                  setProgress(0);
                  setPlaying(true);
                }}
                aria-label="Restart video"
                className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-[#D3E0DD] flex items-center justify-center cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
              {SCENES.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goTo(i)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all border ${
                    i === index
                      ? 'bg-gradient-to-r from-[#E5C372] to-[#C9A24B] text-[#0B1726] border-[#DFB457] font-semibold'
                      : 'bg-white/[0.05] text-[#CBD5E1] border-white/10 hover:bg-white/[0.12]'
                  }`}
                >
                  {i + 1}. {s.tag.split(' · ')[1]}
                </button>
              ))}
            </div>
          </div>
        </div>
        </ScrollReveal>

        {/* 4 Signature Advantage Pillars */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
          {[
            {
              icon: Globe,
              iconColor: 'text-[#34D399]',
              num: '01.',
              title: 'International & NRI Ready',
              desc: 'Remote video walkthroughs, interactive 3D plot selection, digital document review, and support across time zones.',
            },
            {
              icon: ShieldCheck,
              iconColor: 'text-[#60A5FA]',
              num: '02.',
              title: 'Clear-Title Assurance',
              desc: 'Every development undergoes 30-year EC verification with approved layout sanctions and clean link documentation.',
            },
            {
              icon: Handshake,
              iconColor: 'text-[#F0D284]',
              num: '03.',
              title: 'Direct Buy & Sell Desk',
              desc: 'Fair market valuation, verified buyer-seller matching, and complete registration support without middlemen delays.',
            },
            {
              icon: Layers,
              iconColor: 'text-[#FBBF24]',
              num: '04.',
              title: 'Constructions, Gold & More',
              desc: 'Beyond Land Promoters, we deliver constructions, Gold & Silver bullion, global trading, plus optional plot offers.',
            },
          ].map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <ScrollReveal key={pillar.num} variant="zoom-pop" delay={idx * 75}>
                <div className="group edr-card-zoom h-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] hover:border-[#E8C675]/50 border border-white/10 p-6 transition-colors">
                  <div className="flex items-center justify-between mb-4">
                    <Icon className={`w-5 h-5 ${pillar.iconColor} edr-icon-pop`} />
                    <span className="font-mono-num text-xs font-semibold text-[#9DB6B0]">
                      {pillar.num}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#B8CCC7] leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Global Snapshot Strip */}
        <ScrollReveal variant="rise" delay={120}>
          <div className="mt-8 pt-7 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1">
              <div>
                <p className="font-mono-num text-2xl font-bold text-white">6</p>
                <p className="text-xs text-[#9DB6B0] mt-0.5">Active Developments</p>
              </div>
              <div>
                <p className="font-mono-num text-2xl font-bold text-[#34D399]">740</p>
                <p className="text-xs text-[#9DB6B0] mt-0.5">Interactive 3D Plots</p>
              </div>
              <div>
                <p className="font-mono-num text-2xl font-bold text-[#F0D284]">Global</p>
                <p className="text-xs text-[#9DB6B0] mt-0.5">India &amp; NRI Support</p>
              </div>
              <div>
                <p className="font-mono-num text-2xl font-bold text-white">2%</p>
                <p className="text-xs text-[#9DB6B0] mt-0.5">Open Referral Bonus</p>
              </div>
            </div>

            <a
              href="#masterplan-3d"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-semibold edr-btn-gold whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4" />
              Inspect Live 3D Layouts
            </a>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
