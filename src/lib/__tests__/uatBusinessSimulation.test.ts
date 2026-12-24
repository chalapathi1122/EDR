import assert from 'node:assert/strict';
import http from 'node:http';
import test, { describe } from 'node:test';
import express from 'express';
import { createUnilevelRouter } from '../../../server/unilevel/router.ts';
import type { AuthenticatedActor, TokenVerifierFn } from '../../../server/unilevel/auth.ts';
import type { UnilevelServerConfig } from '../../../server/unilevel/config.ts';
import { UnilevelBackendService } from '../../../server/unilevel/service.ts';
import { InMemoryUnilevelStore } from '../../../server/unilevel/store.ts';
import { buildUatDatasetManifest, seedFullUatDataset } from '../../../server/unilevel/uatDataset.ts';
import {
  DEFAULT_UNILEVEL_CONFIG,
  calculateUnilevelAllocation,
  paiseToRupees,
  type SponsorNode,
} from '../unilevelPlan.ts';

function makeConfig(overrides: Partial<UnilevelServerConfig> = {}): UnilevelServerConfig {
  return {
    realMoneyEnabled: false,
    cashbackLiveEnabled: false,
    firebaseAdminEnabled: false,
    stagingTestMode: true,
    makerCheckerRequired: true,
    makerCheckerThresholdPaise: 0n,
    firebaseProjectId: 'demo-sampada-uat',
    firestoreDatabaseId: 'uat-in-memory',
    adminEmails: ['admin@uat.sampada.local'],
    checkerEmails: ['checker@uat.sampada.local'],
    allowedOrigins: [],
    ...overrides,
  };
}

function makeActor(uid: string, email: string, role: 'admin' | 'checker' | 'agent' | 'customer'): AuthenticatedActor {
  return {
    uid,
    email,
    displayName: `${role.toUpperCase()} ${uid}`,
    emailVerified: true,
    role: role === 'checker' ? 'admin' : role,
    isAdmin: role === 'admin',
    isChecker: role === 'checker',
  };
}

const ADMIN = makeActor('uat_admin_1', 'admin@uat.sampada.local', 'admin');
const CHECKER = makeActor('uat_checker_1', 'checker@uat.sampada.local', 'checker');
const CUSTOMER = makeActor('uat_cust_lifecycle', 'customer@uat.sampada.local', 'customer');

function makeTokenVerifier(
  tokens: Record<string, Awaited<ReturnType<TokenVerifierFn>>>
): TokenVerifierFn {
  return async (token: string) => {
    const claims = tokens[token];
    if (!claims) throw new Error('Invalid token');
    return claims;
  };
}

