import { auth } from './firebase';
import type {
  UnilevelCommissionStatus,
  UnilevelLevelKey,
  UnilevelTransactionStatus,
} from './types';
import type { UnilevelPlanConfig } from './unilevelPlan';

export interface BackendPublicStatus {
  backendMode: 'in-memory' | 'firestore-admin';
  realMoneyEnabled: boolean;
  cashbackLiveEnabled: boolean;
  stagingTestMode: boolean;
  makerCheckerRequired: boolean;
  makerCheckerThresholdPaise: string;
  firebaseAdminEnabled: boolean;
}

export interface ApiCursorPage<T> {
  rows: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ApiAgentRecord {
  uid: string;
  agentCode: string;
  fullName: string;
  email: string;
  role: 'customer' | 'agent' | 'admin';
  status: 'active' | 'suspended';
  sponsorUid?: string;
  sponsorCode?: string;
  sponsorName?: string;
  sponsorLocked: boolean;
  joinedAtIso: string;
  updatedAtIso: string;
}

export interface ApiTransactionRecord {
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
  isStaging: boolean;
  notes?: string;
  reversalReason?: string;
  completedAtIso: string;
}

export interface ApiCommissionRecord {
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
  level: number;
  levelLabel: string;
  eligibleRevenuePaise: string;
  eligibleRevenueAmount: number;
  rateBps: number;
  ratePercent: number;
  commissionPaise: string;
  commissionAmount: number;
  planVersion: number;
  status: UnilevelCommissionStatus;
  isReversal: boolean;
  isPartialRefund: boolean;
  isStaging: boolean;
  recoveryStatus: 'not_applicable' | 'recovery_due' | 'recovered';
  recoveryBalancePaise: string;
  recoveryNote?: string;
  grossPaise?: string;
  tdsRateBps?: number;
  tdsPaise?: string;
  netPayablePaise?: string;
  utrReference?: string;
  reversalReason?: string;
  createdAtIso: string;
  paidAtIso?: string;
}

export interface ApiComplianceRecord {
  uid: string;
  agentCode: string;
  fullName: string;
  panMasked?: string;
  panLast4?: string;
  kycStatus: 'not_submitted' | 'pending_review' | 'verified' | 'rejected';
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

export interface ApiMakerCheckerRequest {
  id: string;
  actionType: string;
  targetId: string;
  summary: string;
  amountPaise?: string;
  isStaging: boolean;
  status: 'pending' | 'approved' | 'rejected';
  makerUid: string;
  makerEmail: string;
  checkerUid?: string;
  checkerEmail?: string;
  decisionNote?: string;
  createdAtIso: string;
  decidedAtIso?: string;
}

export interface ApiPlanVersion {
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
  tdsEnabled?: boolean;
  tdsRatePercent?: number;
  tdsCaApproved?: boolean;
  tdsCaApprovalNote?: string;
  requireKycForPayout?: boolean;
  totalBps: number;
  updatedByUid: string;
  createdAtIso: string;
}

export interface ApiAgentDetail {
  agent: ApiAgentRecord;
  sponsor: { uid: string; agentCode: string; fullName: string; status: 'active' | 'suspended' } | null;
  directAgents: ApiAgentRecord[];
  levelTeams: Array<{
    level: 1 | 2 | 3 | 4 | 5;
    count: number;
    activeCount: number;
    members: Array<{
      uid: string;
      agentCode: string;
      fullName: string;
      status: 'active' | 'suspended';
      sponsorCode?: string;
      joinedAtIso: string;
    }>;
  }>;
  beyondLevel5Count: number;
  compliance: ApiComplianceRecord | null;
  sales: ApiTransactionRecord[];
  commissions: ApiCommissionRecord[];
  payouts: ApiCommissionRecord[];
  totals: {
    directSalesCount: number;
    directRevenuePaise: string;
    teamSalesCount: number;
    teamRevenuePaise: string;
    directCommissionPaise: string;
    uplineCommissionPaise: string;
    pendingPaise: string;
    approvedPaise: string;
    paidGrossPaise: string;
    tdsWithheldPaise: string;
    paidNetPaise: string;
    recoveryDuePaise: string;
  };
  inviteCode: string;
}

export interface ApiDashboardSummary {
  totalAgents: number;
  activeAgents: number;
  inactiveAgents: number;
  sponsoredAgents: number;
  grossRevenuePaise: string;
  refundedRevenuePaise: string;
  netRevenuePaise: string;
  directCommissionPaise: string;
  l1Paise: string;
  l2Paise: string;
  l3Paise: string;
  l4Paise: string;
  l5Paise: string;
  pendingPayablePaise: string;
  approvedPayablePaise: string;
  paidGrossPaise: string;
  tdsWithheldPaise: string;
  paidNetPaise: string;
  recoveryDuePaise: string;
  netAgentLiabilityPaise: string;
  netRewardsReservePaise: string;
  variancePaise: string;
  reconciled: boolean;
  monthlySeries: Array<{
    month: string;
    revenueINR: number;
    commissionINR: number;
    reserveINR: number;
    txCount: number;
  }>;
  recentTransactions: ApiTransactionRecord[];
}

export interface ApiAccountingReconciliation {
  perspective: string;
  signConvention: Record<string, string>;
  transactionCount: number;
  commissionCount: number;
  duplicateTxCount: number;
  duplicateCommCount: number;
  cashInflowGrossPaise: string;
  refundOutflowPaise: string;
  netEligibleRevenuePaise: string;
  grossCommissionAccruedPaise: string;
  commissionReversalsPaise: string;
  netAgentLiabilityPaise: string;
  pendingPayablePaise: string;
  approvedPayablePaise: string;
  paidGrossPaise: string;
  tdsWithheldPaise: string;
  netCashDisbursedPaise: string;
  recoveryReceivablePaise: string;
  rewardsReserveLiabilityPaise: string;
  variancePaise: string;
  reconciled: boolean;
}

export class UnilevelApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getBearerHeaders(isStaging?: boolean): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new UnilevelApiError(401, 'Please sign in again to access the trusted Unilevel backend.', 'UNAUTHENTICATED');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    ...(isStaging ? { 'X-Staging-Mode': 'true' } : {}),
  };
}

