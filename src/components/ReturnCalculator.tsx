import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Gift,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildReturnSchedule,
  formatINR,
  formatINRCompact,
  getCashbackBreakdown,
} from '../lib/finance';
import type { ProgramSettings } from '../lib/types';

interface ReturnCalculatorProps {
  settings: ProgramSettings;
  onStartBooking: (amount: number) => void;
}

interface CashbackTierRow {
  amount: number;
  label: string;
  popular?: boolean;
}

const CASHBACK_TIERS: CashbackTierRow[] = [
  { amount: 10000, label: '₹10 Thousand' },
  { amount: 50000, label: '₹50 Thousand' },
  { amount: 100000, label: '₹1 Lakh', popular: true },
  { amount: 500000, label: '₹5 Lakh' },
  { amount: 1000000, label: '₹10 Lakh', popular: true },
  { amount: 2000000, label: '₹20 Lakh' },
  { amount: 5000000, label: '₹50 Lakh' },
  { amount: 10000000, label: '₹1 Crore' },
  { amount: 50000000, label: '₹5 Crore' },
  { amount: 100000000, label: '₹10 Crore' },
];

const QUICK_PRESETS = [
  { amount: 10000, short: '₹10K' },
  { amount: 50000, short: '₹50K' },
  { amount: 100000, short: '₹1L' },
  { amount: 500000, short: '₹5L' },
  { amount: 1000000, short: '₹10L' },
  { amount: 5000000, short: '₹50L' },
  { amount: 10000000, short: '₹1Cr' },
  { amount: 100000000, short: '₹10Cr' },
];

type AmountFilter = 'all' | 'below_1l' | '1l_10l' | 'above_10l';

