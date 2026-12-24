import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateShortCode } from './finance';
import {
  DEFAULT_UNILEVEL_CONFIG,
  buildPartialReversalDrafts,
  buildRateSnapshot,
  buildReversalDrafts,
  calculateTdsBreakdownPaise,
  calculateUnilevelAllocation,
  canTransitionUnilevelStatus,
  maskAccountNumber,
  maskPan,
  normalizeUtrKey,
  paiseToRupees,
  percentToBps,
  rupeesToPaise,
  userProfileToSponsorNode,
  validateUnilevelConfig,
  type SponsorNode,
  type UnilevelCommissionStatus,
  type UnilevelPlanConfig,
} from './unilevelPlan';
import type {
  AgentComplianceRecord,
  AgentKycStatus,
  UnilevelAgentNode,
  UnilevelCommissionRecord,
  UnilevelPlanVersionRecord,
  UnilevelSettingsRecord,
  UnilevelTransactionRecord,
  UserProfile,
} from './types';

function cleanOptional<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  }
  return out as T;
}

// ------------------------------------------------------------------
// 1. Configurable 5-Level Unilevel Settings + Immutable Version History
// ------------------------------------------------------------------

export async function fetchUnilevelSettings(): Promise<UnilevelSettingsRecord> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'unilevel'));
    if (snap.exists()) {
      const data = snap.data() as Partial<UnilevelSettingsRecord>;
      return {
        ...DEFAULT_UNILEVEL_CONFIG,
        ...data,
      } as UnilevelSettingsRecord;
    }
    return DEFAULT_UNILEVEL_CONFIG as UnilevelSettingsRecord;
  } catch (error) {
    console.warn('Using default Unilevel plan settings:', error instanceof Error ? error.message : 'unavailable');
    return DEFAULT_UNILEVEL_CONFIG as UnilevelSettingsRecord;
  }
}

