export interface BinaryMilestone {
  id: 'goa_trip' | 'foreign_trip' | 'car_gift' | 'house_gift';
  step: number;
  title: string;
  shortLabel: string;
  pairsFresh: number;
  pairsCumulative: number;
  pairedVolumeEachLeg: number;
  totalCompanyRevenue: number;
  maxBudget: number;
  costPctOfRevenue: number;
  rewardHeadline: string;
  rewardDetails: string;
  themeGradient: string;
  surfaceClass: string;
  borderClass: string;
  accentTextClass: string;
  badgeClass: string;
}

/**
 * EDR Spot-Payment Binary Plan — mathematically guaranteed company profit.
 *
 * Every approved plot sale is 100% cleared spot payment (no agreement waiting).
 * - Flat Direct Spot Bonus: 3.0% (no Silver/Gold/Platinum tiers)
 * - Direct Customer Referral (non-agent only, no double-dip): 1.0%
 * - Binary Matching Pair: ₹1,00,000 Left + ₹1,00,000 Right = 1 Pair -> ₹2,000 (2% of weaker leg = 1% effective revenue)
 * - Profit Locks:
 *     1) Global Binary Pool capped strictly at 2.0% of total company spot revenue (auto pro-rata if ever exceeded)
 *     2) Per-Agent Monthly Binary Matching Cap: ₹2,00,000 / month
 *     3) Power-Leg Carry Forward: 90 days (unmatched balance is never wasted)
 *     4) Balanced Pair Gifts: max 1.25% of total revenue (requires 2x total business per milestone!)
 *
 * WORST-CASE MAXIMUM TOTAL PAYOUT = 3.0% + 1.0% + 2.0% + 1.25% = 7.25%
 * GUARANTEED COMPANY RETENTION    = 92.75%+
 */
export const BINARY_PLAN_CONFIG = {
  planName: 'EDR Spot Binary Plan',
  directSpotRatePct: 3.0,
  customerReferralRatePct: 1.0,
  pairUnitAmount: 100000, // ₹1 Lakh Left + ₹1 Lakh Right = 1 Pair
  pairMatchRatePct: 2.0, // 2% on weaker (matched) leg = ₹2,000 per pair (= 1% of ₹2L total)
  pairBonusPerUnit: 2000,
  globalBinaryPoolPct: 2.0, // Hard ceiling across ALL binary levels combined
  monthlyAgentCap: 200000, // ₹2,00,000 max matching bonus per agent per month
  carryForwardDays: 90,
  tdsRatePct: 2.0,
  gstRatePct: 18.0,
  maxGiftReservePct: 1.25,
  maxWorstCasePayoutPct: 7.25, // 3.0 + 1.0 + 2.0 + 1.25
  minCompanyKeepPct: 92.75,
} as const;

export const BINARY_PAIR_MILESTONES: BinaryMilestone[] = [
  {
    id: 'goa_trip',
    step: 1,
    title: 'Goa Beach Retreat',
    shortLabel: 'Goa Trip',
    pairsFresh: 10,
    pairsCumulative: 10,
    pairedVolumeEachLeg: 1000000, // ₹10L L + ₹10L R = ₹20L total revenue
    totalCompanyRevenue: 2000000,
    maxBudget: 25000, // 1.25% of ₹20L
    costPctOfRevenue: 1.25,
    rewardHeadline: '3D / 2N Goa Holiday Package',
    rewardDetails: 'Awarded at 10 matched pairs (₹10L Left + ₹10L Right = ₹20L spot sales).',
    themeGradient: 'from-[#0369A1] via-[#0284C7] to-[#0D9488]',
    surfaceClass: 'bg-gradient-to-br from-[#F0F9FF] via-white to-[#ECFEFF]',
    borderClass: 'border-[#7DD3FC]',
    accentTextClass: 'text-[#0369A1]',
    badgeClass: 'bg-[#0369A1] text-white',
  },
  {
    id: 'foreign_trip',
    step: 2,
    title: 'Dubai / Foreign Trip',
    shortLabel: 'Foreign Trip',
    pairsFresh: 25,
    pairsCumulative: 35,
    pairedVolumeEachLeg: 2500000, // ₹25L L + ₹25L R = ₹50L fresh total revenue
    totalCompanyRevenue: 5000000,
    maxBudget: 60000, // 1.20% of ₹50L
    costPctOfRevenue: 1.2,
    rewardHeadline: '4D / 3N Dubai, Thailand or Singapore Trip',
    rewardDetails: 'Awarded on 25 fresh matched pairs (₹25L Left + ₹25L Right = ₹50L spot sales).',
    themeGradient: 'from-[#0D6B57] via-[#059669] to-[#0F766E]',
    surfaceClass: 'bg-gradient-to-br from-[#ECFDF5] via-white to-[#F0FDFA]',
    borderClass: 'border-[#6EE7B7]',
    accentTextClass: 'text-[#047857]',
    badgeClass: 'bg-[#059669] text-white',
  },
  {
    id: 'car_gift',
    step: 3,
    title: 'Executive Car Gift',
    shortLabel: 'Car Gift',
    pairsFresh: 100,
    pairsCumulative: 135,
    pairedVolumeEachLeg: 10000000, // ₹1Cr L + ₹1Cr R = ₹2Cr fresh total revenue
    totalCompanyRevenue: 20000000,
    maxBudget: 250000, // 1.25% of ₹2Cr
    costPctOfRevenue: 1.25,
    rewardHeadline: 'Car Down-Payment / Gift Voucher',
    rewardDetails: 'Up to ₹2,50,000 car voucher on 100 fresh matched pairs (₹2 Cr spot sales).',
    themeGradient: 'from-[#92400E] via-[#C9A24B] to-[#D97706]',
    surfaceClass: 'bg-gradient-to-br from-[#FFFBEB] via-white to-[#FEF3C7]/45',
    borderClass: 'border-[#FCD34D]',
    accentTextClass: 'text-[#92400E]',
    badgeClass: 'bg-[#B45309] text-white',
  },
  {
    id: 'house_gift',
    step: 4,
    title: 'Dream House Grant',
    shortLabel: 'House Grant',
    pairsFresh: 500,
    pairsCumulative: 635,
    pairedVolumeEachLeg: 50000000, // ₹5Cr L + ₹5Cr R = ₹10Cr fresh total revenue
    totalCompanyRevenue: 100000000,
    maxBudget: 1000000, // 1.0% of ₹10Cr
    costPctOfRevenue: 1.0,
    rewardHeadline: 'Dream House / Villa Plot Grant',
    rewardDetails: 'Up to ₹10,00,000 housing grant on 500 fresh matched pairs (₹10 Cr spot sales).',
    themeGradient: 'from-[#0F2438] via-[#1E3A5F] to-[#8E6A1E]',
    surfaceClass: 'bg-gradient-to-br from-[#F1F5F9] via-white to-[#FEF9E7]',
    borderClass: 'border-[#C9A24B]',
    accentTextClass: 'text-[#0F2438]',
    badgeClass: 'bg-[#0F2438] text-[#F0D284]',
  },
];

