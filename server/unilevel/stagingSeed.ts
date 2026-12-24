import type { AuthenticatedActor } from './auth.ts';
import type { UnilevelBackendService } from './service.ts';

export interface StagingSeedResult {
  alreadySeeded: boolean;
  agentsSeeded: number;
  transactionsSeeded: number;
  commissionsSeeded: number;
  refundsSeeded: number;
  complianceSeeded: number;
  summary: string;
}

const DEMO_PREFIX = 'stg_ag_';

/**
 * Idempotent 25-agent synthetic staging dataset (strictly isolated with isStaging=true).
 * Never writes to production financial collections.
 *
 * Structure:
 *  - Complete 7-node chain (stg_ag_01 -> 02 -> 03 -> 04 -> 05 -> 06 -> 07) to prove L1-L5 payouts
 *    and strict exclusion of Level 6 (stg_ag_01 earns nothing on stg_ag_07 sales).
 *  - Unlimited width direct referrals under stg_ag_01 and stg_ag_02.
 *  - Inactive/suspended agents (stg_ag_15, stg_ag_22) verifying skip-without-level-shift.
 *  - Pending, approved, simulated paid (with unique UTRs & TDS), partial refund, full cancellation,
 *    recovery_due, KYC verified/pending, and isolated Rewards Reserve entries.
 */
