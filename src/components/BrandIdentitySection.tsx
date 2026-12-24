import { Building2, Coins, Gem, HardHat, TrendingUp } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';
import { Tilt3DCard } from './Tilt3DCard';

const DIVISIONS = [
  {
    icon: Building2,
    name: 'Land Promoters',
    swatch: 'bg-gradient-to-br from-[#0F2438] to-[#0D6B57]',
    border: 'edr-border-emerald',
    desc: 'DTCP, HMDA, TUDA & RERA clear-title plots and gated layouts across high-growth corridors.',
  },
  {
    icon: HardHat,
    name: 'Constructions',
    swatch: 'bg-gradient-to-br from-[#2B4C6F] to-[#132B42]',
    border: 'edr-border-navy',
    desc: 'Residential villas, gated apartments, and commercial developments built to endure.',
  },
  {
    icon: Coins,
    name: 'Gold & Silver',
    swatch: 'bg-gradient-to-br from-[#E7D18B] via-[#C9A852] to-[#9E7B2B]',
    border: 'edr-border-gold',
    desc: 'Physical bullion and precious-metal holdings rooted in timeless value.',
  },
  {
    icon: Gem,
    name: 'Bitcoin & Crypto',
    swatch: 'bg-gradient-to-br from-[#CBD5E1] to-[#64748B]',
    border: 'edr-border-slate',
    desc: 'Disciplined digital asset participation guided by long-term market insight.',
  },
  {
    icon: TrendingUp,
    name: 'Global Trading',
    swatch: 'bg-gradient-to-br from-[#0D6B57] to-[#132B42]',
    border: 'edr-border-emerald',
    desc: 'Multi-market trading connecting our Tirupathi HQ with international partners.',
  },
];

export function BrandIdentitySection() {
  return (
    <section
      id="foundation"
      className="relative py-14 lg:py-18 bg-white border-y border-[#E2E8E5] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6">
        <ScrollReveal variant="mask-rise">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-9">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#0D6B57] mb-2">
                Our Business Divisions
              </p>
              <h2 className="font-display text-3xl lg:text-[2.5rem] font-bold tracking-tight text-[#0F2438] text-balance leading-tight">
                Five wealth pillars under one trusted group
              </h2>
            </div>
            <p className="text-sm text-[#4E5E6E] max-w-md leading-relaxed">
              Diversified across real assets, constructions, precious metals, digital markets, and global trade—managed with transparent governance.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {DIVISIONS.map((div, idx) => {
            const Icon = div.icon;
            return (
              <ScrollReveal key={div.name} variant="zoom-pop" delay={idx * 55} className="h-full">
                <Tilt3DCard maxTilt={5} glare="gold" className="h-full rounded-2xl">
                  <div
                    className={`group edr-card-zoom bg-[#F8FAFC] h-full rounded-2xl border ${div.border} p-5`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl ${div.swatch} text-white flex items-center justify-center mb-4 edr-icon-pop shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-[1.05rem] font-bold text-[#0F2438] mb-1.5">
                      {div.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#4E5E6E]">
                      {div.desc}
                    </p>
                  </div>
                </Tilt3DCard>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
