import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UNILEVEL_CONFIG,
  buildIdempotencyKey,
  buildPartialReversalDrafts,
  buildRateSnapshot,
  buildReversalDrafts,
  buildSponsorChain,
  buildSponsorNetworkIndex,
  calculateCommissionPaise,
  calculateTdsBreakdownPaise,
  calculateUnilevelAllocation,
  canTransitionUnilevelStatus,
  computeDownlineSummary,
  computeDownlineSummaryIndexed,
  computeMonthlyIncomeStatements,
  computeReconciliationSummary,
  getTotalConfigBps,
  maskAccountNumber,
  maskPan,
  normalizeUtrKey,
  percentToBps,
  rupeesToPaise,
  validateUnilevelConfig,
  type SponsorNode,
} from '../unilevelPlan';
import { sanitizeCsvCell } from '../finance';

function makeAgent(
  uid: string,
  fullName: string,
  referredByUid?: string,
  status: 'active' | 'suspended' = 'active'
): SponsorNode {
  return {
    uid,
    fullName,
    agentCode: `EDR-${uid.toUpperCase()}`,
    referralCode: `REF-${uid.toUpperCase()}`,
    referredByUid,
    status,
    role: 'agent',
  };
}

test('default config sums strictly to 10.00% (1000 bps)', () => {
  assert.equal(getTotalConfigBps(DEFAULT_UNILEVEL_CONFIG), 1000n);
  const validation = validateUnilevelConfig(DEFAULT_UNILEVEL_CONFIG);
  assert.equal(validation.valid, true);
  assert.equal(validation.totalRatePercent, 10);
});

test('validateUnilevelConfig rejects negative, NaN, and >100% total rates', () => {
  assert.equal(
    validateUnilevelConfig({ ...DEFAULT_UNILEVEL_CONFIG, directAgentRate: -1 }).valid,
    false
  );
  assert.equal(
    validateUnilevelConfig({ ...DEFAULT_UNILEVEL_CONFIG, level2Rate: Number.NaN }).valid,
    false
  );
  assert.equal(
    validateUnilevelConfig({
      ...DEFAULT_UNILEVEL_CONFIG,
      directAgentRate: 25,
      level1Rate: 25,
      level2Rate: 25,
      level3Rate: 25,
      level4Rate: 1,
    }).valid,
    false
  );
});

test('exact BigInt decimal precision handles tricky rupee/paise amounts without float drift', () => {
  const revPaise = rupeesToPaise('333333.33');
  assert.equal(revPaise, 33333333n);

  // 4.00% of 333333.33 = 13333.3332 -> 13333.33
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(4.0)), 1333333n);
  // 1.50% of 333333.33 = 4999.99995 -> 5000.00 (half-up)
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(1.5)), 500000n);
  // 1.00% of 333333.33 = 3333.3333 -> 3333.33
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(1.0)), 333333n);
  // 0.75% of 333333.33 = 2499.999975 -> 2500.00 (half-up)
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(0.75)), 250000n);
  // 0.50% of 333333.33 = 1666.66665 -> 1666.67 (half-up)
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(0.5)), 166667n);
  // 0.25% of 333333.33 = 833.333325 -> 833.33
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(0.25)), 83333n);
  // 2.00% of 333333.33 = 6666.6666 -> 6666.67 (half-up)
  assert.equal(calculateCommissionPaise(revPaise, percentToBps(2.0)), 666667n);

  assert.throws(() => rupeesToPaise('-100'));
  assert.equal(rupeesToPaise('-100.50', true), -10050n);
});

