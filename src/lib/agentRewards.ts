import type { CommissionTier, ProgramSettings } from './types';

export interface AgentMilestone {
  id: 'goa_trip' | 'foreign_trip' | 'car_gift' | 'house_gift';
  step: number;
  title: string;
  shortLabel: string;
  offerTag: string;
  rewardHeadline: string;
  rewardDetails: string;
  freshTarget: number;
  cumulativeTarget: number;
  maxBudget: number;
  recommendedBaseRatePct: number;
  minEligibleTier: CommissionTier;
  themeGradient: string;
  surfaceClass: string;
  borderClass: string;
  accentTextClass: string;
  badgeClass: string;
}

/**
 * Progressive, "Fresh Business Only" Agent-Only Limited-Time Offers.
 * Each milestone requires FRESH verified, cleared plot sales on top of the previous milestone
 * so sales volume is never double-counted across gifts.
 */
export const AGENT_MILESTONES: AgentMilestone[] = [
  {
    id: 'goa_trip',
    step: 1,
    title: 'Goa Beach Retreat',
    shortLabel: 'Goa Trip',
    offerTag: 'Limited Offer · Starter Goal',
    rewardHeadline: '3D / 2N Goa Holiday Package',
    rewardDetails: 'Return flights or travel voucher + resort stay + gala dinner for qualifying agent.',
    freshTarget: 1000000, // ₹10 Lakhs
    cumulativeTarget: 1000000, // ₹10 Lakhs total
    maxBudget: 20000, // 2.0% of ₹10L
    recommendedBaseRatePct: 2,
    minEligibleTier: 'silver',
    themeGradient: 'from-[#0369A1] via-[#0284C7] to-[#0D9488]',
    surfaceClass: 'bg-gradient-to-br from-[#F0F9FF] via-white to-[#ECFEFF]',
    borderClass: 'border-[#7DD3FC]',
    accentTextClass: 'text-[#0369A1]',
    badgeClass: 'bg-[#0369A1] text-white',
  },
  {
    id: 'foreign_trip',
    step: 2,
    title: 'International Holiday',
    shortLabel: 'Foreign Trip',
    offerTag: 'Limited Offer · Fresh ₹25 L',
    rewardHeadline: '4D / 3N Dubai, Thailand or Singapore Trip',
    rewardDetails: 'Awarded on fresh ₹25 Lakhs approved business completed after Goa qualification.',
    freshTarget: 2500000, // Fresh ₹25 Lakhs
    cumulativeTarget: 3500000, // ₹35 Lakhs total
    maxBudget: 50000, // 2.0% of fresh ₹25L
    recommendedBaseRatePct: 3,
    minEligibleTier: 'gold',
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
    offerTag: 'Limited Offer · Fresh ₹1 Cr',
    rewardHeadline: 'Brand-New Car Down-Payment / Gift Voucher',
    rewardDetails: 'Up to ₹2,00,000 capped car voucher on fresh ₹1 Crore cleared plot sales.',
    freshTarget: 10000000, // Fresh ₹1 Crore
    cumulativeTarget: 13500000, // ₹1.35 Crore total
    maxBudget: 200000, // 2.0% of fresh ₹1 Cr
    recommendedBaseRatePct: 4,
    minEligibleTier: 'platinum',
    themeGradient: 'from-[#92400E] via-[#C9A24B] to-[#D97706]',
    surfaceClass: 'bg-gradient-to-br from-[#FFFBEB] via-white to-[#FEF3C7]/45',
    borderClass: 'border-[#FCD34D]',
    accentTextClass: 'text-[#92400E]',
    badgeClass: 'bg-[#B45309] text-white',
  },
  {
    id: 'house_gift',
    step: 4,
    title: 'Dream House Gift',
    shortLabel: 'House Gift',
    offerTag: 'Limited Offer · Fresh ₹5 Cr',
    rewardHeadline: 'Dream House / Villa Plot Grant',
    rewardDetails: 'Up to ₹7,50,000 home construction grant or prime plot credit on fresh ₹5 Crore cleared sales.',
    freshTarget: 50000000, // Fresh ₹5 Crore
    cumulativeTarget: 63500000, // ₹6.35 Crore total
    maxBudget: 750000, // 1.5% of fresh ₹5 Cr
    recommendedBaseRatePct: 4,
    minEligibleTier: 'platinum',
    themeGradient: 'from-[#0F2438] via-[#1E3A5F] to-[#8E6A1E]',
    surfaceClass: 'bg-gradient-to-br from-[#F1F5F9] via-white to-[#FEF9E7]',
    borderClass: 'border-[#C9A24B]',
    accentTextClass: 'text-[#0F2438]',
    badgeClass: 'bg-[#0F2438] text-[#F0D284]',
  },
];