describe('EDR Groups — Phase 1, 2 & 3 Business UAT & Financial Stress Testing', () => {
  test('Phase 1: Isolated 100-agent staging dataset meets exact counts, deep chains, statuses, KYC mix & idempotency', async () => {
    const store = new InMemoryUnilevelStore();
    const service = new UnilevelBackendService(store, makeConfig());

    const manifest = buildUatDatasetManifest();
    assert.equal(manifest.counts.agents, 100);
    assert.equal(manifest.counts.customers, 50);
    assert.equal(manifest.counts.projects, 10);
    assert.equal(manifest.counts.plots, 100);
    assert.equal(manifest.counts.transactions, 50);
    assert.ok(manifest.counts.activeAgents > 0, 'Must include active agents');
    assert.ok(manifest.counts.inactiveAgents > 0, 'Must include inactive agents');
    assert.ok(manifest.counts.suspendedAgents > 0, 'Must include suspended agents');
    assert.ok(manifest.counts.kycVerified > 0, 'Must include verified KYC records');
    assert.ok(manifest.counts.kycRejected > 0, 'Must include rejected KYC records');
    assert.ok(manifest.counts.maxChainDepth > 5, `Sponsor chain depth (${manifest.counts.maxChainDepth}) must exceed 5 levels`);

    // Seed first time
    const first = await seedFullUatDataset(service, ADMIN);
    assert.equal(first.alreadySeeded, false);
    assert.equal(first.seededTransactions, 50);
    assert.ok(first.seededPayouts >= 20, `Expected >= 20 simulated payouts, got ${first.seededPayouts}`);
    assert.ok(first.seededRefunds >= 5, `Expected >= 5 partial refunds, got ${first.seededRefunds}`);
    assert.ok(first.seededCancellations >= 3, `Expected >= 3 cancellations, got ${first.seededCancellations}`);
    assert.ok(first.seededRecoveriesSettled >= 2, `Expected >= 2 settled recoveries, got ${first.seededRecoveriesSettled}`);
    assert.ok(first.seededRejections >= 3, `Expected >= 3 rejected commissions, got ${first.seededRejections}`);

    const recAfterFirst = await service.getReconciliation(true);
    assert.equal(recAfterFirst.transactionCount, 50);
    assert.equal(recAfterFirst.variancePaise, '0', 'Variance after 50-tx UAT dataset must be exact 0 paise');
    assert.equal(recAfterFirst.reconciled, true);

    // Verify Level 6, 7, 8 strictly excluded on TX 1 (uat_ag_009 selling at depth 8)
    const tx1Ledger = await service.listCommissions(ADMIN, {
      transactionId: 'stg_uat_tx_001',
      includeStaging: true,
      pageSize: 50,
    });
    const byLevel = new Map(tx1Ledger.rows.map((c) => [c.levelKey, c]));
    assert.equal(byLevel.get('direct')?.commissionPaise, '400000'); // 4.00% of ₹1,00,000
    assert.equal(byLevel.get('L1')?.commissionPaise, '150000');     // 1.50%
    assert.equal(byLevel.get('L2')?.commissionPaise, '100000');     // 1.00%
    assert.equal(byLevel.get('L3')?.commissionPaise, '75000');      // 0.75%
    assert.equal(byLevel.get('L4')?.commissionPaise, '50000');      // 0.50%
    assert.equal(byLevel.get('L5')?.commissionPaise, '25000');      // 0.25%
    assert.equal(byLevel.get('rewards')?.commissionPaise, '200000');// 2.00%
    assert.equal(tx1Ledger.rows.some((c) => ['uat_ag_001', 'uat_ag_002', 'uat_ag_003'].includes(c.beneficiaryUid)), false, 'L6-L8 must NEVER receive commission');

    // Verify inactive sponsor (TX 3: uat_ag_056 inactive) and suspended sponsor (TX 4: uat_ag_061 suspended) are skipped without level shift
    const tx3Ledger = await service.listCommissions(ADMIN, { transactionId: 'stg_uat_tx_003', includeStaging: true, pageSize: 50 });
    assert.equal(tx3Ledger.rows.some((c) => c.beneficiaryUid === 'uat_ag_056'), false, 'Inactive sponsor must be skipped');
    assert.equal(tx3Ledger.rows.find((c) => c.beneficiaryUid === 'uat_ag_011')?.levelKey, 'L2', 'Higher upline must stay at L2 (no level shift)');

    const tx4Ledger = await service.listCommissions(ADMIN, { transactionId: 'stg_uat_tx_004', includeStaging: true, pageSize: 50 });
    assert.equal(tx4Ledger.rows.some((c) => c.beneficiaryUid === 'uat_ag_061'), false, 'Suspended sponsor must be skipped');
    assert.equal(tx4Ledger.rows.find((c) => c.beneficiaryUid === 'uat_ag_012')?.levelKey, 'L2', 'Higher upline must stay at L2 (no level shift)');

    // Verify idempotency: running seed a second time is a safe no-op
    const second = await seedFullUatDataset(service, ADMIN);
    assert.equal(second.alreadySeeded, true);
    const recAfterSecond = await service.getReconciliation(true);
    assert.equal(recAfterSecond.transactionCount, 50);
    assert.equal(recAfterSecond.commissionCount, recAfterFirst.commissionCount);

    console.log(
      '\n[UAT RECONCILIATION EVIDENCE — 100 Agents / 50 Transactions]\n' +
        JSON.stringify(
          {
            agents: manifest.counts.agents,
            active: manifest.counts.activeAgents,
            inactive: manifest.counts.inactiveAgents,
            suspended: manifest.counts.suspendedAgents,
            kycVerified: manifest.counts.kycVerified,
            kycRejected: manifest.counts.kycRejected,
            maxChainDepth: manifest.counts.maxChainDepth,
            customers: manifest.counts.customers,
            projects: manifest.counts.projects,
            plots: manifest.counts.plots,
            transactions: recAfterFirst.transactionCount,
            ledgerRows: recAfterFirst.commissionCount,
            grossCollectedINR: paiseToRupees(BigInt(recAfterFirst.grossCollectedRevenuePaise)).toFixed(2),
            refundedRevenueINR: paiseToRupees(BigInt(recAfterFirst.refundedRevenuePaise)).toFixed(2),
            netRevenueINR: paiseToRupees(BigInt(recAfterFirst.netRevenuePaise)).toFixed(2),
            grossAgentCommINR: paiseToRupees(BigInt(recAfterFirst.grossAgentCommissionPaise)).toFixed(2),
            grossRewardsReserveINR: paiseToRupees(BigInt(recAfterFirst.grossRewardsReservePaise)).toFixed(2),
            paidGrossINR: paiseToRupees(BigInt(recAfterFirst.paidGrossPaise)).toFixed(2),
            tdsWithheldINR: paiseToRupees(BigInt(recAfterFirst.totalTdsWithheldPaise)).toFixed(2),
            paidNetINR: paiseToRupees(BigInt(recAfterFirst.paidNetPaise)).toFixed(2),
            recoveryDueINR: paiseToRupees(BigInt(recAfterFirst.recoveryDuePaise)).toFixed(2),
            variancePaise: recAfterFirst.variancePaise,
            reconciled: recAfterFirst.reconciled,
          },
          null,
          2
        )
    );
  });

  test('Phase 2: Full lifecycle + independent Admin, Checker, Agent & Customer portal boundaries over HTTP', async () => {
    const store = new InMemoryUnilevelStore();
    const config = makeConfig();
    const service = new UnilevelBackendService(store, config);

    const tokenVerifier = makeTokenVerifier({
      'tok-admin': { uid: ADMIN.uid, email: ADMIN.email, emailVerified: true, name: 'Admin' },
      'tok-checker': { uid: CHECKER.uid, email: CHECKER.email, emailVerified: true, name: 'Checker' },
      'tok-agent-a': { uid: 'lc_ag_a', email: 'ag.a@uat.sampada.local', emailVerified: true, name: 'Agent A' },
      'tok-agent-b': { uid: 'lc_ag_b', email: 'ag.b@uat.sampada.local', emailVerified: true, name: 'Agent B' },
      'tok-customer': { uid: CUSTOMER.uid, email: CUSTOMER.email, emailVerified: true, name: 'Customer' },
    });

    const app = express();
    app.use('/api/unilevel', createUnilevelRouter(service, config, tokenVerifier));
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}/api/unilevel`;

    async function api(method: string, route: string, token?: string, body?: unknown) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${base}${route}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      return { status: res.status, json };
    }

    try {
      // 0. Public status locks live financial operations
      const st = await api('GET', '/status');
      assert.equal(st.status, 200);
      assert.equal(st.json.realMoneyEnabled, false);
      assert.equal(st.json.cashbackLiveEnabled, false);

      // 1. Unauthenticated blocked
      assert.equal((await api('GET', '/agents')).status, 401);

      // 2. Onboarding -> activation -> permanent sponsor assignment
      const onbA = await api('POST', '/agents', 'tok-admin', {
        uid: 'lc_ag_a',
        agentCode: 'LC-A',
        fullName: 'Lifecycle Leader A',
        email: 'ag.a@uat.sampada.local',
        role: 'agent',
        status: 'active',
      });
      assert.equal(onbA.status, 201);

      const onbB = await api('POST', '/agents', 'tok-admin', {
        uid: 'lc_ag_b',
        agentCode: 'LC-B',
        fullName: 'Lifecycle Seller B',
        email: 'ag.b@uat.sampada.local',
        role: 'agent',
        status: 'active',
      });
      assert.equal(onbB.status, 201);

      const sp = await api('POST', '/agents/lc_ag_b/sponsor', 'tok-admin', { sponsorUid: 'lc_ag_a' });
      assert.equal(sp.status, 200);
      assert.equal(sp.json.sponsorLocked, true);

      // Re-assigning locked sponsor must fail
      const spRe = await api('POST', '/agents/lc_ag_b/sponsor', 'tok-admin', { sponsorUid: 'lc_ag_a' });
      assert.equal(spRe.status, 409);

      // 3. Agent B submits KYC -> Checker verifies
      const kycSub = await api('POST', '/compliance/submit', 'tok-agent-b', {
        panNumber: 'ABCDE4321F',
        bankAccountName: 'Lifecycle Seller B',
        bankAccountNumber: '50100999888777',
        bankIfsc: 'HDFC0000123',
      });
      assert.equal(kycSub.status, 201);
      const kycRev = await api('POST', '/compliance/lc_ag_b/review', 'tok-checker', {
        kycStatus: 'verified',
        bankVerified: true,
        reviewNote: 'Verified in UAT lifecycle',
      });
      assert.equal(kycRev.status, 200);

      // 4. Customer portal cannot register revenue, view agents, or approve commissions
      assert.equal((await api('GET', '/agents', 'tok-customer')).status, 403);
      assert.equal(
        (await api('POST', '/transactions', 'tok-customer', {
          customerName: 'Self Buyer',
          projectName: 'EDR Emerald Enclave',
          plotLabel: 'Plot 1',
          propertyValue: 2000000,
          eligibleRevenueCollected: 100000,
          sellingAgentUid: 'lc_ag_b',
          paymentReference: 'CUSTFAKE',
          isStaging: true,
        })).status,
        403
      );

      // 5. Reject revenue equal to total property value (must be actual company revenue collected!)
      const badRev = await api('POST', '/transactions', 'tok-admin', {
        customerName: 'UAT Buyer One',
        projectName: 'EDR Emerald Enclave',
        plotLabel: 'Plot 101',
        propertyValue: 2000000,
        eligibleRevenueCollected: 2000000,
        sellingAgentUid: 'lc_ag_b',
        paymentReference: 'BADPROPVAL',
        isStaging: true,
      });
      assert.equal(badRev.status, 400);
      assert.equal(badRev.json.code, 'REVENUE_EQUALS_PROPERTY_VALUE');

      // 6. Reject unverified payment
      const unverified = await api('POST', '/transactions', 'tok-admin', {
        customerName: 'UAT Buyer One',
        projectName: 'EDR Emerald Enclave',
        plotLabel: 'Plot 101',
        propertyValue: 2000000,
        eligibleRevenueCollected: 100000,
        sellingAgentUid: 'lc_ag_b',
        paymentReference: 'UNVERIFIED1',
        verifiedPayment: false,
        isStaging: true,
      });
      assert.equal(unverified.status, 400);
      assert.equal(unverified.json.code, 'UNVERIFIED_TRANSACTION');

      // 7. Register verified revenue -> atomic commissions
      const txRes = await api('POST', '/transactions', 'tok-admin', {
        transactionId: 'stg_lc_tx_1',
        sourcePurchaseId: 'LC-PUR-001',
        customerName: 'UAT Buyer One',
        projectName: 'EDR Emerald Enclave',
        plotLabel: 'Plot 101',
        propertyValue: 2000000,
        eligibleRevenueCollected: 100000,
        sellingAgentUid: 'lc_ag_b',
        paymentReference: 'LCPAY001',
        isStaging: true,
      });
      assert.equal(txRes.status, 201);
      const directComm = txRes.json.commissions.find((c: any) => c.levelKey === 'direct');
      assert.equal(directComm.commissionPaise, '400000');

      // 8. Agent portal boundary: Agent A can see own detail, CANNOT see Agent B detail or Rewards Reserve
      assert.equal((await api('GET', '/agents/lc_ag_a/detail?includeStaging=true', 'tok-agent-a')).status, 200);
      assert.equal((await api('GET', '/agents/lc_ag_b/detail?includeStaging=true', 'tok-agent-a')).status, 403);
      const agentALedger = await api('GET', '/commissions?includeStaging=true', 'tok-agent-a');
      assert.equal(agentALedger.status, 200);
      assert.equal(agentALedger.json.rows.some((c: any) => c.levelKey === 'rewards'), false);

      // 9. Admin approves Direct -> requests payout (Maker-Checker 202)
      assert.equal((await api('POST', `/commissions/${directComm.id}/approve`, 'tok-admin')).status, 200);
      const payReq = await api('POST', `/commissions/${directComm.id}/pay`, 'tok-admin', {
        utrReference: 'LCUTR-0001',
      });
      assert.equal(payReq.status, 202);
      const reqId = payReq.json.request.id;

      // 10. Maker cannot self-approve own payout!
      const selfApprove = await api('POST', `/approvals/${reqId}/decide`, 'tok-admin', {
        decision: 'approved',
      });
      assert.equal(selfApprove.status, 403);

      // 11. Checker rejects payout first (simulating bank verification failure -> payout NOT committed, UTR NOT locked!)
      const failDec = await api('POST', `/approvals/${reqId}/decide`, 'tok-checker', {
        decision: 'rejected',
        note: 'Simulated bank beneficiary name mismatch',
      });
      assert.equal(failDec.status, 200);
      assert.equal(failDec.json.status, 'rejected');

      // Re-submit payout with the SAME UTR after failure fix -> must succeed cleanly!
      const retryReq = await api('POST', `/commissions/${directComm.id}/pay`, 'tok-admin', {
        utrReference: 'LCUTR-0001',
      });
      assert.equal(retryReq.status, 202);
      const checkerOk = await api('POST', `/approvals/${retryReq.json.request.id}/decide`, 'tok-checker', {
        decision: 'approved',
        note: 'Beneficiary verified and payout confirmed',
      });
      assert.equal(checkerOk.status, 200);
      assert.equal(checkerOk.json.executionResult.utrReference, 'LCUTR-0001');

      // 12. Final reconciliation: variance exact 0 paise
      const rec = await api('GET', '/reconciliation?includeStaging=true', 'tok-checker');
      assert.equal(rec.status, 200);
      assert.equal(rec.json.variancePaise, '0');
      assert.equal(rec.json.reconciled, true);
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  });

  test('Phase 3: Financial stress tests — concurrency, duplicate UTR normalization, KYC rejection gate, reversal immutability & plan v1 immutability', async () => {
    const store = new InMemoryUnilevelStore();
    const service = new UnilevelBackendService(store, makeConfig());

    // Setup seller (verified KYC), rejected KYC agent, and sponsor
    await service.registerOrSyncAgent(ADMIN, {
      uid: 'st_root',
      agentCode: 'ST-ROOT',
      fullName: 'Stress Root',
      email: 'st.root@uat.local',
      status: 'active',
    });
    await service.registerOrSyncAgent(ADMIN, {
      uid: 'st_seller',
      agentCode: 'ST-SELL',
      fullName: 'Stress Seller',
      email: 'st.sell@uat.local',
      status: 'active',
      sponsorUid: 'st_root',
    });
    await service.registerOrSyncAgent(ADMIN, {
      uid: 'st_kyc_bad',
      agentCode: 'ST-BAD',
      fullName: 'Stress Rejected KYC',
      email: 'st.bad@uat.local',
      status: 'active',
      sponsorUid: 'st_root',
    });

    for (const [uid, kyc] of [
      ['st_seller', 'verified'],
      ['st_kyc_bad', 'rejected'],
    ] as const) {
      await service.submitOwnCompliance(makeActor(uid, `${uid}@uat.local`, 'agent'), {
        panNumber: uid === 'st_seller' ? 'ABCDE1111F' : 'ABCDE2222F',
        bankAccountName: `Holder ${uid}`,
        bankAccountNumber: uid === 'st_seller' ? '50100111111111' : '50100222222222',
        bankIfsc: 'HDFC0001111',
      });
      await service.reviewCompliance(CHECKER, uid, {
        kycStatus: kyc,
        bankVerified: kyc === 'verified',
        reviewNote: `Stress test ${kyc}`,
      });
    }

    // 1. Concurrent duplicate booking / payment submission (10 simultaneous calls -> EXACTLY 1 succeeds!)
    const concurrent = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        service.registerVerifiedTransaction(ADMIN, {
          transactionId: 'stg_stress_race_1',
          sourcePurchaseId: 'STRESS-RACE-001',
          customerName: 'Race Buyer',
          projectName: '[UAT] EDR Emerald Enclave',
          plotLabel: 'Plot R-1',
          propertyValue: 3000000,
          eligibleRevenueCollected: 120000,
          sellingAgentUid: 'st_seller',
          paymentReference: 'RACEPAY1',
          isStaging: true,
        })
      )
    );
    const succeeded = concurrent.filter((r) => r.status === 'fulfilled');
    const failed = concurrent.filter((r) => r.status === 'rejected');
    assert.equal(succeeded.length, 1, 'Exactly ONE concurrent submission may succeed');
    assert.equal(failed.length, 9, 'All 9 duplicate concurrent submissions must be rejected');

    // 2. Rejected KYC blocks payout cleanly (412 KYC_REQUIRED)
    const txBad = await service.registerVerifiedTransaction(ADMIN, {
      transactionId: 'stg_stress_kyc_bad',
      customerName: 'KYC Gate Buyer',
      projectName: '[UAT] EDR Lotus Courtyard',
      plotLabel: 'Plot K-1',
      propertyValue: 2500000,
      eligibleRevenueCollected: 80000,
      sellingAgentUid: 'st_kyc_bad',
      paymentReference: 'KYCPAY1',
      isStaging: true,
    });
    const badDirect = txBad.commissions.find((c) => c.levelKey === 'direct')!;
    await service.approveCommission(ADMIN, badDirect.id);
    await assert.rejects(
      () => service.recordCommissionPayout(ADMIN, badDirect.id, 'STRESSUTR-KYC', { bypassMakerChecker: true }),
      /verified KYC/i
    );

    // 3. Duplicate UTR variants blocked (spaces, hyphens, underscores, case)
    const raceComm = (succeeded[0] as PromiseFulfilledResult<any>).value.commissions.find((c: any) => c.levelKey === 'direct');
    await service.approveCommission(ADMIN, raceComm.id);
    await service.recordCommissionPayout(ADMIN, raceComm.id, 'STRESS UTR-99_88', { bypassMakerChecker: true });

    const txSecond = await service.registerVerifiedTransaction(ADMIN, {
      transactionId: 'stg_stress_utr_dup',
      customerName: 'UTR Dup Buyer',
      projectName: '[UAT] EDR Sovereign Ridge',
      plotLabel: 'Plot U-2',
      propertyValue: 4000000,
      eligibleRevenueCollected: 100000,
      sellingAgentUid: 'st_seller',
      paymentReference: 'UTRPAY2',
      isStaging: true,
    });
    const dupDirect = txSecond.commissions.find((c) => c.levelKey === 'direct')!;
    await service.approveCommission(ADMIN, dupDirect.id);
    for (const variant of ['STRESS UTR-99_88', 'stressutr9988', '  STRESS_UTR-99 88  ']) {
      await assert.rejects(
        () => service.recordCommissionPayout(ADMIN, dupDirect.id, variant, { bypassMakerChecker: true }),
        (err: any) => err?.code === 'DUPLICATE_UTR'
      );
    }

    // 4. Paid commission reversal creates recovery_due and reversal row CANNOT be approved or paid
    const refRes = await service.refundTransaction(
      ADMIN,
      'stg_stress_race_1',
      { type: 'partial', refundAmountINR: 30000, reason: 'Stress partial refund 25%' },
      { bypassMakerChecker: true }
    );
    assert.equal(refRes.mode, 'applied');
    assert.ok(refRes.recoveryDueCount >= 1);
    const revLedger = await service.listCommissions(ADMIN, {
      transactionId: 'stg_stress_race_1',
      includeStaging: true,
      pageSize: 50,
    });
    const revRow = revLedger.rows.find((c) => c.isReversal && c.recoveryStatus === 'recovery_due')!;
    assert.ok(revRow);
    await assert.rejects(() => service.approveCommission(ADMIN, revRow.id), /Reversal/i);
    await assert.rejects(
      () => service.recordCommissionPayout(ADMIN, revRow.id, 'REVUTR999', { bypassMakerChecker: true }),
      /Reversal/i
    );

    // 5. Historical plan v1 remains strictly immutable when v2 is published
    const v1Before = (await service.listPlanVersions(20)).rows.find((v) => v.version === 1);
    assert.ok(v1Before, 'Baseline v1 plan snapshot must exist');
    assert.equal(v1Before.directAgentRate, 4);

    const upd = await service.updatePlan(
      ADMIN,
      { ...DEFAULT_UNILEVEL_CONFIG, directAgentRate: 3.5, level1Rate: 2.0 },
      { bypassMakerChecker: true, isStaging: true }
    );
    assert.equal(upd.mode, 'applied');
    const versions = (await service.listPlanVersions(20)).rows;
    const v1After = versions.find((v) => v.version === 1);
    const v2After = versions.find((v) => v.version === 2);
    assert.equal(v1After?.directAgentRate, 4, 'Historical v1 MUST remain immutable at 4%');
    assert.equal(v2After?.directAgentRate, 3.5, 'New v2 snapshot reflects 3.5%');

    // Verify exact rate cap check on pure engine (never exceeds 10% total)
    const usersByUid = new Map<string, SponsorNode>([
      ['a1', { uid: 'a1', agentCode: 'A1', referralCode: 'A1', fullName: 'A1', role: 'agent', status: 'active' }],
      ['a2', { uid: 'a2', agentCode: 'A2', referralCode: 'A2', fullName: 'A2', role: 'agent', status: 'active', referredByUid: 'a1' }],
      ['a3', { uid: 'a3', agentCode: 'A3', referralCode: 'A3', fullName: 'A3', role: 'agent', status: 'active', referredByUid: 'a2' }],
      ['a4', { uid: 'a4', agentCode: 'A4', referralCode: 'A4', fullName: 'A4', role: 'agent', status: 'active', referredByUid: 'a3' }],
      ['a5', { uid: 'a5', agentCode: 'A5', referralCode: 'A5', fullName: 'A5', role: 'agent', status: 'active', referredByUid: 'a4' }],
      ['a6', { uid: 'a6', agentCode: 'A6', referralCode: 'A6', fullName: 'A6', role: 'agent', status: 'active', referredByUid: 'a5' }],
      ['a7', { uid: 'a7', agentCode: 'A7', referralCode: 'A7', fullName: 'A7', role: 'agent', status: 'active', referredByUid: 'a6' }],
    ]);
    const capCheck = calculateUnilevelAllocation({
      transactionId: 'cap_check_1',
      eligibleRevenueINR: '99999.99',
      sellingAgentUid: 'a7',
      usersByUid,
      config: DEFAULT_UNILEVEL_CONFIG,
      transactionCompleted: true,
    });
    const totalAlloc = capCheck.generated.reduce((acc, g) => acc + BigInt(g.commissionPaise), 0n);
    assert.ok(totalAlloc <= 1000000n, `Total allocation (${totalAlloc}) must never exceed 10% of revenue`);

    // 6. Final reconciliation variance must still be 0 paise
    const finalRec = await service.getReconciliation(true);
    assert.equal(finalRec.variancePaise, '0');
    assert.equal(finalRec.reconciled, true);
  });
});
