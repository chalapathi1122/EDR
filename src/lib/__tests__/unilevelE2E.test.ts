import assert from 'node:assert/strict';
import http from 'node:http';
import test, { describe } from 'node:test';
import express from 'express';
import type { UnilevelServerConfig } from '../../../server/unilevel/config.ts';
import { InMemoryUnilevelStore } from '../../../server/unilevel/store.ts';
import { UnilevelBackendService } from '../../../server/unilevel/service.ts';
import { createUnilevelRouter } from '../../../server/unilevel/router.ts';
import type { AuthenticatedActor, TokenVerifierFn } from '../../../server/unilevel/auth.ts';

const ADMIN: AuthenticatedActor = {
  uid: 'e2e_admin',
  email: 'admin@sampada.test',
  displayName: 'E2E Admin Maker',
  emailVerified: true,
  role: 'admin',
  isAdmin: true,
  isChecker: false,
};

const CHECKER: AuthenticatedActor = {
  uid: 'e2e_checker',
  email: 'checker@sampada.test',
  displayName: 'E2E Finance Checker',
  emailVerified: true,
  role: 'checker',
  isAdmin: false,
  isChecker: true,
};

const AGENT_USER: AuthenticatedActor = {
  uid: 'e2e_agent_user',
  email: 'agent@sampada.test',
  displayName: 'E2E Agent',
  emailVerified: true,
  role: 'agent',
  isAdmin: false,
  isChecker: false,
};

const tokenVerifier: TokenVerifierFn = async (token: string) => {
  if (token === 'admin-tok') return ADMIN;
  if (token === 'checker-tok') return CHECKER;
  if (token === 'agent-tok') return AGENT_USER;
  throw new Error('Invalid token');
};

function makeConfig(overrides: Partial<UnilevelServerConfig> = {}): UnilevelServerConfig {
  return {
    realMoneyEnabled: false,
    cashbackLiveEnabled: false,
    firebaseAdminEnabled: false,
    stagingTestMode: true,
    makerCheckerRequired: true,
    makerCheckerThresholdPaise: 0n,
    adminEmails: [ADMIN.email],
    checkerEmails: [CHECKER.email],
    firebaseProjectId: 'demo-sampada-e2e',
    firestoreDatabaseId: '(default)',
    allowedOrigins: [],
    ...overrides,
  };
}