async function apiRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; isStaging?: boolean; public?: boolean } = {}
): Promise<T> {
  const headers: HeadersInit = options.public
    ? { 'Content-Type': 'application/json' }
    : await getBearerHeaders(options.isStaging);

  const resp = await fetch(`/api/unilevel${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!resp.ok) {
    let message = `Request failed (${resp.status})`;
    let code: string | undefined;
    try {
      const errJson = (await resp.json()) as { error?: string; code?: string };
      if (errJson.error) message = errJson.error;
      if (errJson.code) code = errJson.code;
    } catch {
      // keep fallback message
    }
    throw new UnilevelApiError(resp.status, message, code);
  }
  return (await resp.json()) as T;
}

export const unilevelApi = {
  getStatus: () => apiRequest<BackendPublicStatus>('/status', { public: true }),
  getPlan: () => apiRequest<UnilevelPlanConfig>('/plan'),
  getPlanVersions: (pageSize = 30, cursor?: string) =>
    apiRequest<ApiCursorPage<ApiPlanVersion>>(
      `/plan/versions?pageSize=${pageSize}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    ),
  updatePlan: (config: UnilevelPlanConfig, isStaging: boolean) =>
    apiRequest<{ mode: 'applied'; plan: UnilevelPlanConfig } | { mode: 'pending_approval'; request: ApiMakerCheckerRequest }>(
      '/plan',
      { method: 'POST', body: { ...config, isStaging }, isStaging }
    ),
  getDashboardSummary: (params: { includeStaging: boolean; from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params.includeStaging) q.set('includeStaging', 'true');
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    return apiRequest<ApiDashboardSummary>(`/dashboard-summary?${q.toString()}`);
  },
  getAccountingReconciliation: (includeStaging: boolean) =>
    apiRequest<ApiAccountingReconciliation>(
      `/accounting-reconciliation?includeStaging=${includeStaging ? 'true' : 'false'}`
    ),
  listAgents: (params: { status?: 'active' | 'suspended'; search?: string; pageSize?: number; cursor?: string }) => {
    const q = new URLSearchParams();
    q.set('pageSize', String(params.pageSize ?? 25));
    if (params.status) q.set('status', params.status);
    if (params.search) q.set('search', params.search);
    if (params.cursor) q.set('cursor', params.cursor);
    return apiRequest<ApiCursorPage<ApiAgentRecord>>(`/agents?${q.toString()}`);
  },
  registerAgent: (input: {
    uid: string;
    agentCode: string;
    fullName: string;
    email: string;
    role?: 'agent' | 'admin';
    status?: 'active' | 'suspended';
    sponsorUid?: string;
  }) => apiRequest<ApiAgentRecord>('/agents', { method: 'POST', body: input }),
  syncAgents: (
    agents: Array<{
      uid: string;
      agentCode: string;
      fullName: string;
      email: string;
      role?: 'customer' | 'agent' | 'admin';
      status?: 'active' | 'suspended';
      sponsorUid?: string;
    }>
  ) =>
    apiRequest<{
      created: number;
      updated: number;
      skipped: number;
      conflicts: Array<{ uid: string; reason: string }>;
    }>('/agents/sync', { method: 'POST', body: { agents } }),
  getAgentDetail: (uid: string, includeStaging: boolean) =>
    apiRequest<ApiAgentDetail>(
      `/agents/${encodeURIComponent(uid)}/detail?includeStaging=${includeStaging ? 'true' : 'false'}`
    ),
  assignSponsor: (uid: string, sponsorUid: string) =>
    apiRequest<ApiAgentRecord>(`/agents/${encodeURIComponent(uid)}/sponsor`, {
      method: 'POST',
      body: { sponsorUid },
    }),
  getGenealogy: (rootUid: string, pageSize = 25, cursor?: string) =>
    apiRequest<{
      rootUid: string;
      summary: { directCount: number; totalTeamCount: number; activeTeamCount: number; levelsPresent: number };
      directChildren: ApiCursorPage<ApiAgentRecord>;
    }>(
      `/genealogy/${encodeURIComponent(rootUid)}?pageSize=${pageSize}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    ),
  listTransactions: (params: { includeStaging: boolean; status?: string; pageSize?: number; cursor?: string }) => {
    const q = new URLSearchParams();
    q.set('pageSize', String(params.pageSize ?? 25));
    if (params.includeStaging) q.set('includeStaging', 'true');
    if (params.status) q.set('status', params.status);
    if (params.cursor) q.set('cursor', params.cursor);
    return apiRequest<ApiCursorPage<ApiTransactionRecord>>(`/transactions?${q.toString()}`);
  },
  registerTransaction: (input: {
    sourcePurchaseId?: string;
    customerName: string;
    projectName: string;
    plotLabel: string;
    propertyValue: number;
    eligibleRevenueCollected: number;
    sellingAgentUid: string;
    paymentReference: string;
    notes?: string;
    isStaging: boolean;
  }) =>
    apiRequest<{ transaction: ApiTransactionRecord; commissions: ApiCommissionRecord[]; skipped: Array<{ levelKey: string; reason: string }> }>(
      '/transactions',
      { method: 'POST', body: input, isStaging: input.isStaging }
    ),
  refundTransaction: (
    txId: string,
    input: { type: 'full' | 'partial' | 'cancelled'; refundAmountINR?: number; reason: string }
  ) =>
    apiRequest<
      | { mode: 'applied'; reversedCount: number; recoveryDueCount: number; isFullyRefunded: boolean }
      | { mode: 'pending_approval'; request: ApiMakerCheckerRequest }
    >(`/transactions/${encodeURIComponent(txId)}/refund`, { method: 'POST', body: input }),
  listCommissions: (params: {
    includeStaging: boolean;
    status?: string;
    levelKey?: string;
    transactionId?: string;
    pageSize?: number;
    cursor?: string;
  }) => {
    const q = new URLSearchParams();
    q.set('pageSize', String(params.pageSize ?? 25));
    if (params.includeStaging) q.set('includeStaging', 'true');
    if (params.status) q.set('status', params.status);
    if (params.levelKey) q.set('levelKey', params.levelKey);
    if (params.transactionId) q.set('transactionId', params.transactionId);
    if (params.cursor) q.set('cursor', params.cursor);
    return apiRequest<ApiCursorPage<ApiCommissionRecord>>(`/commissions?${q.toString()}`);
  },
  approveCommission: (id: string) =>
    apiRequest<ApiCommissionRecord>(`/commissions/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
  rejectCommission: (id: string, reason: string) =>
    apiRequest<ApiCommissionRecord>(`/commissions/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: { reason },
    }),
  payCommission: (id: string, utrReference: string) =>
    apiRequest<{ mode: 'paid'; commission: ApiCommissionRecord } | { mode: 'pending_approval'; request: ApiMakerCheckerRequest }>(
      `/commissions/${encodeURIComponent(id)}/pay`,
      { method: 'POST', body: { utrReference } }
    ),
  settleRecovery: (id: string, recoveryNote: string) =>
    apiRequest<{ mode: 'settled'; commission: ApiCommissionRecord } | { mode: 'pending_approval'; request: ApiMakerCheckerRequest }>(
      `/commissions/${encodeURIComponent(id)}/recovery-settle`,
      { method: 'POST', body: { recoveryNote } }
    ),
  listCompliance: (pageSize = 50) =>
    apiRequest<ApiCursorPage<ApiComplianceRecord>>(`/compliance?pageSize=${pageSize}`),
  reviewCompliance: (
    uid: string,
    input: { kycStatus: 'verified' | 'rejected'; bankVerified: boolean; reviewNote?: string; tdsOverrideRatePercent?: number }
  ) =>
    apiRequest<ApiComplianceRecord>(`/compliance/${encodeURIComponent(uid)}/review`, {
      method: 'POST',
      body: input,
    }),
  listApprovals: (status?: 'pending' | 'approved' | 'rejected', pageSize = 25) => {
    const q = new URLSearchParams();
    q.set('pageSize', String(pageSize));
    if (status) q.set('status', status);
    return apiRequest<ApiCursorPage<ApiMakerCheckerRequest>>(`/approvals?${q.toString()}`);
  },
  decideApproval: (id: string, decision: 'approved' | 'rejected', note?: string) =>
    apiRequest<ApiMakerCheckerRequest>(`/approvals/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: { decision, note },
    }),
  seedStagingData: () =>
    apiRequest<{
      alreadySeeded: boolean;
      agentsSeeded: number;
      transactionsSeeded: number;
      commissionsSeeded: number;
      refundsSeeded: number;
      complianceSeeded: number;
      summary: string;
    }>('/staging/seed', { method: 'POST', isStaging: true }),
  requestLegacySettlement: (input: {
    legacyRecordId: string;
    legacyType: 'commission' | 'referral';
    beneficiaryName: string;
    amountINR: number;
    reason: string;
    isStaging: boolean;
  }) =>
    apiRequest<ApiMakerCheckerRequest>('/legacy/settle-request', {
      method: 'POST',
      body: input,
      isStaging: input.isStaging,
    }),
  async downloadCsv(endpoint: '/exports/commissions.csv' | '/exports/agents.csv', includeStaging: boolean, filename: string) {
    const headers = await getBearerHeaders(includeStaging);
    const resp = await fetch(`/api/unilevel${endpoint}?includeStaging=${includeStaging ? 'true' : 'false'}`, {
      headers,
    });
    if (!resp.ok) {
      throw new UnilevelApiError(resp.status, `Unable to export CSV (${resp.status}).`);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
