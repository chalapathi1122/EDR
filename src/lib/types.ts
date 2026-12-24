import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'customer' | 'agent' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type CommissionTier = 'silver' | 'gold' | 'platinum';
export type PlotStatus = 'available' | 'reserved' | 'sold';
export type PurchaseStatus = 'pending' | 'active' | 'completed' | 'rejected';
export type PayoutStatus = 'cooling' | 'scheduled' | 'processing' | 'paid' | 'hold';
export type PaymentMode = 'bank_transfer' | 'upi' | 'rtgs_neft' | 'cheque';
export type TransactionType =
  | 'purchase_payment'
  | 'monthly_payout'
  | 'commission_payout'
  | 'referral_payout'
  | 'refund';
export type TransactionStatus = 'pending' | 'completed' | 'failed';
export type RewardStatus = 'pending' | 'approved' | 'paid' | 'cancelled';
export type InquiryStatus = 'new' | 'contacted' | 'converted' | 'closed';

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  codePattern: /^[A-Z0-9-]+$/,
  minInvestment: 10000, // ₹10,000
  maxInvestment: 100000000, // ₹10 Crore
  nameMax: 120,
  phoneMax: 25,
  cityMax: 100,
  emailMax: 160,
  referenceMax: 100,
  notesMax: 500,
  messageMax: 800,
  descriptionMax: 600,
  urlMax: 500,
} as const;

