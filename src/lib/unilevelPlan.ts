import type { UserProfile } from './types';

/**
 * 5-Level Unilevel Agent Commission Plan — Decimal-Precision Engine
 *
 * Financial Precision Rules:
 *  - All currency calculations run in integer PAISE (1 INR = 100 paise) using BigInt.
 *  - All percentages run in integer BASIS POINTS (1.00% = 100 bps, 0.25% = 25 bps) using BigInt.
 *  - Rounding uses deterministic HALF-UP integer division: (amountPaise * rateBps + 5000n) / 10000n.
 *  - Zero IEEE-754 floating-point math is used for commission payouts.
 *
 * Business & Compliance Rules:
 *  - Commissions are calculated ONLY on actual eligible company commission revenue collected
 *    from a verified, completed property transaction — NEVER on property value.
 *  - No recruitment-only bonuses.
 *  - No Left/Right binary teams, pairing, matching, or spillover.
 *  - Single-leg sponsor chain with unlimited direct width, capped strictly at 5 upline levels.
 *  - Deterministic idempotency keys prevent duplicate commission generation.
 */

export type UnilevelLevelKey = 'direct' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'rewards';
export type UnilevelLevelNumber = 0 | 1 | 2 | 3 | 4 | 5 | -1; // 0=Direct, 1-5=Upline, -1=Rewards Reserve
export type UnilevelCommissionStatus = 'pending' | 'approved' | 'paid' | 'rejected' | 'reversed';
export type UnilevelTransactionStatus = 'pending' | 'completed' | 'partially_refunded' | 'refunded' | 'cancelled';

export interface UnilevelPlanConfig {
  planName: string;
  planActive: boolean;
  directAgentRate: number; // Default 4.00%
  level1Rate: number; // Default 1.50%
  level2Rate: number; // Default 1.00%
  level3Rate: number; // Default 0.75%
  level4Rate: number; // Default 0.50%
  level5Rate: number; // Default 0.25%
  rewardsReserveRate: number; // Default 2.00%
  tdsEnabled?: boolean; // Optional TDS deduction toggle (pending CA confirmation)
  tdsRatePercent?: number; // Configurable TDS % (0–30%) — requires CA approval before live payouts
  tdsCaApproved?: boolean; // Must be true before enabling TDS in real-money mode
  tdsCaApprovalNote?: string; // Chartered Accountant sign-off reference/date
  requireKycForPayout?: boolean; // Mandatory in real-money mode; cannot be disabled when REAL_MONEY_ENABLED=true
  version: number;
  updatedByUid?: string;
}

export const DEFAULT_UNILEVEL_CONFIG: UnilevelPlanConfig = {
  planName: 'Sampada 5-Level Unilevel Commission Plan',
  planActive: true,
  directAgentRate: 4.0,
  level1Rate: 1.5,
  level2Rate: 1.0,
  level3Rate: 0.75,
  level4Rate: 0.5,
  level5Rate: 0.25,
  rewardsReserveRate: 2.0,
  tdsEnabled: false,
  tdsRatePercent: 5.0,
  tdsCaApproved: false,
  tdsCaApprovalNote: 'Pending CA approval — do not assume 5% for live statutory filings.',
  requireKycForPayout: true,
  version: 1,
};

export const UNILEVEL_LEVEL_LABELS: Record<UnilevelLevelKey, string> = {
  direct: 'Direct Selling Agent',
  L1: 'Level 1 Upline',
  L2: 'Level 2 Upline',
  L3: 'Level 3 Upline',
  L4: 'Level 4 Upline',
  L5: 'Level 5 Upline',
  rewards: 'Rewards Reserve',
};

export const UNILEVEL_LEVEL_NUMBERS: Record<UnilevelLevelKey, UnilevelLevelNumber> = {
  direct: 0,
  L1: 1,
  L2: 2,
  L3: 3,
  L4: 4,
  L5: 5,
  rewards: -1,
};

export const UNILEVEL_COMPLIANCE_RULES: string[] = [
  'Revenue-Based Only: Commissions are computed solely from actual eligible company commission revenue collected — never from total property value.',
  'Verified Transactions Required: No commission is ever created for sign-ups, recruitment, pending bookings, or uncollected revenue.',
  'Unlimited Width, 5-Level Cap: Every agent may sponsor unlimited direct agents; commissions flow strictly through the permanent sponsor chain up to Level 5.',
  'Decimal Precision & Idempotency: Every payout uses exact integer paise & basis-point arithmetic with deterministic keys preventing duplicates.',
  'Full Reversal Safeguard: Refunds or cancellations create explicit reversal ledger entries while preserving original historical records.',
  'No Binary Logic & Audit-Ready: No Left/Right legs, pairing, matching, or spillover. All config edits, approvals, payouts, and reversals are logged.',
];

// ------------------------------------------------------------------
// Exact Decimal / BigInt Helpers (Zero Floating-Point Drift)
// ------------------------------------------------------------------

/**
 * Parses a numeric/string INR amount into exact integer paise (2 decimal places).
 * Rejects NaN, Infinity, or negative inputs when allowNegative is false.
 */