export async function saveUnilevelSettings(
  config: UnilevelPlanConfig,
  adminUid: string
): Promise<UnilevelPlanConfig> {
  const validation = validateUnilevelConfig(config);
  if (!validation.valid) {
    throw new Error(validation.errors[0] || 'Invalid Unilevel plan configuration.');
  }

  const snapshot = buildRateSnapshot(config);
  const tdsEnabled = Boolean(config.tdsEnabled);
  const tdsRatePercent = Number(Math.max(0, Math.min(30, config.tdsRatePercent ?? 5)).toFixed(2));
  const requireKycForPayout = Boolean(config.requireKycForPayout);

  try {
    const savedVersion = await runTransaction(db, async (tx) => {
      const settingsRef = doc(db, 'settings', 'unilevel');
      const liveSnap = await tx.get(settingsRef);
      const currentVersion = liveSnap.exists()
        ? Math.max(1, Number((liveSnap.data() as Partial<UnilevelSettingsRecord>).version) || 1)
        : Math.max(0, Number(config.version) || 0);
      const nextVersion = currentVersion + 1;

      const settingsPayload = cleanOptional({
        planName: config.planName.trim().slice(0, 100) || DEFAULT_UNILEVEL_CONFIG.planName,
        planActive: Boolean(config.planActive),
        directAgentRate: Number(config.directAgentRate.toFixed(2)),
        level1Rate: Number(config.level1Rate.toFixed(2)),
        level2Rate: Number(config.level2Rate.toFixed(2)),
        level3Rate: Number(config.level3Rate.toFixed(2)),
        level4Rate: Number(config.level4Rate.toFixed(2)),
        level5Rate: Number(config.level5Rate.toFixed(2)),
        rewardsReserveRate: Number(config.rewardsReserveRate.toFixed(2)),
        tdsEnabled,
        tdsRatePercent,
        requireKycForPayout,
        version: nextVersion,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });

      const versionRef = doc(db, 'unilevel_plan_versions', `v${nextVersion}`);
      tx.set(settingsRef, settingsPayload);
      tx.set(versionRef, {
        version: nextVersion,
        planName: config.planName.trim().slice(0, 100) || DEFAULT_UNILEVEL_CONFIG.planName,
        planActive: Boolean(config.planActive),
        directAgentRate: Number(config.directAgentRate.toFixed(2)),
        level1Rate: Number(config.level1Rate.toFixed(2)),
        level2Rate: Number(config.level2Rate.toFixed(2)),
        level3Rate: Number(config.level3Rate.toFixed(2)),
        level4Rate: Number(config.level4Rate.toFixed(2)),
        level5Rate: Number(config.level5Rate.toFixed(2)),
        rewardsReserveRate: Number(config.rewardsReserveRate.toFixed(2)),
        tdsEnabled,
        tdsRatePercent,
        requireKycForPayout,
        totalBps: snapshot.totalBps,
        updatedByUid: adminUid,
        createdAt: serverTimestamp(),
      });

      return nextVersion;
    });

    return {
      ...config,
      tdsEnabled,
      tdsRatePercent,
      requireKycForPayout,
      version: savedVersion,
      updatedByUid: adminUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/unilevel');
  }
}

export async function fetchUnilevelPlanVersions(maxRows = 30): Promise<UnilevelPlanVersionRecord[]> {
  try {
    const q = query(
      collection(db, 'unilevel_plan_versions'),
      orderBy('version', 'desc'),
      limit(Math.min(100, Math.max(1, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UnilevelPlanVersionRecord, 'id'>) }));
  } catch (error) {
    console.warn('Unable to load plan version history:', error instanceof Error ? error.message : 'unavailable');
    return [];
  }
}

// ------------------------------------------------------------------
// 2. Non-PII Agent Sponsor Index (/unilevel_agents/{uid})
// ------------------------------------------------------------------

export async function syncUnilevelAgentNode(
  user: UserProfile,
  sponsor?: Pick<UserProfile, 'uid' | 'agentCode' | 'referralCode' | 'fullName'> | null
): Promise<void> {
  const ref = doc(db, 'unilevel_agents', user.uid);
  const joinedAtIso =
    user.createdAt && typeof user.createdAt.toDate === 'function'
      ? user.createdAt.toDate().toISOString()
      : new Date().toISOString();

  const payload = cleanOptional({
    uid: user.uid,
    agentCode: (user.agentCode || user.referralCode).slice(0, 32),
    displayName: user.fullName.slice(0, 120),
    sponsorUid: user.referredByUid || sponsor?.uid,
    sponsorCode: sponsor ? (sponsor.agentCode || sponsor.referralCode).slice(0, 32) : user.referredByCode,
    sponsorName: sponsor?.fullName?.slice(0, 120),
    status: user.status === 'active' ? 'active' : 'inactive',
    role: user.role,
    joinedAtIso,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `unilevel_agents/${user.uid}`);
  }
}

export async function fetchUnilevelDirectAgents(sponsorUid: string): Promise<UnilevelAgentNode[]> {
  try {
    const q = query(
      collection(db, 'unilevel_agents'),
      where('sponsorUid', '==', sponsorUid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UnilevelAgentNode);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'unilevel_agents');
  }
}

export async function fetchUnilevelDirectAgentsPage(params: {
  sponsorUid: string;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
}): Promise<{ rows: UnilevelAgentNode[]; nextCursor: QueryDocumentSnapshot | null; hasMore: boolean }> {
  const size = Math.min(100, Math.max(5, params.pageSize ?? 25));
  try {
    const constraints = [
      where('sponsorUid', '==', params.sponsorUid),
      orderBy('uid'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(size + 1),
    ];
    const snap = await getDocs(query(collection(db, 'unilevel_agents'), ...constraints));
    const hasMore = snap.docs.length > size;
    const slice = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: slice.map((d) => d.data() as UnilevelAgentNode),
      nextCursor: hasMore ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'unilevel_agents');
  }
}

export async function adminBackfillUnilevelAgentNodes(users: UserProfile[]): Promise<number> {
  const byUid = new Map(users.map((u) => [u.uid, u]));
  const batch = writeBatch(db);
  let count = 0;

  for (const u of users.slice(0, 400)) {
    const sponsor = u.referredByUid ? byUid.get(u.referredByUid) || null : null;
    const joinedAtIso =
      u.createdAt && typeof u.createdAt.toDate === 'function'
        ? u.createdAt.toDate().toISOString()
        : new Date().toISOString();

    batch.set(
      doc(db, 'unilevel_agents', u.uid),
      cleanOptional({
        uid: u.uid,
        agentCode: (u.agentCode || u.referralCode).slice(0, 32),
        displayName: u.fullName.slice(0, 120),
        sponsorUid: u.referredByUid,
        sponsorCode: sponsor ? (sponsor.agentCode || sponsor.referralCode).slice(0, 32) : u.referredByCode,
        sponsorName: sponsor?.fullName?.slice(0, 120),
        status: u.status === 'active' ? 'active' : 'inactive',
        role: u.role,
        joinedAtIso,
        updatedAt: serverTimestamp(),
      })
    );
    count += 1;
  }

  try {
    if (count > 0) await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'unilevel_agents');
  }
}