test('5-level sponsor chain pays Direct + L1..L5 + Rewards Reserve and excludes Level 6', () => {
  const users = new Map<string, SponsorNode>([
    ['u0', makeAgent('u0', 'Root Upline L6')],
    ['u1', makeAgent('u1', 'Sponsor A (L5)', 'u0')],
    ['u2', makeAgent('u2', 'Sponsor B (L4)', 'u1')],
    ['u3', makeAgent('u3', 'Sponsor C (L3)', 'u2')],
    ['u4', makeAgent('u4', 'Sponsor D (L2)', 'u3')],
    ['u5', makeAgent('u5', 'Sponsor E (L1)', 'u4')],
    ['u6', makeAgent('u6', 'Seller F (Direct)', 'u5')],
  ]);

  const chain = buildSponsorChain('u6', users, 5);
  assert.equal(chain.cycleDetected, false);
  assert.equal(chain.uplines.length, 5);
  assert.deepEqual(
    chain.uplines.map((u) => [u.levelKey, u.agent.uid]),
    [
      ['L1', 'u5'],
      ['L2', 'u4'],
      ['L3', 'u3'],
      ['L4', 'u2'],
      ['L5', 'u1'],
    ]
  );

  // Eligible revenue collected is ₹1,00,000.00 (property value is irrelevant and not passed)
  const result = calculateUnilevelAllocation({
    transactionId: 'tx_1001',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'u6',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
  });

  assert.equal(result.cycleDetected, false);
  assert.equal(result.generated.length, 7); // direct + L1..L5 + rewards
  assert.equal(result.totalAllocatedPaise, 1000000n); // exactly ₹10,000.00
  assert.equal(result.unallocatedPaise, 0n);

  const byKey = new Map(result.generated.map((g) => [g.levelKey, g]));
  assert.equal(byKey.get('direct')?.beneficiaryUid, 'u6');
  assert.equal(byKey.get('direct')?.commissionPaise, '400000'); // ₹4,000.00
  assert.equal(byKey.get('L1')?.commissionPaise, '150000'); // ₹1,500.00
  assert.equal(byKey.get('L2')?.commissionPaise, '100000'); // ₹1,000.00
  assert.equal(byKey.get('L3')?.commissionPaise, '75000'); // ₹750.00
  assert.equal(byKey.get('L4')?.commissionPaise, '50000'); // ₹500.00
  assert.equal(byKey.get('L5')?.commissionPaise, '25000'); // ₹250.00
  assert.equal(byKey.get('rewards')?.commissionPaise, '200000'); // ₹2,000.00
  assert.equal(
    result.generated.some((g) => g.beneficiaryUid === 'u0'),
    false
  );
});

test('unlimited direct width and downline summary count accurately', () => {
  const nodes: SponsorNode[] = [makeAgent('root', 'Root Sponsor')];
  for (let i = 1; i <= 12; i++) {
    nodes.push(makeAgent(`d${i}`, `Direct ${i}`, 'root', i <= 10 ? 'active' : 'suspended'));
  }
  nodes.push(makeAgent('sub1', 'Sub Level 2', 'd1', 'active'));
  nodes.push(makeAgent('sub2', 'Sub Level 3', 'sub1', 'active'));

  const summary = computeDownlineSummary('root', nodes);
  assert.equal(summary.directCount, 12);
  assert.equal(summary.totalTeamCount, 14);
  assert.equal(summary.activeTeamCount, 12);
  assert.equal(summary.levelsPresent, 3);
});

test('cycle detection and self-sponsorship protection prevent infinite loops', () => {
  const cyclicUsers = new Map<string, SponsorNode>([
    ['a', makeAgent('a', 'Agent A', 'b')],
    ['b', makeAgent('b', 'Agent B', 'a')],
    ['self', makeAgent('self', 'Self Sponsored', 'self')],
  ]);

  const cycleRes = buildSponsorChain('a', cyclicUsers, 5);
  assert.equal(cycleRes.cycleDetected, true);
  assert.equal(cycleRes.uplines.length, 1);

  const selfRes = buildSponsorChain('self', cyclicUsers, 5);
  assert.equal(selfRes.cycleDetected, true);
  assert.equal(selfRes.uplines.length, 0);
});