export function rupeesToPaise(input: number | string, allowNegative = false): bigint {
  const raw = typeof input === 'number' ? input.toFixed(6) : String(input).trim();
  const match = raw.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid currency amount: "${String(input)}"`);
  }
  const isNeg = Boolean(match[1]);
  if (isNeg && !allowNegative) {
    throw new Error(`Currency amount cannot be negative: "${String(input)}"`);
  }
  const whole = BigInt(match[2]);
  const fracRaw = (match[3] || '').padEnd(3, '0');
  const paiseTwo = BigInt(fracRaw.slice(0, 2));
  const thirdDigit = Number(fracRaw[2] || '0');
  let total = whole * 100n + paiseTwo;
  if (thirdDigit >= 5) total += 1n; // Half-up rounding to nearest paisa
  return isNeg ? -total : total;
}

export function paiseToRupees(paise: bigint): number {
  return Number(paise) / 100;
}

/**
 * Converts a percentage (e.g. 0.75, 4.00, 1.5) to integer basis points (75n, 400n, 150n).
 * Strictly supports up to 2 decimal places of percent precision (0.01% = 1 bps).
 */
export function percentToBps(input: number | string): bigint {
  const raw = typeof input === 'number' ? input.toFixed(4) : String(input).trim();
  const match = raw.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid percentage rate: "${String(input)}"`);
  }
  const whole = BigInt(match[1]);
  const fracRaw = (match[2] || '').padEnd(3, '0');
  const hundredths = BigInt(fracRaw.slice(0, 2));
  const thirdDigit = Number(fracRaw[2] || '0');
  let bps = whole * 100n + hundredths;
  if (thirdDigit >= 5) bps += 1n;
  return bps;
}

export function bpsToPercent(bps: bigint): number {
  return Number(bps) / 100;
}

/**
 * Exact BigInt commission calculation:
 *   paise = round_half_up(eligibleRevenuePaise * rateBps / 10000)
 */
export function calculateCommissionPaise(eligibleRevenuePaise: bigint, rateBps: bigint): bigint {
  if (eligibleRevenuePaise <= 0n || rateBps <= 0n) return 0n;
  return (eligibleRevenuePaise * rateBps + 5000n) / 10000n;
}

export function formatPaiseINR(paise: bigint, showDecimals = true): string {
  const isNeg = paise < 0n;
  const abs = isNeg ? -paise : paise;
  const rupees = Number(abs) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
  return isNeg ? `-${formatted}` : formatted;
}

export function formatBpsPercent(bps: bigint): string {
  return `${(Number(bps) / 100).toFixed(2)}%`;
}

export function getTotalConfigBps(config: UnilevelPlanConfig): bigint {
  return (
    percentToBps(config.directAgentRate) +
    percentToBps(config.level1Rate) +
    percentToBps(config.level2Rate) +
    percentToBps(config.level3Rate) +
    percentToBps(config.level4Rate) +
    percentToBps(config.level5Rate) +
    percentToBps(config.rewardsReserveRate)
  );
}

export function validateUnilevelConfig(config: UnilevelPlanConfig): {
  valid: boolean;
  totalRatePercent: number;
  errors: string[];
} {
  const errors: string[] = [];
  const fields: Array<[string, number]> = [
    ['Direct Selling Agent', config.directAgentRate],
    ['Level 1 Upline', config.level1Rate],
    ['Level 2 Upline', config.level2Rate],
    ['Level 3 Upline', config.level3Rate],
    ['Level 4 Upline', config.level4Rate],
    ['Level 5 Upline', config.level5Rate],
    ['Rewards Reserve', config.rewardsReserveRate],
  ];

  let totalBps = 0n;
  for (const [label, val] of fields) {
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`${label} rate must be 0% or higher.`);
    } else if (val > 25) {
      errors.push(`${label} rate cannot exceed 25%.`);
    } else {
      totalBps += percentToBps(val);
    }
  }

  if (totalBps > 10000n) {
    errors.push(`Total allocation (${bpsToPercent(totalBps).toFixed(2)}%) cannot exceed 100.00% of eligible revenue.`);
  }

  if (config.tdsRatePercent !== undefined) {
    if (!Number.isFinite(config.tdsRatePercent) || config.tdsRatePercent < 0 || config.tdsRatePercent > 30) {
      errors.push('TDS rate must be between 0% and 30%.');
    }
  }

  return {
    valid: errors.length === 0,
    totalRatePercent: bpsToPercent(totalBps),
    errors,
  };
}

export function buildRateSnapshot(config: UnilevelPlanConfig) {
  const directBps = Number(percentToBps(config.directAgentRate));
  const l1Bps = Number(percentToBps(config.level1Rate));
  const l2Bps = Number(percentToBps(config.level2Rate));
  const l3Bps = Number(percentToBps(config.level3Rate));
  const l4Bps = Number(percentToBps(config.level4Rate));
  const l5Bps = Number(percentToBps(config.level5Rate));
  const rewardsBps = Number(percentToBps(config.rewardsReserveRate));
  const tdsRateBps = config.tdsEnabled ? Number(percentToBps(config.tdsRatePercent || 0)) : 0;
  return {
    directBps,
    l1Bps,
    l2Bps,
    l3Bps,
    l4Bps,
    l5Bps,
    rewardsBps,
    totalBps: directBps + l1Bps + l2Bps + l3Bps + l4Bps + l5Bps + rewardsBps,
    tdsRateBps,
  };
}

