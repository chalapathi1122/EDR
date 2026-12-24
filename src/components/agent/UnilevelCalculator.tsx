import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import {
  calculateCommissionPaise,
  formatPaiseINR,
  percentToBps,
  rupeesToPaise,
} from '../../lib/unilevelPlan';

const APPROVED_SLOTS = [
  { key: 'direct', label: 'Direct Selling Agent', rate: 4.0 },
  { key: 'L1', label: 'Level 1 Upline', rate: 1.5 },
  { key: 'L2', label: 'Level 2 Upline', rate: 1.0 },
  { key: 'L3', label: 'Level 3 Upline', rate: 0.75 },
  { key: 'L4', label: 'Level 4 Upline', rate: 0.5 },
  { key: 'L5', label: 'Level 5 Upline', rate: 0.25 },
  { key: 'rewards', label: 'Rewards Reserve (Company Pool)', rate: 2.0 },
] as const;

const PRESET_REVENUES = [25000, 50000, 100000, 250000, 500000];

export function UnilevelCalculator() {
  const [revenueInput, setRevenueInput] = useState('100000');

  const simulation = useMemo(() => {
    let revenuePaise = 0n;
    try {
      const cleaned = revenueInput.replace(/[^0-9.]/g, '');
      if (cleaned) revenuePaise = rupeesToPaise(cleaned);
    } catch {
      revenuePaise = 0n;
    }
    let totalAllocatedPaise = 0n;
    let agentPoolPaise = 0n;
    let reservePaise = 0n;

    const rows = APPROVED_SLOTS.map((slot) => {
      const rateBps = percentToBps(slot.rate);
      const amt = calculateCommissionPaise(revenuePaise, rateBps);
      totalAllocatedPaise += amt;
      if (slot.key === 'rewards') reservePaise += amt;
      else agentPoolPaise += amt;
      return { ...slot, amountPaise: amt };
    });

    const companyRetainedPaise = revenuePaise > totalAllocatedPaise ? revenuePaise - totalAllocatedPaise : 0n;
    return { revenuePaise, rows, totalAllocatedPaise, agentPoolPaise, reservePaise, companyRetainedPaise };
  }, [revenueInput]);

  return (
    <div className="bg-white rounded-2xl border border-[#D4DEE6] p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8EE] pb-4">
        <div>
          <p className="text-xs font-medium text-[#0D6B57]">Illustrative Estimate Only</p>
          <h3 className="font-display text-xl font-semibold text-[#0F2438] inline-flex items-center gap-2 mt-0.5">
            <Calculator className="w-5 h-5 text-[#C9A24B]" />
            5-Level Unilevel Commission Simulator
          </h3>
          <p className="text-xs text-[#4E5E6E] mt-1">
            Calculated exclusively on eligible company commission revenue collected — never on total property value.
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] text-[#64748B]">Max Total Allocation</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2438]">10.00%</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-2 space-y-4">
          <div>
            <label htmlFor="ul-sim-revenue" className="block text-xs font-semibold text-[#0F2438] mb-1.5">
              Eligible Collected Company Revenue (INR)
            </label>
            <input
              id="ul-sim-revenue"
              type="text"
              inputMode="decimal"
              value={revenueInput}
              onChange={(e) => setRevenueInput(e.target.value)}
              placeholder="e.g. 100000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] font-mono-num text-base font-semibold text-[#0F2438] focus:bg-white focus:border-[#0D6B57] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_REVENUES.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setRevenueInput(String(val))}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  Number(revenueInput) === val
                    ? 'bg-[#0F2438] text-white border-[#0F2438]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#DCE3EA] hover:border-[#0D6B57]'
                }`}
              >
                ₹{val.toLocaleString('en-IN')}
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-[#F4F7F6] border border-[#DCE3EA] p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#4E5E6E]">Agent Pool (Direct + L1–L5 · 8.00%)</span>
              <strong className="font-mono-num text-[#0D6B57]">{formatPaiseINR(simulation.agentPoolPaise)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4E5E6E]">Rewards Reserve (Company Pool · 2.00%)</span>
              <strong className="font-mono-num text-[#8E6A1E]">{formatPaiseINR(simulation.reservePaise)}</strong>
            </div>
            <div className="flex justify-between border-t border-[#DCE3EA] pt-2">
              <span className="font-semibold text-[#0F2438]">Total Allocated (10.00%)</span>
              <strong className="font-mono-num text-[#0F2438]">{formatPaiseINR(simulation.totalAllocatedPaise)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4E5E6E]">Retained by Company (90.00%)</span>
              <strong className="font-mono-num text-[#0F2438]">{formatPaiseINR(simulation.companyRetainedPaise)}</strong>
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Illustrative estimate only. Actual payouts require a verified completed property transaction, eligible active upline sponsors (strictly up to Level 5; Level 6+ excluded), KYC verification, and applicable statutory TDS withholding.
          </p>
        </div>

        <div className="lg:col-span-3 overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Beneficiary Slot</th>
                <th className="py-3 px-4 text-right">Approved Rate</th>
                <th className="py-3 px-4 text-right">Estimated Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8EE]">
              {simulation.rows.map((r) => (
                <tr key={r.key} className="odd:bg-white even:bg-[#F8FAFC]">
                  <td className="py-2.5 px-4 text-xs font-medium text-[#0F2438]">
                    {r.label}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-xs text-[#475569]">
                    {r.rate.toFixed(2)}%
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono-num text-xs font-bold ${
                      r.key === 'rewards' ? 'text-[#8E6A1E]' : 'text-[#0D6B57]'
                    }`}
                  >
                    {formatPaiseINR(r.amountPaise)}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#EDF2F0] font-semibold">
                <td className="py-3 px-4 text-xs text-[#0F2438]">Maximum Total Allocation</td>
                <td className="py-3 px-4 text-right font-mono-num text-xs text-[#0F2438]">10.00%</td>
                <td className="py-3 px-4 text-right font-mono-num text-xs text-[#0F2438]">
                  {formatPaiseINR(simulation.totalAllocatedPaise)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
