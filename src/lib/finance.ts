import type { ProgramSettings, CommissionTier } from './types';

export const DEFAULT_PROGRAM_SETTINGS: Omit<ProgramSettings, 'updatedAt'> = {
  companyName: 'EDR GROUPS PVT LTD',
  minInvestment: 10000, // ₹10,000 eligible table start
  maxInvestment: 100000000, // ₹10 Crore
  coolingMonths: 1,
  payoutMonths: 24,
  totalReturnPercent: 100,
  silverCommissionRate: 3,
  goldCommissionRate: 3,
  platinumCommissionRate: 3,
  referralL1Rate: 1,
  referralL2Rate: 0,
  bankName: '',
  accountName: 'EDR GROUPS PVT LTD',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  supportPhone: '+91 91602 32405',
  supportEmail: 'desk@edrgroups.in',
};

export function formatINR(amount: number, showDecimals = false): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
}

export function formatINRCompact(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) {
    const cr = abs / 10000000;
    return `${sign}₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  if (abs >= 100000) {
    const lk = abs / 100000;
    return `${sign}₹${Number.isInteger(lk) ? lk : lk.toFixed(2).replace(/\.?0+$/, '')} L`;
  }
  return formatINR(amount);
}

export function getTierRate(
  tier: CommissionTier,
  settings: Pick<ProgramSettings, 'silverCommissionRate' | 'goldCommissionRate' | 'platinumCommissionRate'>
): number {
  if (tier === 'platinum') return settings.platinumCommissionRate;
  if (tier === 'gold') return settings.goldCommissionRate;
  return settings.silverCommissionRate;
}

export interface CashbackBreakdown {
  principal: number;
  coolingMonths: number;
  payoutMonths: number;
  totalMonths: number;
  monthlyCashback: number;
  finalCashback: number;
  totalCashback: number;
  monthlyPercentApprox: number;
  referralBonus2Pct: number;
  hasAdjustment: boolean;
}

/**
 * Exact paisa-precision 24-month cashback breakdown.
 * Matches: ₹10,000 -> ₹416.67 × 23 + ₹416.59 final = ₹10,000.00
 *          ₹50,000 -> ₹2,083.33 × 23 + ₹2,083.41 final = ₹50,000.00
 */
export function getCashbackBreakdown(
  principal: number,
  coolingMonths = 1,
  payoutMonths = 24,
  totalReturnPercent = 100,
  referralRatePercent = 1
): CashbackBreakdown {
  const safeCooling = Math.max(0, Math.min(12, Math.round(Number.isFinite(coolingMonths) ? coolingMonths : 1)));
  const safePayoutMonths = Math.max(1, Math.min(60, Math.round(Number.isFinite(payoutMonths) ? payoutMonths : 24)));
  const safeReturnPct = Math.max(0, Math.min(500, Number.isFinite(totalReturnPercent) ? totalReturnPercent : 100));
  const safePrincipal = Number.isFinite(principal) ? Math.max(0, Math.round(principal * 100) / 100) : 0;
  const totalCents = Math.round(safePrincipal * (safeReturnPct / 100) * 100);
  const monthlyCents = Math.round(totalCents / safePayoutMonths);
  const finalCents = totalCents - monthlyCents * (safePayoutMonths - 1);

  return {
    principal: safePrincipal,
    coolingMonths: safeCooling,
    payoutMonths: safePayoutMonths,
    totalMonths: safeCooling + safePayoutMonths,
    monthlyCashback: monthlyCents / 100,
    finalCashback: finalCents / 100,
    totalCashback: totalCents / 100,
    monthlyPercentApprox: Number((safeReturnPct / safePayoutMonths).toFixed(2)),
    referralBonus2Pct: Math.round(safePrincipal * (referralRatePercent / 100) * 100) / 100,
    hasAdjustment: finalCents !== monthlyCents,
  };
}

export interface ScheduleRow {
  monthNumber: number;
  isCooling: boolean;
  label: string;
  dueMonthLabel: string;
  dueDateIso: string;
  payoutAmount: number;
  cumulativeReturned: number;
  recoveryPercent: number;
}

/**
 * Generates exact 25-month schedule (1 cooling month + 24 return payout months)
 * with paisa precision matching getCashbackBreakdown.
 */
export function buildReturnSchedule(
  principal: number,
  coolingMonths = 1,
  payoutMonths = 24,
  totalReturnPercent = 100,
  startDate: Date = new Date()
): ScheduleRow[] {
  const breakdown = getCashbackBreakdown(principal, coolingMonths, payoutMonths, totalReturnPercent);
  const totalCents = Math.round(breakdown.totalCashback * 100);
  const monthlyCents = Math.round(breakdown.monthlyCashback * 100);
  const finalCents = Math.round(breakdown.finalCashback * 100);

  const rows: ScheduleRow[] = [];
  let cumulativeCents = 0;

  const totalMonths = coolingMonths + payoutMonths;
  for (let m = 1; m <= totalMonths; m++) {
    const due = new Date(startDate.getFullYear(), startDate.getMonth() + m, Math.min(startDate.getDate(), 28));
    const dueMonthLabel = due.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const dueDateIso = due.toISOString().slice(0, 10);

    if (m <= coolingMonths) {
      rows.push({
        monthNumber: m,
        isCooling: true,
        label: `Month ${m} · Cooling Period`,
        dueMonthLabel,
        dueDateIso,
        payoutAmount: 0,
        cumulativeReturned: 0,
        recoveryPercent: 0,
      });
    } else {
      const payoutIndex = m - coolingMonths;
      const isLast = payoutIndex === payoutMonths;
      const payoutCents = isLast ? finalCents : monthlyCents;
      cumulativeCents += payoutCents;
      rows.push({
        monthNumber: m,
        isCooling: false,
        label: `Month ${m} · Payment ${payoutIndex}/${payoutMonths}${isLast && breakdown.hasAdjustment ? ' (Adjusted)' : ''}`,
        dueMonthLabel,
        dueDateIso,
        payoutAmount: payoutCents / 100,
        cumulativeReturned: cumulativeCents / 100,
        recoveryPercent: totalCents > 0 ? Math.min(100, Math.round((cumulativeCents / totalCents) * 100)) : 0,
      });
    }
  }

  return rows;
}

export function generateDocId(prefix: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateShortCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let body = '';
  for (let i = 0; i < 6; i++) {
    body += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${body}`;
}