export function normalizeUtrKey(utr: string): string {
  return utr
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function calculateTdsBreakdownPaise(
  grossPaise: bigint,
  tdsRateBps: bigint
): { grossPaise: bigint; tdsPaise: bigint; netPayablePaise: bigint } {
  if (grossPaise <= 0n) {
    return { grossPaise: 0n, tdsPaise: 0n, netPayablePaise: 0n };
  }
  const safeRateBps = tdsRateBps > 0n && tdsRateBps <= 3000n ? tdsRateBps : 0n;
  const tdsPaise = safeRateBps > 0n ? (grossPaise * safeRateBps + 5000n) / 10000n : 0n;
  return {
    grossPaise,
    tdsPaise,
    netPayablePaise: grossPaise - tdsPaise,
  };
}

export function maskPan(pan: string): { masked: string; last4: string } {
  const clean = pan.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 4) return { masked: '****', last4: clean };
  const last4 = clean.slice(-4);
  return { masked: `${'X'.repeat(Math.max(0, clean.length - 4))}${last4}`, last4 };
}

export function maskAccountNumber(acc: string): string {
  const clean = acc.trim().replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return clean.slice(-4);
}

// ------------------------------------------------------------------
// Sponsor Hierarchy Traversal (Single Leg, Unlimited Width, 5 Levels)
// ------------------------------------------------------------------

export interface SponsorNode {
  uid: string;
  fullName: string;
  agentCode?: string;
  referralCode: string;
  referredByUid?: string;
  status: 'active' | 'suspended';
  role: 'customer' | 'agent' | 'admin';
  phone?: string;
  createdAtIso?: string;
}

export function userProfileToSponsorNode(u: UserProfile): SponsorNode {
  const createdAtIso =
    u.createdAt && typeof u.createdAt.toDate === 'function'
      ? u.createdAt.toDate().toISOString()
      : undefined;
  return {
    uid: u.uid,
    fullName: u.fullName,
    agentCode: u.agentCode || u.referralCode,
    referralCode: u.referralCode,
    referredByUid: u.referredByUid,
    status: u.status,
    role: u.role,
    phone: u.phone,
    createdAtIso,
  };
}

export interface UplineLink {
  level: 1 | 2 | 3 | 4 | 5;
  levelKey: 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
  agent: SponsorNode;
}

/**
 * Walks the permanent sponsor chain upward up to 5 levels.
 * Guards against cycles, self-sponsorship, missing sponsors, and stops cleanly
 * at root. Inactive/suspended nodes are preserved in traversal order so their
 * level index never shifts onto an undeserving higher upline.
 */
export function buildSponsorChain(
  sellingAgentUid: string,
  usersByUid: Map<string, SponsorNode>,
  maxLevels = 5
): { uplines: UplineLink[]; cycleDetected: boolean } {
  const uplines: UplineLink[] = [];
  const visited = new Set<string>([sellingAgentUid]);
  let current = usersByUid.get(sellingAgentUid);
  let cycleDetected = false;

  for (let level = 1; level <= maxLevels; level++) {
    const sponsorUid = current?.referredByUid?.trim();
    if (!sponsorUid) break;
    if (visited.has(sponsorUid)) {
      cycleDetected = true;
      break;
    }
    const sponsor = usersByUid.get(sponsorUid);
    if (!sponsor) break;
    visited.add(sponsorUid);
    uplines.push({
      level: level as 1 | 2 | 3 | 4 | 5,
      levelKey: `L${level}` as 'L1' | 'L2' | 'L3' | 'L4' | 'L5',
      agent: sponsor,
    });
    current = sponsor;
  }

  return { uplines, cycleDetected };
}

export function buildIdempotencyKey(transactionId: string, levelKey: UnilevelLevelKey): string {
  const cleanTx = transactionId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `ul_${cleanTx}_${levelKey}`;
}

export interface GeneratedCommissionDraft {
  id: string;
  idempotencyKey: string;
  levelKey: UnilevelLevelKey;
  level: UnilevelLevelNumber;
  levelLabel: string;
  beneficiaryUid: string;
  beneficiaryAgentCode: string;
  beneficiaryName: string;
  eligibleRevenuePaise: string;
  eligibleRevenueAmount: number;
  rateBps: number;
  ratePercent: number;
  commissionPaise: string;
  commissionAmount: number;
  planVersion: number;
  rateSnapshot: ReturnType<typeof buildRateSnapshot>;
  status: 'pending';
  isRewardsReserve: boolean;
}

export interface CalculateUnilevelResult {
  generated: GeneratedCommissionDraft[];
  skipped: Array<{ levelKey: UnilevelLevelKey; reason: string }>;
  totalAllocatedPaise: bigint;
  totalAllocatedAmount: number;
  unallocatedPaise: bigint;
  unallocatedAmount: number;
  cycleDetected: boolean;
}

/**
 * Generates deterministic 5-Level Unilevel commission rows from a verified, completed
 * transaction's ACTUAL ELIGIBLE COMMISSION REVENUE collected (never property value).
 */