export const BINARY_POLICY_RULES: string[] = [
  '100% Instant Spot Release: Paid immediately after the buyer’s spot RTGS/NEFT/UPI receipt clears bank verification — no agreement waiting.',
  'Flat 3.0% Direct Bonus (No Tiers): Every partner earns the exact same 3.0% on direct sales from Day 1 — no Silver, Gold, or Platinum confusion.',
  'Left + Right 1:1 Pair Matching: Every ₹1 Lakh on Left + ₹1 Lakh on Right forms 1 Pair and earns ₹2,000 (2% of weaker leg = 1% of ₹2L total).',
  'Guaranteed Profit Lock: All binary pair bonuses across the entire company share a hard 2.0% Global Pool + ₹2,00,000/month cap per partner.',
  '90-Day Carry Forward: Unmatched balance on your stronger (Power) leg carries forward for 90 days so zero effort is ever lost.',
  'No Double-Dipping & Compliance: Same person cannot take both 3% Agent Bonus and 1% Customer Referral; 2% TDS u/s 194H & RERA ID apply.',
];

export interface BinaryPairMilestoneStatus {
  milestone: BinaryMilestone;
  completedPairs: number;
  remainingPairs: number;
  progressPct: number;
  unlocked: boolean;
}

export interface BinaryCalculationResult {
  leftVolume: number;
  rightVolume: number;
  matchedVolume: number;
  matchedPairs: number;
  carryForwardLeg: 'left' | 'right' | 'balanced';
  carryForwardAmount: number;
  rawPairBonus: number;
  cappedPairBonus: number;
  wasMonthlyCapped: boolean;
  wasPoolScaled: boolean;
  poolScaleFactor: number;
  milestones: BinaryPairMilestoneStatus[];
  unlockedCount: number;
  highestUnlocked: BinaryMilestone | null;
  nextMilestone: BinaryMilestone | null;
}

/**
 * Splits direct referrals deterministically into LEFT (Leg A) and RIGHT (Leg B)
 * alternating so existing records map cleanly into a balanced binary tree without
 * requiring any database schema migration.
 */
export function splitIntoBinaryLegs<T>(items: T[]): { left: T[]; right: T[] } {
  const left: T[] = [];
  const right: T[] = [];
  items.forEach((item, idx) => {
    if (idx % 2 === 0) left.push(item);
    else right.push(item);
  });
  return { left, right };
}