async function startServer(cfgOverrides: Partial<UnilevelServerConfig> = {}) {
  const store = new InMemoryUnilevelStore();
  const cfg = makeConfig(cfgOverrides);
  const service = new UnilevelBackendService(store, cfg);
  const app = express();
  app.use(express.json());
  app.use('/api/unilevel', createUnilevelRouter(service, cfg, tokenVerifier));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}/api/unilevel`;
  return {
    baseUrl,
    store,
    service,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function httpJson(
  url: string,
  opts: { method?: string; token?: string; body?: unknown; staging?: boolean } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.staging) headers['X-Staging-Mode'] = 'true';
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: res.status, text, json };
}

describe('Sampada 5-Level Unilevel — Full End-to-End HTTP Verification', () => {
  test('Full lifecycle: staging seed, guards, purchase-linked sale, maker-checker payout, reconciliation, refund & legacy request', async () => {
    const srv = await startServer();
    try {
      // 1. Public status reports staging & cashback legal gate locks
      const statusResp = await httpJson(`${srv.baseUrl}/status`);
      assert.equal(statusResp.status, 200);
      assert.equal(statusResp.json?.realMoneyEnabled, false);
      assert.equal(statusResp.json?.cashbackLiveEnabled, false);
      assert.equal(statusResp.json?.stagingTestMode, true);

      // Verify immutable v1 plan snapshot exists BEFORE any v2 update
      const versionsResp = await httpJson(`${srv.baseUrl}/plan/versions`, { token: 'admin-tok' });
      assert.equal(versionsResp.status, 200);
      const versions = (versionsResp.json?.rows as Array<{ id: string; version: number; totalBps: number }>) || [];
      assert.ok(versions.some((v) => v.id === 'v1' && v.version === 1 && v.totalBps === 1000), 'Initial v1 immutable snapshot must exist');

      // 2. Unauthenticated & unauthorized RBAC guards
      const noAuth = await httpJson(`${srv.baseUrl}/agents`);
      assert.equal(noAuth.status, 401);
      const agentForbidden = await httpJson(`${srv.baseUrl}/agents`, { token: 'agent-tok' });
      assert.equal(agentForbidden.status, 403);

      // 3. Seed 25-agent synthetic staging dataset (verify idempotency)
      const seed1 = await httpJson(`${srv.baseUrl}/staging/seed`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
      });
      assert.equal(seed1.status, 201);
      assert.equal(seed1.json?.alreadySeeded, false);
      assert.equal(seed1.json?.agentsSeeded, 25);

      const seed2 = await httpJson(`${srv.baseUrl}/staging/seed`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
      });
      assert.equal(seed2.status, 200);
      assert.equal(seed2.json?.alreadySeeded, true);

      // Verify 6th-level upline stg_ag_01 is excluded on stg_tx_chain_l6_01
      const l6Comms = await httpJson(
        `${srv.baseUrl}/commissions?includeStaging=true&transactionId=stg_tx_chain_l6_01&pageSize=50`,
        { token: 'admin-tok' }
      );
      assert.equal(l6Comms.status, 200);
      const l6Rows = (l6Comms.json?.rows as Array<{ beneficiaryUid: string; levelKey: string }>) || [];
      assert.ok(l6Rows.length > 0);
      assert.equal(
        l6Rows.some((r) => r.beneficiaryUid === 'stg_ag_01'),
        false,
        '6th-level upline stg_ag_01 must NEVER receive commission on stg_ag_07 sale'
      );

      // Verify agent directory returns 25 synthetic agents
      const agentsResp = await httpJson(`${srv.baseUrl}/agents?pageSize=50`, { token: 'admin-tok' });
      assert.equal(agentsResp.status, 200);
      assert.equal(((agentsResp.json?.rows as unknown[]) || []).length, 25);

      // 4. Onboard new agent & verify permanent sponsor lock
      const newAg = await httpJson(`${srv.baseUrl}/agents`, {
        method: 'POST',
        token: 'admin-tok',
        body: {
          uid: 'e2e_seller',
          agentCode: 'SMP-E2E-01',
          fullName: 'E2E Test Seller',
          email: 'seller@sampada.test',
          sponsorUid: 'stg_ag_06',
          status: 'active',
        },
      });
      assert.equal(newAg.status, 201);

      const relock = await httpJson(`${srv.baseUrl}/agents/e2e_seller/sponsor`, {
        method: 'POST',
        token: 'admin-tok',
        body: { sponsorUid: 'stg_ag_02' },
      });
      assert.equal(relock.status, 409);

      // 5. Revenue vs Property Value guard & Duplicate Purchase guard
      const badRev = await httpJson(`${srv.baseUrl}/transactions`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
        body: {
          sourcePurchaseId: 'PUR-E2E-100',
          customerName: 'Buyer One',
          projectName: 'Sampada Greens',
          plotLabel: 'Plot 99',
          propertyValue: 2000000,
          eligibleRevenueCollected: 2000000,
          sellingAgentUid: 'e2e_seller',
          paymentReference: 'REF-E2E-BAD',
          isStaging: true,
        },
      });
      assert.equal(badRev.status, 400);
      assert.equal(badRev.json?.code, 'REVENUE_EQUALS_PROPERTY_VALUE');

      const goodTx = await httpJson(`${srv.baseUrl}/transactions`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
        body: {
          sourcePurchaseId: 'PUR-E2E-100',
          customerName: 'Buyer One',
          projectName: 'Sampada Greens',
          plotLabel: 'Plot 99',
          propertyValue: 2000000,
          eligibleRevenueCollected: 100000,
          sellingAgentUid: 'e2e_seller',
          paymentReference: 'REF-E2E-OK-100',
          isStaging: true,
        },
      });
      assert.equal(goodTx.status, 201);
      const txObj = goodTx.json?.transaction as { id: string };
      const commRows = goodTx.json?.commissions as Array<{ id: string; levelKey: string; commissionPaise: string }>;
      const directRow = commRows.find((c) => c.levelKey === 'direct');
      const l1Row = commRows.find((c) => c.levelKey === 'L1');
      assert.ok(directRow && l1Row);
      assert.equal(directRow.commissionPaise, '400000');

      // Duplicate purchase guard
      const dupPur = await httpJson(`${srv.baseUrl}/transactions`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
        body: {
          sourcePurchaseId: 'PUR-E2E-100',
          customerName: 'Buyer One',
          projectName: 'Sampada Greens',
          plotLabel: 'Plot 99',
          propertyValue: 2000000,
          eligibleRevenueCollected: 100000,
          sellingAgentUid: 'e2e_seller',
          paymentReference: 'REF-E2E-DUP-101',
          isStaging: true,
        },
      });
      assert.equal(dupPur.status, 409);
      assert.equal(dupPur.json?.code, 'DUPLICATE_PURCHASE_REVENUE');

      // 6. Approve direct & L1, verify KYC lock on staging payout (default requireKycForPayout: true)
      await httpJson(`${srv.baseUrl}/commissions/${directRow.id}/approve`, { method: 'POST', token: 'admin-tok' });
      await httpJson(`${srv.baseUrl}/commissions/${l1Row.id}/approve`, { method: 'POST', token: 'admin-tok' });

      // Submit & verify KYC for e2e_seller so payout passes KYC lock
      await srv.service.submitOwnCompliance(
        { uid: 'e2e_seller', email: 'seller@sampada.test', displayName: 'E2E Test Seller', emailVerified: true, role: 'agent', isAdmin: false, isChecker: false },
        { panNumber: 'ABCDE1234F', bankAccountName: 'E2E Test Seller', bankAccountNumber: '50100999887766', bankIfsc: 'HDFC0001248' }
      );
      await srv.service.reviewCompliance(CHECKER, 'e2e_seller', { kycStatus: 'verified', bankVerified: true, reviewNote: 'Verified for E2E' });

      // Maker submits payout -> queued (202)
      const payQueue = await httpJson(`${srv.baseUrl}/commissions/${directRow.id}/pay`, {
        method: 'POST',
        token: 'admin-tok',
        body: { utrReference: 'E2E UTR-990011' },
      });
      assert.equal(payQueue.status, 202);
      const reqId = (payQueue.json?.request as { id: string }).id;
      assert.ok(reqId);

      // Maker attempts self-approval -> blocked (403)
      const selfApprove = await httpJson(`${srv.baseUrl}/approvals/${reqId}/decide`, {
        method: 'POST',
        token: 'admin-tok',
        body: { decision: 'approved', note: 'Trying self approve' },
      });
      assert.equal(selfApprove.status, 403);

      // Independent Checker approves -> succeeds (200)
      const checkerApprove = await httpJson(`${srv.baseUrl}/approvals/${reqId}/decide`, {
        method: 'POST',
        token: 'checker-tok',
        body: { decision: 'approved', note: 'Verified bank UTR in staging' },
      });
      assert.equal(checkerApprove.status, 200);

      // Normalized duplicate UTR (different casing/spaces/hyphens) MUST fail on L1 payout
      await srv.service.submitOwnCompliance(
        { uid: 'stg_ag_06', email: 'stg6@sampada.test', displayName: 'Stg 6', emailVerified: true, role: 'agent', isAdmin: false, isChecker: false },
        { panNumber: 'FGHIJ5678K', bankAccountName: 'Stg 6', bankAccountNumber: '50100111223344', bankIfsc: 'HDFC0001248' }
      );
      await srv.service.reviewCompliance(CHECKER, 'stg_ag_06', { kycStatus: 'verified', bankVerified: true, reviewNote: 'Verified for E2E' });

      const dupUtrQueue = await httpJson(`${srv.baseUrl}/commissions/${l1Row.id}/pay`, {
        method: 'POST',
        token: 'admin-tok',
        body: { utrReference: 'e2eutr990011' },
      });
      assert.equal(dupUtrQueue.status, 202);
      const dupReqId = (dupUtrQueue.json?.request as { id: string }).id;
      const dupCheck = await httpJson(`${srv.baseUrl}/approvals/${dupReqId}/decide`, {
        method: 'POST',
        token: 'checker-tok',
        body: { decision: 'approved', note: 'Testing dup UTR block' },
      });
      assert.equal(dupCheck.status, 409);
      assert.equal(dupCheck.json?.code, 'DUPLICATE_UTR');

      // 7. Partial refund on paid transaction creates reversal + recovery_due
      const refundResp = await httpJson(`${srv.baseUrl}/transactions/${txObj.id}/refund`, {
        method: 'POST',
        token: 'admin-tok',
        body: { type: 'partial', refundAmountINR: 20000, reason: 'E2E partial buyer refund' },
      });
      assert.ok(refundResp.status === 200 || refundResp.status === 202);
      if (refundResp.status === 202) {
        const refReqId = (refundResp.json?.request as { id: string }).id;
        const refCheck = await httpJson(`${srv.baseUrl}/approvals/${refReqId}/decide`, {
          method: 'POST',
          token: 'checker-tok',
          body: { decision: 'approved', note: 'Approved partial refund' },
        });
        assert.equal(refCheck.status, 200);
      }

      // 8. Dashboard summary & exact zero-variance accounting reconciliation
      const dash = await httpJson(`${srv.baseUrl}/dashboard-summary?includeStaging=true`, { token: 'admin-tok' });
      assert.equal(dash.status, 200);
      assert.equal(dash.json?.reconciled, true);
      assert.equal(dash.json?.variancePaise, '0');
      assert.ok(Array.isArray(dash.json?.monthlySeries) && (dash.json?.monthlySeries as unknown[]).length >= 1);

      const recon = await httpJson(`${srv.baseUrl}/accounting-reconciliation?includeStaging=true`, { token: 'admin-tok' });
      assert.equal(recon.status, 200);
      assert.equal(recon.json?.reconciled, true);
      assert.equal(recon.json?.variancePaise, '0');
      assert.equal(recon.json?.duplicateTxCount, 0);
      assert.equal(recon.json?.duplicateCommCount, 0);

      // 9. Audited Legacy Settlement Request (Maker-Checker queue)
      const legacyReq = await httpJson(`${srv.baseUrl}/legacy/settle-request`, {
        method: 'POST',
        token: 'admin-tok',
        staging: true,
        body: {
          legacyRecordId: 'leg_comm_001',
          legacyType: 'commission',
          beneficiaryName: 'Historical Agent',
          amountINR: 15000,
          reason: 'Signed prior-plan agreement #AGR-2024-09 verified by finance',
          isStaging: true,
        },
      });
      assert.equal(legacyReq.status, 202);
      assert.equal(legacyReq.json?.actionType, 'legacy_settlement');

      // 10. Streaming CSV Export
      const csvResp = await httpJson(`${srv.baseUrl}/exports/commissions.csv?includeStaging=true`, {
        token: 'admin-tok',
      });
      assert.equal(csvResp.status, 200);
      assert.ok(csvResp.text.includes('TransactionCode'));
      assert.ok(csvResp.text.includes('SMP-E2E-01'));
    } finally {
      await srv.close();
    }
  });

  test('Bulk agent sync, duplicate identity conflict guard, and Agent Detail IDOR protection', async () => {
    const srv = await startServer();
    try {
      const sync1 = await httpJson(`${srv.baseUrl}/agents/sync`, {
        method: 'POST',
        token: 'admin-tok',
        body: {
          agents: [
            { uid: 'e2e_agent_user', agentCode: 'SMP-AG-A', fullName: 'Agent Alpha', email: 'agent@sampada.test', role: 'agent', status: 'active' },
            { uid: 'e2e_agent_b', agentCode: 'SMP-AG-B', fullName: 'Agent Beta', email: 'beta@sampada.test', role: 'agent', status: 'active', sponsorUid: 'e2e_agent_user' },
            { uid: 'e2e_agent_dup', agentCode: 'SMP-AG-DUP', fullName: 'Duplicate Email', email: 'agent@sampada.test', role: 'agent', status: 'active' },
          ],
        },
      });
      assert.equal(sync1.status, 200);
      assert.equal(sync1.json?.created, 2);
      assert.equal(((sync1.json?.conflicts as unknown[]) || []).length, 1);

      // Re-sync is strictly idempotent
      const sync2 = await httpJson(`${srv.baseUrl}/agents/sync`, {
        method: 'POST',
        token: 'admin-tok',
        body: {
          agents: [
            { uid: 'e2e_agent_user', agentCode: 'SMP-AG-A', fullName: 'Agent Alpha', email: 'agent@sampada.test', role: 'agent', status: 'active' },
            { uid: 'e2e_agent_b', agentCode: 'SMP-AG-B', fullName: 'Agent Beta', email: 'beta@sampada.test', role: 'agent', status: 'active', sponsorUid: 'e2e_agent_user' },
          ],
        },
      });
      assert.equal(sync2.status, 200);
      assert.equal(sync2.json?.created, 0);
      assert.equal(sync2.json?.skipped, 2);

      // IDOR: Agent A can view self (200) but CANNOT view Agent B (403)
      const selfDetail = await httpJson(`${srv.baseUrl}/agents/e2e_agent_user/detail`, { token: 'agent-tok' });
      assert.equal(selfDetail.status, 200);
      assert.equal(((selfDetail.json?.directAgents as unknown[]) || []).length, 1);

      const otherDetail = await httpJson(`${srv.baseUrl}/agents/e2e_agent_b/detail`, { token: 'agent-tok' });
      assert.equal(otherDetail.status, 403);

      // Admin can view Agent B detail
      const adminDetail = await httpJson(`${srv.baseUrl}/agents/e2e_agent_b/detail`, { token: 'admin-tok' });
      assert.equal(adminDetail.status, 200);
      assert.equal((adminDetail.json?.sponsor as { uid: string } | null)?.uid, 'e2e_agent_user');
    } finally {
      await srv.close();
    }
  });

  test('Mandatory production safeguards cannot be disabled and TDS requires CA approval when live', async () => {
    const srv = await startServer({ realMoneyEnabled: true, stagingTestMode: false });
    try {
      const disableKyc = await httpJson(`${srv.baseUrl}/plan`, {
        method: 'POST',
        token: 'admin-tok',
        body: {
          planName: 'Attempt Bypass',
          planActive: true,
          directAgentRate: 4,
          level1Rate: 1.5,
          level2Rate: 1,
          level3Rate: 0.75,
          level4Rate: 0.5,
          level5Rate: 0.25,
          rewardsReserveRate: 2,
          tdsEnabled: false,
          requireKycForPayout: false,
          version: 1,
        },
      });
      assert.equal(disableKyc.status, 400);
      assert.equal(disableKyc.json?.code, 'SAFEGUARD_LOCKED');

      const unapprovedTds = await httpJson(`${srv.baseUrl}/plan`, {
        method: 'POST',
        token: 'admin-tok',
        body: {
          planName: 'Attempt Unapproved TDS',
          planActive: true,
          directAgentRate: 4,
          level1Rate: 1.5,
          level2Rate: 1,
          level3Rate: 0.75,
          level4Rate: 0.5,
          level5Rate: 0.25,
          rewardsReserveRate: 2,
          tdsEnabled: true,
          tdsRatePercent: 5,
          tdsCaApproved: false,
          requireKycForPayout: true,
          version: 1,
        },
      });
      assert.equal(unapprovedTds.status, 400);
      assert.equal(unapprovedTds.json?.code, 'TDS_CA_APPROVAL_REQUIRED');
    } finally {
      await srv.close();
    }
  });

  test('Plot #38 catalog consistency & exact final-installment paise rounding', async () => {
    const { SAMPLE_PLOTS_SEED } = await import('../catalog.ts');
    const { getCashbackBreakdown, buildReturnSchedule } = await import('../finance.ts');

    const plot38 = SAMPLE_PLOTS_SEED.find((p) => p.plotNumber === '38');
    assert.ok(plot38, 'Plot #38 must exist in SAMPLE_PLOTS_SEED');
    assert.equal(plot38.projectName, 'EDR Emerald Enclave', 'Plot #38 must belong to EDR Emerald Enclave');

    const bd = getCashbackBreakdown(10000, 1, 24, 100, 0);
    assert.equal(bd.monthlyCashback, 416.67);
    assert.equal(bd.finalCashback, 416.59);
    const sched = buildReturnSchedule(10000, 1, 24, 100, new Date('2026-01-01T00:00:00Z'));
    const sumPaise = sched.reduce((acc, r) => acc + Math.round(r.payoutAmount * 100), 0);
    assert.equal(sumPaise, 1000000, '24 installments must reconcile exactly to ₹10,000.00 (1,000,000 paise)');
  });
});