export async function seedSyntheticStagingData(
  service: UnilevelBackendService,
  actor: AuthenticatedActor
): Promise<StagingSeedResult> {
  // Check idempotency via sentinel transaction
  const existingTx = await service.listTransactions(actor, {
    includeStaging: true,
    pageSize: 50,
  });
  if (existingTx.rows.some((t) => t.id === 'stg_tx_chain_l6_01')) {
    const rec = await service.getReconciliation(true);
    return {
      alreadySeeded: true,
      agentsSeeded: 25,
      transactionsSeeded: rec.transactionCount,
      commissionsSeeded: rec.commissionCount,
      refundsSeeded: 2,
      complianceSeeded: 6,
      summary: 'Synthetic staging dataset is already loaded (idempotent no-op).',
    };
  }

  const agentSpecs: Array<{
    n: number;
    name: string;
    sponsorN?: number;
    status: 'active' | 'suspended';
  }> = [
    // Primary 7-level chain (01 is Level 6 upline to 07 -> excluded on 07's sale!)
    { n: 1, name: 'Arjun Reddy (Root / L6 Test)', status: 'active' },
    { n: 2, name: 'Kavya Nair', sponsorN: 1, status: 'active' },
    { n: 3, name: 'Suresh Menon', sponsorN: 2, status: 'active' },
    { n: 4, name: 'Priya Sharma', sponsorN: 3, status: 'active' },
    { n: 5, name: 'Vikram Rao', sponsorN: 4, status: 'active' },
    { n: 6, name: 'Ananya Iyer', sponsorN: 5, status: 'active' },
    { n: 7, name: 'Karthik Varma (6-Level Seller)', sponsorN: 6, status: 'active' },
    // Multiple direct referrals under Root (unlimited width)
    { n: 8, name: 'Deepak Kulkarni', sponsorN: 1, status: 'active' },
    { n: 9, name: 'Meera Krishnan', sponsorN: 1, status: 'active' },
    { n: 10, name: 'Rohan Deshmukh', sponsorN: 1, status: 'active' },
    { n: 11, name: 'Sneha Patil', sponsorN: 1, status: 'active' },
    { n: 12, name: 'Harish Gowda', sponsorN: 1, status: 'active' },
    // Direct referrals under Kavya (ag_02)
    { n: 13, name: 'Divya Chandran', sponsorN: 2, status: 'active' },
    { n: 14, name: 'Nikhil Joshi', sponsorN: 2, status: 'active' },
    // Inactive agent in chain to verify skip without shifting higher levels
    { n: 15, name: 'Mohan Babu (Inactive)', sponsorN: 2, status: 'suspended' },
    { n: 16, name: 'Swathi Pillai', sponsorN: 15, status: 'active' },
    // Branch under Deepak (ag_08)
    { n: 17, name: 'Rajesh Kumar', sponsorN: 8, status: 'active' },
    { n: 18, name: 'Lakshmi Devi', sponsorN: 8, status: 'active' },
    { n: 19, name: 'Sanjay Verma', sponsorN: 17, status: 'active' },
    // Branch under Meera (ag_09)
    { n: 20, name: 'Pooja Bhat', sponsorN: 9, status: 'active' },
    { n: 21, name: 'Tarun Kapoor', sponsorN: 9, status: 'active' },
    // Second inactive agent example
    { n: 22, name: 'Ajay Shetty (Inactive)', sponsorN: 10, status: 'suspended' },
    { n: 23, name: 'Nandini Rao', sponsorN: 10, status: 'active' },
    { n: 24, name: 'Siddharth Malhotra', sponsorN: 13, status: 'active' },
    { n: 25, name: 'Bhavna Tiwari', sponsorN: 14, status: 'active' },
  ];

  for (const spec of agentSpecs) {
    const pad = String(spec.n).padStart(2, '0');
    await service.registerOrSyncAgent(actor, {
      uid: `${DEMO_PREFIX}${pad}`,
      agentCode: `STG-${pad}`,
      fullName: spec.name,
      email: `demo.agent${pad}@staging.sampada.local`,
      role: 'agent',
      status: spec.status,
      sponsorUid: spec.sponsorN ? `${DEMO_PREFIX}${String(spec.sponsorN).padStart(2, '0')}` : undefined,
    });
  }

  // Verified KYC profiles for staging payout simulations (masked PAN/account only)
  const kycVerifiedUids = ['01', '02', '03', '04', '06', '07', '08'];
  for (const pad of kycVerifiedUids) {
    const subActor: AuthenticatedActor = {
      uid: `${DEMO_PREFIX}${pad}`,
      email: `demo.agent${pad}@staging.sampada.local`,
      displayName: `Demo Agent ${pad}`,
      emailVerified: true,
      role: 'agent',
      isAdmin: false,
      isChecker: false,
    };
    await service.submitOwnCompliance(subActor, {
      panNumber: `ABCDE${1200 + Number(pad)}F`,
      bankAccountName: `Staging Holder ${pad}`,
      bankAccountNumber: `5010002000${pad}99`,
      bankIfsc: 'HDFC0001234',
    });
    await service.reviewCompliance(actor, subActor.uid, {
      kycStatus: 'verified',
      bankVerified: true,
      reviewNote: 'Synthetic staging KYC verified',
    });
  }

  // Pending KYC sample (not yet verified)
  await service.submitOwnCompliance(
    {
      uid: `${DEMO_PREFIX}05`,
      email: 'demo.agent05@staging.sampada.local',
      displayName: 'Vikram Rao',
      emailVerified: true,
      role: 'agent',
      isAdmin: false,
      isChecker: false,
    },
    {
      panNumber: 'ABCDE1205F',
      bankAccountName: 'Vikram Rao Staging',
      bankAccountNumber: '50100020000599',
      bankIfsc: 'ICIC0000456',
    }
  );

  let commissionsSeeded = 0;

  // TX 1: Full 6-level upline test (stg_ag_07 sells; L6 stg_ag_01 MUST be excluded!)
  const tx1 = await service.registerVerifiedTransaction(actor, {
    transactionId: 'stg_tx_chain_l6_01',
    sourcePurchaseId: 'STG-PUR-1001',
    customerName: 'Ramesh Agarwal (Staging)',
    projectName: 'EDR Emerald Enclave',
    plotLabel: 'Plot E-104 · 200 sq.yd',
    propertyValue: 2600000,
    eligibleRevenueCollected: 100000, // Only collected company revenue — NOT ₹26L property value
    sellingAgentUid: `${DEMO_PREFIX}07`,
    paymentReference: 'STGREF1001',
    notes: 'Staging 6-level upline exclusion test (L6 stg_ag_01 excluded)',
    isStaging: true,
  });
  commissionsSeeded += tx1.commissions.length;

  // Approve Direct & L1, simulate payout on Direct (with bypassed MC ONLY inside isolated seed)
  const tx1Direct = tx1.commissions.find((c) => c.levelKey === 'direct')!;
  const tx1L1 = tx1.commissions.find((c) => c.levelKey === 'L1')!;
  const tx1L2 = tx1.commissions.find((c) => c.levelKey === 'L2')!;
  await service.approveCommission(actor, tx1Direct.id);
  await service.recordCommissionPayout(actor, tx1Direct.id, 'STGUTR1001A', { bypassMakerChecker: true });
  await service.approveCommission(actor, tx1L1.id);
  await service.approveCommission(actor, tx1L2.id);

  // TX 2: Inactive upline skip test (stg_ag_16 sells -> sponsor stg_ag_15 is suspended -> L2 is stg_ag_02)
  const tx2 = await service.registerVerifiedTransaction(actor, {
    transactionId: 'stg_tx_inactive_skip_02',
    sourcePurchaseId: 'STG-PUR-1002',
    customerName: 'Sunita Rao (Staging)',
    projectName: 'EDR Sovereign Ridge',
    plotLabel: 'Plot S-208 · 240 sq.yd',
    propertyValue: 4800000,
    eligibleRevenueCollected: 150000,
    sellingAgentUid: `${DEMO_PREFIX}16`,
    paymentReference: 'STGREF1002',
    notes: 'Inactive L1 sponsor skipped without shifting L2 stg_ag_02',
    isStaging: true,
  });
  commissionsSeeded += tx2.commissions.length;
  const tx2Direct = tx2.commissions.find((c) => c.levelKey === 'direct')!;
  await service.approveCommission(actor, tx2Direct.id);

  // TX 3: Partial refund + recovery_due demo (pay Direct first, then refund 40%)
  const tx3 = await service.registerVerifiedTransaction(actor, {
    transactionId: 'stg_tx_partial_refund_03',
    sourcePurchaseId: 'STG-PUR-1003',
    customerName: 'Manoj Gupta (Staging)',
    projectName: 'EDR Lotus Courtyard',
    plotLabel: 'Plot L-312 · 300 sq.yd',
    propertyValue: 7500000,
    eligibleRevenueCollected: 200000,
    sellingAgentUid: `${DEMO_PREFIX}08`,
    paymentReference: 'STGREF1003',
    notes: 'Demonstrates partial refund & paid commission recovery_due',
    isStaging: true,
  });
  commissionsSeeded += tx3.commissions.length;
  const tx3Direct = tx3.commissions.find((c) => c.levelKey === 'direct')!;
  await service.approveCommission(actor, tx3Direct.id);
  await service.recordCommissionPayout(actor, tx3Direct.id, 'STGUTR1003A', { bypassMakerChecker: true });
  await service.refundTransaction(
    actor,
    tx3.transaction.id,
    { type: 'partial', refundAmountINR: 80000, reason: 'Staging demo: buyer downsized plot (40% revenue refund)' },
    { bypassMakerChecker: true }
  );

  // TX 4: Full cancellation / reversal example
  const tx4 = await service.registerVerifiedTransaction(actor, {
    transactionId: 'stg_tx_cancelled_04',
    sourcePurchaseId: 'STG-PUR-1004',
    customerName: 'Geetha Murthy (Staging)',
    projectName: 'EDR Tirumala Meadows',
    plotLabel: 'Plot T-115 · 180 sq.yd',
    propertyValue: 1950000,
    eligibleRevenueCollected: 60000,
    sellingAgentUid: `${DEMO_PREFIX}17`,
    paymentReference: 'STGREF1004',
    notes: 'Full cancellation reversal example',
    isStaging: true,
  });
  commissionsSeeded += tx4.commissions.length;
  await service.refundTransaction(
    actor,
    tx4.transaction.id,
    { type: 'cancelled', reason: 'Staging demo: booking cancelled during verification window' },
    { bypassMakerChecker: true }
  );

  // TX 5: Active completed sale with pending approvals + Rewards Reserve entry
  const tx5 = await service.registerVerifiedTransaction(actor, {
    transactionId: 'stg_tx_pending_05',
    sourcePurchaseId: 'STG-PUR-1005',
    customerName: 'Prakash Reddy (Staging)',
    projectName: 'EDR Crestwood Greens',
    plotLabel: 'Plot C-402 · 220 sq.yd',
    propertyValue: 2200000,
    eligibleRevenueCollected: 80000,
    sellingAgentUid: `${DEMO_PREFIX}24`,
    paymentReference: 'STGREF1005',
    notes: 'Active verified revenue awaiting approval',
    isStaging: true,
  });
  commissionsSeeded += tx5.commissions.length;

  return {
    alreadySeeded: false,
    agentsSeeded: 25,
    transactionsSeeded: 5,
    commissionsSeeded,
    refundsSeeded: 2,
    complianceSeeded: 8,
    summary:
      'Loaded 25 isolated synthetic staging agents, 5 verified revenue transactions (including 6-level exclusion, inactive upline skip, partial refund recovery_due, and cancellation), KYC records, and Rewards Reserve entries.',
  };
}
