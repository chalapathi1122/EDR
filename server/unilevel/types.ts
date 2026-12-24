import type {
  AgentKycStatus,
  UnilevelCommissionStatus,
  UnilevelLevelKey,
  UnilevelLevelNumber,
  UnilevelRateSnapshot,
  UnilevelRecoveryStatus,
  UnilevelTransactionStatus,
  UserRole,
} from '../../src/lib/types.ts';
import type { UnilevelPlanConfig } from '../../src/lib/unilevelPlan.ts';

export interface ServerAgentRecord {
  uid: string;
  agentCode: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: 'active' | 'suspended';
  sponsorUid?: string;
  sponsorCode?: string;
  sponsorName?: string;
  sponsorLocked: boolean;
  joinedAtIso: string;
  updatedAtIso: string;
}

export interface ServerPlanVersionRecord extends UnilevelPlanConfig {
  id: string;
  totalBps: number;
  updatedByUid: string;
  createdAtIso: string;
}

export interface ServerTransactionRecord {
  id: string;
  transactionCode: string;
  sourcePurchaseId?: string;
  customerName: string;
  projectName: string;
  plotLabel: string;
  propertyValue: number;
  eligibleRevenueCollected: number;
  eligibleRevenuePaise: string;
  refundedRevenueAmount: number;
  refundedRevenuePaise: string;
  refundSequence: number;
  sellingAgentUid: string;
  sellingAgentCode: string;
  sellingAgentName: string;
  paymentReference: string;
  status: UnilevelTransactionStatus;
  commissionGenerated: boolean;
  planVersion: number;
  totalAllocatedAmount: number;
  totalAllocatedPaise: string;
  unallocatedPaise: string;
  isStaging: boolean;
  notes?: string;
  reversalReason?: string;
  completedAtIso: string;
  reversedAtIso?: string;
  createdByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ServerCommissionRecord {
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
  planVersion: number;
  rateSnapshot: UnilevelRateSnapshot;
  status: UnilevelCommissionStatus;
  isReversal: boolean;
  isPartialRefund: boolean;
  isStaging: boolean;
  reversedFromId?: string;
  reversalReason?: string;
  recoveryStatus: UnilevelRecoveryStatus;
  recoveryBalancePaise: string;
  recoveryNote?: string;
  recoveredAtIso?: string;
  grossPaise?: string;
  tdsRateBps?: number;
  tdsPaise?: string;
  netPayablePaise?: string;
  netPayableAmount?: number;
  payoutBatchMonth?: string;
  utrReference?: string;
  approvedByUid?: string;
  approvedAtIso?: string;
  paidAtIso?: string;
  reversedAtIso?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ServerUtrLockRecord {
  utrKey: string;
  utrDisplay: string;
  commissionId: string;
  transactionId: string;
  beneficiaryUid: string;
  netPayablePaise: string;
  recordedByUid: string;
  createdAtIso: string;
}

export interface ServerComplianceRecord {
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
  reviewedAtIso?: string;
  updatedAtIso: string;
}

export type MakerCheckerActionType =
  | 'payout'
  | 'full_refund'
  | 'partial_refund'
  | 'plan_update'
  | 'recovery_settle'
  | 'kyc_override'
  | 'legacy_settlement';

export type MakerCheckerStatus = 'pending' | 'approved' | 'rejected';

export interface MakerCheckerRequest {
  id: string;
  actionType: MakerCheckerActionType;
  targetId: string;
  summary: string;
  payload: Record<string, unknown>;
  amountPaise?: string;
  isStaging: boolean;
  status: MakerCheckerStatus;
  makerUid: string;
  makerEmail: string;
  checkerUid?: string;
  checkerEmail?: string;
  decisionNote?: string;
  executionResult?: Record<string, unknown>;
  createdAtIso: string;
  decidedAtIso?: string;
}

export interface ServerAuditLogRecord {
  id: string;
  action: string;
  category: 'users' | 'finance' | 'plan' | 'compliance' | 'maker_checker' | 'system';
  targetId: string;
  targetLabel: string;
  summary: string;
  reason?: string;
  metadata?: Record<string, unknown>;
  isStaging: boolean;
  performedByUid: string;
  performedByEmail: string;
  createdAtIso: string;
}

export interface CursorPage<T> {
  rows: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface UnilevelTxContext {
  getPlan(): Promise<UnilevelPlanConfig>;
  getPlanVersion(id: string): Promise<ServerPlanVersionRecord | null>;
  setPlan(plan: UnilevelPlanConfig, versionRecord: ServerPlanVersionRecord): Promise<void>;
  setPlanVersionOnly(versionRecord: ServerPlanVersionRecord): Promise<void>;
  getAgent(uid: string): Promise<ServerAgentRecord | null>;
  setAgent(agent: ServerAgentRecord): Promise<void>;
  getTransaction(id: string): Promise<ServerTransactionRecord | null>;
  setTransaction(tx: ServerTransactionRecord): Promise<void>;
  getCommission(id: string): Promise<ServerCommissionRecord | null>;
  setCommission(comm: ServerCommissionRecord): Promise<void>;
  listCommissionsByTransaction(transactionId: string): Promise<ServerCommissionRecord[]>;
  getUtrLock(utrKey: string): Promise<ServerUtrLockRecord | null>;
  setUtrLock(lock: ServerUtrLockRecord): Promise<void>;
  getCompliance(uid: string): Promise<ServerComplianceRecord | null>;
  setCompliance(record: ServerComplianceRecord): Promise<void>;
  getMakerChecker(id: string): Promise<MakerCheckerRequest | null>;
  setMakerChecker(req: MakerCheckerRequest): Promise<void>;
  appendAuditLog(log: ServerAuditLogRecord): Promise<void>;
}

export interface UnilevelStore {
  readonly backendName: 'in-memory' | 'firestore-admin';
  runTransaction<T>(fn: (tx: UnilevelTxContext) => Promise<T>): Promise<T>;
  getPlan(): Promise<UnilevelPlanConfig>;
  listPlanVersions(pageSize: number, cursor?: string): Promise<CursorPage<ServerPlanVersionRecord>>;
  getAgent(uid: string): Promise<ServerAgentRecord | null>;
  listAllAgents(): Promise<ServerAgentRecord[]>;
  listAgents(opts: {
    status?: 'active' | 'suspended';
    includeCustomers?: boolean;
    search?: string;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerAgentRecord>>;
  listDirectAgents(sponsorUid: string, pageSize: number, cursor?: string): Promise<CursorPage<ServerAgentRecord>>;
  listComplianceRecords(pageSize: number, cursor?: string): Promise<CursorPage<ServerComplianceRecord>>;
  getTransaction(id: string): Promise<ServerTransactionRecord | null>;
  listTransactions(opts: {
    sellingAgentUid?: string;
    status?: UnilevelTransactionStatus;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerTransactionRecord>>;
  listAllTransactions(includeStaging?: boolean): Promise<ServerTransactionRecord[]>;
  listCommissions(opts: {
    beneficiaryUid?: string;
    transactionId?: string;
    status?: UnilevelCommissionStatus;
    levelKey?: UnilevelLevelKey;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerCommissionRecord>>;
  streamCommissions(opts: {
    beneficiaryUid?: string;
    includeStaging?: boolean;
    batchSize?: number;
  }): AsyncGenerator<ServerCommissionRecord[], void, void>;
  streamAgents(batchSize?: number): AsyncGenerator<ServerAgentRecord[], void, void>;
  getCompliance(uid: string): Promise<ServerComplianceRecord | null>;
  listMakerCheckerRequests(status: MakerCheckerStatus | undefined, pageSize: number, cursor?: string): Promise<CursorPage<MakerCheckerRequest>>;
  listAuditLogs(pageSize: number, cursor?: string): Promise<CursorPage<ServerAuditLogRecord>>;
  computeTotals(includeStaging?: boolean): Promise<{
    transactionCount: number;
    commissionCount: number;
    transactions: ServerTransactionRecord[];
    commissions: ServerCommissionRecord[];
  }>;
}