export function computeBinarySummary(params: {
  leftVolume: number;
  rightVolume: number;
  totalCompanySpotRevenue?: number;
  totalCompanyRawPairLiability?: number;
}): BinaryCalculationResult {
  const leftVolume = Math.max(0, Number.isFinite(params.leftVolume) ? params.leftVolume : 0);
  const rightVolume = Math.max(0, Number.isFinite(params.rightVolume) ? params.rightVolume : 0);

  const matchedVolume = Math.min(leftVolume, rightVolume);
  const matchedPairs = Math.floor(matchedVolume / BINARY_PLAN_CONFIG.pairUnitAmount);
  const pairedUnitsVolume = matchedPairs * BINARY_PLAN_CONFIG.pairUnitAmount;

  let carryForwardLeg: 'left' | 'right' | 'balanced' = 'balanced';
  let carryForwardAmount = 0;
  if (leftVolume > rightVolume) {
    carryForwardLeg = 'left';
    carryForwardAmount = leftVolume - pairedUnitsVolume;
  } else if (rightVolume > leftVolume) {
    carryForwardLeg = 'right';
    carryForwardAmount = rightVolume - pairedUnitsVolume;
  } else if (leftVolume > pairedUnitsVolume) {
    carryForwardLeg = 'left';
    carryForwardAmount = leftVolume - pairedUnitsVolume;
  }

  const rawPairBonus = matchedPairs * BINARY_PLAN_CONFIG.pairBonusPerUnit;

  // Hard 2% Global Pool Pro-Rata Scaling
  let poolScaleFactor = 1;
  let wasPoolScaled = false;
  if (
    params.totalCompanySpotRevenue &&
    params.totalCompanySpotRevenue > 0 &&
    params.totalCompanyRawPairLiability &&
    params.totalCompanyRawPairLiability > 0
  ) {
    const globalPoolLimit =
      (params.totalCompanySpotRevenue * BINARY_PLAN_CONFIG.globalBinaryPoolPct) / 100;
    if (params.totalCompanyRawPairLiability > globalPoolLimit) {
      poolScaleFactor = globalPoolLimit / params.totalCompanyRawPairLiability;
      wasPoolScaled = true;
    }
  }

  const afterPoolBonus = Math.round(rawPairBonus * poolScaleFactor);
  const wasMonthlyCapped = afterPoolBonus > BINARY_PLAN_CONFIG.monthlyAgentCap;
  const cappedPairBonus = Math.min(afterPoolBonus, BINARY_PLAN_CONFIG.monthlyAgentCap);

  // Fresh pairs only progression
  let consumedPairs = 0;
  const milestones: BinaryPairMilestoneStatus[] = BINARY_PAIR_MILESTONES.map((milestone) => {
    const available = Math.max(0, matchedPairs - consumedPairs);
    const completedPairs = Math.min(milestone.pairsFresh, available);
    const remainingPairs = Math.max(0, milestone.pairsFresh - completedPairs);
    const progressPct = Math.min(100, Math.round((completedPairs / milestone.pairsFresh) * 100));
    const unlocked = completedPairs >= milestone.pairsFresh;
    consumedPairs += milestone.pairsFresh;
    return {
      milestone,
      completedPairs,
      remainingPairs,
      progressPct,
      unlocked,
    };
  });

  const unlockedItems = milestones.filter((m) => m.unlocked);
  const highestUnlocked =
    unlockedItems.length > 0 ? unlockedItems[unlockedItems.length - 1].milestone : null;
  const nextMilestone = milestones.find((m) => !m.unlocked)?.milestone || null;

  return {
    leftVolume,
    rightVolume,
    matchedVolume,
    matchedPairs,
    carryForwardLeg,
    carryForwardAmount,
    rawPairBonus,
    cappedPairBonus,
    wasMonthlyCapped,
    wasPoolScaled,
    poolScaleFactor,
    milestones,
    unlockedCount: unlockedItems.length,
    highestUnlocked,
    nextMilestone,
  };
}

export interface BinaryMarginRow {
  label: string;
  companyRevenue: number;
  directSpotCost: number;
  referralReserve: number;
  binaryPoolCost: number;
  giftBudget: number;
  totalOut: number;
  totalOutPct: number;
  companyKeep: number;
  companyKeepPct: number;
}

export function computeBinaryCompanyMarginRows(): BinaryMarginRow[] {
  return BINARY_PAIR_MILESTONES.map((m) => {
    const rev = m.totalCompanyRevenue;
    const directSpotCost = Math.round((rev * BINARY_PLAN_CONFIG.directSpotRatePct) / 100);
    const referralReserve = Math.round((rev * BINARY_PLAN_CONFIG.customerReferralRatePct) / 100);
    const binaryPoolCost = Math.round((rev * BINARY_PLAN_CONFIG.globalBinaryPoolPct) / 100);
    const giftBudget = m.maxBudget;
    const totalOut = directSpotCost + referralReserve + binaryPoolCost + giftBudget;
    const totalOutPct = Number(((totalOut / rev) * 100).toFixed(2));
    const companyKeep = rev - totalOut;
    const companyKeepPct = Number((100 - totalOutPct).toFixed(2));
    return {
      label: `${m.shortLabel} (${m.pairsFresh} Pairs)`,
      companyRevenue: rev,
      directSpotCost,
      referralReserve,
      binaryPoolCost,
      giftBudget,
      totalOut,
      totalOutPct,
      companyKeep,
      companyKeepPct,
    };
  });
}
