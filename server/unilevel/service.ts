import crypto from 'crypto';
import {
  buildPartialReversalDrafts,
  buildRateSnapshot,
  buildReversalDrafts,
  buildSponsorNetworkIndex,
  calculateTdsBreakdownPaise,
  calculateUnilevelAllocation,
  canTransitionUnilevelStatus,
  computeDownlineSummaryIndexed,
  computeReconciliationSummary,
  maskAccountNumber,
  maskPan,
  normalizeUtrKey,
  paiseToRupees,
  percentToBps,
  rupeesToPaise,
  validateUnilevelConfig,
  type SponsorNode,
  type UnilevelPlanConfig,
} from '../../src/lib/unilevelPlan.ts';
import type { AgentKycStatus, UnilevelCommissionStatus, UnilevelLevelKey, UnilevelTransactionStatus } from '../../src/lib/types.ts';
import type { AuthenticatedActor } from './auth.ts';
import type { UnilevelServerConfig } from './config.ts';
import type {
  MakerCheckerActionType,
  MakerCheckerRequest,
  MakerCheckerStatus,
  ServerAgentRecord,
  ServerAuditLogRecord,
  ServerCommissionRecord,
  ServerComplianceRecord,
  ServerPlanVersionRecord,
  ServerTransactionRecord,
  UnilevelStore,
  UnilevelTxContext,
} from './types.ts';

export class UnilevelHttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

function makeShortCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function sanitizeId(raw: string, label: string): string {
  const clean = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(clean)) {
    throw new UnilevelHttpError(400, 'INVALID_ID', `Invalid ${label}.`);
  }
  return clean;
}

function toSponsorNode(a: ServerAgentRecord): SponsorNode {
  return {
    uid: a.uid,
    fullName: a.fullName,
    agentCode: a.agentCode,
    referralCode: a.agentCode,
    referredByUid: a.sponsorUid,
    status: a.status,
    role: a.role,
    createdAtIso: a.joinedAtIso,
  };
}

function buildAuditLog(params: {
  actor: AuthenticatedActor;
  action: string;
  category: ServerAuditLogRecord['category'];
  targetId: string;
  targetLabel: string;
  summary: string;
  reason?: string;
  metadata?: Record<string, unknown>;
  isStaging: boolean;
}): ServerAuditLogRecord {
  return {
    id: makeId('aud'),
    action: params.action,
    category: params.category,
    targetId: params.targetId,
    targetLabel: params.targetLabel.slice(0, 160),
    summary: params.summary.slice(0, 400),
    reason: params.reason?.slice(0, 300),
    metadata: params.metadata,
    isStaging: params.isStaging,
    performedByUid: params.actor.uid,
    performedByEmail: params.actor.email,
    createdAtIso: new Date().toISOString(),
  };
}

export class UnilevelBackendService {
  private readonly store: UnilevelStore;
  private readonly config: UnilevelServerConfig;

  constructor(store: UnilevelStore, config: UnilevelServerConfig) {
    this.store = store;
    this.config = config;
  }

  getPublicStatus() {
    return {
      backendMode: this.store.backendName,
      realMoneyEnabled: this.config.realMoneyEnabled,
      cashbackLiveEnabled: this.config.cashbackLiveEnabled,
      stagingTestMode: this.config.stagingTestMode,
      makerCheckerRequired: this.config.makerCheckerRequired,
      makerCheckerThresholdPaise: this.config.makerCheckerThresholdPaise.toString(),
      firebaseAdminEnabled: this.config.firebaseAdminEnabled,
    };
  }

  async lookupAgentRole(uid: string): Promise<'customer' | 'agent' | 'admin' | undefined> {
    const agent = await this.store.getAgent(uid);
    return agent?.role;
  }

  private assertRealMoneyOrStaging(isStaging: boolean, operation: string): void {
    if (isStaging) {
      if (!this.config.stagingTestMode) {
        throw new UnilevelHttpError(
          403,
          'STAGING_DISABLED',
          `Staging simulation mode is disabled for ${operation}.`
        );
      }
      return;
    }
    if (!this.config.realMoneyEnabled) {
      throw new UnilevelHttpError(
        423,
        'REAL_MONEY_LOCKED',
        `Production safety lock active: REAL_MONEY_ENABLED is false. "${operation}" is blocked for real-money records.`
      );
    }
  }

  private shouldRequireMakerChecker(amountPaise?: bigint): boolean {
    if (!this.config.makerCheckerRequired) return false;
    if (amountPaise === undefined || this.config.makerCheckerThresholdPaise === 0n) return true;
    return amountPaise >= this.config.makerCheckerThresholdPaise;
  }

  private async enqueueMakerChecker(
    tx: UnilevelTxContext,
    actor: AuthenticatedActor,
    params: {
      actionType: MakerCheckerActionType;
      targetId: string;
      summary: string;
      payload: Record<string, unknown>;
      amountPaise?: bigint;
      isStaging: boolean;
    }
  ): Promise<MakerCheckerRequest> {
    const nowIso = new Date().toISOString();
    const request: MakerCheckerRequest = {
      id: makeId('mcr'),
      actionType: params.actionType,
      targetId: params.targetId,
      summary: params.summary.slice(0, 300),
      payload: params.payload,
      amountPaise: params.amountPaise?.toString(),
      isStaging: params.isStaging,
      status: 'pending',
      makerUid: actor.uid,
      makerEmail: actor.email,
      createdAtIso: nowIso,
    };
    await tx.setMakerChecker(request);
    await tx.appendAuditLog(
      buildAuditLog({
        actor,
        action: `maker_checker.requested.${params.actionType}`,
        category: 'maker_checker',
        targetId: request.id,
        targetLabel: params.targetId,
        summary: `Requested approval: ${params.summary}`,
        metadata: { actionType: params.actionType, amountPaise: request.amountPaise },
        isStaging: params.isStaging,
      })
    );
    return request;
  }

  // ------------------------------------------------------------------
  // 1. Plan Configuration & Immutable Version History
  // ------------------------------------------------------------------

  async getPlan(): Promise<UnilevelPlanConfig> {
    return this.store.getPlan();
  }

  async listPlanVersions(pageSize = 25, cursor?: string) {
    return this.store.listPlanVersions(pageSize, cursor);
  }

  async updatePlan(
    actor: AuthenticatedActor,
    nextConfig: UnilevelPlanConfig,
    opts: { isStaging?: boolean; bypassMakerChecker?: boolean } = {}
  ): Promise<{ mode: 'applied'; plan: UnilevelPlanConfig } | { mode: 'pending_approval'; request: MakerCheckerRequest }> {
    const isStaging = Boolean(opts.isStaging);
    if (isStaging && !this.config.stagingTestMode) {
      throw new UnilevelHttpError(403, 'STAGING_DISABLED', 'Staging mode is disabled.');
    }

    const validation = validateUnilevelConfig(nextConfig);
    if (!validation.valid) {
      throw new UnilevelHttpError(400, 'INVALID_PLAN', validation.errors[0] || 'Invalid plan configuration.');
    }

    // Mandatory production safeguards CANNOT be disabled via UI or API when live.
    if (this.config.realMoneyEnabled && nextConfig.requireKycForPayout === false) {
      throw new UnilevelHttpError(
        400,
        'SAFEGUARD_LOCKED',
        'Mandatory production safeguard: KYC and bank verification cannot be disabled when real-money mode is enabled.'
      );
    }

    if (this.config.realMoneyEnabled && nextConfig.tdsEnabled && !nextConfig.tdsCaApproved) {
      throw new UnilevelHttpError(
        400,
        'TDS_CA_APPROVAL_REQUIRED',
        'TDS configuration requires explicit Chartered Accountant (CA) approval before enabling in real-money mode. Do not assume 5%.'
      );
    }

    if (!opts.bypassMakerChecker && this.shouldRequireMakerChecker()) {
      const request = await this.store.runTransaction((tx) =>
        this.enqueueMakerChecker(tx, actor, {
          actionType: 'plan_update',
          targetId: 'settings/unilevel',
          summary: `Update Unilevel Plan rates (total ${validation.totalRatePercent.toFixed(2)}%, active=${nextConfig.planActive})`,
          payload: { nextConfig },
          isStaging,
        })
      );
      return { mode: 'pending_approval', request };
    }

    const plan = await this.store.runTransaction(async (tx) => {
      return this.applyPlanUpdateInTx(tx, actor, nextConfig, isStaging);
    });
    return { mode: 'applied', plan };
  }

  private async applyPlanUpdateInTx(
    tx: UnilevelTxContext,
    actor: AuthenticatedActor,
    nextConfig: UnilevelPlanConfig,
    isStaging: boolean
  ): Promise<UnilevelPlanConfig> {
    if (this.config.realMoneyEnabled && nextConfig.requireKycForPayout === false) {
      throw new UnilevelHttpError(
        400,
        'SAFEGUARD_LOCKED',
        'Mandatory production safeguard: KYC and bank verification cannot be disabled when real-money mode is enabled.'
      );
    }
    if (this.config.realMoneyEnabled && nextConfig.tdsEnabled && !nextConfig.tdsCaApproved) {
      throw new UnilevelHttpError(
        400,
        'TDS_CA_APPROVAL_REQUIRED',
        'TDS configuration requires explicit CA approval before enabling in real-money mode.'
      );
    }

    const current = await tx.getPlan();
    const currentVer = Math.max(1, Number(current.version || 1));

    // Preserve immutable baseline snapshot (including initial v1) before overwriting settings/unilevel.
    const baselineId = `v${currentVer}`;
    const existingBaseline = await tx.getPlanVersion(baselineId);
    if (!existingBaseline) {
      const baseSnap = buildRateSnapshot(current);
      await tx.setPlanVersionOnly({
        ...current,
        id: baselineId,
        version: currentVer,
        totalBps: baseSnap.totalBps,
        updatedByUid: current.updatedByUid || 'system_init',
        createdAtIso: new Date().toISOString(),
      });
    }

    const nextVersion = currentVer + 1;
    const snapshot = buildRateSnapshot(nextConfig);
    const saved: UnilevelPlanConfig = {
      planName: nextConfig.planName.trim().slice(0, 100) || current.planName,
      planActive: Boolean(nextConfig.planActive),
      directAgentRate: Number(nextConfig.directAgentRate.toFixed(2)),
      level1Rate: Number(nextConfig.level1Rate.toFixed(2)),
      level2Rate: Number(nextConfig.level2Rate.toFixed(2)),
      level3Rate: Number(nextConfig.level3Rate.toFixed(2)),
      level4Rate: Number(nextConfig.level4Rate.toFixed(2)),
      level5Rate: Number(nextConfig.level5Rate.toFixed(2)),
      rewardsReserveRate: Number(nextConfig.rewardsReserveRate.toFixed(2)),
      tdsEnabled: Boolean(nextConfig.tdsEnabled),
      tdsRatePercent: Number(Math.max(0, Math.min(30, nextConfig.tdsRatePercent ?? 5)).toFixed(2)),
      tdsCaApproved: Boolean(nextConfig.tdsCaApproved),
      tdsCaApprovalNote: (
        nextConfig.tdsCaApprovalNote ||
        (nextConfig.tdsCaApproved
          ? 'CA approval recorded.'
          : 'Pending CA approval — do not assume 5% for live statutory filings.')
      )
        .trim()
        .slice(0, 300),
      // Force mandatory KYC verification on real-money deployments.
      requireKycForPayout: this.config.realMoneyEnabled ? true : Boolean(nextConfig.requireKycForPayout),
      version: nextVersion,
      updatedByUid: actor.uid,
    };
    const versionRecord: ServerPlanVersionRecord = {
      ...saved,
      id: `v${nextVersion}`,
      totalBps: snapshot.totalBps,
      updatedByUid: actor.uid,
      createdAtIso: new Date().toISOString(),
    };
    await tx.setPlan(saved, versionRecord);
    await tx.appendAuditLog(
      buildAuditLog({
        actor,
        action: 'plan.updated',
        category: 'plan',
        targetId: versionRecord.id,
        targetLabel: saved.planName,
        summary: `Plan updated to v${nextVersion} (total ${(snapshot.totalBps / 100).toFixed(2)}%, active=${saved.planActive}, kycRequired=${saved.requireKycForPayout}, tdsCaApproved=${saved.tdsCaApproved})`,
        metadata: { version: nextVersion, snapshot },
        isStaging,
      })
    );
    return saved;
  }