function formatReadableWords(amount: number): string {
  if (amount >= 10000000) {
    const cr = amount / 10000000;
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`;
  }
  if (amount >= 100000) {
    const l = amount / 100000;
    return `${Number.isInteger(l) ? l : l.toFixed(2)} Lakh`;
  }
  const k = amount / 1000;
  return `${Number.isInteger(k) ? k : k.toFixed(1)} Thousand`;
}

export function ReturnCalculator({ settings, onStartBooking }: ReturnCalculatorProps) {
  const safeMin = Math.max(1000, Number.isFinite(settings.minInvestment) ? settings.minInvestment : 10000);
  const safeMax = Math.max(safeMin + 1000, Number.isFinite(settings.maxInvestment) ? settings.maxInvestment : 100000000);
  const coolingMonths = Math.max(0, Math.round(Number.isFinite(settings.coolingMonths) ? settings.coolingMonths : 1));
  const payoutMonths = Math.max(1, Math.round(Number.isFinite(settings.payoutMonths) ? settings.payoutMonths : 24));
  const totalMonths = coolingMonths + payoutMonths;

  const [filter, setFilter] = useState<AmountFilter>('all');
  const [selectedAmount, setSelectedAmount] = useState<number>(Math.min(safeMax, Math.max(safeMin, 1000000)));
  const [amountInputDraft, setAmountInputDraft] = useState<string>(String(Math.min(safeMax, Math.max(safeMin, 1000000))));
  const [isEditingInput, setIsEditingInput] = useState(false);
  const [detailAmount, setDetailAmount] = useState<number | null>(null);

  const clampedAmount = Math.min(
    safeMax,
    Math.max(safeMin, Number.isFinite(selectedAmount) ? selectedAmount : Math.min(safeMax, 1000000))
  );

  const applyAmount = (val: number) => {
    const next = Math.min(safeMax, Math.max(safeMin, Math.round(val)));
    setSelectedAmount(next);
    setAmountInputDraft(String(next));
  };

  const breakdown = useMemo(
    () =>
      getCashbackBreakdown(
        clampedAmount,
        coolingMonths,
        payoutMonths,
        settings.totalReturnPercent,
        settings.referralL1Rate
      ),
    [clampedAmount, coolingMonths, payoutMonths, settings.totalReturnPercent, settings.referralL1Rate]
  );

  const detailSchedule = useMemo(
    () =>
      detailAmount
        ? buildReturnSchedule(
            detailAmount,
            coolingMonths,
            payoutMonths,
            settings.totalReturnPercent
          )
        : [],
    [detailAmount, coolingMonths, payoutMonths, settings.totalReturnPercent]
  );

  const counts = useMemo(() => {
    return {
      all: CASHBACK_TIERS.length,
      below_1l: CASHBACK_TIERS.filter((t) => t.amount < 100000).length,
      '1l_10l': CASHBACK_TIERS.filter((t) => t.amount >= 100000 && t.amount <= 1000000).length,
      above_10l: CASHBACK_TIERS.filter((t) => t.amount > 1000000).length,
    };
  }, []);

  const filteredTiers = useMemo(() => {
    if (filter === 'below_1l') return CASHBACK_TIERS.filter((t) => t.amount < 100000);
    if (filter === '1l_10l')
      return CASHBACK_TIERS.filter((t) => t.amount >= 100000 && t.amount <= 1000000);
    if (filter === 'above_10l') return CASHBACK_TIERS.filter((t) => t.amount > 1000000);
    return CASHBACK_TIERS;
  }, [filter]);

  const minLog = Math.log10(safeMin);
  const maxLog = Math.log10(safeMax);
  const sliderPos = maxLog > minLog ? ((Math.log10(clampedAmount) - minLog) / (maxLog - minLog)) * 100 : 0;

  const handleSlider = (pos: number) => {
    const raw = Math.pow(10, minLog + (pos / 100) * (maxLog - minLog));
    let rounded = raw;
    if (raw >= 10000000) rounded = Math.round(raw / 500000) * 500000;
    else if (raw >= 100000) rounded = Math.round(raw / 25000) * 25000;
    else rounded = Math.round(raw / 5000) * 5000;
    applyAmount(rounded);
  };

  return (
    <section
      id="calculator"
      className="py-20 lg:py-24 bg-[#FAF9F6] border-y border-[#E3DFD7] text-[#162328]"
    >
      <div className="max-w-7xl mx-auto px-6">
        {/* Classic Calm Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#8E6A1E] mb-2.5">
              <Sparkles className="w-3.5 h-3.5" />
              Optional Land Promoters Program · Limited-Time Offer
            </p>
            <h2 className="font-display text-3xl lg:text-[2.6rem] font-bold tracking-tight text-[#12232B] leading-tight">
              Monthly cashback schedule, at a glance.
            </h2>
            <p className="text-[15px] text-[#536266] mt-3 leading-relaxed">
              One of several concepts offered by EDR GROUPS PVT LTD. For select eligible plots from{' '}
              <strong className="text-[#12232B]">₹10,000</strong> to{' '}
              <strong className="text-[#12232B]">₹10 Crore</strong>, preview proposed monthly
              payouts and the open 2% referral bonus below.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 font-mono-num text-xs font-semibold text-[#0E6245] bg-[#EAF4EF] border border-[#C6DFD2] rounded-xl px-4 py-2.5 whitespace-nowrap shrink-0">
            ₹10,000 → ₹10,00,00,000
          </div>
        </div>

        {/* Simple 3-Step Visual How-It-Works Guide */}
        <div className="grid sm:grid-cols-3 gap-4 mb-10">
          <div className="rounded-2xl bg-white border border-[#E3DFD7] p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF3F4] text-[#12232B] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#536266]">Step 1</p>
              <p className="text-sm font-bold text-[#12232B] mt-0.5">Select &amp; Buy Plot</p>
              <p className="text-xs text-[#647276] mt-1 leading-relaxed">
                Choose any eligible plan between ₹10,000 and ₹10 Crore.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FBF6EA] border border-[#E7D3A3] p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#EFE0BC] text-[#7A5912] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8E6A1E]">
                Step 2 · Month 1
              </p>
              <p className="text-sm font-bold text-[#4D3809] mt-0.5">
                {settings.coolingMonths} Cooling Month
              </p>
              <p className="text-xs text-[#7A5F24] mt-1 leading-relaxed">
                Verification &amp; registration setup period before payouts start.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#EAF4EF] border border-[#C6DFD2] p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#CFE8DA] text-[#0E6245] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0E6245]">
                Step 3 · Months {coolingMonths + 1}–{totalMonths}
              </p>
              <p className="text-sm font-bold text-[#0A422E] mt-0.5">
                {payoutMonths} Monthly Payouts
              </p>
              <p className="text-xs text-[#2E624D] mt-1 leading-relaxed">
                ~{breakdown.monthlyPercentApprox.toFixed(2)}% paid monthly until {settings.totalReturnPercent}% is settled.
              </p>
            </div>
          </div>
        </div>

        {/* Classic Two-Column Calculator + Summary Card */}
        <div className="grid lg:grid-cols-12 gap-6 items-stretch mb-12">
          {/* Left: Clean Ivory Controls */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E3DFD7] shadow-[0_10px_30px_-20px_rgba(18,35,43,0.16)] p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <label
                    htmlFor="custom-cashback-amt"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#536266]"
                  >
                    Enter plot purchase amount
                  </label>
                  <p className="text-lg font-display font-bold text-[#0E6245] mt-1">
                    ₹{formatReadableWords(clampedAmount)}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-xl border-2 border-[#D4CFC5] focus-within:border-[#0E6245] bg-[#FAF9F6] px-4 py-2.5 transition-colors">
                  <span className="font-mono-num text-base font-semibold text-[#536266]">₹</span>
                  <input
                    id="custom-cashback-amt"
                    type="number"
                    min={safeMin}
                    max={safeMax}
                    step={10000}
                    value={isEditingInput ? amountInputDraft : clampedAmount}
                    onFocus={() => {
                      setIsEditingInput(true);
                      setAmountInputDraft(String(clampedAmount));
                    }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setAmountInputDraft(raw);
                      const val = Number(raw);
                      if (raw !== '' && Number.isFinite(val) && val >= safeMin && val <= safeMax) {
                        setSelectedAmount(Math.round(val));
                      }
                    }}
                    onBlur={() => {
                      setIsEditingInput(false);
                      const val = Number(amountInputDraft);
                      if (Number.isFinite(val) && amountInputDraft.trim() !== '') {
                        applyAmount(val);
                      } else {
                        setAmountInputDraft(String(clampedAmount));
                      }
                    }}
                    className="font-mono-num text-2xl font-bold text-[#12232B] w-44 text-right bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              {/* One-Tap Preset Amount Pills */}
              <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Quick amount presets">
                {QUICK_PRESETS.map((preset) => {
                  const active = clampedAmount === preset.amount;
                  return (
                    <button
                      key={preset.amount}
                      type="button"
                      onClick={() => applyAmount(preset.amount)}
                      className={`px-3.5 py-2 text-xs font-mono-num font-semibold rounded-lg border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0E6245] border-[#0E6245] text-white shadow-sm'
                          : 'bg-[#FAF9F6] border-[#E3DFD7] text-[#324348] hover:border-[#0E6245] hover:text-[#0E6245]'
                      }`}
                    >
                      {preset.short}
                    </button>
                  );
                })}
              </div>

              {/* Smooth Slider */}
              <div className="px-1">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.1}
                  value={sliderPos}
                  onChange={(e) => handleSlider(Number(e.target.value))}
                  aria-label="Custom plot purchase amount"
                  className="w-full edr-slider my-2"
                />
                <div className="flex justify-between text-xs font-mono-num text-[#647276] mt-1.5">
                  <span>₹10,000</span>
                  <span className="font-semibold text-[#12232B]">
                    {formatINR(clampedAmount)}
                  </span>
                  <span>₹10 Crore</span>
                </div>
              </div>
            </div>

            {/* Easy Visual Payout Bar */}
            <div className="rounded-xl bg-[#FAF9F6] border border-[#E3DFD7] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#12232B]">
                  Visual {totalMonths}-month payout timeline
                </span>
                <span className="font-mono-num text-[#536266]">
                  {coolingMonths} + {payoutMonths} = {totalMonths} months
                </span>
              </div>

              <div className="flex items-center gap-1.5 h-3.5 rounded-full overflow-hidden">
                {coolingMonths > 0 && (
                  <div
                    className="h-full bg-[#C99B3B] rounded-l-full"
                    style={{ width: `${Math.max(8, Math.round((coolingMonths / totalMonths) * 100))}%` }}
                    title={`Month${coolingMonths > 1 ? `s 1–${coolingMonths}` : ' 1'}: Cooling Period (₹0)`}
                  />
                )}
                <div
                  className={`h-full bg-[#0E6245] flex-1 ${coolingMonths > 0 ? 'rounded-r-full' : 'rounded-full'}`}
                  title={`Months ${coolingMonths + 1}–${totalMonths}: ${payoutMonths} monthly cashback payments`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#536266]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C99B3B]" />
                  {coolingMonths > 0 ? `Month${coolingMonths > 1 ? `s 1–${coolingMonths}` : ' 1'}: Cooling (₹0)` : 'No cooling period'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0E6245]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0E6245]" />
                  Months {coolingMonths + 1}–{totalMonths}: {payoutMonths} payouts (~
                  {breakdown.monthlyPercentApprox.toFixed(2)}%/mo)
                </span>
              </div>
            </div>
          </div>

          {/* Right: Summit Navy–Emerald–Gold Summary Card */}
          <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#0F2438] via-[#112A3E] to-[#0B3B33] text-white p-6 sm:p-8 flex flex-col justify-between shadow-[0_22px_46px_-22px_rgba(11,24,38,0.7)] border border-[#C9A24B]/35">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#B8CBD1]">Estimated monthly payout</p>
                  <p className="font-mono-num text-3xl sm:text-4xl font-bold text-white mt-1.5 tracking-tight">
                    {formatINR(breakdown.monthlyCashback, true)}
                  </p>
                  <p className="text-xs text-[#E5C16E] mt-1.5">
                    Paid monthly for {settings.payoutMonths - 1} months after cooling
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-[#12232B] bg-[#E5C16E] px-2.5 py-1 rounded-lg shrink-0">
                  100% Back
                </span>
              </div>

              <div className="rounded-xl bg-white/[0.06] border border-white/10 divide-y divide-white/10 text-sm">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#D1DFE3]">Final ({totalMonths}th) month payout</p>
                    <p className="text-[11px] text-[#95ABB2]">Adjusted to settle exact total</p>
                  </div>
                  <p className="font-mono-num font-semibold text-white">
                    {formatINR(breakdown.finalCashback, true)}
                  </p>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <p className="text-xs text-[#D1DFE3]">Total returned ({settings.totalReturnPercent}%)</p>
                  <p className="font-mono-num font-bold text-[#74D9B0]">
                    {formatINR(breakdown.totalCashback, true)}
                  </p>
                </div>
              </div>

              {/* Legal Gate & Legacy Referral Retirement Notice */}
              <div className="rounded-xl bg-[#272318] border border-[#C99B3B]/45 p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Gift className="w-4 h-4 text-[#E5C16E] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-[#F3D896]">
                      Illustrative Schedule · Pending Legal Approval
                    </p>
                    <p className="text-[11px] text-[#D8C59A] mt-0.5">
                      New live cashback enrollments are disabled pending regulatory approval. Existing signed historical agreements remain honored.
                    </p>
                  </div>
                </div>
                <p className="font-mono-num text-xs font-bold text-[#F3D896] shrink-0">
                  Illustrative
                </p>
              </div>
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => onStartBooking(clampedAmount)}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 text-sm font-semibold rounded-xl edr-btn-gold edr-btn-shimmer cursor-pointer"
              >
                Book at {formatINRCompact(clampedAmount)}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDetailAmount(clampedAmount)}
                className="w-full py-2.5 rounded-xl text-xs font-medium text-[#D1DFE3] hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 transition-colors cursor-pointer"
              >
                View full {totalMonths}-month payout schedule
              </button>
            </div>
          </div>
        </div>

        {/* Comparison Table Header & Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#12232B]">
              Compare popular purchase amounts
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#536266] mt-1.5">
              <span>Click any row to load it into the calculator above.</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#3B6D8C]" aria-hidden="true" />
                Below ₹1L
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0D6B57]" aria-hidden="true" />
                ₹1L – ₹10L
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#C9A852]" aria-hidden="true" />
                Above ₹10L
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#EEF2F1] border border-[#D4DFDC] w-fit">
            {(
              [
                { id: 'all', label: 'All', count: counts.all, activeCls: 'bg-[#132B42] text-white' },
                { id: 'below_1l', label: 'Below ₹1L', count: counts.below_1l, activeCls: 'bg-[#3B6D8C] text-white' },
                { id: '1l_10l', label: '₹1L – ₹10L', count: counts['1l_10l'], activeCls: 'bg-[#0D6B57] text-white' },
                { id: 'above_10l', label: 'Above ₹10L', count: counts.above_10l, activeCls: 'bg-[#B88D2F] text-white' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                  filter === item.id
                    ? `${item.activeCls} shadow-sm`
                    : 'text-[#425459] hover:text-[#12232B] hover:bg-white/80'
                }`}
              >
                <span>{item.label}</span>
                <span className={`font-mono-num text-[10px] ${filter === item.id ? 'opacity-85' : 'opacity-60'}`}>
                  ({item.count})
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Executive Gradient Header + Row-by-Row Tinted Comparison Table */}
        <div className="rounded-2xl bg-white border border-[#C9D6D2] shadow-[0_20px_48px_-24px_rgba(15,36,56,0.28)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D5244] border-b-2 border-[#C9A852] text-[11.5px] font-bold uppercase tracking-wider text-white">
                  <th className="py-4 px-5">Purchase Amount</th>
                  <th className="py-4 px-4 text-right text-[#86EFAC]">Monthly Payout</th>
                  <th className="py-4 px-4 text-right text-[#D7E3EA]">Final Month</th>
                  <th className="py-4 px-4 text-right text-white">Total Back (100%)</th>
                  <th className="py-4 px-4 text-right text-[#F3D48B]">2% Referral</th>
                  <th className="py-4 px-5 text-right text-white">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAE8]">
                {filteredTiers.map((tier, idx) => {
                  const row = getCashbackBreakdown(
                    tier.amount,
                    settings.coolingMonths,
                    settings.payoutMonths,
                    settings.totalReturnPercent,
                    settings.referralL1Rate
                  );
                  const isSelected = clampedAmount === tier.amount;
                  const isBelow1L = tier.amount < 100000;
                  const isMid = tier.amount >= 100000 && tier.amount <= 1000000;

                  const stripeBg = isSelected
                    ? 'bg-gradient-to-r from-[#E2F2EB] via-[#EFF7F4] to-[#FBF4E2] ring-1 ring-inset ring-[#0D6B57]/35'
                    : tier.popular
                    ? 'bg-[#FBF6E8] hover:bg-[#F5EBD0]'
                    : isBelow1L
                    ? idx % 2 === 0
                      ? 'bg-[#F6F9FC] hover:bg-[#EBF2F8]'
                      : 'bg-white hover:bg-[#EBF2F8]'
                    : isMid
                    ? idx % 2 === 0
                      ? 'bg-[#F2F8F6] hover:bg-[#E4F1EC]'
                      : 'bg-white hover:bg-[#E4F1EC]'
                    : idx % 2 === 0
                    ? 'bg-[#FAF7F0] hover:bg-[#F3ECDA]'
                    : 'bg-white hover:bg-[#F3ECDA]';

                  const leftAccent = isSelected
                    ? 'border-l-4 border-l-[#0D6B57]'
                    : isBelow1L
                    ? 'border-l-4 border-l-[#3B6D8C]'
                    : isMid
                    ? 'border-l-4 border-l-[#0D6B57]'
                    : 'border-l-4 border-l-[#C9A852]';

                  const btnCls = isSelected
                    ? 'bg-[#0D6B57] text-white border-[#0D6B57] shadow-xs'
                    : isBelow1L
                    ? 'border-[#B9CEDC] bg-[#EDF4F9] text-[#28536E] hover:bg-[#3B6D8C] hover:text-white hover:border-[#3B6D8C]'
                    : isMid
                    ? 'border-[#BBD9CE] bg-[#E8F4EF] text-[#0D6B57] hover:bg-[#0D6B57] hover:text-white hover:border-[#0D6B57]'
                    : 'border-[#E2CC92] bg-[#FBF2DC] text-[#846218] hover:bg-[#B88D2F] hover:text-white hover:border-[#B88D2F]';

                  const numBadgeCls = isBelow1L
                    ? 'bg-[#E6EFF5] text-[#28536E]'
                    : isMid
                    ? 'bg-[#E3F1EC] text-[#0D6B57]'
                    : 'bg-[#F5E9CA] text-[#846218]';

                  return (
                    <tr
                      key={tier.amount}
                      onClick={() => setSelectedAmount(tier.amount)}
                      className={`group cursor-pointer transition-all duration-200 ${stripeBg} ${leftAccent}`}
                    >
                      <td className="py-4 px-5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`font-mono-num text-[10px] font-bold px-2 py-0.5 rounded-md ${numBadgeCls}`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-mono-num font-bold text-[#10222E] text-[15px]">
                            {formatINR(tier.amount)}
                          </span>
                          {tier.popular && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#6E4F0E] bg-gradient-to-r from-[#F6E2A6] to-[#E9C86E] border border-[#D4AF4E] px-2 py-0.5 rounded-md shadow-xs">
                              Popular
                            </span>
                          )}
                          {isSelected && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-[#0D6B57] px-2 py-0.5 rounded-md">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#59686D] mt-1 pl-8">
                          {tier.label} · {settings.coolingMonths} cooling + {settings.payoutMonths}{' '}
                          monthly
                        </p>
                      </td>
                      <td className="py-4 px-4 text-right font-mono-num font-bold text-[#0C6A4E] text-[14.5px]">
                        {formatINR(row.monthlyCashback, true)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-num text-[#364950]">
                        {formatINR(row.finalCashback, true)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-num font-bold text-[#132B42]">
                        {formatINR(row.totalCashback, true)}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <span className="inline-block font-mono-num font-bold text-[#8B6516] bg-[#FDF4DC]/90 border border-[#E8D090] px-2.5 py-1 rounded-lg">
                          {formatINR(row.referralBonus2Pct, true)}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAmount(tier.amount);
                            setDetailAmount(tier.amount);
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-200 hover:scale-[1.04] cursor-pointer ${btnCls}`}
                        >
                          View schedule
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Friendly Plain-English Terms Note */}
        <div className="mt-5 rounded-xl bg-gradient-to-r from-[#F6F4EE] to-[#F2F6F4] border border-[#D8D3C6] border-l-4 border-l-[#C9A852] px-4 py-3.5 flex items-start gap-3 text-xs text-[#4A595E] leading-relaxed">
          <Info className="w-4 h-4 text-[#9E7B2B] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#132B42]">Offer note:</strong> This {settings.totalReturnPercent}% monthly cashback plan
            ({coolingMonths} cooling month{coolingMonths === 1 ? '' : 's'} + {payoutMonths} monthly payouts) is available on eligible plot purchases during the
            current limited-time offer window. Future seasons or projects may offer different
            promotional terms. The {totalMonths}th month payout is adjusted by paise so your total returned
            equals the exact scheduled amount.
          </p>
        </div>
      </div>

      {/* Payout Schedule Detail Modal */}
      {detailAmount !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#0B171D]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`${totalMonths}-month payout schedule`}
        >
          <div className="bg-white border border-[#E3DFD7] rounded-2xl max-w-3xl w-full my-8 max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-5 bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D5244] border-b-2 border-[#C9A24B] text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#E5C16E] font-semibold mb-1">
                  {totalMonths}-Month Payout Schedule
                </p>
                <h3 className="font-display text-2xl font-bold text-white">
                  {formatINR(detailAmount, true)}{' '}
                  <span className="text-[#B8CBD1] font-medium text-base">
                    ({formatReadableWords(detailAmount)})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailAmount(null)}
                aria-label="Close schedule details"
                className="p-2 rounded-lg text-[#B8CBD1] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Modal Summary KPI Strip */}
            <div className="grid grid-cols-3 divide-x divide-[#E3DFD7] bg-[#FAF9F6] border-b border-[#E3DFD7] text-center py-3.5 px-4 text-xs">
              <div>
                <p className="text-[#647276]">Monthly Payout</p>
                <p className="font-mono-num font-bold text-[#0E6245] text-sm mt-0.5">
                  {formatINR(detailAmount / settings.payoutMonths, true)}
                </p>
              </div>
              <div>
                <p className="text-[#647276]">Total Returned</p>
                <p className="font-mono-num font-bold text-[#12232B] text-sm mt-0.5">
                  {formatINR(detailAmount, true)}
                </p>
              </div>
              <div>
                <p className="text-[#647276]">2% Referral Bonus</p>
                <p className="font-mono-num font-bold text-[#8E6A1E] text-sm mt-0.5">
                  {formatINR((detailAmount * settings.referralL1Rate) / 100, true)}
                </p>
              </div>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-[#F2F0EA] border-b border-[#DED9CE] text-[11px] font-semibold uppercase tracking-wider text-[#4F5D61]">
                  <tr>
                    <th className="py-3 px-5">Month</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4 text-right">Cashback</th>
                    <th className="py-3 px-4 text-right">Total Received</th>
                    <th className="py-3 px-5 text-right">Settled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {detailSchedule.map((row) => (
                    <tr
                      key={row.monthNumber}
                      className={row.isCooling ? 'bg-[#FBF6EA]' : 'hover:bg-[#FAF9F6]'}
                    >
                      <td className="py-2.5 px-5 font-mono-num font-medium text-[#12232B]">
                        {row.monthNumber}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {row.isCooling ? (
                          <span className="text-[#8E6A1E] font-semibold">
                            Cooling Month (Registration)
                          </span>
                        ) : (
                          <span className="text-[#324348]">{row.label}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#0E6245]">
                        {formatINR(row.payoutAmount, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#536266]">
                        {formatINR(row.cumulativeReturned, true)}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono-num text-xs font-medium text-[#12232B]">
                        {row.recoveryPercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-[#E3DFD7] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#536266]">
                Anyone referring this buyer receives{' '}
                <strong className="font-mono-num text-[#8E6A1E]">
                  {formatINR((detailAmount * settings.referralL1Rate) / 100, true)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  const amt = detailAmount;
                  setDetailAmount(null);
                  onStartBooking(amt);
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold edr-btn-primary edr-btn-shimmer cursor-pointer inline-flex items-center gap-1.5"
              >
                Book This Amount
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