export function normalizeCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function sanitizeCsvCell(val: string | number): string {
  const isNumericType = typeof val === 'number' && Number.isFinite(val);
  let str = String(val ?? '');
  // Neutralize spreadsheet formula injection on string values (never alter real numeric values like -4000)
  if (!isNumericType && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.map(sanitizeCsvCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatPaymentMode(mode: string): string {
  switch (mode) {
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'rtgs_neft':
      return 'RTGS / NEFT';
    case 'upi':
      return 'UPI';
    case 'cheque':
      return 'Cheque';
    default:
      return mode;
  }
}

export function formatDateLabel(dateValue?: string | { toDate?: () => Date } | null): string {
  if (!dateValue) return '—';
  if (typeof dateValue === 'string') {
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return dateValue;
    return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  if (typeof dateValue.toDate === 'function') {
    return dateValue.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return '—';
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return 'Pending Review';
    case 'active':
      return 'Active Plan';
    case 'completed':
      return 'Completed';
    case 'rejected':
      return 'Rejected';
    case 'cooling':
      return 'Cooling Period';
    case 'scheduled':
      return 'Scheduled';
    case 'processing':
      return 'Processing';
    case 'paid':
      return 'Paid';
    case 'hold':
      return 'On Hold';
    case 'approved':
      return 'Approved';
    case 'cancelled':
      return 'Cancelled';
    case 'reversed':
      return 'Reversed';
    case 'refunded':
      return 'Refunded';
    case 'partially_refunded':
      return 'Partial Refund';
    case 'not_submitted':
      return 'Not Submitted';
    case 'pending_review':
      return 'KYC Pending';
    case 'verified':
      return 'Verified';
    case 'recovery_due':
      return 'Recovery Due';
    case 'recovered':
      return 'Recovered';
    case 'available':
      return 'Available';
    case 'reserved':
      return 'Reserved';
    case 'sold':
      return 'Sold';
    case 'new':
      return 'New Lead';
    case 'contacted':
      return 'Contacted';
    case 'converted':
      return 'Converted';
    case 'closed':
      return 'Closed';
    default:
      return status;
  }
}

export function formatDateTimeLabel(dateValue?: string | { toDate?: () => Date } | null): string {
  if (!dateValue) return '—';
  const parsed =
    typeof dateValue === 'string'
      ? new Date(dateValue)
      : typeof dateValue.toDate === 'function'
      ? dateValue.toDate()
      : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return typeof dateValue === 'string' ? dateValue : '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function statusPillClass(status: string): string {
  switch (status) {
    case 'active':
    case 'approved':
    case 'paid':
    case 'completed':
    case 'available':
    case 'converted':
    case 'verified':
    case 'recovered':
      return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#0D6B57] border border-[#86EFAC]/70';
    case 'pending':
    case 'cooling':
    case 'processing':
    case 'reserved':
    case 'contacted':
    case 'new':
    case 'partially_refunded':
    case 'pending_review':
      return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]/80';
    case 'rejected':
    case 'hold':
    case 'cancelled':
    case 'reversed':
    case 'refunded':
    case 'recovery_due':
    case 'failed':
    case 'suspended':
      return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5]/80';
    case 'sold':
    case 'closed':
      return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E2E8F0] text-[#334155] border border-[#CBD5E1]';
    default:
      return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]';
  }
}

export function tierBadgeClass(tier: string): string {
  switch (tier) {
    case 'platinum':
      return 'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#0F2438] text-[#E2E8F0] border border-[#94A3B8]/50';
    case 'gold':
      return 'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FBF3DC] text-[#8E6A1E] border border-[#C9A24B]/55';
    default:
      return 'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]';
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'active':
    case 'approved':
    case 'paid':
    case 'completed':
    case 'available':
    case 'converted':
      return 'text-[#0F5C4D] font-medium';
    case 'pending':
    case 'cooling':
    case 'processing':
    case 'reserved':
    case 'contacted':
    case 'new':
      return 'text-[#9A6300] font-medium';
    case 'rejected':
    case 'hold':
    case 'cancelled':
    case 'failed':
      return 'text-[#B91C1C] font-medium';
    default:
      return 'text-[#495754] font-medium';
  }
}