// ------------------------------------------------------------------
// 3. Transaction-Safe Commission Generation (Eligible Revenue ONLY)
// ------------------------------------------------------------------

export async function adminRecordAndGenerateUnilevelCommissions(params: {
  adminUid: string;
  sourcePurchaseId?: string;
  customerName: string;
  projectName: string;
  plotLabel: string;
  propertyValue: number;
  eligibleRevenueCollected: number;
  sellingAgentUid: string;
  paymentReference: string;
  allUsers: UserProfile[];
  config: UnilevelPlanConfig;
  notes?: string;
  customTransactionId?: string;
}): Promise<{
  transactionId: string;
  transactionCode: string;
  generatedCount: number;
  totalAllocatedAmount: number;
}> {
  const {
    adminUid,
    sourcePurchaseId,
    customerName,
    projectName,
    plotLabel,
    propertyValue,
    eligibleRevenueCollected,
    sellingAgentUid,
    paymentReference,
    allUsers,
    config,
    notes,
    customTransactionId,
  } = params;

  if (!config.planActive) {
    throw new Error('The 5-Level Unilevel Plan is currently deactivated. Enable it in plan settings first.');
  }

  const revenuePaise = rupeesToPaise(eligibleRevenueCollected);
  if (revenuePaise <= 0n) {
    throw new Error('Eligible company commission revenue collected must be greater than ₹0.');
  }

  const cleanCustomer = customerName.trim().slice(0, 120);
  const cleanProject = projectName.trim().slice(0, 120);
  const cleanPlot = plotLabel.trim().slice(0, 160);
  const cleanRef = paymentReference.trim().slice(0, 100);
  if (cleanCustomer.length < 2) throw new Error('Customer name is required.');
  if (cleanRef.length < 2) throw new Error('Verified payment reference / UTR is required.');

  const usersByUid = new Map<string, SponsorNode>();
  allUsers.forEach((u) => usersByUid.set(u.uid, userProfileToSponsorNode(u)));
  const seller = usersByUid.get(sellingAgentUid);
  if (!seller) {
    throw new Error('Selected selling agent was not found in the directory.');
  }

  const txId =
    customTransactionId?.trim().replace(/[^a-zA-Z0-9_-]/g, '') ||
    (sourcePurchaseId
      ? `ultx_${sourcePurchaseId}`
      : `ultx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
  const txCode = generateShortCode('ULT');

  const calc = calculateUnilevelAllocation({
    transactionId: txId,
    eligibleRevenueINR: eligibleRevenueCollected,
    sellingAgentUid,
    usersByUid,
    config,
    transactionCompleted: true,
  });

  if (calc.generated.length === 0) {
    throw new Error(calc.skipped[0]?.reason || 'No eligible commission entries could be generated.');
  }

  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'unilevel_transactions', txId);
      const txSnap = await tx.get(txRef);
      if (txSnap.exists()) {
        throw new Error(`Duplicate blocked: transaction ${txId} already has commissions recorded.`);
      }

      // Check deterministic commission IDs inside the transaction for strict idempotency
      const commSnaps = await Promise.all(
        calc.generated.map((draft) => tx.get(doc(db, 'unilevel_commissions', draft.id)))
      );
      if (commSnaps.some((s) => s.exists())) {
        throw new Error('Duplicate commission entry detected. Operation aborted safely.');
      }

      tx.set(
        txRef,
        cleanOptional({
          transactionCode: txCode,
          sourcePurchaseId: sourcePurchaseId?.slice(0, 128),
          customerName: cleanCustomer,
          projectName: cleanProject,
          plotLabel: cleanPlot,
          propertyValue: Math.max(0, Number(propertyValue) || 0),
          eligibleRevenueCollected: Number(revenuePaise) / 100,
          eligibleRevenuePaise: revenuePaise.toString(),
          refundedRevenueAmount: 0,
          refundedRevenuePaise: '0',
          refundSequence: 0,
          sellingAgentUid: seller.uid,
          sellingAgentCode: (seller.agentCode || seller.referralCode).slice(0, 32),
          sellingAgentName: seller.fullName.slice(0, 120),
          paymentReference: cleanRef,
          status: 'completed',
          commissionGenerated: true,
          planVersion: Math.max(1, Math.round(config.version || 1)),
          totalAllocatedAmount: calc.totalAllocatedAmount,
          totalAllocatedPaise: calc.totalAllocatedPaise.toString(),
          notes: notes?.trim().slice(0, 500),
          completedAt: nowIso,
          createdByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      for (const draft of calc.generated) {
        tx.set(doc(db, 'unilevel_commissions', draft.id), {
          idempotencyKey: draft.idempotencyKey,
          transactionId: txId,
          transactionCode: txCode,
          beneficiaryUid: draft.beneficiaryUid,
          beneficiaryAgentCode: draft.beneficiaryAgentCode,
          beneficiaryName: draft.beneficiaryName,
          sellingAgentUid: seller.uid,
          sellingAgentCode: (seller.agentCode || seller.referralCode).slice(0, 32),
          sellingAgentName: seller.fullName.slice(0, 120),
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
          recoveryStatus: 'not_applicable',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      transactionId: txId,
      transactionCode: txCode,
      generatedCount: calc.generated.length,
      totalAllocatedAmount: calc.totalAllocatedAmount,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Duplicate') ||
        error.message.includes('not found') ||
        error.message.includes('deactivated'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `unilevel_transactions/${txId}`);
  }
}

// ------------------------------------------------------------------
// 4. Approve / Reject / Pay with Atomic Unique UTR Lock, TDS & KYC Gate
// ------------------------------------------------------------------

export async function adminUpdateUnilevelCommissionStatus(params: {
  commissionId: string;
  nextStatus: UnilevelCommissionStatus;
  adminUid: string;
  utrReference?: string;
  reason?: string;
  config?: UnilevelPlanConfig;
}): Promise<{ grossPaise?: string; tdsPaise?: string; netPayablePaise?: string }> {
  const { commissionId, nextStatus, adminUid, utrReference, reason, config } = params;
  const cleanUtr = utrReference?.trim().slice(0, 100);
  const cleanReason = reason?.trim().slice(0, 300);

  if (nextStatus === 'paid') {
    if (!cleanUtr || cleanUtr.length < 4) {
      throw new Error('Bank UTR / payout reference (at least 4 characters) is required before marking Paid.');
    }
    const utrKey = normalizeUtrKey(cleanUtr);
    if (utrKey.length < 4 || utrKey.length > 100) {
      throw new Error('Bank UTR must contain at least 4 alphanumeric characters.');
    }
  }

  let payoutBreakdown: { grossPaise?: string; tdsPaise?: string; netPayablePaise?: string } = {};

  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'unilevel_commissions', commissionId);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Unilevel commission record not found.');
      }
      const live = snap.data() as Omit<UnilevelCommissionRecord, 'id'>;

      if (live.levelKey === 'rewards' && nextStatus !== 'reversed') {
        throw new Error(
          'Rewards Reserve entries are pooled separately for company incentives and cannot be approved, rejected, or paid out as agent commission.'
        );
      }
      if (live.isReversal) {
        throw new Error('Reversal entries are immutable audit records.');
      }
      if (!canTransitionUnilevelStatus(live.status, nextStatus)) {
        throw new Error(`Invalid status transition from "${live.status}" to "${nextStatus}".`);
      }

      const nowIso = new Date().toISOString();
      const update: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };

      if (nextStatus === 'approved') {
        update.approvedByUid = adminUid;
        update.approvedAt = nowIso;
      } else if (nextStatus === 'paid' && cleanUtr) {
        const utrKey = normalizeUtrKey(cleanUtr);
        const utrRef = doc(db, 'unilevel_utrs', utrKey);
        const complianceRef = doc(db, 'agent_compliance', live.beneficiaryUid);
        const [utrSnap, complianceSnap] = await Promise.all([
          tx.get(utrRef),
          tx.get(complianceRef),
        ]);

        if (utrSnap.exists()) {
          const existingOwner = (utrSnap.data() as { commissionId?: string }).commissionId || 'another payout';
          throw new Error(`Duplicate UTR blocked: "${cleanUtr}" is already linked to ${existingOwner}.`);
        }

        const compliance = complianceSnap.exists()
          ? (complianceSnap.data() as AgentComplianceRecord)
          : null;

        if (config?.requireKycForPayout) {
          if (!compliance || compliance.kycStatus !== 'verified' || !compliance.bankVerified) {
            throw new Error(
              `Payout blocked: ${live.beneficiaryName} must have verified KYC and verified bank details before marking Paid.`
            );
          }
        }

        const grossPaise = BigInt(live.commissionPaise || '0');
        let tdsRateBps = 0n;
        if (config?.tdsEnabled) {
          const effectivePct =
            compliance?.tdsOverrideRatePercent !== undefined
              ? compliance.tdsOverrideRatePercent
              : config.tdsRatePercent ?? 0;
          tdsRateBps = percentToBps(Math.max(0, Math.min(30, effectivePct)));
        }

        const tds = calculateTdsBreakdownPaise(grossPaise, tdsRateBps);
        const batchMonth = nowIso.slice(0, 7);

        update.utrReference = cleanUtr;
        update.paidAt = nowIso;
        update.grossPaise = tds.grossPaise.toString();
        update.tdsRateBps = Number(tdsRateBps);
        update.tdsPaise = tds.tdsPaise.toString();
        update.netPayablePaise = tds.netPayablePaise.toString();
        update.netPayableAmount = paiseToRupees(tds.netPayablePaise);
        update.payoutBatchMonth = batchMonth;

        tx.set(utrRef, {
          utrKey,
          utrDisplay: cleanUtr,
          commissionId,
          transactionId: live.transactionId,
          beneficiaryUid: live.beneficiaryUid,
          netPayablePaise: tds.netPayablePaise.toString(),
          recordedByUid: adminUid,
          createdAt: serverTimestamp(),
        });

        payoutBreakdown = {
          grossPaise: tds.grossPaise.toString(),
          tdsPaise: tds.tdsPaise.toString(),
          netPayablePaise: tds.netPayablePaise.toString(),
        };
      } else if (nextStatus === 'rejected' && cleanReason) {
        update.reversalReason = cleanReason;
      }

      tx.update(ref, update);
    });
    return payoutBreakdown;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Invalid status') ||
        error.message.includes('not found') ||
        error.message.includes('immutable') ||
        error.message.includes('UTR') ||
        error.message.includes('Rewards Reserve') ||
        error.message.includes('Payout blocked') ||
        error.message.includes('Duplicate'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `unilevel_commissions/${commissionId}`);
  }
}

// ------------------------------------------------------------------
// 5. Full Refund, Partial Refund & Paid Recovery Workflows
// ------------------------------------------------------------------

export async function adminReverseUnilevelTransaction(params: {
  transactionId: string;
  reason: string;
  newTxStatus: 'refunded' | 'cancelled';
}): Promise<{ reversedCount: number; recoveryDueCount: number }> {
  const { transactionId, reason, newTxStatus } = params;
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Please provide a clear refund or cancellation reason.');
  }

  const q = query(
    collection(db, 'unilevel_commissions'),
    where('transactionId', '==', transactionId),
    limit(100)
  );
  const snap = await getDocs(q);
  const linkedDocs = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<UnilevelCommissionRecord, 'id'>),
  }));

  const existingReversalSourceIds = new Set(
    linkedDocs
      .filter((d) => d.isReversal && !d.isPartialRefund && d.reversedFromId)
      .map((d) => d.reversedFromId!)
  );
  const drafts = buildReversalDrafts(linkedDocs, cleanReason, existingReversalSourceIds);
  const recoveryDueCount = drafts.filter((d) => d.recoveryStatus === 'recovery_due').length;
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'unilevel_transactions', transactionId);
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('Unilevel transaction record not found.');
      }
      const liveTx = txSnap.data() as Omit<UnilevelTransactionRecord, 'id'>;
      if (liveTx.status === 'refunded' || liveTx.status === 'cancelled') {
        throw new Error(`Transaction is already marked ${liveTx.status}.`);
      }

      tx.update(txRef, {
        status: newTxStatus,
        refundedRevenuePaise: liveTx.eligibleRevenuePaise,
        refundedRevenueAmount: liveTx.eligibleRevenueCollected,
        reversalReason: cleanReason,
        reversedAt: nowIso,
        updatedAt: serverTimestamp(),
      });

      for (const draft of drafts) {
        const origRef = doc(db, 'unilevel_commissions', draft.reversedFromId);
        const revRef = doc(db, 'unilevel_commissions', draft.id);
        const [origSnap, revSnap] = await Promise.all([tx.get(origRef), tx.get(revRef)]);

        if (origSnap.exists()) {
          tx.update(origRef, {
            status: 'reversed',
            reversalReason: cleanReason,
            reversedAt: nowIso,
            updatedAt: serverTimestamp(),
          });
        }

        if (!revSnap.exists()) {
          tx.set(revRef, {
            idempotencyKey: draft.id,
            transactionId,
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
            status: 'reversed',
            isReversal: true,
            isPartialRefund: draft.isPartialRefund,
            reversedFromId: draft.reversedFromId,
            reversalReason: draft.reason,
            recoveryStatus: draft.recoveryStatus,
            recoveryBalancePaise: draft.recoveryBalancePaise,
            reversedAt: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    return { reversedCount: drafts.length, recoveryDueCount };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `unilevel_transactions/${transactionId}`);
  }
}

export async function adminPartialRefundUnilevelTransaction(params: {
  transactionId: string;
  refundAmountINR: number;
  reason: string;
}): Promise<{
  reversedCount: number;
  isFullyRefunded: boolean;
  recoveryDueCount: number;
  nextRefundedAmount: number;
}> {
  const { transactionId, refundAmountINR, reason } = params;
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Please provide a clear partial refund reason.');
  }
  const refundPaise = rupeesToPaise(refundAmountINR);
  if (refundPaise <= 0n) {
    throw new Error('Partial refund amount must be greater than ₹0.');
  }

  const q = query(
    collection(db, 'unilevel_commissions'),
    where('transactionId', '==', transactionId),
    limit(100)
  );
  const snap = await getDocs(q);
  const linkedDocs = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<UnilevelCommissionRecord, 'id'>),
  }));

  const nowIso = new Date().toISOString();
  let resultMeta = { reversedCount: 0, isFullyRefunded: false, recoveryDueCount: 0, nextRefundedAmount: 0 };

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'unilevel_transactions', transactionId);
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('Unilevel transaction record not found.');
      }
      const liveTx = txSnap.data() as Omit<UnilevelTransactionRecord, 'id'>;
      if (liveTx.status === 'refunded' || liveTx.status === 'cancelled') {
        throw new Error(`Transaction is already marked ${liveTx.status}.`);
      }

      const originalRevenuePaise = BigInt(liveTx.eligibleRevenuePaise || '0');
      const priorRefundedPaise = BigInt(liveTx.refundedRevenuePaise || '0');
      const nextSequence = Math.max(0, Number(liveTx.refundSequence || 0)) + 1;

      const built = buildPartialReversalDrafts({
        allTransactionRows: linkedDocs,
        refundAmountPaise: refundPaise,
        originalRevenuePaise,
        priorRefundedPaise,
        sequenceNumber: nextSequence,
        reason: cleanReason,
      });

      if (built.error) {
        throw new Error(built.error);
      }

      tx.update(txRef, {
        status: built.isFullyRefunded ? 'refunded' : 'partially_refunded',
        refundedRevenuePaise: built.nextRefundedPaise.toString(),
        refundedRevenueAmount: paiseToRupees(built.nextRefundedPaise),
        refundSequence: nextSequence,
        reversalReason: cleanReason,
        reversedAt: nowIso,
        updatedAt: serverTimestamp(),
      });

      for (const draft of built.drafts) {
        const revRef = doc(db, 'unilevel_commissions', draft.id);
        const revSnap = await tx.get(revRef);
        if (built.isFullyRefunded) {
          const origRef = doc(db, 'unilevel_commissions', draft.reversedFromId);
          const origSnap = await tx.get(origRef);
          if (origSnap.exists()) {
            tx.update(origRef, {
              status: 'reversed',
              reversalReason: cleanReason,
              reversedAt: nowIso,
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (!revSnap.exists()) {
          tx.set(revRef, {
            idempotencyKey: draft.id,
            transactionId,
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
            status: 'reversed',
            isReversal: true,
            isPartialRefund: true,
            reversedFromId: draft.reversedFromId,
            reversalReason: draft.reason,
            recoveryStatus: draft.recoveryStatus,
            recoveryBalancePaise: draft.recoveryBalancePaise,
            reversedAt: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      resultMeta = {
        reversedCount: built.drafts.length,
        isFullyRefunded: built.isFullyRefunded,
        recoveryDueCount: built.drafts.filter((d) => d.recoveryStatus === 'recovery_due').length,
        nextRefundedAmount: paiseToRupees(built.nextRefundedPaise),
      };
    });

    return resultMeta;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already') ||
        error.message.includes('not found') ||
        error.message.includes('exceeds') ||
        error.message.includes('greater than'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `unilevel_transactions/${transactionId}`);
  }
}

export async function adminMarkRecoverySettled(params: {
  commissionId: string;
  recoveryNote: string;
}): Promise<void> {
  const cleanNote = params.recoveryNote.trim().slice(0, 300);
  if (cleanNote.length < 3) {
    throw new Error('Provide a recovery settlement note or reference.');
  }
  const ref = doc(db, 'unilevel_commissions', params.commissionId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Reversal entry not found.');
      const live = snap.data() as Omit<UnilevelCommissionRecord, 'id'>;
      if (!live.isReversal || live.recoveryStatus !== 'recovery_due') {
        throw new Error('Only reversal rows marked Recovery Due can be settled.');
      }
      tx.update(ref, {
        recoveryStatus: 'recovered',
        recoveryBalancePaise: '0',
        recoveryNote: cleanNote,
        recoveredAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('not found') || error.message.includes('Recovery Due'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `unilevel_commissions/${params.commissionId}`);
  }
}

// ------------------------------------------------------------------
// 6. Agent KYC & Bank Verification (/agent_compliance/{uid})
// ------------------------------------------------------------------

export async function fetchAgentCompliance(uid: string): Promise<AgentComplianceRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'agent_compliance', uid));
    if (!snap.exists()) return null;
    return snap.data() as AgentComplianceRecord;
  } catch (error) {
    console.warn('Unable to load compliance record:', error instanceof Error ? error.message : 'unavailable');
    return null;
  }
}

export async function fetchAllAgentComplianceAdmin(): Promise<AgentComplianceRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'agent_compliance'), limit(200)));
    return snap.docs.map((d) => d.data() as AgentComplianceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'agent_compliance');
  }
}

export async function submitOwnComplianceProfile(params: {
  profile: UserProfile;
  panNumber: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
}): Promise<AgentComplianceRecord> {
  const { profile, panNumber, bankAccountName, bankAccountNumber, bankIfsc } = params;
  const cleanPan = panNumber.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
    throw new Error('Enter a valid 10-character PAN (e.g., ABCDE1234F).');
  }
  const cleanHolder = bankAccountName.trim().slice(0, 120);
  const cleanAcc = bankAccountNumber.trim().replace(/\s+/g, '');
  const cleanIfsc = bankIfsc.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanHolder.length < 2) throw new Error('Account holder name is required.');
  if (cleanAcc.length < 6 || cleanAcc.length > 30 || !/^\d+$/.test(cleanAcc)) {
    throw new Error('Enter a valid numeric bank account number.');
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
    throw new Error('Enter a valid 11-character IFSC code (e.g., HDFC0001234).');
  }

  const pan = maskPan(cleanPan);
  const record = cleanOptional({
    uid: profile.uid,
    agentCode: (profile.agentCode || profile.referralCode).slice(0, 32),
    fullName: profile.fullName.slice(0, 120),
    panMasked: pan.masked,
    panLast4: pan.last4,
    kycStatus: 'pending_review' as AgentKycStatus,
    bankAccountName: cleanHolder,
    bankAccountLast4: maskAccountNumber(cleanAcc),
    bankIfsc: cleanIfsc,
    bankVerified: false,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'agent_compliance', profile.uid), record);
    return {
      uid: profile.uid,
      agentCode: (profile.agentCode || profile.referralCode).slice(0, 32),
      fullName: profile.fullName.slice(0, 120),
      panMasked: pan.masked,
      panLast4: pan.last4,
      kycStatus: 'pending_review',
      bankAccountName: cleanHolder,
      bankAccountLast4: maskAccountNumber(cleanAcc),
      bankIfsc: cleanIfsc,
      bankVerified: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `agent_compliance/${profile.uid}`);
  }
}

export async function adminReviewAgentCompliance(params: {
  uid: string;
  kycStatus: 'verified' | 'rejected';
  bankVerified: boolean;
  adminUid: string;
  reviewNote?: string;
  tdsOverrideRatePercent?: number;
}): Promise<void> {
  const { uid, kycStatus, bankVerified, adminUid, reviewNote, tdsOverrideRatePercent } = params;
  const ref = doc(db, 'agent_compliance', uid);
  const update: Record<string, unknown> = {
    kycStatus,
    bankVerified: kycStatus === 'verified' ? bankVerified : false,
    reviewedByUid: adminUid,
    reviewedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (reviewNote !== undefined && reviewNote.trim()) {
    update.reviewNote = reviewNote.trim().slice(0, 300);
  }
  if (tdsOverrideRatePercent !== undefined && Number.isFinite(tdsOverrideRatePercent)) {
    update.tdsOverrideRatePercent = Number(Math.max(0, Math.min(30, tdsOverrideRatePercent)).toFixed(2));
  }
  try {
    await updateDoc(ref, update);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `agent_compliance/${uid}`);
  }
}

// ------------------------------------------------------------------
// 7. Read Queries (Role-Scoped, Bounded & Paginated)
// ------------------------------------------------------------------

export async function fetchUnilevelTransactions(profile: UserProfile): Promise<UnilevelTransactionRecord[]> {
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'unilevel_transactions'), limit(150))
        : query(
            collection(db, 'unilevel_transactions'),
            where('sellingAgentUid', '==', profile.uid),
            limit(100)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UnilevelTransactionRecord, 'id'>) }))
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'unilevel_transactions');
  }
}

export async function fetchUnilevelCommissions(profile: UserProfile): Promise<UnilevelCommissionRecord[]> {
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'unilevel_commissions'), limit(300))
        : query(
            collection(db, 'unilevel_commissions'),
            where('beneficiaryUid', '==', profile.uid),
            limit(200)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UnilevelCommissionRecord, 'id'>) }))
      .sort((a, b) => {
        const at = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
        const bt = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'unilevel_commissions');
  }
}

export async function fetchUnilevelCommissionsPage(params: {
  profile: UserProfile;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
}): Promise<{
  rows: UnilevelCommissionRecord[];
  nextCursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const size = Math.min(100, Math.max(5, params.pageSize ?? 25));
  try {
    const baseConstraints =
      params.profile.role === 'admin'
        ? [orderBy('createdAt', 'desc')]
        : [where('beneficiaryUid', '==', params.profile.uid), orderBy('createdAt', 'desc')];
    const snap = await getDocs(
      query(
        collection(db, 'unilevel_commissions'),
        ...baseConstraints,
        ...(params.cursor ? [startAfter(params.cursor)] : []),
        limit(size + 1)
      )
    );
    const hasMore = snap.docs.length > size;
    const slice = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: slice.map((d) => ({ id: d.id, ...(d.data() as Omit<UnilevelCommissionRecord, 'id'>) })),
      nextCursor: hasMore ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'unilevel_commissions');
  }
}
