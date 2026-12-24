/**
 * Live Firebase Emulator Security Rules Suite for infra/firestore.prod.rules
 *
 * Run in CI (requires Java 17+ and firebase-tools):
 *   npm install --no-save @firebase/rules-unit-testing firebase-tools
 *   npx firebase emulators:exec --only auth,firestore --project demo-sampada-audit \
 *     "npx tsx --test tests/security/firestore.rules.test.ts"
 *
 * NOTE: This file is intentionally NOT executed when Java is absent locally.
 */
import test, { describe, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

type RulesTestEnvironment = {
  clearFirestore(): Promise<void>;
  cleanup(): Promise<void>;
  withSecurityRulesDisabled(fn: (ctx: { firestore(): any }) => Promise<void>): Promise<void>;
  authenticatedContext(uid: string, tokenOptions?: Record<string, unknown>): { firestore(): any };
  unauthenticatedContext(): { firestore(): any };
};

let testEnv: RulesTestEnvironment;
let assertFails: (promise: Promise<unknown>) => Promise<unknown>;
let assertSucceeds: (promise: Promise<unknown>) => Promise<unknown>;
let doc: any;
let getDoc: any;
let setDoc: any;
let updateDoc: any;
let deleteDoc: any;

const RULES_PATH = path.resolve(process.cwd(), 'infra/firestore.prod.rules');
const ADMIN_EMAIL = 'venkatachalapathi1111@gmail.com';

describe('Sampada Production Firestore Rules (Server-Write-Only Financial Lock)', () => {
  before(async () => {
    const modName = '@firebase/rules-unit-testing';
    const rut = await (import(/* @vite-ignore */ modName) as Promise<any>);
    const fsMod = await import('firebase/firestore');
    assertFails = rut.assertFails;
    assertSucceeds = rut.assertSucceeds;
    doc = fsMod.doc;
    getDoc = fsMod.getDoc;
    setDoc = fsMod.setDoc;
    updateDoc = fsMod.updateDoc;
    deleteDoc = fsMod.deleteDoc;

    testEnv = await rut.initializeTestEnvironment({
      projectId: 'demo-sampada-audit',
      firestore: {
        rules: fs.readFileSync(RULES_PATH, 'utf8'),
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  after(async () => {
    await testEnv?.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'settings', 'unilevel'), { planActive: true, version: 1, directAgentRate: 4 });
      await setDoc(doc(db, 'users', 'agent_a'), {
        uid: 'agent_a',
        role: 'agent',
        status: 'active',
        referredByUid: 'sponsor_1',
        commissionRate: 4,
      });
      await setDoc(doc(db, 'unilevel_agents', 'agent_a'), { uid: 'agent_a', sponsorUid: 'sponsor_1', status: 'active' });
      await setDoc(doc(db, 'unilevel_agents', 'agent_b'), { uid: 'agent_b', sponsorUid: 'agent_a', status: 'active' });
      await setDoc(doc(db, 'unilevel_agents', 'agent_c'), { uid: 'agent_c', sponsorUid: 'other_root', status: 'active' });
      await setDoc(doc(db, 'unilevel_transactions', 'tx_1'), {
        sellingAgentUid: 'agent_a',
        eligibleRevenuePaise: '10000000',
        status: 'completed',
      });
      await setDoc(doc(db, 'unilevel_commissions', 'ul_tx_1_direct'), {
        beneficiaryUid: 'agent_a',
        levelKey: 'direct',
        commissionPaise: '400000',
        status: 'pending',
      });
      await setDoc(doc(db, 'unilevel_commissions', 'ul_tx_1_rewards'), {
        beneficiaryUid: 'REWARDS_RESERVE',
        levelKey: 'rewards',
        commissionPaise: '200000',
        status: 'pending',
      });
      await setDoc(doc(db, 'unilevel_utrs', 'UTR123456'), {
        utrKey: 'UTR123456',
        commissionId: 'ul_tx_1_direct',
      });
      await setDoc(doc(db, 'agent_compliance', 'agent_a'), { uid: 'agent_a', kycStatus: 'pending_review' });
      await setDoc(doc(db, 'agent_compliance', 'agent_c'), { uid: 'agent_c', kycStatus: 'verified' });
      await setDoc(doc(db, 'maker_checker_requests', 'mcr_1'), { status: 'pending', makerUid: 'admin_1' });
      await setDoc(doc(db, 'audit_logs', 'aud_1'), { action: 'transaction.registered_and_allocated' });
    });
  });

  test('1. Unauthenticated users cannot read or write any financial document', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'settings', 'unilevel')));
    await assertFails(getDoc(doc(db, 'unilevel_commissions', 'ul_tx_1_direct')));
    await assertFails(setDoc(doc(db, 'unilevel_transactions', 'fake'), { eligibleRevenuePaise: '999999' }));
  });

  test('2. Agents cannot escalate role, status, sponsor, or commission rate on /users/{uid}', async () => {
    const db = testEnv.authenticatedContext('agent_a', { email: 'a@example.com', email_verified: true }).firestore();
    await assertFails(updateDoc(doc(db, 'users', 'agent_a'), { role: 'admin' }));
    await assertFails(updateDoc(doc(db, 'users', 'agent_a'), { status: 'suspended' }));
    await assertFails(updateDoc(doc(db, 'users', 'agent_a'), { referredByUid: 'hacker_uid' }));
    await assertFails(updateDoc(doc(db, 'users', 'agent_a'), { commissionRate: 25 }));
  });

  test('3. Direct browser writes to fake revenue, commissions, and plan config are blocked even for admins', async () => {
    const adminDb = testEnv.authenticatedContext('admin_1', { email: ADMIN_EMAIL, email_verified: true }).firestore();
    await assertFails(setDoc(doc(adminDb, 'unilevel_transactions', 'fake_tx'), { eligibleRevenuePaise: '50000000' }));
    await assertFails(setDoc(doc(adminDb, 'unilevel_commissions', 'fake_comm'), { commissionPaise: '5000000' }));
    await assertFails(updateDoc(doc(adminDb, 'settings', 'unilevel'), { directAgentRate: 20 }));
    await assertFails(updateDoc(doc(adminDb, 'unilevel_agents', 'agent_a'), { sponsorUid: 'agent_c' }));
  });

  test('4. Duplicate UTR locks and audit logs cannot be overwritten or deleted from client SDK', async () => {
    const adminDb = testEnv.authenticatedContext('admin_1', { email: ADMIN_EMAIL, email_verified: true }).firestore();
    await assertFails(setDoc(doc(adminDb, 'unilevel_utrs', 'UTR123456'), { commissionId: 'other' }));
    await assertFails(deleteDoc(doc(adminDb, 'unilevel_utrs', 'UTR123456')));
    await assertFails(updateDoc(doc(adminDb, 'audit_logs', 'aud_1'), { action: 'tampered' }));
    await assertFails(deleteDoc(doc(adminDb, 'audit_logs', 'aud_1')));
  });

  test('5. Rewards Reserve entries are hidden from regular agents and immutable to all browsers', async () => {
    const agentDb = testEnv.authenticatedContext('agent_a', { email: 'a@example.com', email_verified: true }).firestore();
    const adminDb = testEnv.authenticatedContext('admin_1', { email: ADMIN_EMAIL, email_verified: true }).firestore();
    await assertFails(getDoc(doc(agentDb, 'unilevel_commissions', 'ul_tx_1_rewards')));
    await assertFails(updateDoc(doc(agentDb, 'unilevel_commissions', 'ul_tx_1_rewards'), { status: 'paid' }));
    await assertFails(updateDoc(doc(adminDb, 'unilevel_commissions', 'ul_tx_1_rewards'), { status: 'paid' }));
  });

  test('6. Cross-agent exposure is blocked for transactions, commissions, genealogy, and compliance', async () => {
    const agentDb = testEnv.authenticatedContext('agent_a', { email: 'a@example.com', email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(agentDb, 'unilevel_commissions', 'ul_tx_1_direct')));
    await assertSucceeds(getDoc(doc(agentDb, 'unilevel_agents', 'agent_b'))); // direct child allowed
    await assertFails(getDoc(doc(agentDb, 'unilevel_agents', 'agent_c'))); // unrelated branch denied
    await assertSucceeds(getDoc(doc(agentDb, 'agent_compliance', 'agent_a')));
    await assertFails(getDoc(doc(agentDb, 'agent_compliance', 'agent_c'))); // cross-agent KYC denied
    await assertFails(getDoc(doc(agentDb, 'unilevel_utrs', 'UTR123456')));
    await assertFails(getDoc(doc(agentDb, 'maker_checker_requests', 'mcr_1')));
    await assertFails(getDoc(doc(agentDb, 'audit_logs', 'aud_1')));
  });

  test('7. Invalid status transitions and recovery tampering via browser SDK are blocked', async () => {
    const agentDb = testEnv.authenticatedContext('agent_a', { email: 'a@example.com', email_verified: true }).firestore();
    const adminDb = testEnv.authenticatedContext('admin_1', { email: ADMIN_EMAIL, email_verified: true }).firestore();
    await assertFails(updateDoc(doc(agentDb, 'unilevel_commissions', 'ul_tx_1_direct'), { status: 'paid' }));
    await assertFails(updateDoc(doc(adminDb, 'unilevel_commissions', 'ul_tx_1_direct'), { recoveryStatus: 'recovered' }));
    await assertFails(updateDoc(doc(adminDb, 'maker_checker_requests', 'mcr_1'), { status: 'approved' }));
  });

  test('8. Verified admin and checker have read-only audit/maker-checker visibility', async () => {
    const checkerDb = testEnv
      .authenticatedContext('checker_1', { email: 'checker@example.com', email_verified: true, role: 'checker' })
      .firestore();
    await assertSucceeds(getDoc(doc(checkerDb, 'unilevel_commissions', 'ul_tx_1_rewards')));
    await assertSucceeds(getDoc(doc(checkerDb, 'maker_checker_requests', 'mcr_1')));
    await assertSucceeds(getDoc(doc(checkerDb, 'audit_logs', 'aud_1')));
    await assertFails(updateDoc(doc(checkerDb, 'maker_checker_requests', 'mcr_1'), { status: 'approved' }));
  });
});