test('inactive/suspended upline is skipped without shifting higher sponsor levels', () => {
  const users = new Map<string, SponsorNode>([
    ['l2', makeAgent('l2', 'Active L2', undefined, 'active')],
    ['l1', makeAgent('l1', 'Suspended L1', 'l2', 'suspended')],
    ['seller', makeAgent('seller', 'Seller', 'l1', 'active')],
  ]);

  const result = calculateUnilevelAllocation({
    transactionId: 'tx_inactive',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
  });

  const byKey = new Map(result.generated.map((g) => [g.levelKey, g]));
  assert.equal(byKey.has('L1'), false);
  assert.equal(byKey.get('L2')?.beneficiaryUid, 'l2');
  assert.equal(byKey.get('L2')?.commissionPaise, '100000'); // L2 stays 1.00%, never bumped to L1 1.50%
  assert.equal(result.unallocatedPaise, 300000n); // L1 (1.50%) + L3..L5 (0.75%+0.50%+0.25%=1.50%) = 3.00%
});

test('incomplete transaction or deactivated plan generates zero commissions', () => {
  const users = new Map<string, SponsorNode>([['seller', makeAgent('seller', 'Seller')]]);

  const incomplete = calculateUnilevelAllocation({
    transactionId: 'tx_pending',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: false,
  });
  assert.equal(incomplete.generated.length, 0);

  const paused = calculateUnilevelAllocation({
    transactionId: 'tx_paused',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: { ...DEFAULT_UNILEVEL_CONFIG, planActive: false },
    transactionCompleted: true,
  });
  assert.equal(paused.generated.length, 0);

  const zeroRev = calculateUnilevelAllocation({
    transactionId: 'tx_zero',
    eligibleRevenueINR: 0,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
  });
  assert.equal(zeroRev.generated.length, 0);
});

test('duplicate prevention blocks re-generation via deterministic idempotency keys', () => {
  const users = new Map<string, SponsorNode>([
    ['s1', makeAgent('s1', 'Sponsor 1')],
    ['seller', makeAgent('seller', 'Seller', 's1')],
  ]);

  const first = calculateUnilevelAllocation({
    transactionId: 'tx_dup_1',
    eligibleRevenueINR: 50000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
  });
  assert.equal(first.generated.length, 3); // direct, L1, rewards

  const existingIds = new Set(first.generated.map((g) => g.idempotencyKey));
  assert.ok(existingIds.has(buildIdempotencyKey('tx_dup_1', 'direct')));

  const second = calculateUnilevelAllocation({
    transactionId: 'tx_dup_1',
    eligibleRevenueINR: 50000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
    existingIds,
  });
  assert.equal(second.generated.length, 0);
  assert.ok(second.skipped.some((s) => s.reason.includes('Duplicate blocked')));
});

test('refund/cancellation creates exact negative reversal drafts and skips rejected/reversed rows', () => {
  const drafts = buildReversalDrafts(
    [
      {
        id: 'ul_tx1_direct',
        levelKey: 'direct',
        level: 0,
        levelLabel: 'Direct Selling Agent',
        beneficiaryUid: 'u1',
        beneficiaryAgentCode: 'EDR-U1',
        beneficiaryName: 'Seller',
        eligibleRevenuePaise: '10000000',
        eligibleRevenueAmount: 100000,
        rateBps: 400,
        ratePercent: 4,
        commissionPaise: '400000',
        commissionAmount: 4000,
        status: 'paid',
      },
      {
        id: 'ul_tx1_L1',
        levelKey: 'L1',
        level: 1,
        levelLabel: 'Level 1 Upline',
        beneficiaryUid: 'u2',
        beneficiaryAgentCode: 'EDR-U2',
        beneficiaryName: 'Sponsor',
        eligibleRevenuePaise: '10000000',
        eligibleRevenueAmount: 100000,
        rateBps: 150,
        ratePercent: 1.5,
        commissionPaise: '150000',
        commissionAmount: 1500,
        status: 'rejected',
      },
      {
        id: 'ul_tx1_L2',
        levelKey: 'L2',
        level: 2,
        levelLabel: 'Level 2 Upline',
        beneficiaryUid: 'u3',
        beneficiaryAgentCode: 'EDR-U3',
        beneficiaryName: 'Sponsor 2',
        eligibleRevenuePaise: '10000000',
        eligibleRevenueAmount: 100000,
        rateBps: 100,
        ratePercent: 1,
        commissionPaise: '100000',
        commissionAmount: 1000,
        status: 'pending',
      },
    ],
    'Customer cancelled agreement',
    new Set(['ul_tx1_L2'])
  );

  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].id, 'rev_ul_tx1_direct');
  assert.equal(drafts[0].commissionPaise, '-400000');
  assert.equal(drafts[0].commissionAmount, -4000);
  assert.equal(drafts[0].reason, 'Customer cancelled agreement');
});