export function calculateUnilevelAllocation(params: {
  transactionId: string;
  eligibleRevenueINR: number | string;
  sellingAgentUid: string;
  usersByUid: Map<string, SponsorNode>;
  config: UnilevelPlanConfig;
  transactionCompleted: boolean;
  existingIds?: Set<string>;
  rewardsReserveUid?: string;
}): CalculateUnilevelResult {
  const {
    transactionId,
    eligibleRevenueINR,
    sellingAgentUid,
    usersByUid,
    config,
    transactionCompleted,
    existingIds = new Set<string>(),
    rewardsReserveUid = 'REWARDS_RESERVE',
  } = params;

  const skipped: Array<{ levelKey: UnilevelLevelKey; reason: string }> = [];
  const generated: GeneratedCommissionDraft[] = [];

  if (!config.planActive) {
    return {
      generated,
      skipped: [{ levelKey: 'direct', reason: 'Unilevel plan is currently deactivated.' }],
      totalAllocatedPaise: 0n,
      totalAllocatedAmount: 0,
      unallocatedPaise: 0n,
      unallocatedAmount: 0,
      cycleDetected: false,
    };
  }

  if (!transactionCompleted) {
    return {
      generated,
      skipped: [{ levelKey: 'direct', reason: 'Transaction is not verified and completed.' }],
      totalAllocatedPaise: 0n,
      totalAllocatedAmount: 0,
      unallocatedPaise: 0n,
      unallocatedAmount: 0,
      cycleDetected: false,
    };
  }

  const revenuePaise = rupeesToPaise(eligibleRevenueINR);
  if (revenuePaise <= 0n) {
    return {
      generated,
      skipped: [{ levelKey: 'direct', reason: 'Eligible commission revenue must be greater than ₹0.' }],
      totalAllocatedPaise: 0n,
      totalAllocatedAmount: 0,
      unallocatedPaise: 0n,
      unallocatedAmount: 0,
      cycleDetected: false,
    };
  }

  const seller = usersByUid.get(sellingAgentUid);
  let totalAllocatedPaise = 0n;

  const tryPush = (
    levelKey: UnilevelLevelKey,
    ratePercentInput: number,
    beneficiary: { uid: string; name: string; code: string; status: 'active' | 'suspended' } | null,
    isRewardsReserve = false
  ) => {
    const idempotencyKey = buildIdempotencyKey(transactionId, levelKey);
    if (existingIds.has(idempotencyKey)) {
      skipped.push({ levelKey, reason: `Duplicate blocked (${idempotencyKey} already exists).` });
      return;
    }

    const rateBps = percentToBps(ratePercentInput);
    if (rateBps <= 0n) {
      skipped.push({ levelKey, reason: 'Configured rate is 0.00%.' });
      return;
    }

    if (!beneficiary) {
      skipped.push({ levelKey, reason: 'No eligible sponsor at this level.' });
      return;
    }

    if (!isRewardsReserve && beneficiary.status !== 'active') {
      skipped.push({ levelKey, reason: `${beneficiary.name} is inactive/suspended.` });
      return;
    }

    const commissionPaise = calculateCommissionPaise(revenuePaise, rateBps);
    if (commissionPaise <= 0n) {
      skipped.push({ levelKey, reason: 'Calculated payout is ₹0.00.' });
      return;
    }

    totalAllocatedPaise += commissionPaise;
    generated.push({
      id: idempotencyKey,
      idempotencyKey,
      levelKey,
      level: UNILEVEL_LEVEL_NUMBERS[levelKey],
      levelLabel: UNILEVEL_LEVEL_LABELS[levelKey],
      beneficiaryUid: beneficiary.uid,
      beneficiaryAgentCode: beneficiary.code,
      beneficiaryName: beneficiary.name,
      eligibleRevenuePaise: revenuePaise.toString(),
      eligibleRevenueAmount: paiseToRupees(revenuePaise),
      rateBps: Number(rateBps),
      ratePercent: bpsToPercent(rateBps),
      commissionPaise: commissionPaise.toString(),
      commissionAmount: paiseToRupees(commissionPaise),
      planVersion: Math.max(1, Math.round(config.version || 1)),
      rateSnapshot: buildRateSnapshot(config),
      status: 'pending',
      isRewardsReserve,
    });
  };

  // Direct Selling Agent (4.00%)
  tryPush(
    'direct',
    config.directAgentRate,
    seller
      ? {
          uid: seller.uid,
          name: seller.fullName,
          code: seller.agentCode || seller.referralCode,
          status: seller.status,
        }
      : null
  );

  // Permanent Sponsor Chain — Levels 1 through 5
  const { uplines, cycleDetected } = buildSponsorChain(sellingAgentUid, usersByUid, 5);
  const levelRates: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: config.level1Rate,
    2: config.level2Rate,
    3: config.level3Rate,
    4: config.level4Rate,
    5: config.level5Rate,
  };

  for (let lvl = 1; lvl <= 5; lvl++) {
    const level = lvl as 1 | 2 | 3 | 4 | 5;
    const link = uplines.find((u) => u.level === level);
    const key = `L${level}` as UnilevelLevelKey;
    tryPush(
      key,
      levelRates[level],
      link
        ? {
            uid: link.agent.uid,
            name: link.agent.fullName,
            code: link.agent.agentCode || link.agent.referralCode,
            status: link.agent.status,
          }
        : null
    );
  }

  // Rewards Reserve (2.00%)
  tryPush(
    'rewards',
    config.rewardsReserveRate,
    {
      uid: rewardsReserveUid,
      name: 'Rewards Reserve Pool',
      code: 'REWARDS-POOL',
      status: 'active',
    },
    true
  );

  const maxPoolBps = getTotalConfigBps(config);
  const targetMaxPaise = calculateCommissionPaise(revenuePaise, maxPoolBps);
  const unallocatedPaise = targetMaxPaise > totalAllocatedPaise ? targetMaxPaise - totalAllocatedPaise : 0n;

  return {
    generated,
    skipped,
    totalAllocatedPaise,
    totalAllocatedAmount: paiseToRupees(totalAllocatedPaise),
    unallocatedPaise,
    unallocatedAmount: paiseToRupees(unallocatedPaise),
    cycleDetected,
  };
}

