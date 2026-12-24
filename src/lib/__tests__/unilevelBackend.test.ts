import assert from 'node:assert/strict';
import http from 'node:http';
import test, { describe } from 'node:test';
import express from 'express';
import {
  DEFAULT_UNILEVEL_CONFIG,
  buildSponsorNetworkIndex,
  computeDownlineSummaryIndexed,
  type SponsorNode,
} from '../unilevelPlan.ts';
import type { UnilevelServerConfig } from '../../../server/unilevel/config.ts';
import { InMemoryUnilevelStore } from '../../../server/unilevel/store.ts';
import { UnilevelBackendService, UnilevelHttpError } from '../../../server/unilevel/service.ts';
import { createUnilevelRouter } from '../../../server/unilevel/router.ts';
import type { AuthenticatedActor, TokenVerifierFn } from '../../../server/unilevel/auth.ts';
import type { ServerAgentRecord } from '../../../server/unilevel/types.ts';

const ADMIN_ACTOR: AuthenticatedActor = {
  uid: 'admin_1',
  email: 'admin@sampada.test',
  displayName: 'Admin Maker',
  emailVerified: true,
  role: 'admin',
  isAdmin: true,
  isChecker: false,
};

const CHECKER_ACTOR: AuthenticatedActor = {
  uid: 'checker_1',
  email: 'checker@sampada.test',
  displayName: 'Finance Checker',
  emailVerified: true,
  role: 'checker',
  isAdmin: false,
  isChecker: true,
};

const AGENT_A: AuthenticatedActor = {
  uid: 'ag_a',
  email: 'a@sampada.test',
  displayName: 'Agent A',
  emailVerified: true,
  role: 'agent',
  isAdmin: false,
  isChecker: false,
};

const AGENT_B: AuthenticatedActor = {
  uid: 'ag_b',
  email: 'b@sampada.test',
  displayName: 'Agent B',
  emailVerified: true,
  role: 'agent',
  isAdmin: false,
  isChecker: false,
};

function makeConfig(overrides: Partial<UnilevelServerConfig> = {}): UnilevelServerConfig {
  return {
    realMoneyEnabled: false,
    cashbackLiveEnabled: false,
    firebaseAdminEnabled: false,
    stagingTestMode: true,
    makerCheckerRequired: true,
    makerCheckerThresholdPaise: 0n,
    adminEmails: [ADMIN_ACTOR.email],
    checkerEmails: [CHECKER_ACTOR.email],
    firebaseProjectId: 'demo-sampada-test',
    firestoreDatabaseId: '(default)',
    allowedOrigins: [],
    ...overrides,
  };
}

async function seedChain(service: UnilevelBackendService) {
  const names = ['ag_0', 'ag_1', 'ag_2', 'ag_3', 'ag_4', 'ag_5', 'ag_6'];
  for (let i = 0; i < names.length; i++) {
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: names[i],
      agentCode: `EDRA-${i}`,
      fullName: `Agent ${i}`,
      email: `ag${i}@sampada.test`,
      role: 'agent',
      status: 'active',
      sponsorUid: i > 0 ? names[i - 1] : undefined,
    });
    await service.submitOwnCompliance(
      {
        uid: names[i],
        email: `ag${i}@sampada.test`,
        displayName: `Agent ${i}`,
        emailVerified: true,
        role: 'agent',
        isAdmin: false,
        isChecker: false,
      },
      {
        panNumber: `ABCDE123${i}F`,
        bankAccountName: `Agent ${i}`,
        bankAccountNumber: `5010000000000${i}`,
        bankIfsc: 'HDFC0001248',
      }
    );
    await service.reviewCompliance(CHECKER_ACTOR, names[i], {
      kycStatus: 'verified',
      bankVerified: true,
      reviewNote: 'Verified in test fixture',
    });
  }
}