test('payout status transition machine blocks invalid transitions and double-pay', () => {
  assert.equal(canTransitionUnilevelStatus('pending', 'approved'), true);
  assert.equal(canTransitionUnilevelStatus('pending', 'rejected'), true);
  assert.equal(canTransitionUnilevelStatus('pending', 'paid'), false); // Must be approved first
  assert.equal(canTransitionUnilevelStatus('approved', 'paid'), true);
  assert.equal(canTransitionUnilevelStatus('paid', 'paid'), false); // Blocks double-pay
  assert.equal(canTransitionUnilevelStatus('paid', 'reversed'), true); // Refund reversal allowed
  assert.equal(canTransitionUnilevelStatus('rejected', 'approved'), false);
  assert.equal(canTransitionUnilevelStatus('reversed', 'paid'), false);
});

test('missing and invalid sponsor IDs stop cleanly without error or shifting levels', () => {
  const users = new Map<string, SponsorNode>([
    ['seller', makeAgent('seller', 'Seller', 'ghost_nonexistent_sponsor')],
  ]);
  const chain = buildSponsorChain('seller', users, 5);
  assert.equal(chain.cycleDetected, false);
  assert.equal(chain.uplines.length, 0);

  const alloc = calculateUnilevelAllocation({
    transactionId: 'tx_missing_sponsor',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: DEFAULT_UNILEVEL_CONFIG,
    transactionCompleted: true,
  });
  // Direct (4%) + Rewards Reserve (2%) only = 6%
  assert.equal(alloc.generated.length, 2);
  assert.equal(alloc.totalAllocatedPaise, 600000n);
  assert.equal(alloc.unallocatedPaise, 400000n);
});

test('unlimited direct referrals: 500 direct agents under a single sponsor', () => {
  const nodes: SponsorNode[] = [makeAgent('hub', 'Master Sponsor')];
  for (let i = 1; i <= 500; i++) {
    nodes.push(makeAgent(`dir_${i}`, `Direct Agent ${i}`, 'hub', 'active'));
  }
  const index = buildSponsorNetworkIndex(nodes);
  const summary = computeDownlineSummaryIndexed('hub', index);
  assert.equal(summary.directCount, 500);
  assert.equal(summary.totalTeamCount, 500);
  assert.equal(summary.activeTeamCount, 500);
  assert.equal(summary.levelsPresent, 1);
});

test('rate versioning snapshots isolate historical v1 transactions from future v2 changes', () => {
  const users = new Map<string, SponsorNode>([
    ['l1', makeAgent('l1', 'Sponsor L1')],
    ['seller', makeAgent('seller', 'Seller', 'l1')],
  ]);

  const v1Config = { ...DEFAULT_UNILEVEL_CONFIG, version: 1, directAgentRate: 4.0, level1Rate: 1.5 };
  const v2Config = { ...DEFAULT_UNILEVEL_CONFIG, version: 2, directAgentRate: 5.0, level1Rate: 2.0 };

  const tx1 = calculateUnilevelAllocation({
    transactionId: 'tx_v1',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: v1Config,
    transactionCompleted: true,
  });
  const tx2 = calculateUnilevelAllocation({
    transactionId: 'tx_v2',
    eligibleRevenueINR: 100000,
    sellingAgentUid: 'seller',
    usersByUid: users,
    config: v2Config,
    transactionCompleted: true,
  });

  const v1Direct = tx1.generated.find((g) => g.levelKey === 'direct')!;
  const v2Direct = tx2.generated.find((g) => g.levelKey === 'direct')!;

  assert.equal(v1Direct.planVersion, 1);
  assert.equal(v1Direct.rateSnapshot.directBps, 400);
  assert.equal(v1Direct.commissionPaise, '400000');

  assert.equal(v2Direct.planVersion, 2);
  assert.equal(v2Direct.rateSnapshot.directBps, 500);
  assert.equal(v2Direct.commissionPaise, '500000');

  // Verify snapshot object matches config independently
  assert.equal(buildRateSnapshot(v1Config).directBps, 400);
  assert.equal(buildRateSnapshot(v2Config).directBps, 500);
});