// ------------------------------------------------------------------
// Payout Status Machine & Reversal Safeguards
// ------------------------------------------------------------------

const ALLOWED_STATUS_TRANSITIONS: Record<UnilevelCommissionStatus, UnilevelCommissionStatus[]> = {
  pending: ['approved', 'rejected', 'reversed'],
  approved: ['paid', 'rejected', 'reversed'],
  paid: ['reversed'], // Paid records are never deleted; refund creates a reversal entry
  rejected: [],
  reversed: [],
};

export function canTransitionUnilevelStatus(
  from: UnilevelCommissionStatus,
  to: UnilevelCommissionStatus
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface ReversalEntryDraft {
  id: string;
  reversedFromId: string;
  levelKey: UnilevelLevelKey;
  level: UnilevelLevelNumber;
  levelLabel: string;
  beneficiaryUid: string;
  beneficiaryAgentCode: string;
  beneficiaryName: string;
  eligibleRevenuePaise: string;
  eligibleRevenueAmount: number;
  rateBps: number;
  ratePercent: number;
  commissionPaise: string;
  commissionAmount: number;
  reason: string;
  isPartialRefund: boolean;
  recoveryStatus: 'not_applicable' | 'recovery_due';
  recoveryBalancePaise: string;
}

export interface ReversalSourceRow {
  id: string;
  levelKey: UnilevelLevelKey;
  level: UnilevelLevelNumber;
  levelLabel: string;
  beneficiaryUid: string;
  beneficiaryAgentCode: string;
  beneficiaryName: string;
  eligibleRevenuePaise: string;
  eligibleRevenueAmount: number;
  rateBps: number;
  ratePercent: number;
  commissionPaise: string;
  commissionAmount: number;
  status: UnilevelCommissionStatus;
  isReversal?: boolean;
  reversedFromId?: string;
}

/**
 * Generates immutable negative reversal ledger entries for every non-reversed,
 * non-rejected commission linked to a refunded/cancelled transaction.
 * Accounts for prior partial reversals so the original payout is never over-reversed,
 * and flags already-paid commissions as `recovery_due`.
 */
export function buildReversalDrafts(
  originalRecords: ReversalSourceRow[],
  reason: string,
  existingReversalSourceIds: Set<string> = new Set()
): ReversalEntryDraft[] {
  const cleanReason = reason.trim().slice(0, 300) || 'Transaction refunded / cancelled';
  const priorReversedBySource = new Map<string, bigint>();
  for (const r of originalRecords) {
    if (r.isReversal && r.reversedFromId) {
      const p = BigInt(r.commissionPaise);
      const abs = p < 0n ? -p : p;
      priorReversedBySource.set(r.reversedFromId, (priorReversedBySource.get(r.reversedFromId) || 0n) + abs);
    }
  }

  const drafts: ReversalEntryDraft[] = [];

  for (const rec of originalRecords) {
    if (rec.isReversal) continue;
    if (rec.status === 'rejected' || rec.status === 'reversed') continue;
    if (existingReversalSourceIds.has(rec.id)) continue;

    const origPaise = BigInt(rec.commissionPaise);
    const alreadyRev = priorReversedBySource.get(rec.id) || 0n;
    const remainingPaise = origPaise > alreadyRev ? origPaise - alreadyRev : 0n;
    if (remainingPaise <= 0n) continue;

    const negPaise = -remainingPaise;
    const needsRecovery = rec.status === 'paid' && rec.levelKey !== 'rewards';

    drafts.push({
      id: `rev_${rec.id}`,
      reversedFromId: rec.id,
      levelKey: rec.levelKey,
      level: rec.level,
      levelLabel: `${rec.levelLabel} (Reversal)`,
      beneficiaryUid: rec.beneficiaryUid,
      beneficiaryAgentCode: rec.beneficiaryAgentCode,
      beneficiaryName: rec.beneficiaryName,
      eligibleRevenuePaise: rec.eligibleRevenuePaise,
      eligibleRevenueAmount: rec.eligibleRevenueAmount,
      rateBps: rec.rateBps,
      ratePercent: rec.ratePercent,
      commissionPaise: negPaise.toString(),
      commissionAmount: paiseToRupees(negPaise),
      reason: cleanReason,
      isPartialRefund: alreadyRev > 0n,
      recoveryStatus: needsRecovery ? 'recovery_due' : 'not_applicable',
      recoveryBalancePaise: needsRecovery ? remainingPaise.toString() : '0',
    });
  }

  return drafts;
}

/**
 * Generates exact proportional BigInt paise reversal drafts for a partial refund.
 * Caps cumulative reversals strictly at the original commission amount.
 */
export function buildPartialReversalDrafts(params: {
  allTransactionRows: ReversalSourceRow[];
  refundAmountPaise: bigint;
  originalRevenuePaise: bigint;
  priorRefundedPaise: bigint;
  sequenceNumber: number;
  reason: string;
}): {
  drafts: ReversalEntryDraft[];
  nextRefundedPaise: bigint;
  isFullyRefunded: boolean;
  error?: string;
} {
  const { allTransactionRows, refundAmountPaise, originalRevenuePaise, priorRefundedPaise, sequenceNumber, reason } = params;
  if (refundAmountPaise <= 0n) {
    return { drafts: [], nextRefundedPaise: priorRefundedPaise, isFullyRefunded: false, error: 'Partial refund amount must be greater than ₹0.' };
  }
  const remainingRevPaise = originalRevenuePaise - priorRefundedPaise;
  if (refundAmountPaise > remainingRevPaise) {
    return {
      drafts: [],
      nextRefundedPaise: priorRefundedPaise,
      isFullyRefunded: false,
      error: `Partial refund (${formatPaiseINR(refundAmountPaise)}) exceeds remaining refundable revenue (${formatPaiseINR(remainingRevPaise)}).`,
    };
  }

  const nextRefundedPaise = priorRefundedPaise + refundAmountPaise;
  const isFullyRefunded = nextRefundedPaise === originalRevenuePaise;
  const cleanReason = reason.trim().slice(0, 300) || `Partial refund #${sequenceNumber}`;

  const priorReversedBySource = new Map<string, bigint>();
  for (const r of allTransactionRows) {
    if (r.isReversal && r.reversedFromId) {
      const p = BigInt(r.commissionPaise);
      const abs = p < 0n ? -p : p;
      priorReversedBySource.set(r.reversedFromId, (priorReversedBySource.get(r.reversedFromId) || 0n) + abs);
    }
  }

  const drafts: ReversalEntryDraft[] = [];
  for (const rec of allTransactionRows) {
    if (rec.isReversal || rec.status === 'rejected' || rec.status === 'reversed') continue;
    const origPaise = BigInt(rec.commissionPaise);
    const alreadyRev = priorReversedBySource.get(rec.id) || 0n;
    const remainingComm = origPaise > alreadyRev ? origPaise - alreadyRev : 0n;
    if (remainingComm <= 0n) continue;

    // Exact proportional reversal; full remainder on the final cent avoids rounding residue
    let revAmount = isFullyRefunded
      ? remainingComm
      : calculateCommissionPaise(refundAmountPaise, BigInt(rec.rateBps));
    if (revAmount > remainingComm) revAmount = remainingComm;
    if (revAmount <= 0n) continue;

    const needsRecovery = rec.status === 'paid' && rec.levelKey !== 'rewards';
    drafts.push({
      id: `prev_${rec.id}_${sequenceNumber}`,
      reversedFromId: rec.id,
      levelKey: rec.levelKey,
      level: rec.level,
      levelLabel: `${rec.levelLabel} (Partial Refund #${sequenceNumber})`,
      beneficiaryUid: rec.beneficiaryUid,
      beneficiaryAgentCode: rec.beneficiaryAgentCode,
      beneficiaryName: rec.beneficiaryName,
      eligibleRevenuePaise: refundAmountPaise.toString(),
      eligibleRevenueAmount: paiseToRupees(refundAmountPaise),
      rateBps: rec.rateBps,
      ratePercent: rec.ratePercent,
      commissionPaise: (-revAmount).toString(),
      commissionAmount: paiseToRupees(-revAmount),
      reason: cleanReason,
      isPartialRefund: true,
      recoveryStatus: needsRecovery ? 'recovery_due' : 'not_applicable',
      recoveryBalancePaise: needsRecovery ? revAmount.toString() : '0',
    });
  }

  return { drafts, nextRefundedPaise, isFullyRefunded };
}

// ------------------------------------------------------------------
// Genealogy Tree Statistics (Unlimited Width, Any Depth)
// ------------------------------------------------------------------

export interface DownlineSummary {
  directCount: number;
  totalTeamCount: number;
  activeTeamCount: number;
  levelsPresent: number;
}

export interface SponsorNetworkIndex {
  byUid: Map<string, SponsorNode>;
  childrenBySponsor: Map<string, SponsorNode[]>;
}

/**
 * Builds O(N) lookup maps once so downline summaries across 10,000+ agents
 * never fall back to quadratic Array.find scans.
 */
export function buildSponsorNetworkIndex(users: SponsorNode[]): SponsorNetworkIndex {
  const byUid = new Map<string, SponsorNode>();
  const childrenBySponsor = new Map<string, SponsorNode[]>();
  for (const u of users) {
    byUid.set(u.uid, u);
    const sponsorUid = u.referredByUid?.trim();
    if (sponsorUid && sponsorUid !== u.uid) {
      const list = childrenBySponsor.get(sponsorUid);
      if (list) list.push(u);
      else childrenBySponsor.set(sponsorUid, [u]);
    }
  }
  return { byUid, childrenBySponsor };
}

export function computeDownlineSummaryIndexed(
  rootUid: string,
  index: SponsorNetworkIndex
): DownlineSummary {
  const visited = new Set<string>([rootUid]);
  let totalTeamCount = 0;
  let activeTeamCount = 0;
  let levelsPresent = 0;

  const directKids = index.childrenBySponsor.get(rootUid) || [];
  const queueUid: string[] = [];
  const queueDepth: number[] = [];

  for (let i = 0; i < directKids.length; i++) {
    const k = directKids[i];
    if (!visited.has(k.uid)) {
      visited.add(k.uid);
      queueUid.push(k.uid);
      queueDepth.push(1);
    }
  }

  const directCount = queueUid.length;
  let head = 0; // O(1) dequeue pointer instead of O(N) Array.shift()

  while (head < queueUid.length) {
    const uid = queueUid[head];
    const depth = queueDepth[head];
    head += 1;

    totalTeamCount += 1;
    if (depth > levelsPresent) levelsPresent = depth;
    const node = index.byUid.get(uid);
    if (node?.status === 'active') activeTeamCount += 1;

    const kids = index.childrenBySponsor.get(uid);
    if (kids) {
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!visited.has(k.uid)) {
          visited.add(k.uid);
          queueUid.push(k.uid);
          queueDepth.push(depth + 1);
        }
      }
    }
  }

  return { directCount, totalTeamCount, activeTeamCount, levelsPresent };
}