  // ------------------------------------------------------------------
  // 2. Agent Registration & Permanent Sponsor Management
  // ------------------------------------------------------------------

  async registerOrSyncAgent(
    actor: AuthenticatedActor,
    input: {
      uid: string;
      agentCode: string;
      fullName: string;
      email: string;
      role?: 'customer' | 'agent' | 'admin';
      status?: 'active' | 'suspended';
      sponsorUid?: string;
    }
  ): Promise<ServerAgentRecord> {
    const uid = sanitizeId(input.uid, 'agent UID');
    const fullName = String(input.fullName || '').trim().slice(0, 120);
    const email = String(input.email || '').trim().toLowerCase().slice(0, 160);
    const agentCode = String(input.agentCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    if (fullName.length < 2) throw new UnilevelHttpError(400, 'INVALID_NAME', 'Agent name is required.');
    if (!email.includes('@')) throw new UnilevelHttpError(400, 'INVALID_EMAIL', 'Valid email is required.');
    if (agentCode.length < 2) throw new UnilevelHttpError(400, 'INVALID_CODE', 'Valid agent code is required.');

    // Duplicate identity guard: prevent two distinct UIDs from sharing the same email or agentCode.
    const existingAll = await this.store.listAllAgents();
    const conflict = existingAll.find(
      (a) => a.uid !== uid && (a.email.toLowerCase() === email || a.agentCode.toUpperCase() === agentCode)
    );
    if (conflict) {
      throw new UnilevelHttpError(
        409,
        'DUPLICATE_IDENTITY',
        conflict.email.toLowerCase() === email
          ? `Email "${email}" is already linked to agent ${conflict.agentCode}.`
          : `Agent code "${agentCode}" is already assigned to another identity.`
      );
    }

    return this.store.runTransaction(async (tx) => {
      const existing = await tx.getAgent(uid);
      if (existing) {
        if (input.sponsorUid && existing.sponsorLocked && existing.sponsorUid !== input.sponsorUid) {
          throw new UnilevelHttpError(
            409,
            'SPONSOR_LOCKED',
            'Permanent sponsor relationship cannot be changed once assigned.'
          );
        }
      }

      let sponsorUid = existing?.sponsorUid;
      let sponsorCode = existing?.sponsorCode;
      let sponsorName = existing?.sponsorName;
      let sponsorLocked = existing?.sponsorLocked ?? false;

      if (!sponsorLocked && input.sponsorUid) {
        const cleanSponsorUid = sanitizeId(input.sponsorUid, 'sponsor UID');
        if (cleanSponsorUid === uid) {
          throw new UnilevelHttpError(400, 'SELF_SPONSOR', 'An agent cannot sponsor themselves.');
        }
        const sponsor = await tx.getAgent(cleanSponsorUid);
        if (!sponsor) {
          throw new UnilevelHttpError(404, 'SPONSOR_NOT_FOUND', 'Sponsor agent was not found.');
        }
        await this.assertNoSponsorCycle(tx, uid, cleanSponsorUid);
        sponsorUid = sponsor.uid;
        sponsorCode = sponsor.agentCode;
        sponsorName = sponsor.fullName;
        sponsorLocked = true;
      }

      const nowIso = new Date().toISOString();
      const record: ServerAgentRecord = {
        uid,
        agentCode,
        fullName,
        email,
        role: input.role ?? existing?.role ?? 'agent',
        status: input.status ?? existing?.status ?? 'active',
        sponsorUid,
        sponsorCode,
        sponsorName,
        sponsorLocked,
        joinedAtIso: existing?.joinedAtIso ?? nowIso,
        updatedAtIso: nowIso,
      };
      await tx.setAgent(record);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: existing ? 'agent.updated' : 'agent.registered',
          category: 'users',
          targetId: uid,
          targetLabel: `${fullName} (${agentCode})`,
          summary: existing ? 'Updated agent profile/status.' : 'Registered agent in Unilevel sponsor index.',
          metadata: { sponsorUid: record.sponsorUid, sponsorLocked: record.sponsorLocked, status: record.status },
          isStaging: false,
        })
      );
      return record;
    });
  }

  async assignPermanentSponsor(
    actor: AuthenticatedActor,
    agentUid: string,
    sponsorUid: string
  ): Promise<ServerAgentRecord> {
    const cleanAgentUid = sanitizeId(agentUid, 'agent UID');
    const cleanSponsorUid = sanitizeId(sponsorUid, 'sponsor UID');

    if (cleanAgentUid === cleanSponsorUid) {
      throw new UnilevelHttpError(400, 'SELF_SPONSOR', 'An agent cannot sponsor themselves.');
    }

    return this.store.runTransaction(async (tx) => {
      const agent = await tx.getAgent(cleanAgentUid);
      if (!agent) {
        throw new UnilevelHttpError(404, 'AGENT_NOT_FOUND', 'Agent not found.');
      }
      if (agent.sponsorLocked || agent.sponsorUid) {
        throw new UnilevelHttpError(
          409,
          'SPONSOR_LOCKED',
          'Permanent sponsor relationship is already assigned and cannot be modified.'
        );
      }

      const sponsor = await tx.getAgent(cleanSponsorUid);
      if (!sponsor) {
        throw new UnilevelHttpError(404, 'SPONSOR_NOT_FOUND', 'Requested sponsor does not exist.');
      }

      await this.assertNoSponsorCycle(tx, cleanAgentUid, cleanSponsorUid);

      const updated: ServerAgentRecord = {
        ...agent,
        sponsorUid: sponsor.uid,
        sponsorCode: sponsor.agentCode,
        sponsorName: sponsor.fullName,
        sponsorLocked: true,
        updatedAtIso: new Date().toISOString(),
      };
      await tx.setAgent(updated);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'agent.sponsor_assigned',
          category: 'users',
          targetId: cleanAgentUid,
          targetLabel: `${agent.fullName} -> ${sponsor.fullName}`,
          summary: `Assigned permanent sponsor ${sponsor.agentCode} to ${agent.agentCode}.`,
          isStaging: false,
        })
      );
      return updated;
    });
  }

  private async assertNoSponsorCycle(
    tx: UnilevelTxContext,
    targetUid: string,
    proposedSponsorUid: string
  ): Promise<void> {
    const visited = new Set<string>([targetUid]);
    let cursorUid: string | undefined = proposedSponsorUid;
    let steps = 0;
    while (cursorUid && steps < 1000) {
      if (visited.has(cursorUid)) {
        throw new UnilevelHttpError(
          400,
          'SPONSOR_CYCLE',
          'Circular sponsor relationship detected and blocked.'
        );
      }
      visited.add(cursorUid);
      const node = await tx.getAgent(cursorUid);
      cursorUid = node?.sponsorUid;
      steps += 1;
    }
  }

  async getGenealogy(actor: AuthenticatedActor, rootUid: string, pageSize = 25, cursor?: string) {
    const cleanRoot = sanitizeId(rootUid, 'root UID');
    if (!actor.isAdmin && !actor.isChecker && actor.uid !== cleanRoot) {
      throw new UnilevelHttpError(403, 'FORBIDDEN', 'Agents may only view their own downline genealogy.');
    }
    const [allAgents, directPage] = await Promise.all([
      this.store.listAllAgents(),
      this.store.listDirectAgents(cleanRoot, pageSize, cursor),
    ]);
    const index = buildSponsorNetworkIndex(allAgents.map(toSponsorNode));
    const summary = computeDownlineSummaryIndexed(cleanRoot, index);
    return {
      rootUid: cleanRoot,
      summary,
      directChildren: directPage,
    };
  }

  // ------------------------------------------------------------------
  // 3. Verified Revenue Registration & Atomic Commission Generation
  // ------------------------------------------------------------------

  async registerVerifiedTransaction(
    actor: AuthenticatedActor,
    input: {
      transactionId?: string;
      sourcePurchaseId?: string;
      customerName: string;
      projectName: string;
      plotLabel: string;
      propertyValue?: number;
      eligibleRevenueCollected: number | string;
      sellingAgentUid: string;
      paymentReference: string;
      notes?: string;
      isStaging?: boolean;
      verifiedPayment?: boolean;
      confirmRevenueMatchesProperty?: boolean;
    }
  ): Promise<{ transaction: ServerTransactionRecord; commissions: ServerCommissionRecord[]; skipped: Array<{ levelKey: UnilevelLevelKey; reason: string }> }> {
    const isStaging = Boolean(input.isStaging);
    this.assertRealMoneyOrStaging(isStaging, 'registerVerifiedTransaction');

    if (input.verifiedPayment === false) {
      throw new UnilevelHttpError(
        400,
        'UNVERIFIED_TRANSACTION',
        'Commissions cannot be generated for unverified or incomplete transactions.'
      );
    }

    let revenuePaise: bigint;
    try {
      revenuePaise = rupeesToPaise(input.eligibleRevenueCollected);
    } catch {
      throw new UnilevelHttpError(400, 'INVALID_AMOUNT', 'Invalid eligible commission revenue amount.');
    }
    if (revenuePaise <= 0n) {
      throw new UnilevelHttpError(
        400,
        'INVALID_AMOUNT',
        'Eligible company commission revenue collected must be greater than ₹0.'
      );
    }

    const safePropertyValue = Math.max(0, Number(input.propertyValue) || 0);
    if (safePropertyValue > 0 && !input.confirmRevenueMatchesProperty) {
      const propPaise = rupeesToPaise(safePropertyValue);
      if (revenuePaise >= propPaise) {
        throw new UnilevelHttpError(
          400,
          'REVENUE_EQUALS_PROPERTY_VALUE',
          'Eligible commission revenue cannot equal or exceed total property value. Enter only the actual company revenue collected.'
        );
      }
    }

    const cleanCustomer = String(input.customerName || '').trim().slice(0, 120);
    const cleanProject = String(input.projectName || '').trim().slice(0, 120);
    const cleanPlot = String(input.plotLabel || '').trim().slice(0, 160);
    const cleanRef = String(input.paymentReference || '').trim().slice(0, 100);
    const sellingAgentUid = sanitizeId(input.sellingAgentUid, 'selling agent UID');

    if (cleanCustomer.length < 2) throw new UnilevelHttpError(400, 'INVALID_CUSTOMER', 'Customer name is required.');
    if (cleanProject.length < 2) throw new UnilevelHttpError(400, 'INVALID_PROJECT', 'Project name is required.');
    if (cleanRef.length < 2) throw new UnilevelHttpError(400, 'INVALID_REF', 'Verified payment reference is required.');

    // Duplicate sourcePurchaseId check before entering transaction
    if (input.sourcePurchaseId?.trim()) {
      const existingAll = await this.store.listAllTransactions(true);
      const dup = existingAll.find((t) => t.sourcePurchaseId === input.sourcePurchaseId!.trim());
      if (dup) {
        throw new UnilevelHttpError(
          409,
          'DUPLICATE_PURCHASE_REVENUE',
          `Purchase ${input.sourcePurchaseId} already has verified revenue registered (${dup.transactionCode}).`
        );
      }
    }

    const baseId = input.transactionId
      ? sanitizeId(input.transactionId, 'transaction ID')
      : input.sourcePurchaseId
      ? `ultx_${sanitizeId(input.sourcePurchaseId, 'purchase ID')}`
      : makeId(isStaging ? 'stgtx' : 'ultx');
    const txId = isStaging && !baseId.startsWith('stg') ? `stg_${baseId}` : baseId;

    return this.store.runTransaction(async (tx) => {
      const existingTx = await tx.getTransaction(txId);
      if (existingTx) {
        throw new UnilevelHttpError(
          409,
          'DUPLICATE_TRANSACTION',
          `Duplicate blocked: transaction ${txId} already exists.`
        );
      }

      const plan = await tx.getPlan();
      if (!plan.planActive) {
        throw new UnilevelHttpError(
          409,
          'PLAN_INACTIVE',
          'The 5-Level Unilevel Plan is currently deactivated.'
        );
      }

      // Walk the sponsor chain inside the atomic transaction so concurrent sponsor edits cannot skew payouts.
      const seller = await tx.getAgent(sellingAgentUid);
      if (!seller) {
        throw new UnilevelHttpError(404, 'AGENT_NOT_FOUND', 'Selling agent was not found.');
      }

      const chainMap = new Map<string, SponsorNode>();
      chainMap.set(seller.uid, toSponsorNode(seller));
      let cursorUid = seller.sponsorUid;
      const visited = new Set<string>([seller.uid]);
      for (let depth = 0; depth < 6 && cursorUid; depth++) {
        if (visited.has(cursorUid)) break;
        visited.add(cursorUid);
        const upline = await tx.getAgent(cursorUid);
        if (!upline) break;
        chainMap.set(upline.uid, toSponsorNode(upline));
        cursorUid = upline.sponsorUid;
      }

      const calc = calculateUnilevelAllocation({
        transactionId: txId,
        eligibleRevenueINR: paiseToRupees(revenuePaise).toFixed(2),
        sellingAgentUid,
        usersByUid: chainMap,
        config: plan,
        transactionCompleted: true,
      });

      if (calc.generated.length === 0) {
        throw new UnilevelHttpError(
          400,
          'NO_ELIGIBLE_COMMISSIONS',
          calc.skipped[0]?.reason || 'No eligible commission entries could be generated.'
        );
      }

      // Double-check deterministic idempotency IDs inside the transaction.
      for (const draft of calc.generated) {
        const existingComm = await tx.getCommission(draft.id);
        if (existingComm) {
          throw new UnilevelHttpError(
            409,
            'DUPLICATE_COMMISSION',
            `Duplicate commission entry detected (${draft.id}).`
          );
        }
      }

      const nowIso = new Date().toISOString();
      const txCode = makeShortCode(isStaging ? 'STG' : 'ULT');
      const txRecord: ServerTransactionRecord = {
        id: txId,
        transactionCode: txCode,
        sourcePurchaseId: input.sourcePurchaseId?.slice(0, 128),
        customerName: cleanCustomer,
        projectName: cleanProject,
        plotLabel: cleanPlot,
        propertyValue: Math.max(0, Number(input.propertyValue) || 0),
        eligibleRevenueCollected: paiseToRupees(revenuePaise),
        eligibleRevenuePaise: revenuePaise.toString(),
        refundedRevenueAmount: 0,
        refundedRevenuePaise: '0',
        refundSequence: 0,
        sellingAgentUid: seller.uid,
        sellingAgentCode: seller.agentCode,
        sellingAgentName: seller.fullName,
        paymentReference: cleanRef,
        status: 'completed',
        commissionGenerated: true,
        planVersion: Math.max(1, Math.round(plan.version || 1)),
        totalAllocatedAmount: calc.totalAllocatedAmount,
        totalAllocatedPaise: calc.totalAllocatedPaise.toString(),
        unallocatedPaise: calc.unallocatedPaise.toString(),
        isStaging,
        notes: input.notes?.trim().slice(0, 500),
        completedAtIso: nowIso,
        createdByUid: actor.uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await tx.setTransaction(txRecord);

      const commissions: ServerCommissionRecord[] = [];
      for (const draft of calc.generated) {
        const comm: ServerCommissionRecord = {
          id: draft.id,
          idempotencyKey: draft.idempotencyKey,
          transactionId: txId,
          transactionCode: txCode,
          beneficiaryUid: draft.beneficiaryUid,
          beneficiaryAgentCode: draft.beneficiaryAgentCode,
          beneficiaryName: draft.beneficiaryName,
          sellingAgentUid: seller.uid,
          sellingAgentCode: seller.agentCode,
          sellingAgentName: seller.fullName,
          projectName: cleanProject,
          plotLabel: cleanPlot,
          levelKey: draft.levelKey,
          level: draft.level,
          levelLabel: draft.levelLabel,
          eligibleRevenuePaise: draft.eligibleRevenuePaise,
          eligibleRevenueAmount: draft.eligibleRevenueAmount,
          rateBps: draft.rateBps,
          ratePercent: draft.ratePercent,
          commissionPaise: draft.commissionPaise,
          commissionAmount: draft.commissionAmount,
          planVersion: draft.planVersion,
          rateSnapshot: draft.rateSnapshot,
          status: 'pending',
          isReversal: false,
          isPartialRefund: false,
          isStaging,
          recoveryStatus: 'not_applicable',
          recoveryBalancePaise: '0',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        await tx.setCommission(comm);
        commissions.push(comm);
      }

      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'transaction.registered_and_allocated',
          category: 'finance',
          targetId: txId,
          targetLabel: `${txCode} · ${cleanProject}`,
          summary: `Allocated ${commissions.length} Unilevel entries totaling ${calc.totalAllocatedPaise.toString()} paise from ${revenuePaise.toString()} paise eligible revenue.`,
          metadata: { planVersion: txRecord.planVersion, cycleDetected: calc.cycleDetected, isStaging },
          isStaging,
        })
      );

      return { transaction: txRecord, commissions, skipped: calc.skipped };
    });
  }

  // ------------------------------------------------------------------
  // 4. Approve / Reject / Payout (Unique UTR Lock + TDS + KYC Gate)
  // ------------------------------------------------------------------

  async approveCommission(actor: AuthenticatedActor, commissionId: string): Promise<ServerCommissionRecord> {
    const id = sanitizeId(commissionId, 'commission ID');
    return this.store.runTransaction(async (tx) => {
      const live = await tx.getCommission(id);
      if (!live) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Commission entry not found.');
      this.assertRealMoneyOrStaging(live.isStaging, 'approveCommission');
      if (live.levelKey === 'rewards') {
        throw new UnilevelHttpError(400, 'RESERVE_LOCKED', 'Rewards Reserve cannot be approved as payable agent income.');
      }
      if (live.isReversal) {
        throw new UnilevelHttpError(400, 'IMMUTABLE_REVERSAL', 'Reversal entries are immutable audit records.');
      }
      if (!canTransitionUnilevelStatus(live.status, 'approved')) {
        throw new UnilevelHttpError(409, 'INVALID_TRANSITION', `Cannot transition commission from "${live.status}" to "approved".`);
      }

      const nowIso = new Date().toISOString();
      const updated: ServerCommissionRecord = {
        ...live,
        status: 'approved',
        approvedByUid: actor.uid,
        approvedAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await tx.setCommission(updated);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'commission.approved',
          category: 'finance',
          targetId: id,
          targetLabel: `${live.beneficiaryAgentCode} · ${live.levelKey}`,
          summary: `Approved ${live.commissionPaise} paise commission.`,
          isStaging: live.isStaging,
        })
      );
      return updated;
    });
  }

  async rejectCommission(actor: AuthenticatedActor, commissionId: string, reason: string): Promise<ServerCommissionRecord> {
    const id = sanitizeId(commissionId, 'commission ID');
    const cleanReason = String(reason || '').trim().slice(0, 300);
    if (cleanReason.length < 3) {
      throw new UnilevelHttpError(400, 'REASON_REQUIRED', 'Rejection reason (at least 3 characters) is required.');
    }

    return this.store.runTransaction(async (tx) => {
      const live = await tx.getCommission(id);
      if (!live) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Commission entry not found.');
      this.assertRealMoneyOrStaging(live.isStaging, 'rejectCommission');
      if (live.levelKey === 'rewards') {
        throw new UnilevelHttpError(400, 'RESERVE_LOCKED', 'Rewards Reserve entries cannot be rejected.');
      }
      if (live.isReversal) {
        throw new UnilevelHttpError(400, 'IMMUTABLE_REVERSAL', 'Reversal entries are immutable audit records.');
      }
      if (!canTransitionUnilevelStatus(live.status, 'rejected')) {
        throw new UnilevelHttpError(409, 'INVALID_TRANSITION', `Cannot transition commission from "${live.status}" to "rejected".`);
      }

      const updated: ServerCommissionRecord = {
        ...live,
        status: 'rejected',
        reversalReason: cleanReason,
        updatedAtIso: new Date().toISOString(),
      };
      await tx.setCommission(updated);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'commission.rejected',
          category: 'finance',
          targetId: id,
          targetLabel: `${live.beneficiaryAgentCode} · ${live.levelKey}`,
          summary: `Rejected commission entry.`,
          reason: cleanReason,
          isStaging: live.isStaging,
        })
      );
      return updated;
    });
  }

  async recordCommissionPayout(
    actor: AuthenticatedActor,
    commissionId: string,
    utrReference: string,
    opts: { bypassMakerChecker?: boolean } = {}
  ): Promise<
    | { mode: 'paid'; commission: ServerCommissionRecord }
    | { mode: 'pending_approval'; request: MakerCheckerRequest }
  > {
    const id = sanitizeId(commissionId, 'commission ID');
    const cleanUtr = String(utrReference || '').trim().slice(0, 100);
    const utrKey = normalizeUtrKey(cleanUtr);
    if (utrKey.length < 4 || utrKey.length > 100) {
      throw new UnilevelHttpError(400, 'INVALID_UTR', 'Bank UTR must contain at least 4 alphanumeric characters.');
    }

    const preview = await this.store.runTransaction(async (tx) => tx.getCommission(id));
    if (!preview) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Commission entry not found.');
    this.assertRealMoneyOrStaging(preview.isStaging, 'recordCommissionPayout');

    if (!opts.bypassMakerChecker && this.shouldRequireMakerChecker(BigInt(preview.commissionPaise || '0'))) {
      const request = await this.store.runTransaction((tx) =>
        this.enqueueMakerChecker(tx, actor, {
          actionType: 'payout',
          targetId: id,
          summary: `Pay ${preview.beneficiaryAgentCode} (${preview.levelKey}) ${preview.commissionPaise} paise with UTR ${cleanUtr}`,
          payload: { commissionId: id, utrReference: cleanUtr },
          amountPaise: BigInt(preview.commissionPaise || '0'),
          isStaging: preview.isStaging,
        })
      );
      return { mode: 'pending_approval', request };
    }

    const commission = await this.store.runTransaction((tx) =>
      this.applyPayoutInTx(tx, actor, id, cleanUtr)
    );
    return { mode: 'paid', commission };
  }

  private async applyPayoutInTx(
    tx: UnilevelTxContext,
    actor: AuthenticatedActor,
    commissionId: string,
    utrReference: string
  ): Promise<ServerCommissionRecord> {
    const cleanUtr = String(utrReference || '').trim().slice(0, 100);
    const utrKey = normalizeUtrKey(cleanUtr);
    if (utrKey.length < 4) {
      throw new UnilevelHttpError(400, 'INVALID_UTR', 'Invalid bank UTR.');
    }

    const live = await tx.getCommission(commissionId);
    if (!live) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Commission entry not found.');
    this.assertRealMoneyOrStaging(live.isStaging, 'recordCommissionPayout');

    if (live.levelKey === 'rewards') {
      throw new UnilevelHttpError(400, 'RESERVE_LOCKED', 'Rewards Reserve cannot be paid out as agent commission.');
    }
    if (live.isReversal) {
      throw new UnilevelHttpError(400, 'IMMUTABLE_REVERSAL', 'Reversal entries cannot be paid.');
    }
    if (!canTransitionUnilevelStatus(live.status, 'paid')) {
      throw new UnilevelHttpError(409, 'INVALID_TRANSITION', `Cannot transition commission from "${live.status}" to "paid".`);
    }

    const existingUtr = await tx.getUtrLock(utrKey);
    if (existingUtr) {
      throw new UnilevelHttpError(
        409,
        'DUPLICATE_UTR',
        `Duplicate UTR blocked: "${cleanUtr}" is already linked to ${existingUtr.commissionId}.`
      );
    }

    const plan = await tx.getPlan();
    const compliance = await tx.getCompliance(live.beneficiaryUid);
    const mustVerifyKyc = this.config.realMoneyEnabled || Boolean(plan.requireKycForPayout);
    if (mustVerifyKyc) {
      if (!compliance || compliance.kycStatus !== 'verified' || !compliance.bankVerified) {
        throw new UnilevelHttpError(
          412,
          'KYC_REQUIRED',
          `Payout blocked: ${live.beneficiaryName} must have verified KYC and verified bank details.`
        );
      }
    }

    const grossPaise = BigInt(live.commissionPaise || '0');
    let tdsRateBps = 0n;
    if (plan.tdsEnabled) {
      if (this.config.realMoneyEnabled && !plan.tdsCaApproved) {
        throw new UnilevelHttpError(
          412,
          'TDS_CA_APPROVAL_REQUIRED',
          'Live payout blocked: TDS rate must be approved by a Chartered Accountant before deducting statutory tax.'
        );
      }
      const effectivePct =
        compliance?.tdsOverrideRatePercent !== undefined
          ? compliance.tdsOverrideRatePercent
          : plan.tdsRatePercent ?? 0;
      tdsRateBps = percentToBps(Math.max(0, Math.min(30, effectivePct)));
    }
    const tds = calculateTdsBreakdownPaise(grossPaise, tdsRateBps);
    const nowIso = new Date().toISOString();

    const updated: ServerCommissionRecord = {
      ...live,
      status: 'paid',
      utrReference: cleanUtr,
      paidAtIso: nowIso,
      grossPaise: tds.grossPaise.toString(),
      tdsRateBps: Number(tdsRateBps),
      tdsPaise: tds.tdsPaise.toString(),
      netPayablePaise: tds.netPayablePaise.toString(),
      netPayableAmount: paiseToRupees(tds.netPayablePaise),
      payoutBatchMonth: nowIso.slice(0, 7),
      updatedAtIso: nowIso,
    };

    await tx.setUtrLock({
      utrKey,
      utrDisplay: cleanUtr,
      commissionId,
      transactionId: live.transactionId,
      beneficiaryUid: live.beneficiaryUid,
      netPayablePaise: tds.netPayablePaise.toString(),
      recordedByUid: actor.uid,
      createdAtIso: nowIso,
    });
    await tx.setCommission(updated);
    await tx.appendAuditLog(
      buildAuditLog({
        actor,
        action: 'commission.paid',
        category: 'finance',
        targetId: commissionId,
        targetLabel: `${live.beneficiaryAgentCode} · UTR ${cleanUtr}`,
        summary: `Recorded payout: gross=${tds.grossPaise}, tds=${tds.tdsPaise}, net=${tds.netPayablePaise} paise.`,
        metadata: { utrKey, tdsRateBps: Number(tdsRateBps) },
        isStaging: live.isStaging,
      })
    );
    return updated;
  }

  // ------------------------------------------------------------------
  // 5. Full / Partial Refunds, Reversals & Recovery Settlement
  // ------------------------------------------------------------------

  async refundTransaction(
    actor: AuthenticatedActor,
    transactionId: string,
    input: { type: 'full' | 'partial' | 'cancelled'; refundAmountINR?: number | string; reason: string },
    opts: { bypassMakerChecker?: boolean } = {}
  ): Promise<
    | { mode: 'applied'; reversedCount: number; recoveryDueCount: number; isFullyRefunded: boolean }
    | { mode: 'pending_approval'; request: MakerCheckerRequest }
  > {
    const txId = sanitizeId(transactionId, 'transaction ID');
    const cleanReason = String(input.reason || '').trim().slice(0, 300);
    if (cleanReason.length < 3) {
      throw new UnilevelHttpError(400, 'REASON_REQUIRED', 'Clear refund/cancellation reason is required.');
    }

    const previewTx = await this.store.getTransaction(txId);
    if (!previewTx) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Transaction not found.');
    this.assertRealMoneyOrStaging(previewTx.isStaging, 'refundTransaction');

    const actionType: MakerCheckerActionType = input.type === 'partial' ? 'partial_refund' : 'full_refund';
    const refundPaise =
      input.type === 'partial'
        ? rupeesToPaise(input.refundAmountINR ?? 0)
        : BigInt(previewTx.eligibleRevenuePaise || '0') - BigInt(previewTx.refundedRevenuePaise || '0');

    if (!opts.bypassMakerChecker && this.shouldRequireMakerChecker(refundPaise)) {
      const request = await this.store.runTransaction((tx) =>
        this.enqueueMakerChecker(tx, actor, {
          actionType,
          targetId: txId,
          summary: `${input.type === 'partial' ? 'Partial refund' : 'Full refund/cancel'} on ${previewTx.transactionCode} (${refundPaise} paise)`,
          payload: {
            transactionId: txId,
            type: input.type,
            refundAmountINR: input.refundAmountINR,
            reason: cleanReason,
          },
          amountPaise: refundPaise,
          isStaging: previewTx.isStaging,
        })
      );
      return { mode: 'pending_approval', request };
    }

    const res = await this.store.runTransaction((tx) =>
      this.applyRefundInTx(tx, actor, txId, input.type, input.refundAmountINR, cleanReason)
    );
    return { mode: 'applied', ...res };
  }

  private async applyRefundInTx(
    tx: UnilevelTxContext,
    actor: AuthenticatedActor,
    txId: string,
    type: 'full' | 'partial' | 'cancelled',
    refundAmountINR: number | string | undefined,
    reason: string
  ): Promise<{ reversedCount: number; recoveryDueCount: number; isFullyRefunded: boolean }> {
    const liveTx = await tx.getTransaction(txId);
    if (!liveTx) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Transaction not found.');
    this.assertRealMoneyOrStaging(liveTx.isStaging, 'refundTransaction');

    if (liveTx.status === 'refunded' || liveTx.status === 'cancelled') {
      throw new UnilevelHttpError(409, 'ALREADY_REVERSED', `Transaction is already ${liveTx.status}.`);
    }

    const linked = await tx.listCommissionsByTransaction(txId);
    const nowIso = new Date().toISOString();

    if (type === 'partial') {
      let refundPaise: bigint;
      try {
        refundPaise = rupeesToPaise(refundAmountINR ?? 0);
      } catch {
        throw new UnilevelHttpError(400, 'INVALID_AMOUNT', 'Invalid partial refund amount.');
      }
      const origRevPaise = BigInt(liveTx.eligibleRevenuePaise || '0');
      const priorRevPaise = BigInt(liveTx.refundedRevenuePaise || '0');
      const nextSeq = Math.max(0, liveTx.refundSequence || 0) + 1;

      const built = buildPartialReversalDrafts({
        allTransactionRows: linked,
        refundAmountPaise: refundPaise,
        originalRevenuePaise: origRevPaise,
        priorRefundedPaise: priorRevPaise,
        sequenceNumber: nextSeq,
        reason,
      });
      if (built.error) {
        throw new UnilevelHttpError(400, 'INVALID_REFUND', built.error);
      }

      await tx.setTransaction({
        ...liveTx,
        status: built.isFullyRefunded ? 'refunded' : 'partially_refunded',
        refundedRevenuePaise: built.nextRefundedPaise.toString(),
        refundedRevenueAmount: paiseToRupees(built.nextRefundedPaise),
        refundSequence: nextSeq,
        reversalReason: reason,
        reversedAtIso: nowIso,
        updatedAtIso: nowIso,
      });

      let recoveryDueCount = 0;
      for (const draft of built.drafts) {
        if (built.isFullyRefunded) {
          const orig = await tx.getCommission(draft.reversedFromId);
          if (orig) {
            await tx.setCommission({
              ...orig,
              status: 'reversed',
              reversalReason: reason,
              reversedAtIso: nowIso,
              updatedAtIso: nowIso,
            });
          }
        }
        const existingRev = await tx.getCommission(draft.id);
        if (!existingRev) {
          const base = linked.find((c) => c.id === draft.reversedFromId);
          if (draft.recoveryStatus === 'recovery_due') recoveryDueCount += 1;
          await tx.setCommission({
            id: draft.id,
            idempotencyKey: draft.id,
            transactionId: txId,
            transactionCode: liveTx.transactionCode,
            beneficiaryUid: draft.beneficiaryUid,
            beneficiaryAgentCode: draft.beneficiaryAgentCode,
            beneficiaryName: draft.beneficiaryName,
            sellingAgentUid: liveTx.sellingAgentUid,
            sellingAgentCode: liveTx.sellingAgentCode,
            sellingAgentName: liveTx.sellingAgentName,
            projectName: liveTx.projectName,
            plotLabel: liveTx.plotLabel,
            levelKey: draft.levelKey,
            level: draft.level,
            levelLabel: draft.levelLabel,
            eligibleRevenuePaise: draft.eligibleRevenuePaise,
            eligibleRevenueAmount: draft.eligibleRevenueAmount,
            rateBps: draft.rateBps,
            ratePercent: draft.ratePercent,
            commissionPaise: draft.commissionPaise,
            commissionAmount: draft.commissionAmount,
            planVersion: base?.planVersion ?? liveTx.planVersion,
            rateSnapshot: base?.rateSnapshot ?? buildRateSnapshot({ ...{ planName: '', planActive: true, directAgentRate: 4, level1Rate: 1.5, level2Rate: 1, level3Rate: 0.75, level4Rate: 0.5, level5Rate: 0.25, rewardsReserveRate: 2, version: 1 } }),
            status: 'reversed',
            isReversal: true,
            isPartialRefund: true,
            isStaging: liveTx.isStaging,
            reversedFromId: draft.reversedFromId,
            reversalReason: draft.reason,
            recoveryStatus: draft.recoveryStatus,
            recoveryBalancePaise: draft.recoveryBalancePaise,
            reversedAtIso: nowIso,
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
          });
        }
      }

      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'transaction.partial_refund',
          category: 'finance',
          targetId: txId,
          targetLabel: liveTx.transactionCode,
          summary: `Partial refund #${nextSeq}: ${refundPaise} paise (${built.drafts.length} reversal rows, ${recoveryDueCount} recovery due).`,
          reason,
          isStaging: liveTx.isStaging,
        })
      );

      return { reversedCount: built.drafts.length, recoveryDueCount, isFullyRefunded: built.isFullyRefunded };
    }

    const existingRevSourceIds = new Set(
      linked.filter((d) => d.isReversal && !d.isPartialRefund && d.reversedFromId).map((d) => d.reversedFromId!)
    );
    const drafts = buildReversalDrafts(linked, reason, existingRevSourceIds);
    const recoveryDueCount = drafts.filter((d) => d.recoveryStatus === 'recovery_due').length;

    await tx.setTransaction({
      ...liveTx,
      status: type === 'cancelled' ? 'cancelled' : 'refunded',
      refundedRevenuePaise: liveTx.eligibleRevenuePaise,
      refundedRevenueAmount: liveTx.eligibleRevenueCollected,
      reversalReason: reason,
      reversedAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    for (const draft of drafts) {
      const orig = await tx.getCommission(draft.reversedFromId);
      if (orig) {
        await tx.setCommission({
          ...orig,
          status: 'reversed',
          reversalReason: reason,
          reversedAtIso: nowIso,
          updatedAtIso: nowIso,
        });
      }
      const existingRev = await tx.getCommission(draft.id);
      if (!existingRev) {
        await tx.setCommission({
          id: draft.id,
          idempotencyKey: draft.id,
          transactionId: txId,
          transactionCode: liveTx.transactionCode,
          beneficiaryUid: draft.beneficiaryUid,
          beneficiaryAgentCode: draft.beneficiaryAgentCode,
          beneficiaryName: draft.beneficiaryName,
          sellingAgentUid: liveTx.sellingAgentUid,
          sellingAgentCode: liveTx.sellingAgentCode,
          sellingAgentName: liveTx.sellingAgentName,
          projectName: liveTx.projectName,
          plotLabel: liveTx.plotLabel,
          levelKey: draft.levelKey,
          level: draft.level,
          levelLabel: draft.levelLabel,
          eligibleRevenuePaise: draft.eligibleRevenuePaise,
          eligibleRevenueAmount: draft.eligibleRevenueAmount,
          rateBps: draft.rateBps,
          ratePercent: draft.ratePercent,
          commissionPaise: draft.commissionPaise,
          commissionAmount: draft.commissionAmount,
          planVersion: orig?.planVersion ?? liveTx.planVersion,
          rateSnapshot: orig?.rateSnapshot ?? buildRateSnapshot({ planName: '', planActive: true, directAgentRate: 4, level1Rate: 1.5, level2Rate: 1, level3Rate: 0.75, level4Rate: 0.5, level5Rate: 0.25, rewardsReserveRate: 2, version: 1 }),
          status: 'reversed',
          isReversal: true,
          isPartialRefund: draft.isPartialRefund,
          isStaging: liveTx.isStaging,
          reversedFromId: draft.reversedFromId,
          reversalReason: draft.reason,
          recoveryStatus: draft.recoveryStatus,
          recoveryBalancePaise: draft.recoveryBalancePaise,
          reversedAtIso: nowIso,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
      }
    }

    await tx.appendAuditLog(
      buildAuditLog({
        actor,
        action: type === 'cancelled' ? 'transaction.cancelled' : 'transaction.refunded',
        category: 'finance',
        targetId: txId,
        targetLabel: liveTx.transactionCode,
        summary: `Full reversal: ${drafts.length} reversal rows, ${recoveryDueCount} recovery due.`,
        reason,
        isStaging: liveTx.isStaging,
      })
    );

    return { reversedCount: drafts.length, recoveryDueCount, isFullyRefunded: true };
  }

  async settleRecovery(
    actor: AuthenticatedActor,
    commissionId: string,
    recoveryNote: string,
    opts: { bypassMakerChecker?: boolean } = {}
  ): Promise<
    | { mode: 'settled'; commission: ServerCommissionRecord }
    | { mode: 'pending_approval'; request: MakerCheckerRequest }
  > {
    const id = sanitizeId(commissionId, 'commission ID');
    const cleanNote = String(recoveryNote || '').trim().slice(0, 300);
    if (cleanNote.length < 3) {
      throw new UnilevelHttpError(400, 'NOTE_REQUIRED', 'Recovery settlement reference/note is required.');
    }

    const preview = await this.store.runTransaction((tx) => tx.getCommission(id));
    if (!preview) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Reversal entry not found.');
    this.assertRealMoneyOrStaging(preview.isStaging, 'settleRecovery');

    if (!preview.isReversal || preview.recoveryStatus !== 'recovery_due') {
      throw new UnilevelHttpError(409, 'NOT_RECOVERY_DUE', 'Only reversal rows marked Recovery Due can be settled.');
    }

    if (!opts.bypassMakerChecker && this.shouldRequireMakerChecker(BigInt(preview.recoveryBalancePaise || '0'))) {
      const request = await this.store.runTransaction((tx) =>
        this.enqueueMakerChecker(tx, actor, {
          actionType: 'recovery_settle',
          targetId: id,
          summary: `Settle recovery due (${preview.recoveryBalancePaise} paise) for ${preview.beneficiaryAgentCode}`,
          payload: { commissionId: id, recoveryNote: cleanNote },
          amountPaise: BigInt(preview.recoveryBalancePaise || '0'),
          isStaging: preview.isStaging,
        })
      );
      return { mode: 'pending_approval', request };
    }

    const commission = await this.store.runTransaction((tx) =>
      this.applyRecoverySettleInTx(tx, actor, id, cleanNote)
    );
    return { mode: 'settled', commission };
  }

  private async applyRecoverySettleInTx(
    tx: UnilevelTxContext,
    actor: AuthenticatedActor,
    commissionId: string,
    recoveryNote: string
  ): Promise<ServerCommissionRecord> {
    const live = await tx.getCommission(commissionId);
    if (!live) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Reversal entry not found.');
    if (!live.isReversal || live.recoveryStatus !== 'recovery_due') {
      throw new UnilevelHttpError(409, 'NOT_RECOVERY_DUE', 'Only reversal rows marked Recovery Due can be settled.');
    }
    const nowIso = new Date().toISOString();
    const updated: ServerCommissionRecord = {
      ...live,
      recoveryStatus: 'recovered',
      recoveryBalancePaise: '0',
      recoveryNote,
      recoveredAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await tx.setCommission(updated);
    await tx.appendAuditLog(
      buildAuditLog({
        actor,
        action: 'commission.recovery_settled',
        category: 'finance',
        targetId: commissionId,
        targetLabel: live.beneficiaryAgentCode,
        summary: `Settled recovery balance of ${live.recoveryBalancePaise} paise.`,
        reason: recoveryNote,
        isStaging: live.isStaging,
      })
    );
    return updated;
  }

  // ------------------------------------------------------------------
  // 6. KYC & Bank Verification (Masked Data Only)
  // ------------------------------------------------------------------

  async submitOwnCompliance(
    actor: AuthenticatedActor,
    input: { panNumber: string; bankAccountName: string; bankAccountNumber: string; bankIfsc: string }
  ): Promise<ServerComplianceRecord> {
    const cleanPan = String(input.panNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      throw new UnilevelHttpError(400, 'INVALID_PAN', 'Enter a valid 10-character PAN (e.g., ABCDE1234F).');
    }
    const cleanHolder = String(input.bankAccountName || '').trim().slice(0, 120);
    const cleanAcc = String(input.bankAccountNumber || '').trim().replace(/\s+/g, '');
    const cleanIfsc = String(input.bankIfsc || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanHolder.length < 2) throw new UnilevelHttpError(400, 'INVALID_HOLDER', 'Account holder name is required.');
    if (!/^\d{6,30}$/.test(cleanAcc)) throw new UnilevelHttpError(400, 'INVALID_ACCOUNT', 'Enter a valid numeric bank account number.');
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) throw new UnilevelHttpError(400, 'INVALID_IFSC', 'Enter a valid 11-character IFSC code.');

    const pan = maskPan(cleanPan);
    return this.store.runTransaction(async (tx) => {
      const agent = await tx.getAgent(actor.uid);
      const record: ServerComplianceRecord = {
        uid: actor.uid,
        agentCode: agent?.agentCode || actor.uid.slice(0, 12).toUpperCase(),
        fullName: agent?.fullName || actor.displayName,
        panMasked: pan.masked,
        panLast4: pan.last4,
        kycStatus: 'pending_review',
        bankAccountName: cleanHolder,
        bankAccountLast4: maskAccountNumber(cleanAcc),
        bankIfsc: cleanIfsc,
        bankVerified: false,
        updatedAtIso: new Date().toISOString(),
      };
      await tx.setCompliance(record);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'compliance.submitted',
          category: 'compliance',
          targetId: actor.uid,
          targetLabel: record.agentCode,
          summary: `Submitted masked KYC (PAN ${pan.masked}) and bank details (••••${record.bankAccountLast4}).`,
          isStaging: false,
        })
      );
      return record;
    });
  }

  async reviewCompliance(
    actor: AuthenticatedActor,
    targetUid: string,
    input: { kycStatus: 'verified' | 'rejected'; bankVerified: boolean; reviewNote?: string; tdsOverrideRatePercent?: number }
  ): Promise<ServerComplianceRecord> {
    const uid = sanitizeId(targetUid, 'agent UID');
    if (input.kycStatus !== 'verified' && input.kycStatus !== 'rejected') {
      throw new UnilevelHttpError(400, 'INVALID_STATUS', 'kycStatus must be verified or rejected.');
    }

    return this.store.runTransaction(async (tx) => {
      const existing = await tx.getCompliance(uid);
      if (!existing) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Compliance submission not found.');
      const tdsOverride =
        input.tdsOverrideRatePercent !== undefined && Number.isFinite(input.tdsOverrideRatePercent)
          ? Number(Math.max(0, Math.min(30, input.tdsOverrideRatePercent)).toFixed(2))
          : existing.tdsOverrideRatePercent;

      const updated: ServerComplianceRecord = {
        ...existing,
        kycStatus: input.kycStatus as AgentKycStatus,
        bankVerified: input.kycStatus === 'verified' ? Boolean(input.bankVerified) : false,
        reviewNote: input.reviewNote?.trim().slice(0, 300),
        tdsOverrideRatePercent: tdsOverride,
        reviewedByUid: actor.uid,
        reviewedAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      };
      await tx.setCompliance(updated);
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: `compliance.${input.kycStatus}`,
          category: 'compliance',
          targetId: uid,
          targetLabel: existing.agentCode,
          summary: `Reviewed KYC status=${input.kycStatus}, bankVerified=${updated.bankVerified}.`,
          reason: updated.reviewNote,
          isStaging: false,
        })
      );
      return updated;
    });
  }

  // ------------------------------------------------------------------
  // 7. Maker-Checker Two-Person Approval Decision
  // ------------------------------------------------------------------

  async listMakerCheckerRequests(status?: MakerCheckerStatus, pageSize = 25, cursor?: string) {
    return this.store.listMakerCheckerRequests(status, pageSize, cursor);
  }

  async decideMakerCheckerRequest(
    checker: AuthenticatedActor,
    requestId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ): Promise<MakerCheckerRequest> {
    const id = sanitizeId(requestId, 'approval request ID');
    if (decision !== 'approved' && decision !== 'rejected') {
      throw new UnilevelHttpError(400, 'INVALID_DECISION', 'Decision must be approved or rejected.');
    }

    return this.store.runTransaction(async (tx) => {
      const req = await tx.getMakerChecker(id);
      if (!req) throw new UnilevelHttpError(404, 'NOT_FOUND', 'Approval request not found.');
      if (req.status !== 'pending') {
        throw new UnilevelHttpError(409, 'ALREADY_DECIDED', `Request is already ${req.status}.`);
      }

      // Hard segregation of duties: maker can NEVER approve or reject their own request.
      if (req.makerUid === checker.uid) {
        throw new UnilevelHttpError(
          403,
          'MAKER_CHECKER_VIOLATION',
          'Segregation of duties violation: the maker cannot approve or decide their own sensitive request.'
        );
      }

      const nowIso = new Date().toISOString();
      let executionResult: Record<string, unknown> | undefined;

      if (decision === 'approved') {
        if (req.actionType === 'payout') {
          const paid = await this.applyPayoutInTx(
            tx,
            checker,
            String(req.payload.commissionId),
            String(req.payload.utrReference)
          );
          executionResult = {
            commissionId: paid.id,
            utrReference: paid.utrReference,
            netPayablePaise: paid.netPayablePaise,
          };
        } else if (req.actionType === 'full_refund' || req.actionType === 'partial_refund') {
          const refRes = await this.applyRefundInTx(
            tx,
            checker,
            String(req.payload.transactionId),
            (req.payload.type as 'full' | 'partial' | 'cancelled') || 'full',
            req.payload.refundAmountINR as number | string | undefined,
            String(req.payload.reason || 'Approved reversal')
          );
          executionResult = refRes;
        } else if (req.actionType === 'plan_update') {
          const saved = await this.applyPlanUpdateInTx(
            tx,
            checker,
            req.payload.nextConfig as UnilevelPlanConfig,
            req.isStaging
          );
          executionResult = { version: saved.version, planActive: saved.planActive };
        } else if (req.actionType === 'recovery_settle') {
          const settled = await this.applyRecoverySettleInTx(
            tx,
            checker,
            String(req.payload.commissionId),
            String(req.payload.recoveryNote || 'Approved recovery')
          );
          executionResult = { commissionId: settled.id, recoveryStatus: settled.recoveryStatus };
        }
      }

      const finalized: MakerCheckerRequest = {
        ...req,
        status: decision,
        checkerUid: checker.uid,
        checkerEmail: checker.email,
        decisionNote: note?.trim().slice(0, 300),
        executionResult,
        decidedAtIso: nowIso,
      };
      await tx.setMakerChecker(finalized);
      await tx.appendAuditLog(
        buildAuditLog({
          actor: checker,
          action: `maker_checker.${decision}.${req.actionType}`,
          category: 'maker_checker',
          targetId: req.id,
          targetLabel: req.targetId,
          summary: `Checker ${decision} ${req.actionType} request created by ${req.makerEmail}.`,
          reason: finalized.decisionNote,
          metadata: executionResult,
          isStaging: req.isStaging,
        })
      );
      return finalized;
    });
  }

  // ------------------------------------------------------------------
  // 8. Cursor-Paginated Reads, Server Reconciliation & Streaming CSV
  // ------------------------------------------------------------------

  async listTransactions(
    actor: AuthenticatedActor,
    opts: { status?: UnilevelTransactionStatus; includeStaging?: boolean; pageSize?: number; cursor?: string }
  ) {
    return this.store.listTransactions({
      sellingAgentUid: actor.isAdmin || actor.isChecker ? undefined : actor.uid,
      status: opts.status,
      includeStaging: Boolean(opts.includeStaging && (actor.isAdmin || actor.isChecker)),
      pageSize: opts.pageSize ?? 25,
      cursor: opts.cursor,
    });
  }

  async listCommissions(
    actor: AuthenticatedActor,
    opts: {
      transactionId?: string;
      status?: UnilevelCommissionStatus;
      levelKey?: UnilevelLevelKey;
      includeStaging?: boolean;
      pageSize?: number;
      cursor?: string;
    }
  ) {
    const isPrivileged = actor.isAdmin || actor.isChecker;
    return this.store.listCommissions({
      beneficiaryUid: isPrivileged ? undefined : actor.uid,
      transactionId: isPrivileged ? opts.transactionId : undefined,
      status: opts.status,
      levelKey: opts.levelKey,
      includeStaging: Boolean(opts.includeStaging && isPrivileged),
      pageSize: opts.pageSize ?? 25,
      cursor: opts.cursor,
    });
  }

  async listAuditLogs(pageSize = 50, cursor?: string) {
    return this.store.listAuditLogs(pageSize, cursor);
  }

  async getReconciliation(includeStaging = false) {
    const { transactionCount, commissionCount, transactions, commissions } =
      await this.store.computeTotals(includeStaging);
    const summary = computeReconciliationSummary(transactions, commissions);
    return {
      transactionCount,
      commissionCount,
      grossCollectedRevenuePaise: summary.grossCollectedRevenuePaise.toString(),
      refundedRevenuePaise: summary.refundedRevenuePaise.toString(),
      netRevenuePaise: summary.netRevenuePaise.toString(),
      grossAgentCommissionPaise: summary.grossAgentCommissionPaise.toString(),
      grossRewardsReservePaise: summary.grossRewardsReservePaise.toString(),
      totalReversalsAgentPaise: summary.totalReversalsAgentPaise.toString(),
      totalReversalsReservePaise: summary.totalReversalsReservePaise.toString(),
      rejectedAgentPaise: summary.rejectedAgentPaise.toString(),
      pendingPayablePaise: summary.pendingPayablePaise.toString(),
      approvedPayablePaise: summary.approvedPayablePaise.toString(),
      paidGrossPaise: summary.paidGrossPaise.toString(),
      totalTdsWithheldPaise: summary.totalTdsWithheldPaise.toString(),
      paidNetPaise: summary.paidNetPaise.toString(),
      netAgentLiabilityPaise: summary.netAgentLiabilityPaise.toString(),
      netRewardsReservePaise: summary.netRewardsReservePaise.toString(),
      recoveryDuePaise: summary.recoveryDuePaise.toString(),
      variancePaise: summary.variancePaise.toString(),
      reconciled: summary.reconciled,
    };
  }

  streamCommissions(actor: AuthenticatedActor, includeStaging = false) {
    const isPrivileged = actor.isAdmin || actor.isChecker;
    return this.store.streamCommissions({
      beneficiaryUid: isPrivileged ? undefined : actor.uid,
      includeStaging: Boolean(includeStaging && isPrivileged),
      batchSize: 200,
    });
  }

  streamAgents() {
    return this.store.streamAgents(200);
  }

  async listAgents(opts: {
    status?: 'active' | 'suspended';
    includeCustomers?: boolean;
    search?: string;
    pageSize?: number;
    cursor?: string;
  }) {
    return this.store.listAgents({
      ...opts,
      pageSize: opts.pageSize ?? 25,
    });
  }

  async listCompliance(actor: AuthenticatedActor, pageSize = 50, cursor?: string) {
    if (actor.isAdmin || actor.isChecker) {
      return this.store.listComplianceRecords(pageSize, cursor);
    }
    const own = await this.store.getCompliance(actor.uid);
    return { rows: own ? [own] : [], nextCursor: null, hasMore: false };
  }

  async requestLegacySettlement(
    actor: AuthenticatedActor,
    input: { legacyRecordId: string; legacyType: 'commission' | 'referral'; beneficiaryName: string; amountINR: number; reason: string; isStaging?: boolean }
  ): Promise<MakerCheckerRequest> {
    const isStaging = Boolean(input.isStaging);
    this.assertRealMoneyOrStaging(isStaging, 'requestLegacySettlement');
    const cleanReason = String(input.reason || '').trim().slice(0, 300);
    if (cleanReason.length < 5) {
      throw new UnilevelHttpError(400, 'REASON_REQUIRED', 'Documented justification (min 5 characters) is required for legacy settlement.');
    }
    const amountPaise = rupeesToPaise(input.amountINR);
    if (amountPaise <= 0n) {
      throw new UnilevelHttpError(400, 'INVALID_AMOUNT', 'Settlement amount must be greater than ₹0.');
    }
    return this.store.runTransaction((tx) =>
      this.enqueueMakerChecker(tx, actor, {
        actionType: 'legacy_settlement',
        targetId: sanitizeId(input.legacyRecordId, 'legacy record ID'),
        summary: `Legacy ${input.legacyType} settlement request for ${input.beneficiaryName.slice(0, 80)} (${amountPaise} paise)`,
        payload: {
          legacyRecordId: input.legacyRecordId,
          legacyType: input.legacyType,
          beneficiaryName: input.beneficiaryName.slice(0, 120),
          reason: cleanReason,
        },
        amountPaise,
        isStaging,
      })
    );
  }

  async getDashboardSummary(opts: { includeStaging?: boolean; fromIso?: string; toIso?: string } = {}) {
    const includeStaging = Boolean(opts.includeStaging);
    const [allAgents, totals] = await Promise.all([
      this.store.listAllAgents(),
      this.store.computeTotals(includeStaging),
    ]);

    const authorizedAgents = allAgents.filter((a) => a.role !== 'customer');
    const activeAgents = authorizedAgents.filter((a) => a.status === 'active');

    const fromMs = opts.fromIso ? Date.parse(opts.fromIso) : NaN;
    const toMs = opts.toIso ? Date.parse(`${opts.toIso}T23:59:59.999Z`) : NaN;
    const inRange = (iso: string) => {
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms)) return true;
      if (Number.isFinite(fromMs) && ms < fromMs) return false;
      if (Number.isFinite(toMs) && ms > toMs) return false;
      return true;
    };

    const transactions = totals.transactions.filter((t) => inRange(t.completedAtIso));
    const txIds = new Set(transactions.map((t) => t.id));
    const commissions = totals.commissions.filter((c) => txIds.has(c.transactionId) || inRange(c.createdAtIso));

    const rec = computeReconciliationSummary(transactions, commissions);

    let directCommissionPaise = 0n;
    const uplineByLevelPaise: Record<'L1' | 'L2' | 'L3' | 'L4' | 'L5', bigint> = {
      L1: 0n,
      L2: 0n,
      L3: 0n,
      L4: 0n,
      L5: 0n,
    };

    const monthlyMap = new Map<string, { month: string; revenuePaise: bigint; commissionPaise: bigint; reservePaise: bigint; txCount: number }>();
    for (const tx of transactions) {
      const month = (tx.completedAtIso || '').slice(0, 7) || 'Unknown';
      const cur = monthlyMap.get(month) || { month, revenuePaise: 0n, commissionPaise: 0n, reservePaise: 0n, txCount: 0 };
      const netRev = BigInt(tx.eligibleRevenuePaise || '0') - BigInt(tx.refundedRevenuePaise || '0');
      cur.revenuePaise += netRev > 0n ? netRev : 0n;
      cur.txCount += 1;
      monthlyMap.set(month, cur);
    }

    for (const c of commissions) {
      const amt = BigInt(c.commissionPaise || '0');
      const month = (c.createdAtIso || '').slice(0, 7) || 'Unknown';
      const cur = monthlyMap.get(month) || { month, revenuePaise: 0n, commissionPaise: 0n, reservePaise: 0n, txCount: 0 };
      if (c.levelKey === 'rewards') {
        if (c.status !== 'rejected') cur.reservePaise += amt;
        monthlyMap.set(month, cur);
        continue;
      }
      if (c.status === 'rejected') continue;
      cur.commissionPaise += amt;
      monthlyMap.set(month, cur);

      if (!c.isReversal) {
        if (c.levelKey === 'direct') directCommissionPaise += amt;
        else if (c.levelKey in uplineByLevelPaise) {
          uplineByLevelPaise[c.levelKey as 'L1' | 'L2' | 'L3' | 'L4' | 'L5'] += amt;
        }
      }
    }

    const monthlySeries = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        month: m.month,
        revenueINR: paiseToRupees(m.revenuePaise),
        commissionINR: paiseToRupees(m.commissionPaise),
        reserveINR: paiseToRupees(m.reservePaise),
        txCount: m.txCount,
      }));

    // Total team & direct link stats
    const directLinkedCount = authorizedAgents.filter((a) => Boolean(a.sponsorUid)).length;
    const recentTransactions = [...transactions]
      .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso))
      .slice(0, 10);

    return {
      totalAgents: authorizedAgents.length,
      activeAgents: activeAgents.length,
      inactiveAgents: authorizedAgents.length - activeAgents.length,
      sponsoredAgents: directLinkedCount,
      grossRevenuePaise: rec.grossCollectedRevenuePaise.toString(),
      refundedRevenuePaise: rec.refundedRevenuePaise.toString(),
      netRevenuePaise: rec.netRevenuePaise.toString(),
      directCommissionPaise: directCommissionPaise.toString(),
      l1Paise: uplineByLevelPaise.L1.toString(),
      l2Paise: uplineByLevelPaise.L2.toString(),
      l3Paise: uplineByLevelPaise.L3.toString(),
      l4Paise: uplineByLevelPaise.L4.toString(),
      l5Paise: uplineByLevelPaise.L5.toString(),
      pendingPayablePaise: rec.pendingPayablePaise.toString(),
      approvedPayablePaise: rec.approvedPayablePaise.toString(),
      paidGrossPaise: rec.paidGrossPaise.toString(),
      tdsWithheldPaise: rec.totalTdsWithheldPaise.toString(),
      paidNetPaise: rec.paidNetPaise.toString(),
      recoveryDuePaise: rec.recoveryDuePaise.toString(),
      netAgentLiabilityPaise: rec.netAgentLiabilityPaise.toString(),
      netRewardsReservePaise: rec.netRewardsReservePaise.toString(),
      variancePaise: rec.variancePaise.toString(),
      reconciled: rec.reconciled,
      monthlySeries,
      recentTransactions,
    };
  }

  async getAccountingReconciliation(includeStaging = false) {
    const totals = await this.store.computeTotals(includeStaging);
    const rec = computeReconciliationSummary(totals.transactions, totals.commissions);
    // Verify no duplicate transaction IDs or commission idempotency keys
    const txIds = new Set(totals.transactions.map((t) => t.id));
    const commKeys = new Set(totals.commissions.map((c) => c.idempotencyKey));
    const duplicateTxCount = totals.transactions.length - txIds.size;
    const duplicateCommCount = totals.commissions.length - commKeys.size;

    return {
      perspective: 'Company Accounting Perspective (INR, integer paise)',
      signConvention: {
        customerCollections: '+ Credit (Inflow to Company)',
        refundsToCustomers: '- Debit (Outflow / Revenue Reversal)',
        commissionLiabilities: '+ Liability Accrued (Payable by Company)',
        commissionReversals: '- Liability Reduction (or + Recovery Receivable if already paid)',
        tdsWithheld: '+ Statutory Tax Liability (Held for Deposit)',
        netBankDisbursements: '- Cash Outflow (Net Paid to Verified Agents)',
        rewardsReserve: 'Separate Non-Payable Company Incentive Liability',
      },
      transactionCount: totals.transactionCount,
      commissionCount: totals.commissionCount,
      duplicateTxCount,
      duplicateCommCount,
      cashInflowGrossPaise: rec.grossCollectedRevenuePaise.toString(),
      refundOutflowPaise: rec.refundedRevenuePaise.toString(),
      netEligibleRevenuePaise: rec.netRevenuePaise.toString(),
      grossCommissionAccruedPaise: rec.grossAgentCommissionPaise.toString(),
      commissionReversalsPaise: rec.totalReversalsAgentPaise.toString(),
      netAgentLiabilityPaise: rec.netAgentLiabilityPaise.toString(),
      pendingPayablePaise: rec.pendingPayablePaise.toString(),
      approvedPayablePaise: rec.approvedPayablePaise.toString(),
      paidGrossPaise: rec.paidGrossPaise.toString(),
      tdsWithheldPaise: rec.totalTdsWithheldPaise.toString(),
      netCashDisbursedPaise: rec.paidNetPaise.toString(),
      recoveryReceivablePaise: rec.recoveryDuePaise.toString(),
      rewardsReserveLiabilityPaise: rec.netRewardsReservePaise.toString(),
      variancePaise: rec.variancePaise.toString(),
      reconciled: rec.reconciled && duplicateTxCount === 0 && duplicateCommCount === 0,
    };
  }

  // ------------------------------------------------------------------
  // 9. Canonical Batch Agent Sync & Complete Agent Detail View
  // ------------------------------------------------------------------

  async syncAgentsBatch(
    actor: AuthenticatedActor,
    input: Array<{
      uid: string;
      agentCode: string;
      fullName: string;
      email: string;
      role?: 'customer' | 'agent' | 'admin';
      status?: 'active' | 'suspended';
      sponsorUid?: string;
    }>
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    conflicts: Array<{ uid: string; reason: string }>;
  }> {
    if (!Array.isArray(input) || input.length === 0) {
      return { created: 0, updated: 0, skipped: 0, conflicts: [] };
    }
    if (input.length > 500) {
      throw new UnilevelHttpError(400, 'BATCH_TOO_LARGE', 'Sync batch cannot exceed 500 agents per request.');
    }

    const existingAll = await this.store.listAllAgents();
    const byUid = new Map(existingAll.map((a) => [a.uid, a]));
    const emailOwner = new Map(existingAll.map((a) => [a.email.toLowerCase(), a.uid]));
    const codeOwner = new Map(existingAll.map((a) => [a.agentCode.toUpperCase(), a.uid]));

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const conflicts: Array<{ uid: string; reason: string }> = [];

    // First pass: register identities (without sponsor link if sponsor isn't registered yet).
    const deferredSponsors: Array<{ uid: string; sponsorUid: string }> = [];
    for (const raw of input) {
      try {
        const uid = sanitizeId(raw.uid, 'agent UID');
        const fullName = String(raw.fullName || '').trim().slice(0, 120);
        const email = String(raw.email || '').trim().toLowerCase().slice(0, 160);
        const agentCode = String(raw.agentCode || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 32);

        if (fullName.length < 2 || !email.includes('@') || agentCode.length < 2) {
          conflicts.push({ uid, reason: 'Missing valid name, email, or agent code.' });
          continue;
        }
        const existingEmailUid = emailOwner.get(email);
        if (existingEmailUid && existingEmailUid !== uid) {
          conflicts.push({ uid, reason: `Duplicate email already assigned to UID ${existingEmailUid}.` });
          continue;
        }
        const existingCodeUid = codeOwner.get(agentCode);
        if (existingCodeUid && existingCodeUid !== uid) {
          conflicts.push({ uid, reason: `Duplicate agentCode "${agentCode}" already assigned to UID ${existingCodeUid}.` });
          continue;
        }

        const existing = byUid.get(uid);
        const role = raw.role === 'admin' || raw.role === 'agent' ? raw.role : existing?.role ?? 'agent';
        const status = raw.status === 'suspended' ? 'suspended' : 'active';

        if (
          existing &&
          existing.fullName === fullName &&
          existing.email === email &&
          existing.agentCode === agentCode &&
          existing.role === role &&
          existing.status === status
        ) {
          if (!existing.sponsorLocked && raw.sponsorUid) {
            deferredSponsors.push({ uid, sponsorUid: raw.sponsorUid });
          } else {
            skipped += 1;
          }
          continue;
        }

        const saved = await this.store.runTransaction(async (tx) => {
          const live = await tx.getAgent(uid);
          const nowIso = new Date().toISOString();
          const rec: ServerAgentRecord = {
            uid,
            agentCode,
            fullName,
            email,
            role,
            status,
            sponsorUid: live?.sponsorUid,
            sponsorCode: live?.sponsorCode,
            sponsorName: live?.sponsorName,
            sponsorLocked: live?.sponsorLocked ?? false,
            joinedAtIso: live?.joinedAtIso ?? nowIso,
            updatedAtIso: nowIso,
          };
          await tx.setAgent(rec);
          return rec;
        });
        byUid.set(uid, saved);
        emailOwner.set(email, uid);
        codeOwner.set(agentCode, uid);
        if (existing) updated += 1;
        else created += 1;

        if (!saved.sponsorLocked && raw.sponsorUid) {
          deferredSponsors.push({ uid, sponsorUid: raw.sponsorUid });
        }
      } catch (err) {
        conflicts.push({
          uid: String(raw?.uid || 'unknown'),
          reason: err instanceof Error ? err.message : 'Unable to sync agent.',
        });
      }
    }

    // Second pass: lock sponsors safely once all valid agents exist in the store.
    for (const pair of deferredSponsors) {
      try {
        await this.assignPermanentSponsor(actor, pair.uid, pair.sponsorUid);
      } catch (err) {
        conflicts.push({
          uid: pair.uid,
          reason: err instanceof Error ? `Sponsor skipped: ${err.message}` : 'Sponsor link skipped.',
        });
      }
    }

    await this.store.runTransaction(async (tx) => {
      await tx.appendAuditLog(
        buildAuditLog({
          actor,
          action: 'agents.bulk_sync',
          category: 'users',
          targetId: 'unilevel_agents',
          targetLabel: 'Authorized Agents Sync',
          summary: `Synced authorized agents: ${created} created, ${updated} updated, ${skipped} unchanged, ${conflicts.length} conflicts.`,
          metadata: { created, updated, skipped, conflictCount: conflicts.length },
          isStaging: false,
        })
      );
    });

    return { created, updated, skipped, conflicts };
  }

  async getAgentDetail(actor: AuthenticatedActor, targetUid: string, includeStaging = false) {
    const cleanUid = sanitizeId(targetUid, 'agent UID');
    const isPrivileged = actor.isAdmin || actor.isChecker;
    if (!isPrivileged && actor.uid !== cleanUid) {
      throw new UnilevelHttpError(403, 'FORBIDDEN', 'Agents may only view their own profile and team details.');
    }

    const allowStaging = Boolean(includeStaging && isPrivileged);
    const [allAgents, totals, compliance] = await Promise.all([
      this.store.listAllAgents(),
      this.store.computeTotals(allowStaging),
      this.store.getCompliance(cleanUid),
    ]);

    const agent = allAgents.find((a) => a.uid === cleanUid);
    if (!agent) {
      throw new UnilevelHttpError(404, 'AGENT_NOT_FOUND', 'Agent record was not found in the active Unilevel directory.');
    }

    const byUid = new Map(allAgents.map((a) => [a.uid, a]));
    const childrenBySponsor = new Map<string, ServerAgentRecord[]>();
    for (const a of allAgents) {
      if (!a.sponsorUid) continue;
      const list = childrenBySponsor.get(a.sponsorUid) || [];
      list.push(a);
      childrenBySponsor.set(a.sponsorUid, list);
    }

    // BFS downline organized strictly into Levels 1..5, counting L6+ separately (excluded from commissions)
    const levelTeams: Array<{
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
    }> = [];
    const visited = new Set<string>([cleanUid]);
    let frontier: ServerAgentRecord[] = childrenBySponsor.get(cleanUid) || [];
    const downlineUids = new Set<string>();
    const directAgents = [...frontier].sort((a, b) => a.fullName.localeCompare(b.fullName));

    for (let lvl = 1; lvl <= 5; lvl++) {
      const nextFrontier: ServerAgentRecord[] = [];
      const members: Array<{
        uid: string;
        agentCode: string;
        fullName: string;
        status: 'active' | 'suspended';
        sponsorCode?: string;
        joinedAtIso: string;
      }> = [];

      for (const node of frontier) {
        if (visited.has(node.uid)) continue;
        visited.add(node.uid);
        downlineUids.add(node.uid);
        members.push({
          uid: node.uid,
          agentCode: node.agentCode,
          fullName: node.fullName,
          status: node.status,
          sponsorCode: node.sponsorCode,
          joinedAtIso: node.joinedAtIso,
        });
        const kids = childrenBySponsor.get(node.uid) || [];
        for (const k of kids) {
          if (!visited.has(k.uid)) nextFrontier.push(k);
        }
      }

      levelTeams.push({
        level: lvl as 1 | 2 | 3 | 4 | 5,
        count: members.length,
        activeCount: members.filter((m) => m.status === 'active').length,
        members,
      });
      frontier = nextFrontier;
    }

    let beyondLevel5Count = 0;
    const queue = [...frontier];
    while (queue.length > 0 && beyondLevel5Count < 50000) {
      const node = queue.shift()!;
      if (visited.has(node.uid)) continue;
      visited.add(node.uid);
      beyondLevel5Count += 1;
      const kids = childrenBySponsor.get(node.uid) || [];
      for (const k of kids) {
        if (!visited.has(k.uid)) queue.push(k);
      }
    }

    const sales = totals.transactions
      .filter((t) => t.sellingAgentUid === cleanUid)
      .sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso));
    const teamSales = totals.transactions.filter((t) => downlineUids.has(t.sellingAgentUid));

    const commissions = totals.commissions
      .filter((c) => c.beneficiaryUid === cleanUid && c.levelKey !== 'rewards')
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    const payouts = commissions.filter((c) => !c.isReversal && c.status === 'paid');

    const netRevOf = (txs: ServerTransactionRecord[]) =>
      txs.reduce((sum, t) => {
        const net = BigInt(t.eligibleRevenuePaise || '0') - BigInt(t.refundedRevenuePaise || '0');
        return sum + (net > 0n ? net : 0n);
      }, 0n);

    let directCommissionPaise = 0n;
    let uplineCommissionPaise = 0n;
    let pendingPaise = 0n;
    let approvedPaise = 0n;
    let paidGrossPaise = 0n;
    let tdsWithheldPaise = 0n;
    let paidNetPaise = 0n;
    let recoveryDuePaise = 0n;

    for (const c of commissions) {
      const amt = BigInt(c.commissionPaise || '0');
      if (c.isReversal) {
        if (c.recoveryStatus === 'recovery_due') {
          recoveryDuePaise += BigInt(c.recoveryBalancePaise || '0');
        }
        continue;
      }
      if (c.status === 'rejected') continue;
      if (c.levelKey === 'direct') directCommissionPaise += amt;
      else uplineCommissionPaise += amt;

      if (c.status === 'pending') pendingPaise += amt;
      else if (c.status === 'approved') approvedPaise += amt;
      else if (c.status === 'paid') {
        paidGrossPaise += BigInt(c.grossPaise || c.commissionPaise || '0');
        tdsWithheldPaise += BigInt(c.tdsPaise || '0');
        paidNetPaise += BigInt(c.netPayablePaise || c.commissionPaise || '0');
      }
    }

    const sponsor = agent.sponsorUid ? byUid.get(agent.sponsorUid) || null : null;

    return {
      agent,
      sponsor: sponsor
        ? {
            uid: sponsor.uid,
            agentCode: sponsor.agentCode,
            fullName: sponsor.fullName,
            status: sponsor.status,
          }
        : null,
      directAgents,
      levelTeams,
      beyondLevel5Count,
      compliance: compliance || null,
      sales,
      commissions,
      payouts,
      totals: {
        directSalesCount: sales.length,
        directRevenuePaise: netRevOf(sales).toString(),
        teamSalesCount: teamSales.length,
        teamRevenuePaise: netRevOf(teamSales).toString(),
        directCommissionPaise: directCommissionPaise.toString(),
        uplineCommissionPaise: uplineCommissionPaise.toString(),
        pendingPaise: pendingPaise.toString(),
        approvedPaise: approvedPaise.toString(),
        paidGrossPaise: paidGrossPaise.toString(),
        tdsWithheldPaise: tdsWithheldPaise.toString(),
        paidNetPaise: paidNetPaise.toString(),
        recoveryDuePaise: recoveryDuePaise.toString(),
      },
      inviteCode: agent.agentCode,
    };
  }
}