export function isSafeImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > VALIDATION_LIMITS.urlMax) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.trim().split(/[?#]/)[0].toLowerCase();
  return clean.endsWith('.mp4') || clean.endsWith('.webm') || clean.endsWith('.mov');
}

export interface SiteProjectOverride {
  imageUrl?: string;
  videoUrl?: string;
  statusTag?: string;
  hidden?: boolean;
  name?: string;
  location?: string;
  pricePerSqFtRange?: string;
  description?: string;
}

export interface CustomSiteProject {
  id: string;
  name: string;
  location: string;
  corridor: string;
  approval: string;
  totalAcres: string;
  totalPlots: string;
  roadWidths: string;
  pricePerSqFtRange: string;
  priceRange: string;
  areaRange: string;
  possession: string;
  statusTag: string;
  description: string;
  imageUrl: string;
  videoUrl?: string;
  hidden?: boolean;
  map3DKey?: 'emerald_enclave' | 'sovereign_ridge' | 'lotus_courtyard' | 'tirumala_meadows' | 'golden_banyan' | 'crestwood_greens';
}

export interface SiteContent {
  heroImageUrl?: string;
  buySellImageUrl?: string;
  clubhouseImageUrl?: string;
  siteVisitImageUrl?: string;
  clearTitleImageUrl?: string;
  projectOverrides?: Record<string, SiteProjectOverride>;
  hiddenProjectIds?: string[];
  customProjects?: CustomSiteProject[];
  updatedAt?: Timestamp;
}

export interface ProgramSettings {
  companyName: string;
  minInvestment: number;
  maxInvestment: number;
  coolingMonths: number;
  payoutMonths: number;
  totalReturnPercent: number;
  silverCommissionRate: number;
  goldCommissionRate: number;
  platinumCommissionRate: number;
  referralL1Rate: number;
  referralL2Rate: number;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  supportPhone?: string;
  supportEmail?: string;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  role: UserRole;
  status: UserStatus;
  referralCode: string;
  agentCode?: string;
  referredByCode?: string;
  referredByUid?: string;
  referredByL2Uid?: string;
  commissionTier: CommissionTier;
  commissionRate: number;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  upiId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CodeRegistryEntry {
  code: string;
  type: 'referral' | 'agent';
  ownerUid: string;
  displayName: string;
  commissionTier?: CommissionTier;
  createdAt?: Timestamp;
}

export interface Plot {
  id: string;
  projectName: string;
  plotNumber: string;
  location: string;
  areaSqYds: number;
  price: number;
  facing: string;
  approval: string;
  status: PlotStatus;
  coolingMonths: number;
  payoutMonths: number;
  monthlyPayout: number;
  imageKey: string;
  description: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Purchase {
  id: string;
  purchaseCode: string;
  customerUid: string;
  customerName: string;
  plotId: string;
  plotLabel: string;
  projectName: string;
  amount: number;
  coolingMonths: number;
  payoutMonths: number;
  monthlyPayout: number;
  totalReturnTarget: number;
  totalPaidOut: number;
  monthsPaid: number;
  status: PurchaseStatus;
  paymentMode: PaymentMode;
  paymentReference: string;
  paymentDate: string;
  agentUid?: string;
  agentCode?: string;
  agentName?: string;
  referrerUid?: string;
  referrerCode?: string;
  referrerL2Uid?: string;
  notes?: string;
  coolingEndsAt?: string;
  approvedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PayoutInstallment {
  id: string;
  purchaseId: string;
  customerUid: string;
  customerName: string;
  monthNumber: number;
  dueMonthLabel: string;
  dueDateIso: string;
  amount: number;
  status: PayoutStatus;
  utrReference?: string;
  paidAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TransactionRecord {
  id: string;
  txCode: string;
  userUid: string;
  purchaseId: string;
  type: TransactionType;
  direction: 'debit' | 'credit';
  amount: number;
  status: TransactionStatus;
  paymentMode: string;
  reference: string;
  description: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommissionRecord {
  id: string;
  commissionCode: string;
  agentUid: string;
  agentCode: string;
  agentName: string;
  purchaseId: string;
  purchaseCode: string;
  customerName: string;
  plotLabel: string;
  saleAmount: number;
  ratePercent: number;
  commissionAmount: number;
  status: RewardStatus;
  utrReference?: string;
  paidAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReferralRewardRecord {
  id: string;
  referralCode: string;
  referrerUid: string;
  referrerName: string;
  referredUid: string;
  referredName: string;
  level: 1 | 2;
  purchaseId: string;
  purchaseCode: string;
  purchaseAmount: number;
  ratePercent: number;
  bonusAmount: number;
  status: RewardStatus;
  utrReference?: string;
  paidAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InquiryRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  investmentRange: string;
  preferredProject: string;
  message: string;
  source: 'landing' | 'agent_assisted';
  agentUid?: string;
  agentCode?: string;
  status: InquiryStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AuditCategory = 'users' | 'purchases' | 'plots' | 'finance' | 'inquiries' | 'system';

export interface AuditLogRecord {
  id: string;
  action: string;
  category: AuditCategory;
  targetId: string;
  targetLabel: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  performedByUid: string;
  performedByName: string;
  performedByEmail: string;
  createdAt?: Timestamp;
}

// ------------------------------------------------------------------
// 5-Level Unilevel Agent Commission System (Separated from Legacy)
// ------------------------------------------------------------------

export type UnilevelLevelKey = 'direct' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'rewards';
export type UnilevelLevelNumber = 0 | 1 | 2 | 3 | 4 | 5 | -1;
export type UnilevelCommissionStatus = 'pending' | 'approved' | 'paid' | 'rejected' | 'reversed';
export type UnilevelTransactionStatus = 'pending' | 'completed' | 'partially_refunded' | 'refunded' | 'cancelled';
export type UnilevelRecoveryStatus = 'not_applicable' | 'recovery_due' | 'recovered';
export type AgentKycStatus = 'not_submitted' | 'pending_review' | 'verified' | 'rejected';

export interface UnilevelRateSnapshot {
  directBps: number;
  l1Bps: number;
  l2Bps: number;
  l3Bps: number;
  l4Bps: number;
  l5Bps: number;
  rewardsBps: number;
  totalBps: number;
  tdsRateBps: number;
}

export interface UnilevelSettingsRecord {
  planName: string;
  planActive: boolean;
  directAgentRate: number;
  level1Rate: number;
  level2Rate: number;
  level3Rate: number;
  level4Rate: number;
  level5Rate: number;
  rewardsReserveRate: number;
  tdsEnabled?: boolean;
  tdsRatePercent?: number;
  requireKycForPayout?: boolean;
  version: number;
  updatedByUid?: string;
  updatedAt?: Timestamp;
}

export interface UnilevelPlanVersionRecord {
  id: string;
  version: number;
  planName: string;
  planActive: boolean;
  directAgentRate: number;
  level1Rate: number;
  level2Rate: number;
  level3Rate: number;
  level4Rate: number;
  level5Rate: number;
  rewardsReserveRate: number;
  tdsEnabled: boolean;
  tdsRatePercent: number;
  requireKycForPayout: boolean;
  totalBps: number;
  updatedByUid: string;
  createdAt?: Timestamp;
}

export interface UnilevelTransactionRecord {
  id: string;
  transactionCode: string;
  sourcePurchaseId?: string;
  customerName: string;
  projectName: string;
  plotLabel: string;
  propertyValue: number; // Recorded for reference ONLY — NEVER used for commission calculation
  eligibleRevenueCollected: number; // Actual company revenue collected — ONLY base for commissions
  eligibleRevenuePaise: string; // Exact integer paise string
  refundedRevenueAmount?: number;
  refundedRevenuePaise?: string;
  refundSequence?: number;
  sellingAgentUid: string;
  sellingAgentCode: string;
  sellingAgentName: string;
  paymentReference: string;
  status: UnilevelTransactionStatus;
  commissionGenerated: boolean;
  planVersion: number;
  totalAllocatedAmount: number;
  totalAllocatedPaise: string;
  notes?: string;
  reversalReason?: string;
  completedAt?: string;
  reversedAt?: string;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UnilevelCommissionRecord {
  id: string;
  idempotencyKey: string;
  transactionId: string;
  transactionCode: string;
  beneficiaryUid: string;
  beneficiaryAgentCode: string;
  beneficiaryName: string;
  sellingAgentUid: string;
  sellingAgentCode: string;
  sellingAgentName: string;
  projectName: string;
  plotLabel: string;
  levelKey: UnilevelLevelKey;
  level: UnilevelLevelNumber;
  levelLabel: string;
  eligibleRevenuePaise: string;
  eligibleRevenueAmount: number;
  rateBps: number;
  ratePercent: number;
  commissionPaise: string;
  commissionAmount: number;
  planVersion?: number;
  rateSnapshot?: UnilevelRateSnapshot;
  status: UnilevelCommissionStatus;
  isReversal: boolean;
  isPartialRefund?: boolean;
  reversedFromId?: string;
  reversalReason?: string;
  recoveryStatus?: UnilevelRecoveryStatus;
  recoveryBalancePaise?: string;
  recoveryNote?: string;
  recoveredAt?: string;
  grossPaise?: string;
  tdsRateBps?: number;
  tdsPaise?: string;
  netPayablePaise?: string;
  netPayableAmount?: number;
  payoutBatchMonth?: string;
  utrReference?: string;
  approvedByUid?: string;
  approvedAt?: string;
  paidAt?: string;
  reversedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UnilevelUtrLockRecord {
  utrKey: string;
  utrDisplay: string;
  commissionId: string;
  transactionId: string;
  beneficiaryUid: string;
  netPayablePaise: string;
  recordedByUid: string;
  createdAt?: Timestamp;
}

export interface AgentComplianceRecord {
  uid: string;
  agentCode: string;
  fullName: string;
  panMasked?: string;
  panLast4?: string;
  kycStatus: AgentKycStatus;
  bankAccountName?: string;
  bankAccountLast4?: string;
  bankIfsc?: string;
  bankVerified: boolean;
  tdsOverrideRatePercent?: number;
  reviewNote?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  updatedAt?: Timestamp;
}

export interface UnilevelAgentNode {
  uid: string;
  agentCode: string;
  displayName: string;
  sponsorUid?: string;
  sponsorCode?: string;
  sponsorName?: string;
  status: 'active' | 'inactive';
  role: UserRole;
  joinedAtIso?: string;
  updatedAt?: Timestamp;
}


