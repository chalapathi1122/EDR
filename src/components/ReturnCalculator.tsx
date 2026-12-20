import { useMemo, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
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
  popular?: boolean;
}

const CASHBACK_TIERS: CashbackTierRow[] = [
  { amount: 10000 },
  { amount: 50000 },
  { amount: 100000, popular: true },
  { amount: 200000 },
  { amount: 500000 },
  { amount: 1000000, popular: true },
  { amount: 1500000 },
  { amount: 2000000 },
  { amount: 5000000 },
  { amount: 7500000 },
  { amount: 10000000 },
  { amount: 20000000 },
  { amount: 50000000 },
  { amount: 100000000 },
];

type AmountFilter = 'all' | 'below_1l' | '1l_10l' | 'above_10l';

export function ReturnCalculator({ settings, onStartBooking }: ReturnCalculatorProps) {
  const [filter, setFilter] = useState<AmountFilter>('all');
  const [selectedAmount, setSelectedAmount] = useState<number>(1000000);
  const [detailAmount, setDetailAmount] = useState<number | null>(null);

  const clampedAmount = Math.min(
    100000000,
    Math.max(10000, Number.isFinite(selectedAmount) ? selectedAmount : 1000000)
  );

  const breakdown = useMemo(
    () =>
      getCashbackBreakdown(
        clampedAmount,
        settings.coolingMonths,
        settings.payoutMonths,
        settings.totalReturnPercent,
        settings.referralL1Rate
      ),
    [clampedAmount, settings]
  );

  const detailSchedule = useMemo(
    () =>
      detailAmount
        ? buildReturnSchedule(
            detailAmount,
            settings.coolingMonths,
            settings.payoutMonths,
            settings.totalReturnPercent
          )
        : [],
    [detailAmount, settings]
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

  const minLog = Math.log10(10000);
  const maxLog = Math.log10(100000000);
  const sliderPos = ((Math.log10(clampedAmount) - minLog) / (maxLog - minLog)) * 100;

  const handleSlider = (pos: number) => {
    const raw = Math.pow(10, minLog + (pos / 100) * (maxLog - minLog));
    let rounded = raw;
    if (raw >= 10000000) rounded = Math.round(raw / 500000) * 500000;
    else if (raw >= 100000) rounded = Math.round(raw / 25000) * 25000;
    else rounded = Math.round(raw / 5000) * 5000;
    setSelectedAmount(Math.min(100000000, Math.max(10000, rounded)));
  };

  return (
    <section id="calculator" className="py-20 lg:py-24 bg-white border-y border-[#E2E8E5]">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#A67C23] mb-2">
              Limited-Time Offer · 100% Return Scheme
            </p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0F1D1B]">
              Monthly proposed cashback, at a glance.
            </h2>
            <p className="text-sm text-[#51615D] mt-3 leading-relaxed">
              If an eligible plot purchase qualifies, the proposed monthly amount depends on the purchase
              amount. Compare ₹10,000 to ₹10 crore below.
            </p>
          </div>
          <div className="font-mono-num text-xs font-semibold text-[#0D6B57] bg-[#E9F4F1] border border-[#0D6B57]/20 rounded-xl px-4 py-2.5 whitespace-nowrap shrink-0">
            ₹10,000 → ₹10,00,00,000
          </div>
        </div>

        {/* Rounded Custom Amount Calculator */}
        <div className="grid lg:grid-cols-12 gap-6 items-stretch mb-10">
          <div className="lg:col-span-7 rounded-2xl bg-[#F4F6F5] border border-[#E2E8E5] p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <p className="text-xs font-medium text-[#51615D]">Calculate a custom amount</p>
                  <label htmlFor="custom-cashback-amt" className="text-sm font-semibold text-[#0F1D1B]">
                    Selected amount
                  </label>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-[#DCE5E1] focus-within:border-[#0D6B57] bg-white px-4 py-2 shadow-xs">
                  <span className="font-mono-num text-sm text-[#51615D]">₹</span>
                  <input
                    id="custom-cashback-amt"
                    type="number"
                    min={10000}
                    max={100000000}
                    step={10000}
                    value={clampedAmount}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) setSelectedAmount(val);
                    }}
                    className="font-mono-num text-2xl font-semibold text-[#0F1D1B] w-44 text-right bg-transparent focus:outline-none"
                  />
                </div>
              </div>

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
              <div className="flex justify-between text-xs font-mono-num text-[#51615D] mt-2">
                <span>₹10,000</span>
                <span className="text-[#0D6B57] font-semibold">{formatINRCompact(clampedAmount)}</span>
                <span>₹10 Cr</span>
              </div>
              <p className="text-xs text-[#0D6B57] font-medium mt-4">
                Proposed ~{breakdown.monthlyPercentApprox.toFixed(2)}% cashback every month ·{' '}
                {settings.payoutMonths} payments
              </p>
            </div>

            {/* Subtle Champagne 2% Referral Callout */}
            <div className="rounded-xl p-4 sm:p-5 bg-[#FBF5E6] border border-[#E6CE91] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#6E4F0E]">
                  {settings.referralL1Rate}% Referral Cashback — Open to Everyone
                </p>
                <p className="text-xs text-[#7D5D1C] mt-0.5">
                  Anyone who refers a qualifying buyer earns a direct {settings.referralL1Rate}% bonus upon approval.
                </p>
              </div>
              <p className="font-mono-num text-2xl font-bold text-[#8A610C] shrink-0">
                {formatINR(breakdown.referralBonus2Pct, true)}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl edr-hero-dark text-white p-6 sm:p-8 flex flex-col justify-between shadow-[0_20px_40px_-20px_rgba(14,31,29,0.5)]">
            <div className="space-y-5">
              <div>
                <p className="text-xs text-[#B6CCC7]">Monthly cashback</p>
                <p className="font-mono-num text-3xl sm:text-4xl font-semibold text-white mt-1">
                  {formatINR(breakdown.monthlyCashback, true)}
                </p>
                <p className="text-xs text-[#E8C675] mt-1">
                  After {settings.coolingMonths} cooling month
                </p>
              </div>

              <div className="pt-4 border-t border-white/12 flex justify-between items-baseline gap-4">
                <div>
                  <p className="text-xs text-[#B6CCC7]">Final cashback</p>
                  <p className="text-[11px] text-[#95B0A9]">Adjusted to settle the exact total</p>
                </div>
                <p className="font-mono-num text-lg font-semibold text-white">
                  {formatINR(breakdown.finalCashback, true)}
                </p>
              </div>

              <div className="pt-4 border-t border-white/12 flex justify-between items-center text-sm">
                <span className="text-[#B6CCC7]">Timeline</span>
                <span className="font-mono-num font-semibold text-white">
                  {settings.coolingMonths} + {settings.payoutMonths} = {breakdown.totalMonths} months
                </span>
              </div>
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => onStartBooking(clampedAmount)}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 text-sm font-semibold rounded-xl edr-btn-gold cursor-pointer"
              >
                Book at {formatINRCompact(clampedAmount)}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDetailAmount(clampedAmount)}
                className="w-full py-2 text-xs text-[#C8DAD6] hover:text-white underline underline-offset-4 cursor-pointer"
              >
                View full 25-month schedule
              </button>
            </div>
          </div>
        </div>

        {/* Clean Rounded Segmented Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 mb-5 p-1.5 rounded-xl bg-[#EDF2F0] w-fit">
          {(
            [
              { id: 'all', label: 'All amounts', count: counts.all },
              { id: 'below_1l', label: 'Below ₹1 lakh', count: counts.below_1l },
              { id: '1l_10l', label: '₹1 lakh–₹10 lakh', count: counts['1l_10l'] },
              { id: 'above_10l', label: 'Above ₹10 lakh', count: counts.above_10l },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-2 ${
                filter === item.id
                  ? 'bg-white text-[#0F1D1B] shadow-xs'
                  : 'text-[#51615D] hover:text-[#0F1D1B]'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono-num text-[11px] opacity-65">{item.count}</span>
            </button>
          ))}
        </div>

        {/* Detailed Comparison Table */}
        <div className="edr-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E2E8E5] text-xs font-semibold text-[#51615D]">
                  <th className="py-3.5 px-5">Purchase amount</th>
                  <th className="py-3.5 px-4 text-right">Monthly cashback</th>
                  <th className="py-3.5 px-4 text-right">Final cashback</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-4 text-right">2% Referral</th>
                  <th className="py-3.5 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF0EE]">
                {filteredTiers.map((tier) => {
                  const row = getCashbackBreakdown(
                    tier.amount,
                    settings.coolingMonths,
                    settings.payoutMonths,
                    settings.totalReturnPercent,
                    settings.referralL1Rate
                  );
                  const isSelected = clampedAmount === tier.amount;
                  return (
                    <tr
                      key={tier.amount}
                      onClick={() => setSelectedAmount(tier.amount)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#E9F4F1]/65' : 'hover:bg-[#F4F6F5]/75'
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-semibold text-[#0F1D1B]">
                            {formatINR(tier.amount)}
                          </span>
                          {tier.popular && (
                            <span className="text-[11px] font-medium text-[#A67C23]">· Popular</span>
                          )}
                        </div>
                        <p className="text-xs text-[#51615D] mt-0.5">
                          {settings.coolingMonths} cooling month · {settings.payoutMonths} payments
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">
                        {formatINR(row.monthlyCashback, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#0F1D1B]">
                        {formatINR(row.finalCashback, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#0F1D1B]">
                        {formatINR(row.totalCashback, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#A67C23]">
                        {formatINR(row.referralBonus2Pct, true)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAmount(tier.amount);
                            setDetailAmount(tier.amount);
                          }}
                          className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-[#51615D] mt-4 leading-relaxed">
          Limited-time offer terms: The 100% monthly cashback scheme (1 cooling month + 24 payments) applies
          only to eligible plot purchases enrolled during the active offer window. Future projects or seasons
          may introduce different promotional structures. Final payment is adjusted to settle the exact total.
        </p>
      </div>

      {/* 25-Month Schedule Detail Modal */}
      {detailAmount !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#0A1615]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2E8E5] rounded-2xl max-w-3xl w-full my-8 max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-5 border-b border-[#E2E8E5] flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#0D6B57] font-semibold mb-1">
                  25-Month Cashback Breakdown
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#0F1D1B]">
                  {formatINR(detailAmount, true)} Purchase Plan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailAmount(null)}
                aria-label="Close schedule details"
                className="p-2 rounded-lg text-[#51615D] hover:bg-[#F4F6F5] hover:text-[#0F1D1B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-[#F8FAF9] border-b border-[#E2E8E5] text-xs font-semibold text-[#51615D]">
                  <tr>
                    <th className="py-3 px-5">Mo.</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4 text-right">Cashback</th>
                    <th className="py-3 px-4 text-right">Cumulative</th>
                    <th className="py-3 px-5 text-right">Settled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF0EE]">
                  {detailSchedule.map((row) => (
                    <tr key={row.monthNumber} className="hover:bg-[#F4F6F5]/60">
                      <td className="py-2.5 px-5 font-mono-num text-[#0F1D1B]">{row.monthNumber}</td>
                      <td className="py-2.5 px-4 text-xs">
                        {row.isCooling ? (
                          <span className="text-[#A67C23] font-semibold">Cooling Month (₹0)</span>
                        ) : (
                          <span className="text-[#0F1D1B]">{row.label}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">
                        {formatINR(row.payoutAmount, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#51615D]">
                        {formatINR(row.cumulativeReturned, true)}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono-num text-xs text-[#0F1D1B]">
                        {row.recoveryPercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-4 border-t border-[#E2E8E5] bg-[#F8FAF9] flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#51615D]">
                2% Referral Bonus for anyone:{' '}
                <strong className="font-mono-num text-[#A67C23]">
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
                className="px-5 py-2.5 rounded-xl text-xs font-semibold edr-btn-primary cursor-pointer"
              >
                Book This Amount
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