export function computeDownlineSummary(
  rootUid: string,
  users: SponsorNode[],
  precomputedIndex?: SponsorNetworkIndex
): DownlineSummary {
  return computeDownlineSummaryIndexed(rootUid, precomputedIndex || buildSponsorNetworkIndex(users));
}

// ------------------------------------------------------------------
// Financial Reconciliation & Monthly Income Statements (Exact BigInt)
// ------------------------------------------------------------------

export interface ReconciliationRowLike {
  levelKey: UnilevelLevelKey;
  status: UnilevelCommissionStatus;
  isReversal: boolean;
  commissionPaise: string;
  tdsPaise?: string;
  netPayablePaise?: string;
  recoveryStatus?: 'not_applicable' | 'recovery_due' | 'recovered';
  recoveryBalancePaise?: string;
}

export interface ReconciliationTxLike {
  status: UnilevelTransactionStatus;
  eligibleRevenuePaise: string;
  refundedRevenuePaise?: string;
  totalAllocatedPaise: string;
}

export interface ReconciliationSummary {
  grossCollectedRevenuePaise: bigint;
  refundedRevenuePaise: bigint;
  netRevenuePaise: bigint;
  grossAgentCommissionPaise: bigint;
  grossRewardsReservePaise: bigint;
  totalReversalsAgentPaise: bigint;
  totalReversalsReservePaise: bigint;
  rejectedAgentPaise: bigint;
  pendingPayablePaise: bigint;
  approvedPayablePaise: bigint;
  paidGrossPaise: bigint;
  totalTdsWithheldPaise: bigint;
  paidNetPaise: bigint;
  netAgentLiabilityPaise: bigint;
  netRewardsReservePaise: bigint;
  recoveryDuePaise: bigint;
  variancePaise: bigint;
  reconciled: boolean;
}

