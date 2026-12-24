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