test('partial refunds, cumulative reversals, over-refund cap, and already-paid recovery_due', () => {
  const originalRow = {
    id: 'ul_txp_direct',
    levelKey: 'direct' as const,
    level: 0 as const,
    levelLabel: 'Direct Selling Agent',
    beneficiaryUid: 'seller',
    beneficiaryAgentCode: 'EDR-SELLER',
    beneficiaryName: 'Seller',
    eligibleRevenuePaise: '10000000', // ₹1,00,000
    eligibleRevenueAmount: 100000,
    rateBps: 400,
    ratePercent: 4,
    commissionPaise: '400000', // ₹4,000
    commissionAmount: 4000,
    status: 'paid' as const,
    isReversal: false,
  };
  const reserveRow = {
    id: 'ul_txp_rewards',
    levelKey: 'rewards' as const,
    level: -1 as const,
    levelLabel: 'Rewards Reserve',
    beneficiaryUid: 'REWARDS_RESERVE',
    beneficiaryAgentCode: 'REWARDS-POOL',
    beneficiaryName: 'Rewards Reserve Pool',
    eligibleRevenuePaise: '10000000',
    eligibleRevenueAmount: 100000,
    rateBps: 200,
    ratePercent: 2,
    commissionPaise: '200000',
    commissionAmount: 2000,
    status: 'pending' as const,
    isReversal: false,
  };

  // First partial refund: ₹40,000 of ₹1,00,000
  const p1 = buildPartialReversalDrafts({
    allTransactionRows: [originalRow, reserveRow],
    refundAmountPaise: 4000000n,
    originalRevenuePaise: 10000000n,
    priorRefundedPaise: 0n,
    sequenceNumber: 1,
    reason: 'Partial cancellation 1',
  });
  assert.equal(p1.error, undefined);
  assert.equal(p1.isFullyRefunded, false);
  const p1Direct = p1.drafts.find((d) => d.levelKey === 'direct')!;
  const p1Reserve = p1.drafts.find((d) => d.levelKey === 'rewards')!;
  assert.equal(p1Direct.commissionPaise, '-160000'); // -₹1,600
  assert.equal(p1Direct.recoveryStatus, 'recovery_due'); // Already paid agent -> recovery_due
  assert.equal(p1Direct.recoveryBalancePaise, '160000');
  assert.equal(p1Reserve.commissionPaise, '-80000'); // -₹800
  assert.equal(p1Reserve.recoveryStatus, 'not_applicable'); // Reserve pool never flagged recovery_due

  // Attempt over-refund: ₹70,000 when only ₹60,000 remains
  const over = buildPartialReversalDrafts({
    allTransactionRows: [originalRow, reserveRow],
    refundAmountPaise: 7000000n,
    originalRevenuePaise: 10000000n,
    priorRefundedPaise: p1.nextRefundedPaise,
    sequenceNumber: 2,
    reason: 'Too big',
  });
  assert.ok(over.error?.includes('exceeds remaining'));
  assert.equal(over.drafts.length, 0);

  // Final partial refund: remaining ₹60,000 clears exact remainder to ₹0 net
  const priorRows = [
    originalRow,
    reserveRow,
    ...p1.drafts.map((d) => ({ ...d, status: 'reversed' as const, isReversal: true })),
  ];
  const p2 = buildPartialReversalDrafts({
    allTransactionRows: priorRows,
    refundAmountPaise: 6000000n,
    originalRevenuePaise: 10000000n,
    priorRefundedPaise: p1.nextRefundedPaise,
    sequenceNumber: 2,
    reason: 'Final refund balance',
  });
  assert.equal(p2.isFullyRefunded, true);
  assert.equal(p2.drafts.find((d) => d.levelKey === 'direct')!.commissionPaise, '-240000');
});