export function computeReconciliationSummary(
  transactions: ReconciliationTxLike[],
  commissions: ReconciliationRowLike[]
): ReconciliationSummary {
  let grossCollectedRevenuePaise = 0n;
  let refundedRevenuePaise = 0n;

  for (const tx of transactions) {
    const rev = BigInt(tx.eligibleRevenuePaise || '0');
    grossCollectedRevenuePaise += rev;
    if (tx.status === 'refunded' || tx.status === 'cancelled') {
      refundedRevenuePaise += rev;
    } else if (tx.refundedRevenuePaise) {
      refundedRevenuePaise += BigInt(tx.refundedRevenuePaise);
    }
  }

  let grossAgentCommissionPaise = 0n;
  let grossRewardsReservePaise = 0n;
  let totalReversalsAgentPaise = 0n;
  let totalReversalsReservePaise = 0n;
  let rejectedAgentPaise = 0n;
  let pendingPayablePaise = 0n;
  let approvedPayablePaise = 0n;
  let paidGrossPaise = 0n;
  let totalTdsWithheldPaise = 0n;
  let paidNetPaise = 0n;
  let recoveryDuePaise = 0n;

  for (const c of commissions) {
    const amt = BigInt(c.commissionPaise || '0');
    const isReserve = c.levelKey === 'rewards';

    if (c.isReversal) {
      if (isReserve) totalReversalsReservePaise += amt;
      else totalReversalsAgentPaise += amt;
      if (c.recoveryStatus === 'recovery_due') {
        recoveryDuePaise += BigInt(c.recoveryBalancePaise || '0');
      }
      continue;
    }

    if (isReserve) {
      if (c.status !== 'rejected') grossRewardsReservePaise += amt;
      continue;
    }

    if (c.status === 'rejected') {
      rejectedAgentPaise += amt;
      continue;
    }

    grossAgentCommissionPaise += amt;
    if (c.status === 'pending') pendingPayablePaise += amt;
    else if (c.status === 'approved') approvedPayablePaise += amt;
    else if (c.status === 'paid') {
      paidGrossPaise += amt;
      const tds = BigInt(c.tdsPaise || '0');
      totalTdsWithheldPaise += tds;
      paidNetPaise += c.netPayablePaise ? BigInt(c.netPayablePaise) : amt - tds;
    }
  }

  const netAgentLiabilityPaise = grossAgentCommissionPaise + totalReversalsAgentPaise;
  const netRewardsReservePaise = grossRewardsReservePaise + totalReversalsReservePaise;
  // Paid TDS + Paid Net must always equal Paid Gross (0 variance)
  const variancePaise = paidGrossPaise - (paidNetPaise + totalTdsWithheldPaise);

  return {
    grossCollectedRevenuePaise,
    refundedRevenuePaise,
    netRevenuePaise: grossCollectedRevenuePaise - refundedRevenuePaise,
    grossAgentCommissionPaise,
    grossRewardsReservePaise,
    totalReversalsAgentPaise,
    totalReversalsReservePaise,
    rejectedAgentPaise,
    pendingPayablePaise,
    approvedPayablePaise,
    paidGrossPaise,
    totalTdsWithheldPaise,
    paidNetPaise,
    netAgentLiabilityPaise,
    netRewardsReservePaise,
    recoveryDuePaise,
    variancePaise,
    reconciled: variancePaise === 0n,
  };
}