export interface PayoutReleaseStage {
  stage: number;
  title: string;
  percent: number;
  trigger: string;
}

export const PAYOUT_RELEASE_STAGES: PayoutReleaseStage[] = [
  { stage: 1, title: 'Booking Stage', percent: 30, trigger: 'Paid once initial booking receipt clears' },
  { stage: 2, title: 'Agreement Stage', percent: 30, trigger: 'Paid on Sale Agreement execution' },
  { stage: 3, title: 'Registration Stage', percent: 40, trigger: 'Paid on final Sale Deed registration' },
];

export const ANTI_LOSS_POLICY_RULES: string[] = [
  'No Double-Dipping: If the same person is both the closing Agent and the Referrer on a plot sale, only the higher Agent Commission is paid (L1 skipped).',
  'Market-Standard Cap (≤ 7.5%): Silver 2% · Gold 3% · Platinum 4%, plus max L1 1.0% / L2 0.5% and 1.5%–2.0% gift reserve keeps 92.5%+ with the company.',
  'Stage-Linked Release: Brokerage is disbursed as 30% Booking → 30% Agreement → 40% Registration (standard clawback if buyer cancels).',
  'Fresh Business Only: Every milestone counts new, fully approved plot sales after the previous tier — zero double-counting.',
  'RERA, GST & TDS Compliance: Registered agents quote their RERA ID; 2% TDS u/s 194H applies above ₹20,000/yr; GST-registered partners add 18% GST.',
  'One-Time Per Cycle: Each agent can redeem each limited-offer milestone once per active campaign cycle (non-transferable).',
];

export interface AgentTierGuideline {
  tier: CommissionTier;
  label: string;
  unlockVolume: number;
  unlockLabel: string;
  safeSuggestedRate: number;
  summary: string;
}

export const TIER_SAFETY_GUIDELINES: AgentTierGuideline[] = [
  {
    tier: 'silver',
    label: 'Silver Partner',
    unlockVolume: 0,
    unlockLabel: '₹0 – ₹10 L · Base Slab',
    safeSuggestedRate: 2,
    summary: 'Market-standard starter brokerage on open plot ventures while building toward Goa qualification.',
  },
  {
    tier: 'gold',
    label: 'Gold Partner',
    unlockVolume: 1000000,
    unlockLabel: '₹10 L – ₹35 L · Volume Slab',
    safeSuggestedRate: 3,
    summary: 'Unlocked after Goa volume; matches established Hyderabad & AP plotted-layout channel slabs.',
  },
  {
    tier: 'platinum',
    label: 'Platinum Partner',
    unlockVolume: 3500000,
    unlockLabel: '₹35 L+ · Launch / Top Slab',
    safeSuggestedRate: 4,
    summary: 'Top developer slab for volume leaders; stays strictly ≤ 7.5% total even with L1+L2 and gifts.',
  },
];

export interface MilestoneStatus {
  milestone: AgentMilestone;
  completedFreshVolume: number;
  remainingFreshVolume: number;
  progressPct: number;
  unlocked: boolean;
}

export interface AgentMilestoneProgress {
  verifiedVolume: number;
  unlockedCount: number;
  highestUnlocked: AgentMilestone | null;
  nextMilestone: AgentMilestone | null;
  recommendedTier: CommissionTier;
  items: MilestoneStatus[];
}