test('UTR normalization prevents spacing/case/punctuation duplicate bypass', () => {
  assert.equal(normalizeUtrKey('  hdfc 0012-ab_34 '), 'HDFC0012AB34');
  assert.equal(normalizeUtrKey('HDFC0012-AB34'), normalizeUtrKey('hdfc0012ab34'));
  assert.equal(normalizeUtrKey('HDFC_0012 AB-34'), normalizeUtrKey('hdfc0012ab34'));
});

test('TDS BigInt breakdown maintains exact gross = tds + net invariant', () => {
  const tds5 = calculateTdsBreakdownPaise(333333n, 500n); // 5.00% of ₹3,333.33
  assert.equal(tds5.grossPaise, 333333n);
  assert.equal(tds5.tdsPaise, 16667n); // half-up
  assert.equal(tds5.netPayablePaise, 316666n);
  assert.equal(tds5.tdsPaise + tds5.netPayablePaise, tds5.grossPaise);

  const tds0 = calculateTdsBreakdownPaise(400000n, 0n);
  assert.equal(tds0.tdsPaise, 0n);
  assert.equal(tds0.netPayablePaise, 400000n);

  // Out-of-range >30% safely ignored
  const tdsBad = calculateTdsBreakdownPaise(400000n, 5000n);
  assert.equal(tdsBad.tdsPaise, 0n);
});

test('reconciliation separates Rewards Reserve strictly and verifies zero variance', () => {
  const rec = computeReconciliationSummary(
    [
      { status: 'completed', eligibleRevenuePaise: '10000000', totalAllocatedPaise: '1000000' },
      { status: 'partially_refunded', eligibleRevenuePaise: '10000000', refundedRevenuePaise: '4000000', totalAllocatedPaise: '1000000' },
    ],
    [
      { levelKey: 'direct', status: 'paid', isReversal: false, commissionPaise: '400000', tdsPaise: '20000', netPayablePaise: '380000' },
      { levelKey: 'L1', status: 'approved', isReversal: false, commissionPaise: '150000' },
      { levelKey: 'L2', status: 'pending', isReversal: false, commissionPaise: '100000' },
      { levelKey: 'L3', status: 'rejected', isReversal: false, commissionPaise: '75000' },
      { levelKey: 'rewards', status: 'pending', isReversal: false, commissionPaise: '200000' },
      { levelKey: 'direct', status: 'reversed', isReversal: true, commissionPaise: '-160000', recoveryStatus: 'recovery_due', recoveryBalancePaise: '160000' },
      { levelKey: 'rewards', status: 'reversed', isReversal: true, commissionPaise: '-80000', recoveryStatus: 'not_applicable', recoveryBalancePaise: '0' },
    ]
  );

  assert.equal(rec.grossCollectedRevenuePaise, 20000000n);
  assert.equal(rec.refundedRevenuePaise, 4000000n);
  assert.equal(rec.netRevenuePaise, 16000000n);
  assert.equal(rec.paidGrossPaise, 400000n);
  assert.equal(rec.totalTdsWithheldPaise, 20000n);
  assert.equal(rec.paidNetPaise, 380000n);
  assert.equal(rec.netRewardsReservePaise, 120000n); // ₹2,000 - ₹800 = ₹1,200 (separate)
  assert.equal(rec.netAgentLiabilityPaise, 490000n); // ₹4,000 + ₹1,500 + ₹1,000 - ₹1,600 = ₹4,900
  assert.equal(rec.recoveryDuePaise, 160000n);
  assert.equal(rec.variancePaise, 0n);
  assert.equal(rec.reconciled, true);
});