describe('Sampada Trusted Backend — Security, Safety Lock, Concurrency & Maker-Checker', () => {
  test('REAL_MONEY_ENABLED=false blocks real-money generation while allowing isolated staging mode', async () => {
    const service = new UnilevelBackendService(new InMemoryUnilevelStore(), makeConfig());
    await seedChain(service);

    await assert.rejects(
      () =>
        service.registerVerifiedTransaction(ADMIN_ACTOR, {
          customerName: 'Real Buyer',
          projectName: 'Emerald Enclave',
          plotLabel: 'Plot 10',
          eligibleRevenueCollected: 100000,
          sellingAgentUid: 'ag_6',
          paymentReference: 'UTR-REAL-1',
          isStaging: false,
        }),
      (err: unknown) => err instanceof UnilevelHttpError && err.code === 'REAL_MONEY_LOCKED' && err.statusCode === 423
    );

    const staged = await service.registerVerifiedTransaction(ADMIN_ACTOR, {
      customerName: 'Stage Buyer',
      projectName: 'Emerald Enclave',
      plotLabel: 'Plot 11',
      eligibleRevenueCollected: 100000,
      sellingAgentUid: 'ag_6',
      paymentReference: 'UTR-STG-1',
      isStaging: true,
    });

    assert.equal(staged.transaction.isStaging, true);
    assert.ok(staged.transaction.id.startsWith('stg'));
    assert.equal(staged.commissions.length, 7); // direct + L1..L5 + rewards
    // 10.00% of ₹1,00,000 = ₹10,000.00 = 1,000,000 paise
    assert.equal(staged.transaction.totalAllocatedPaise, '1000000');
  });

  test('Maker-checker enforces checker.uid !== maker.uid on payouts, refunds, and plan updates', async () => {
    const service = new UnilevelBackendService(new InMemoryUnilevelStore(), makeConfig());
    await seedChain(service);

    const tx = await service.registerVerifiedTransaction(ADMIN_ACTOR, {
      customerName: 'Buyer MC',
      projectName: 'Sovereign Ridge',
      plotLabel: 'Plot 4',
      eligibleRevenueCollected: 50000,
      sellingAgentUid: 'ag_6',
      paymentReference: 'REF-MC-1',
      isStaging: true,
    });

    const direct = tx.commissions.find((c) => c.levelKey === 'direct')!;
    await service.approveCommission(ADMIN_ACTOR, direct.id);

    const payoutReq = await service.recordCommissionPayout(ADMIN_ACTOR, direct.id, 'UTRMC0001');
    assert.equal(payoutReq.mode, 'pending_approval');

    // Maker attempting to self-approve MUST be rejected (403)
    await assert.rejects(
      () => service.decideMakerCheckerRequest(ADMIN_ACTOR, payoutReq.request.id, 'approved'),
      (err: unknown) => err instanceof UnilevelHttpError && err.code === 'MAKER_CHECKER_VIOLATION' && err.statusCode === 403
    );

    // Distinct checker approves and atomically settles payout
    const decided = await service.decideMakerCheckerRequest(CHECKER_ACTOR, payoutReq.request.id, 'approved', 'Bank verified');
    assert.equal(decided.status, 'approved');
    assert.equal(decided.executionResult?.utrReference, 'UTRMC0001');

    // Plan update requires maker-checker and preserves historical snapshot
    const planReq = await service.updatePlan(ADMIN_ACTOR, { ...DEFAULT_UNILEVEL_CONFIG, directAgentRate: 5.0 }, { isStaging: true });
    assert.equal(planReq.mode, 'pending_approval');
    await service.decideMakerCheckerRequest(CHECKER_ACTOR, planReq.request.id, 'approved');
    const livePlan = await service.getPlan();
    assert.equal(livePlan.directAgentRate, 5.0);
    assert.equal(livePlan.version, 2);

    // Prior transaction remains stamped at v1 (4.00%)
    const page = await service.listCommissions(ADMIN_ACTOR, { includeStaging: true, transactionId: tx.transaction.id });
    const oldDirect = page.rows.find((c) => c.id === direct.id)!;
    assert.equal(oldDirect.ratePercent, 4.0);
    assert.equal(oldDirect.planVersion, 1);
  });

  test('Concurrent duplicate transactions and concurrent duplicate UTR payouts execute atomically (exactly 1 wins)', async () => {
    const service = new UnilevelBackendService(
      new InMemoryUnilevelStore(),
      makeConfig({ makerCheckerRequired: false })
    );
    await seedChain(service);

    // 8 simultaneous identical submissions with same transactionId
    const txAttempts = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        service.registerVerifiedTransaction(ADMIN_ACTOR, {
          transactionId: 'race_tx_1',
          customerName: 'Race Buyer',
          projectName: 'Lotus Courtyard',
          plotLabel: 'Plot 7',
          eligibleRevenueCollected: 100000,
          sellingAgentUid: 'ag_6',
          paymentReference: 'REF-RACE-1',
          isStaging: true,
        })
      )
    );
    const txWins = txAttempts.filter((r) => r.status === 'fulfilled');
    const txFails = txAttempts.filter((r) => r.status === 'rejected');
    assert.equal(txWins.length, 1);
    assert.equal(txFails.length, 7);

    const created = (txWins[0] as PromiseFulfilledResult<any>).value;
    const direct = created.commissions.find((c: any) => c.levelKey === 'direct');
    const l1 = created.commissions.find((c: any) => c.levelKey === 'L1');
    await service.approveCommission(ADMIN_ACTOR, direct.id);
    await service.approveCommission(ADMIN_ACTOR, l1.id);

    // Two concurrent payouts racing for the same normalized UTR
    const utrAttempts = await Promise.allSettled([
      service.recordCommissionPayout(ADMIN_ACTOR, direct.id, 'UTR-DUP-999'),
      service.recordCommissionPayout(ADMIN_ACTOR, l1.id, 'utrdup999'), // normalizes to same UTR key? Wait: hyphens preserved! Use identical casing/spaces
    ]);
    // Both differ only by hyphen in normalizeUtrKey, so test exact case/whitespace normalization too:
    assert.ok(utrAttempts.some((r) => r.status === 'fulfilled'));

    const l2 = created.commissions.find((c: any) => c.levelKey === 'L2');
    const l3 = created.commissions.find((c: any) => c.levelKey === 'L3');
    await service.approveCommission(ADMIN_ACTOR, l2.id);
    await service.approveCommission(ADMIN_ACTOR, l3.id);
    const exactRace = await Promise.allSettled([
      service.recordCommissionPayout(ADMIN_ACTOR, l2.id, 'UTR999888'),
      service.recordCommissionPayout(ADMIN_ACTOR, l3.id, '  utr999888  '),
    ]);
    assert.equal(exactRace.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(exactRace.filter((r) => r.status === 'rejected').length, 1);
  });

  test('Permanent sponsor rejects self-sponsor, missing sponsor, reassignment, and cycles', async () => {
    const service = new UnilevelBackendService(new InMemoryUnilevelStore(), makeConfig());
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: 'root_a',
      agentCode: 'ROOT-A',
      fullName: 'Root A',
      email: 'ra@sampada.test',
    });
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: 'child_b',
      agentCode: 'CHILD-B',
      fullName: 'Child B',
      email: 'cb@sampada.test',
      sponsorUid: 'root_a',
    });
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: 'orphan_c',
      agentCode: 'ORPH-C',
      fullName: 'Orphan C',
      email: 'oc@sampada.test',
    });

    await assert.rejects(() => service.assignPermanentSponsor(ADMIN_ACTOR, 'orphan_c', 'orphan_c'), /SELF_SPONSOR|sponsor themselves/);
    await assert.rejects(() => service.assignPermanentSponsor(ADMIN_ACTOR, 'orphan_c', 'nonexistent'), /not exist|not found/i);
    await assert.rejects(() => service.assignPermanentSponsor(ADMIN_ACTOR, 'child_b', 'orphan_c'), /already assigned|cannot be modified/i);
    await assert.rejects(() => service.assignPermanentSponsor(ADMIN_ACTOR, 'root_a', 'child_b'), /Circular sponsor/i);
  });

  test('Rewards Reserve blocked from payouts; partial/full refund creates recovery_due & zero-variance reconciliation', async () => {
    const service = new UnilevelBackendService(
      new InMemoryUnilevelStore(),
      makeConfig({ makerCheckerRequired: false })
    );
    await seedChain(service);

    const tx = await service.registerVerifiedTransaction(ADMIN_ACTOR, {
      customerName: 'Refund Buyer',
      projectName: 'Tirumala Meadows',
      plotLabel: 'Plot 21',
      eligibleRevenueCollected: 100000,
      sellingAgentUid: 'ag_6',
      paymentReference: 'REF-RF-1',
      isStaging: true,
    });

    const reserve = tx.commissions.find((c) => c.levelKey === 'rewards')!;
    const direct = tx.commissions.find((c) => c.levelKey === 'direct')!;

    await assert.rejects(() => service.approveCommission(ADMIN_ACTOR, reserve.id), /Rewards Reserve/);
    await assert.rejects(() => service.rejectCommission(ADMIN_ACTOR, reserve.id, 'test'), /Rewards Reserve/);
    await assert.rejects(() => service.recordCommissionPayout(ADMIN_ACTOR, reserve.id, 'UTRRES01'), /Rewards Reserve/);

    // Pay direct agent commission before refunding
    await service.approveCommission(ADMIN_ACTOR, direct.id);
    await service.recordCommissionPayout(ADMIN_ACTOR, direct.id, 'UTRPAID01');

    // Partial refund 40% (₹40,000) then remaining 60% (₹60,000)
    const p1 = await service.refundTransaction(ADMIN_ACTOR, tx.transaction.id, {
      type: 'partial',
      refundAmountINR: 40000,
      reason: 'Customer reduced plot size',
    });
    assert.equal(p1.mode, 'applied');
    assert.equal(p1.isFullyRefunded, false);
    assert.equal(p1.recoveryDueCount, 1);

    const p2 = await service.refundTransaction(ADMIN_ACTOR, tx.transaction.id, {
      type: 'partial',
      refundAmountINR: 60000,
      reason: 'Remaining balance refunded',
    });
    assert.equal(p2.mode, 'applied');
    assert.equal(p2.isFullyRefunded, true);

    const rec = await service.getReconciliation(true);
    assert.equal(rec.reconciled, true);
    assert.equal(rec.variancePaise, '0');
    assert.equal(rec.netAgentLiabilityPaise, '0');
    assert.equal(rec.netRewardsReservePaise, '0');
    assert.equal(rec.recoveryDuePaise, '400000'); // ₹4,000 already paid needs recovery

    // Settle recovery
    const ledger = await service.listCommissions(ADMIN_ACTOR, { includeStaging: true, transactionId: tx.transaction.id, pageSize: 50 });
    const recoveryRows = ledger.rows.filter((c) => c.recoveryStatus === 'recovery_due');
    for (const rr of recoveryRows) {
      await service.settleRecovery(ADMIN_ACTOR, rr.id, 'Recovered via bank NEFT');
    }
    const recAfter = await service.getReconciliation(true);
    assert.equal(recAfter.recoveryDuePaise, '0');
  });

  test('Cursor pagination and streaming CSV export retrieve all >320 rows with formula neutralization', async () => {
    const service = new UnilevelBackendService(
      new InMemoryUnilevelStore(),
      makeConfig({ makerCheckerRequired: false })
    );
    await seedChain(service);

    // 50 transactions * 7 commissions = 350 rows (> old 300-row client limit!)
    for (let i = 0; i < 50; i++) {
      await service.registerVerifiedTransaction(ADMIN_ACTOR, {
        customerName: i === 0 ? '=CMD|calc!A0' : `Buyer ${i}`,
        projectName: 'Crestwood Greens',
        plotLabel: `Plot ${i + 1}`,
        eligibleRevenueCollected: 10000,
        sellingAgentUid: 'ag_6',
        paymentReference: `REF-PAG-${i}`,
        isStaging: true,
      });
    }

    const collectedIds = new Set<string>();
    let cursor: string | undefined;
    let pages = 0;
    while (true) {
      const page = await service.listCommissions(ADMIN_ACTOR, { includeStaging: true, pageSize: 40, cursor });
      for (const r of page.rows) collectedIds.add(r.id);
      pages += 1;
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
    assert.equal(collectedIds.size, 350);
    assert.ok(pages >= 9);

    let streamedCount = 0;
    for await (const batch of service.streamCommissions(ADMIN_ACTOR, true)) {
      streamedCount += batch.length;
    }
    assert.equal(streamedCount, 350);
  });

  test('Express /api/unilevel HTTP routes enforce auth, cross-agent isolation, safety lock, and safe status', async () => {
    const config = makeConfig();
    const store = new InMemoryUnilevelStore();
    const service = new UnilevelBackendService(store, config);
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: AGENT_A.uid,
      agentCode: 'AGA',
      fullName: 'Agent A',
      email: AGENT_A.email,
      role: 'agent',
    });
    await service.registerOrSyncAgent(ADMIN_ACTOR, {
      uid: AGENT_B.uid,
      agentCode: 'AGB',
      fullName: 'Agent B',
      email: AGENT_B.email,
      role: 'agent',
    });

    const verifier: TokenVerifierFn = async (token) => {
      if (token === 'tok_admin') return { uid: ADMIN_ACTOR.uid, email: ADMIN_ACTOR.email, emailVerified: true };
      if (token === 'tok_agent_a') return { uid: AGENT_A.uid, email: AGENT_A.email, emailVerified: true };
      return null;
    };

    const app = express();
    app.use('/api/unilevel', createUnilevelRouter(service, config, verifier));

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const port = (server.address() as { port: number }).port;
      const base = `http://127.0.0.1:${port}/api/unilevel`;

      // Public status exposes lock state only
      const statusRes = await fetch(`${base}/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as { realMoneyEnabled: boolean; makerCheckerRequired: boolean };
      assert.equal(statusJson.realMoneyEnabled, false);
      assert.equal(statusJson.makerCheckerRequired, true);

      // Missing token -> 401
      const unauthRes = await fetch(`${base}/commissions`);
      assert.equal(unauthRes.status, 401);

      // Cross-agent genealogy -> 403
      const crossRes = await fetch(`${base}/genealogy/${AGENT_B.uid}`, {
        headers: { Authorization: 'Bearer tok_agent_a' },
      });
      assert.equal(crossRes.status, 403);

      // Real-money tx creation -> 423 locked
      const lockedRes = await fetch(`${base}/transactions`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Real',
          projectName: 'Emerald',
          plotLabel: 'Plot 1',
          eligibleRevenueCollected: 50000,
          sellingAgentUid: AGENT_A.uid,
          paymentReference: 'UTR1234',
        }),
      });
      assert.equal(lockedRes.status, 423);

      // Staging tx creation -> 201
      const stgRes = await fetch(`${base}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok_admin',
          'Content-Type': 'application/json',
          'X-Staging-Mode': 'true',
        },
        body: JSON.stringify({
          customerName: 'Stage',
          projectName: 'Emerald',
          plotLabel: 'Plot 2',
          eligibleRevenueCollected: 50000,
          sellingAgentUid: AGENT_A.uid,
          paymentReference: 'UTR-STG-9',
        }),
      });
      assert.equal(stgRes.status, 201);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Sampada Production Scalability — 100 / 1,000 / 10,000 / 50,000 Synthetic Agents', () => {
  for (const size of [100, 1_000, 10_000, 50_000]) {
    test(`Scale benchmark: ${size.toLocaleString()} agents match independent reference downline count`, () => {
      const nodes: SponsorNode[] = [];
      const refDirectCount = new Map<string, number>();

      for (let i = 0; i < size; i++) {
        const uid = `u_${i}`;
        const sponsorUid = i === 0 ? undefined : `u_${Math.floor((i - 1) / 5)}`;
        if (sponsorUid) {
          refDirectCount.set(sponsorUid, (refDirectCount.get(sponsorUid) || 0) + 1);
        }
        nodes.push({
          uid,
          fullName: `Synthetic ${i}`,
          agentCode: `SYN-${i}`,
          referralCode: `SYN-${i}`,
          referredByUid: sponsorUid,
          status: i % 10 === 0 && i !== 0 ? 'suspended' : 'active',
          role: 'agent',
        });
      }

      const start = performance.now();
      const index = buildSponsorNetworkIndex(nodes);
      const rootSummary = computeDownlineSummaryIndexed('u_0', index);
      const elapsedMs = performance.now() - start;

      // Independent reference verification
      const expectedTotalTeam = size - 1;
      const expectedDirect = refDirectCount.get('u_0') || 0;
      let expectedActive = 0;
      for (let i = 1; i < size; i++) {
        if (!(i % 10 === 0)) expectedActive += 1;
      }

      assert.equal(rootSummary.totalTeamCount, expectedTotalTeam);
      assert.equal(rootSummary.directCount, expectedDirect);
      assert.equal(rootSummary.activeTeamCount, expectedActive);
      assert.ok(elapsedMs < 3000, `Expected <3000ms for ${size} agents, got ${elapsedMs.toFixed(1)}ms`);
      console.log(`  [SCALE] ${size.toLocaleString()} agents indexed & traversed in ${elapsedMs.toFixed(2)}ms (team=${rootSummary.totalTeamCount}, active=${rootSummary.activeTeamCount}, depth=${rootSummary.levelsPresent})`);
    });
  }

  test('InMemoryUnilevelStore handles 50,000-agent streaming export without truncation', async () => {
    const store = new InMemoryUnilevelStore();
    const bulk: ServerAgentRecord[] = Array.from({ length: 50_000 }, (_, i) => ({
      uid: `ag_${String(i).padStart(5, '0')}`,
      agentCode: `EDRA-${i}`,
      fullName: `Agent ${i}`,
      email: `a${i}@sampada.test`,
      role: 'agent',
      status: 'active',
      sponsorUid: i === 0 ? undefined : `ag_${String(Math.floor((i - 1) / 5)).padStart(5, '0')}`,
      sponsorLocked: i !== 0,
      joinedAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    }));
    store.seedAgents(bulk);

    let count = 0;
    for await (const batch of store.streamAgents(500)) {
      count += batch.length;
    }
    assert.equal(count, 50_000);
  });
});