export function computeAgentMilestoneProgress(verifiedVolume: number): AgentMilestoneProgress {
  const safeVolume = Math.max(0, Number.isFinite(verifiedVolume) ? verifiedVolume : 0);
  let consumed = 0;

  const items: MilestoneStatus[] = AGENT_MILESTONES.map((milestone) => {
    const availableForThis = Math.max(0, safeVolume - consumed);
    const completedFreshVolume = Math.min(milestone.freshTarget, availableForThis);
    const remainingFreshVolume = Math.max(0, milestone.freshTarget - completedFreshVolume);
    const progressPct = Math.min(100, Math.round((completedFreshVolume / milestone.freshTarget) * 100));
    const unlocked = completedFreshVolume >= milestone.freshTarget;
    consumed += milestone.freshTarget;

    return {
      milestone,
      completedFreshVolume,
      remainingFreshVolume,
      progressPct,
      unlocked,
    };
  });

  const unlockedItems = items.filter((i) => i.unlocked);
  const highestUnlocked = unlockedItems.length > 0 ? unlockedItems[unlockedItems.length - 1].milestone : null;
  const nextMilestone = items.find((i) => !i.unlocked)?.milestone || null;

  let recommendedTier: CommissionTier = 'silver';
  if (safeVolume >= 3500000) recommendedTier = 'platinum';
  else if (safeVolume >= 1000000) recommendedTier = 'gold';

  return {
    verifiedVolume: safeVolume,
    unlockedCount: unlockedItems.length,
    highestUnlocked,
    nextMilestone,
    recommendedTier,
    items,
  };
}

export type MarginHealth = 'safe' | 'watch' | 'review';

export interface MarginGuardRow {
  milestone: AgentMilestone;
  tierUsed: CommissionTier;
  baseCommissionRate: number;
  baseCommissionCost: number;
  rewardBudget: number;
  rewardPct: number;
  referralReserveRate: number;
  referralReserveCost: number;
  totalMarketingCost: number;
  totalMarketingPct: number;
  companyRetainedAmount: number;
  companyRetainedPct: number;
  health: MarginHealth;
}

/**
 * Computes company margin retention per fresh milestone tranche using LIVE Firestore settings.
 * Healthy Indian plotted-development marketing budget:
 *   <= 7.5%  -> SAFE (Company keeps >= 92.5%)
 *   7.6–9.0% -> WATCH (Monitor extra discounts & overrides)
 *   > 9.0%   -> REVIEW (Exceeds typical market slab; reduce rates or exclude gift stacking)
 */
export function computeMarginGuard(
  settings: Pick<
    ProgramSettings,
    | 'silverCommissionRate'
    | 'goldCommissionRate'
    | 'platinumCommissionRate'
    | 'referralL1Rate'
    | 'referralL2Rate'
  >,
  includeReferralStack = true
): MarginGuardRow[] {
  const rateByTier: Record<CommissionTier, number> = {
    silver: settings.silverCommissionRate,
    gold: settings.goldCommissionRate,
    platinum: settings.platinumCommissionRate,
  };

  const referralReserveRate = includeReferralStack
    ? Number((settings.referralL1Rate + settings.referralL2Rate).toFixed(2))
    : 0;

  return AGENT_MILESTONES.map((milestone) => {
    const tierUsed = milestone.minEligibleTier;
    const baseCommissionRate = rateByTier[tierUsed];
    const baseCommissionCost = Math.round((milestone.freshTarget * baseCommissionRate) / 100);
    const rewardBudget = milestone.maxBudget;
    const rewardPct = Number(((rewardBudget / milestone.freshTarget) * 100).toFixed(2));
    const referralReserveCost = Math.round((milestone.freshTarget * referralReserveRate) / 100);

    const totalMarketingCost = baseCommissionCost + rewardBudget + referralReserveCost;
    const totalMarketingPct = Number(((totalMarketingCost / milestone.freshTarget) * 100).toFixed(2));
    const companyRetainedAmount = milestone.freshTarget - totalMarketingCost;
    const companyRetainedPct = Number((100 - totalMarketingPct).toFixed(2));

    let health: MarginHealth = 'safe';
    if (totalMarketingPct > 9) health = 'review';
    else if (totalMarketingPct > 7.5) health = 'watch';

    return {
      milestone,
      tierUsed,
      baseCommissionRate,
      baseCommissionCost,
      rewardBudget,
      rewardPct,
      referralReserveRate,
      referralReserveCost,
      totalMarketingCost,
      totalMarketingPct,
      companyRetainedAmount,
      companyRetainedPct,
      health,
    };
  });
}