export interface MonthlyStatementEntry {
  month: string; // YYYY-MM
  directPaise: bigint;
  uplinePaise: bigint;
  reversalsPaise: bigint;
  grossTotalPaise: bigint;
  tdsWithheldPaise: bigint;
  netPaidPaise: bigint;
  entryCount: number;
}

export function computeMonthlyIncomeStatements(
  commissions: Array<{
    levelKey: UnilevelLevelKey;
    status: UnilevelCommissionStatus;
    isReversal: boolean;
    commissionPaise: string;
    tdsPaise?: string;
    netPayablePaise?: string;
    paidAt?: string;
    reversedAt?: string;
    payoutBatchMonth?: string;
    createdAt?: { toDate?: () => Date } | null;
  }>
): MonthlyStatementEntry[] {
  const byMonth = new Map<string, MonthlyStatementEntry>();

  for (const c of commissions) {
    if (c.levelKey === 'rewards' || c.status === 'rejected') continue;
    let month = c.payoutBatchMonth || '';
    if (!month && c.paidAt) month = c.paidAt.slice(0, 7);
    if (!month && c.reversedAt) month = c.reversedAt.slice(0, 7);
    if (!month && c.createdAt && typeof c.createdAt.toDate === 'function') {
      month = c.createdAt.toDate().toISOString().slice(0, 7);
    }
    if (!/^\d{4}-\d{2}$/.test(month)) month = 'Unscheduled';

    let row = byMonth.get(month);
    if (!row) {
      row = {
        month,
        directPaise: 0n,
        uplinePaise: 0n,
        reversalsPaise: 0n,
        grossTotalPaise: 0n,
        tdsWithheldPaise: 0n,
        netPaidPaise: 0n,
        entryCount: 0,
      };
      byMonth.set(month, row);
    }

    const amt = BigInt(c.commissionPaise || '0');
    row.entryCount += 1;
    if (c.isReversal) {
      row.reversalsPaise += amt;
    } else if (c.levelKey === 'direct') {
      row.directPaise += amt;
    } else {
      row.uplinePaise += amt;
    }
    row.grossTotalPaise += amt;
    if (!c.isReversal && c.status === 'paid') {
      const tds = BigInt(c.tdsPaise || '0');
      row.tdsWithheldPaise += tds;
      row.netPaidPaise += c.netPayablePaise ? BigInt(c.netPayablePaise) : amt - tds;
    }
  }

  return Array.from(byMonth.values()).sort((a, b) => b.month.localeCompare(a.month));
}

// ------------------------------------------------------------------
// Non-Investment Reward Progress Milestones (From Verified Revenue)
// ------------------------------------------------------------------

export interface UnilevelRewardTier {
  id: string;
  label: string;
  revenueTargetINR: number;
  description: string;
}

export const UNILEVEL_REWARD_TIERS: UnilevelRewardTier[] = [
  { id: 'starter_star', label: 'Starter Achiever', revenueTargetINR: 100000, description: '₹1 L eligible direct + team revenue' },
  { id: 'silver_lead', label: 'Rising Leader', revenueTargetINR: 500000, description: '₹5 L eligible direct + team revenue' },
  { id: 'executive_club', label: 'Executive Club', revenueTargetINR: 1500000, description: '₹15 L eligible direct + team revenue' },
  { id: 'chairman_circle', label: 'Director Circle', revenueTargetINR: 5000000, description: '₹50 L eligible direct + team revenue' },
];

export function computeUnilevelRewardsProgress(totalRevenueINR: number) {
  const safeRev = Math.max(0, Number.isFinite(totalRevenueINR) ? totalRevenueINR : 0);
  const nextTier = UNILEVEL_REWARD_TIERS.find((t) => safeRev < t.revenueTargetINR) || null;
  const highestUnlocked = [...UNILEVEL_REWARD_TIERS].reverse().find((t) => safeRev >= t.revenueTargetINR) || null;
  const target = nextTier?.revenueTargetINR || UNILEVEL_REWARD_TIERS[UNILEVEL_REWARD_TIERS.length - 1].revenueTargetINR;
  const progressPct = Math.min(100, Math.round((safeRev / target) * 100));
  return {
    safeRev,
    highestUnlocked,
    nextTier,
    target,
    progressPct,
    remaining: Math.max(0, target - safeRev),
  };
}