test('monthly income statements exclude Rewards Reserve and rejected rows', () => {
  const statements = computeMonthlyIncomeStatements([
    { levelKey: 'direct', status: 'paid', isReversal: false, commissionPaise: '400000', tdsPaise: '20000', netPayablePaise: '380000', payoutBatchMonth: '2026-12' },
    { levelKey: 'L1', status: 'paid', isReversal: false, commissionPaise: '150000', tdsPaise: '7500', netPayablePaise: '142500', payoutBatchMonth: '2026-12' },
    { levelKey: 'rewards', status: 'pending', isReversal: false, commissionPaise: '200000', payoutBatchMonth: '2026-12' },
    { levelKey: 'L2', status: 'rejected', isReversal: false, commissionPaise: '100000', payoutBatchMonth: '2026-12' },
    { levelKey: 'direct', status: 'reversed', isReversal: true, commissionPaise: '-50000', reversedAt: '2026-12-15T00:00:00Z' },
  ]);
  assert.equal(statements.length, 1);
  assert.equal(statements[0].month, '2026-12');
  assert.equal(statements[0].directPaise, 400000n);
  assert.equal(statements[0].uplinePaise, 150000n);
  assert.equal(statements[0].reversalsPaise, -50000n);
  assert.equal(statements[0].grossTotalPaise, 500000n);
  assert.equal(statements[0].tdsWithheldPaise, 27500n);
  assert.equal(statements[0].netPaidPaise, 522500n);
});

test('sanitizeCsvCell neutralizes spreadsheet formula injection while preserving numbers', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A10)'), "'=SUM(A1:A10)");
  assert.equal(sanitizeCsvCell('+cmd|"/C calc"!A0'), "'+cmd|\"/C calc\"!A0".replace(/"/g, '""').replace(/^/, '"').replace(/$/, '"'));
  assert.equal(sanitizeCsvCell('-100'), "'-100");
  assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell(-4000), '-4000'); // Real numeric negative preserved
  assert.equal(sanitizeCsvCell('Safe Name'), 'Safe Name');
});

test('PAN and account number masking hides sensitive digits', () => {
  const pan = maskPan('abcde1234f');
  assert.equal(pan.masked, 'XXXXXX234F');
  assert.equal(pan.last4, '234F');
  assert.equal(maskAccountNumber('12345678901234'), '1234');
});

test('scale benchmark: 100, 1,000, and 10,000 agent sponsor trees compute accurately and fast', () => {
  for (const size of [100, 1000, 10000]) {
    const t0 = performance.now();
    const nodes: SponsorNode[] = [makeAgent('a0', 'Root Agent 0')];
    for (let i = 1; i < size; i++) {
      // Fan-out of 5 creates realistic multi-level wide Unilevel trees
      const sponsorIdx = Math.floor((i - 1) / 5);
      nodes.push(makeAgent(`a${i}`, `Agent ${i}`, `a${sponsorIdx}`, 'active'));
    }
    const index = buildSponsorNetworkIndex(nodes);
    const summary = computeDownlineSummaryIndexed('a0', index);

    // Pick the deepest leaf and compute full 5-level allocation
    const leafUid = `a${size - 1}`;
    const alloc = calculateUnilevelAllocation({
      transactionId: `tx_scale_${size}`,
      eligibleRevenueINR: 250000,
      sellingAgentUid: leafUid,
      usersByUid: index.byUid,
      config: DEFAULT_UNILEVEL_CONFIG,
      transactionCompleted: true,
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(summary.totalTeamCount, size - 1);
    assert.ok(alloc.generated.length >= 4 && alloc.generated.length <= 7);
    assert.ok(elapsedMs < 2000, `Scale test for ${size} agents took too long: ${elapsedMs.toFixed(1)}ms`);
    console.log(`[SCALE] ${size} agents -> downline=${summary.totalTeamCount}, levels=${summary.levelsPresent}, allocRows=${alloc.generated.length}, elapsed=${elapsedMs.toFixed(2)}ms`);
  }
});
