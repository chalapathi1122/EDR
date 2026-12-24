import { buildRateSnapshot, DEFAULT_UNILEVEL_CONFIG, type UnilevelPlanConfig } from '../../src/lib/unilevelPlan.ts';
import type {
  UnilevelCommissionStatus,
  UnilevelLevelKey,
  UnilevelTransactionStatus,
} from '../../src/lib/types.ts';
import type { UnilevelServerConfig } from './config.ts';
import type {
  CursorPage,
  MakerCheckerRequest,
  MakerCheckerStatus,
  ServerAgentRecord,
  ServerAuditLogRecord,
  ServerCommissionRecord,
  ServerComplianceRecord,
  ServerPlanVersionRecord,
  ServerTransactionRecord,
  ServerUtrLockRecord,
  UnilevelStore,
  UnilevelTxContext,
} from './types.ts';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function clampPageSize(raw: number, fallback = 25): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(200, Math.max(1, Math.floor(raw)));
}

function paginateSorted<T extends { id: string }>(
  items: T[],
  pageSize: number,
  cursor?: string,
  sortKey?: (item: T) => string
): CursorPage<T> {
  const size = clampPageSize(pageSize);
  const sorted = [...items].sort((a, b) => {
    if (sortKey) {
      const ka = sortKey(a);
      const kb = sortKey(b);
      if (ka !== kb) return kb.localeCompare(ka);
    }
    return b.id.localeCompare(a.id);
  });

  let startIdx = 0;
  if (cursor) {
    const idx = sorted.findIndex((item) => item.id === cursor);
    if (idx >= 0) startIdx = idx + 1;
  }

  const window = sorted.slice(startIdx, startIdx + size + 1);
  const hasMore = window.length > size;
  const rows = hasMore ? window.slice(0, size) : window;
  return {
    rows: rows.map(clone),
    nextCursor: hasMore ? rows[rows.length - 1].id : null,
    hasMore,
  };
}

/**
 * Atomic in-memory store with serialized transaction mutex.
 * Used for staging tests, automated concurrency/idempotency tests, and 50,000-agent scale benchmarks.
 * Changes inside a failed transaction roll back cleanly via buffered writes.
 */
export class InMemoryUnilevelStore implements UnilevelStore {
  readonly backendName = 'in-memory' as const;

  private plan: UnilevelPlanConfig = clone(DEFAULT_UNILEVEL_CONFIG);
  private planVersions = new Map<string, ServerPlanVersionRecord>();
  private agents = new Map<string, ServerAgentRecord>();
  private transactions = new Map<string, ServerTransactionRecord>();
  private commissions = new Map<string, ServerCommissionRecord>();
  private utrLocks = new Map<string, ServerUtrLockRecord>();
  private compliance = new Map<string, ServerComplianceRecord>();
  private makerChecker = new Map<string, MakerCheckerRequest>();
  private auditLogs = new Map<string, ServerAuditLogRecord>();
  private txTail: Promise<void> = Promise.resolve();

  constructor() {
    const v1Snap = buildRateSnapshot(DEFAULT_UNILEVEL_CONFIG);
    this.planVersions.set('v1', {
      ...clone(DEFAULT_UNILEVEL_CONFIG),
      id: 'v1',
      totalBps: v1Snap.totalBps,
      updatedByUid: 'system_init',
      createdAtIso: '2026-01-01T00:00:00.000Z',
    });
  }

  async runTransaction<T>(fn: (tx: UnilevelTxContext) => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txTail;
    this.txTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    try {
      let stagedPlan: UnilevelPlanConfig | null = null;
      const stagedPlanVersions = new Map<string, ServerPlanVersionRecord>();
      const stagedAgents = new Map<string, ServerAgentRecord>();
      const stagedTransactions = new Map<string, ServerTransactionRecord>();
      const stagedCommissions = new Map<string, ServerCommissionRecord>();
      const stagedUtrLocks = new Map<string, ServerUtrLockRecord>();
      const stagedCompliance = new Map<string, ServerComplianceRecord>();
      const stagedMakerChecker = new Map<string, MakerCheckerRequest>();
      const stagedAuditLogs = new Map<string, ServerAuditLogRecord>();

      const ctx: UnilevelTxContext = {
        getPlan: async () => clone(stagedPlan ?? this.plan),
        getPlanVersion: async (id) => {
          const val = stagedPlanVersions.get(id) ?? this.planVersions.get(id);
          return val ? clone(val) : null;
        },
        setPlan: async (plan, versionRecord) => {
          stagedPlan = clone(plan);
          stagedPlanVersions.set(versionRecord.id, clone(versionRecord));
        },
        setPlanVersionOnly: async (versionRecord) => {
          if (this.planVersions.has(versionRecord.id) || stagedPlanVersions.has(versionRecord.id)) {
            return;
          }
          stagedPlanVersions.set(versionRecord.id, clone(versionRecord));
        },
        getAgent: async (uid) => {
          const val = stagedAgents.get(uid) ?? this.agents.get(uid);
          return val ? clone(val) : null;
        },
        setAgent: async (agent) => {
          stagedAgents.set(agent.uid, clone(agent));
        },
        getTransaction: async (id) => {
          const val = stagedTransactions.get(id) ?? this.transactions.get(id);
          return val ? clone(val) : null;
        },
        setTransaction: async (txRec) => {
          stagedTransactions.set(txRec.id, clone(txRec));
        },
        getCommission: async (id) => {
          const val = stagedCommissions.get(id) ?? this.commissions.get(id);
          return val ? clone(val) : null;
        },
        setCommission: async (comm) => {
          stagedCommissions.set(comm.id, clone(comm));
        },
        listCommissionsByTransaction: async (transactionId) => {
          const merged = new Map<string, ServerCommissionRecord>();
          for (const [id, rec] of this.commissions) {
            if (rec.transactionId === transactionId) merged.set(id, rec);
          }
          for (const [id, rec] of stagedCommissions) {
            if (rec.transactionId === transactionId) merged.set(id, rec);
          }
          return Array.from(merged.values()).map(clone);
        },
        getUtrLock: async (utrKey) => {
          const val = stagedUtrLocks.get(utrKey) ?? this.utrLocks.get(utrKey);
          return val ? clone(val) : null;
        },
        setUtrLock: async (lock) => {
          stagedUtrLocks.set(lock.utrKey, clone(lock));
        },
        getCompliance: async (uid) => {
          const val = stagedCompliance.get(uid) ?? this.compliance.get(uid);
          return val ? clone(val) : null;
        },
        setCompliance: async (rec) => {
          stagedCompliance.set(rec.uid, clone(rec));
        },
        getMakerChecker: async (id) => {
          const val = stagedMakerChecker.get(id) ?? this.makerChecker.get(id);
          return val ? clone(val) : null;
        },
        setMakerChecker: async (req) => {
          stagedMakerChecker.set(req.id, clone(req));
        },
        appendAuditLog: async (log) => {
          if (this.auditLogs.has(log.id) || stagedAuditLogs.has(log.id)) {
            throw new Error(`Immutable audit log conflict: ${log.id} already exists.`);
          }
          stagedAuditLogs.set(log.id, clone(log));
        },
      };

      const result = await fn(ctx);

      // Commit staged mutations atomically only after callback succeeds.
      if (stagedPlan) this.plan = stagedPlan;
      for (const [k, v] of stagedPlanVersions) this.planVersions.set(k, v);
      for (const [k, v] of stagedAgents) this.agents.set(k, v);
      for (const [k, v] of stagedTransactions) this.transactions.set(k, v);
      for (const [k, v] of stagedCommissions) this.commissions.set(k, v);
      for (const [k, v] of stagedUtrLocks) this.utrLocks.set(k, v);
      for (const [k, v] of stagedCompliance) this.compliance.set(k, v);
      for (const [k, v] of stagedMakerChecker) this.makerChecker.set(k, v);
      for (const [k, v] of stagedAuditLogs) this.auditLogs.set(k, v);

      return result;
    } finally {
      release();
    }
  }

  /** Direct bulk seed helper for automated staging/scale benchmarks (bypasses audit noise). */
  seedAgents(records: ServerAgentRecord[]): void {
    for (const r of records) {
      this.agents.set(r.uid, clone(r));
    }
  }

  async getPlan(): Promise<UnilevelPlanConfig> {
    return clone(this.plan);
  }

  async listPlanVersions(pageSize: number, cursor?: string): Promise<CursorPage<ServerPlanVersionRecord>> {
    return paginateSorted(
      Array.from(this.planVersions.values()),
      pageSize,
      cursor,
      (v) => String(v.version).padStart(10, '0')
    );
  }

  async getAgent(uid: string): Promise<ServerAgentRecord | null> {
    const val = this.agents.get(uid);
    return val ? clone(val) : null;
  }

  async listAllAgents(): Promise<ServerAgentRecord[]> {
    return Array.from(this.agents.values()).map(clone);
  }

  async listAgents(opts: {
    status?: 'active' | 'suspended';
    includeCustomers?: boolean;
    search?: string;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerAgentRecord>> {
    const q = (opts.search || '').trim().toLowerCase();
    const matches = Array.from(this.agents.values())
      .filter((a) => {
        if (!opts.includeCustomers && a.role === 'customer') return false;
        if (opts.status && a.status !== opts.status) return false;
        if (q) {
          return (
            a.fullName.toLowerCase().includes(q) ||
            a.agentCode.toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            (a.sponsorCode || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((a) => ({ ...a, id: a.uid }));
    const page = paginateSorted(matches, opts.pageSize, opts.cursor, (a) => a.joinedAtIso);
    return {
      rows: page.rows.map(({ id: _id, ...rest }) => rest as ServerAgentRecord),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async listComplianceRecords(pageSize: number, cursor?: string): Promise<CursorPage<ServerComplianceRecord>> {
    const items = Array.from(this.compliance.values()).map((c) => ({ ...c, id: c.uid }));
    const page = paginateSorted(items, pageSize, cursor, (c) => c.updatedAtIso);
    return {
      rows: page.rows.map(({ id: _id, ...rest }) => rest as ServerComplianceRecord),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async listDirectAgents(sponsorUid: string, pageSize: number, cursor?: string): Promise<CursorPage<ServerAgentRecord>> {
    const matches = Array.from(this.agents.values())
      .filter((a) => a.sponsorUid === sponsorUid)
      .map((a) => ({ ...a, id: a.uid }));
    const page = paginateSorted(matches, pageSize, cursor, (a) => a.joinedAtIso);
    return {
      rows: page.rows.map(({ id: _id, ...rest }) => rest as ServerAgentRecord),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async getTransaction(id: string): Promise<ServerTransactionRecord | null> {
    const val = this.transactions.get(id);
    return val ? clone(val) : null;
  }

  async listTransactions(opts: {
    sellingAgentUid?: string;
    status?: UnilevelTransactionStatus;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerTransactionRecord>> {
    const filtered = Array.from(this.transactions.values()).filter((tx) => {
      if (!opts.includeStaging && tx.isStaging) return false;
      if (opts.sellingAgentUid && tx.sellingAgentUid !== opts.sellingAgentUid) return false;
      if (opts.status && tx.status !== opts.status) return false;
      return true;
    });
    return paginateSorted(filtered, opts.pageSize, opts.cursor, (tx) => tx.completedAtIso);
  }

  async listAllTransactions(includeStaging = false): Promise<ServerTransactionRecord[]> {
    return Array.from(this.transactions.values())
      .filter((tx) => includeStaging || !tx.isStaging)
      .map(clone);
  }

  async listCommissions(opts: {
    beneficiaryUid?: string;
    transactionId?: string;
    status?: UnilevelCommissionStatus;
    levelKey?: UnilevelLevelKey;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerCommissionRecord>> {
    const filtered = Array.from(this.commissions.values()).filter((c) => {
      if (!opts.includeStaging && c.isStaging) return false;
      if (opts.beneficiaryUid && c.beneficiaryUid !== opts.beneficiaryUid) return false;
      if (opts.transactionId && c.transactionId !== opts.transactionId) return false;
      if (opts.status && c.status !== opts.status) return false;
      if (opts.levelKey && c.levelKey !== opts.levelKey) return false;
      return true;
    });
    return paginateSorted(filtered, opts.pageSize, opts.cursor, (c) => c.createdAtIso);
  }

  async *streamCommissions(opts: {
    beneficiaryUid?: string;
    includeStaging?: boolean;
    batchSize?: number;
  }): AsyncGenerator<ServerCommissionRecord[], void, void> {
    const size = Math.min(500, Math.max(25, opts.batchSize ?? 200));
    let cursor: string | undefined;
    while (true) {
      const page = await this.listCommissions({
        beneficiaryUid: opts.beneficiaryUid,
        includeStaging: opts.includeStaging,
        pageSize: size,
        cursor,
      });
      if (page.rows.length > 0) yield page.rows;
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
  }

  async *streamAgents(batchSize = 200): AsyncGenerator<ServerAgentRecord[], void, void> {
    const size = Math.min(500, Math.max(25, batchSize));
    const all = Array.from(this.agents.values()).sort((a, b) => a.uid.localeCompare(b.uid));
    for (let i = 0; i < all.length; i += size) {
      yield all.slice(i, i + size).map(clone);
    }
  }

  async getCompliance(uid: string): Promise<ServerComplianceRecord | null> {
    const val = this.compliance.get(uid);
    return val ? clone(val) : null;
  }

  async listMakerCheckerRequests(
    status: MakerCheckerStatus | undefined,
    pageSize: number,
    cursor?: string
  ): Promise<CursorPage<MakerCheckerRequest>> {
    const filtered = Array.from(this.makerChecker.values()).filter((r) => !status || r.status === status);
    return paginateSorted(filtered, pageSize, cursor, (r) => r.createdAtIso);
  }

  async listAuditLogs(pageSize: number, cursor?: string): Promise<CursorPage<ServerAuditLogRecord>> {
    return paginateSorted(Array.from(this.auditLogs.values()), pageSize, cursor, (l) => l.createdAtIso);
  }

  async computeTotals(includeStaging = false) {
    const transactions = Array.from(this.transactions.values())
      .filter((t) => includeStaging || !t.isStaging)
      .map(clone);
    const commissions = Array.from(this.commissions.values())
      .filter((c) => includeStaging || !c.isStaging)
      .map(clone);
    return {
      transactionCount: transactions.length,
      commissionCount: commissions.length,
      transactions,
      commissions,
    };
  }
}

/**
 * Production Firebase Admin SDK Firestore store.
 * Uses Application Default Credentials (NO committed service account JSON keys).
 * Requires a user-owned GCP/Firebase project with least-privilege IAM roles.
 */
export class FirestoreAdminUnilevelStore implements UnilevelStore {
  readonly backendName = 'firestore-admin' as const;
  private dbPromise: Promise<import('firebase-admin/firestore').Firestore> | null = null;
  private readonly projectId: string;
  private readonly databaseId: string;

  constructor(config: UnilevelServerConfig) {
    this.projectId = config.firebaseProjectId;
    this.databaseId = config.firestoreDatabaseId || '(default)';
  }

  private async getDb(): Promise<import('firebase-admin/firestore').Firestore> {
    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        const [{ initializeApp, getApps, applicationDefault }, { getFirestore }] = await Promise.all([
          import('firebase-admin/app'),
          import('firebase-admin/firestore'),
        ]);
        const app =
          getApps().length > 0
            ? getApps()[0]
            : initializeApp({
                credential: applicationDefault(),
                ...(this.projectId ? { projectId: this.projectId } : {}),
              });
        return this.databaseId && this.databaseId !== '(default)'
          ? getFirestore(app, this.databaseId)
          : getFirestore(app);
      })();
    }
    return this.dbPromise;
  }

  async runTransaction<T>(fn: (tx: UnilevelTxContext) => Promise<T>): Promise<T> {
    const db = await this.getDb();
    return db.runTransaction(async (fTx) => {
      const ctx: UnilevelTxContext = {
        getPlan: async () => {
          const snap = await fTx.get(db.doc('settings/unilevel'));
          return snap.exists
            ? ({ ...DEFAULT_UNILEVEL_CONFIG, ...(snap.data() as Partial<UnilevelPlanConfig>) } as UnilevelPlanConfig)
            : clone(DEFAULT_UNILEVEL_CONFIG);
        },
        getPlanVersion: async (id) => {
          const snap = await fTx.get(db.doc(`unilevel_plan_versions/${id}`));
          return snap.exists ? (snap.data() as ServerPlanVersionRecord) : null;
        },
        setPlan: async (plan, versionRecord) => {
          fTx.set(db.doc('settings/unilevel'), plan);
          fTx.set(db.doc(`unilevel_plan_versions/${versionRecord.id}`), versionRecord);
        },
        setPlanVersionOnly: async (versionRecord) => {
          const ref = db.doc(`unilevel_plan_versions/${versionRecord.id}`);
          const snap = await fTx.get(ref);
          if (!snap.exists) {
            fTx.create(ref, versionRecord);
          }
        },
        getAgent: async (uid) => {
          const snap = await fTx.get(db.doc(`unilevel_agents/${uid}`));
          return snap.exists ? (snap.data() as ServerAgentRecord) : null;
        },
        setAgent: async (agent) => {
          fTx.set(db.doc(`unilevel_agents/${agent.uid}`), agent);
        },
        getTransaction: async (id) => {
          const snap = await fTx.get(db.doc(`unilevel_transactions/${id}`));
          return snap.exists ? (snap.data() as ServerTransactionRecord) : null;
        },
        setTransaction: async (txRec) => {
          fTx.set(db.doc(`unilevel_transactions/${txRec.id}`), txRec);
        },
        getCommission: async (id) => {
          const snap = await fTx.get(db.doc(`unilevel_commissions/${id}`));
          return snap.exists ? (snap.data() as ServerCommissionRecord) : null;
        },
        setCommission: async (comm) => {
          fTx.set(db.doc(`unilevel_commissions/${comm.id}`), comm);
        },
        listCommissionsByTransaction: async (transactionId) => {
          const snap = await fTx.get(
            db.collection('unilevel_commissions').where('transactionId', '==', transactionId)
          );
          return snap.docs.map((d) => d.data() as ServerCommissionRecord);
        },
        getUtrLock: async (utrKey) => {
          const snap = await fTx.get(db.doc(`unilevel_utrs/${utrKey}`));
          return snap.exists ? (snap.data() as ServerUtrLockRecord) : null;
        },
        setUtrLock: async (lock) => {
          fTx.set(db.doc(`unilevel_utrs/${lock.utrKey}`), lock);
        },
        getCompliance: async (uid) => {
          const snap = await fTx.get(db.doc(`agent_compliance/${uid}`));
          return snap.exists ? (snap.data() as ServerComplianceRecord) : null;
        },
        setCompliance: async (rec) => {
          fTx.set(db.doc(`agent_compliance/${rec.uid}`), rec);
        },
        getMakerChecker: async (id) => {
          const snap = await fTx.get(db.doc(`maker_checker_requests/${id}`));
          return snap.exists ? (snap.data() as MakerCheckerRequest) : null;
        },
        setMakerChecker: async (req) => {
          fTx.set(db.doc(`maker_checker_requests/${req.id}`), req);
        },
        appendAuditLog: async (log) => {
          fTx.create(db.doc(`audit_logs/${log.id}`), log);
        },
      };
      return fn(ctx);
    });
  }

  async getPlan(): Promise<UnilevelPlanConfig> {
    const db = await this.getDb();
    const snap = await db.doc('settings/unilevel').get();
    return snap.exists
      ? ({ ...DEFAULT_UNILEVEL_CONFIG, ...(snap.data() as Partial<UnilevelPlanConfig>) } as UnilevelPlanConfig)
      : clone(DEFAULT_UNILEVEL_CONFIG);
  }

  async listPlanVersions(pageSize: number, cursor?: string): Promise<CursorPage<ServerPlanVersionRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(pageSize);
    let q = db.collection('unilevel_plan_versions').orderBy('version', 'desc').limit(size + 1);
    if (cursor) {
      const cSnap = await db.doc(`unilevel_plan_versions/${cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerPlanVersionRecord, 'id'>) })),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async getAgent(uid: string): Promise<ServerAgentRecord | null> {
    const db = await this.getDb();
    const snap = await db.doc(`unilevel_agents/${uid}`).get();
    return snap.exists ? (snap.data() as ServerAgentRecord) : null;
  }

  async listAllAgents(): Promise<ServerAgentRecord[]> {
    const all: ServerAgentRecord[] = [];
    for await (const batch of this.streamAgents(500)) {
      all.push(...batch);
    }
    return all;
  }

  async listAgents(opts: {
    status?: 'active' | 'suspended';
    includeCustomers?: boolean;
    search?: string;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerAgentRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(opts.pageSize);
    let q: import('firebase-admin/firestore').Query = db.collection('unilevel_agents');
    if (opts.status) q = q.where('status', '==', opts.status);
    if (!opts.includeCustomers) q = q.where('role', 'in', ['agent', 'admin']);
    q = q.orderBy('uid').limit(size + 1);
    if (opts.cursor) {
      const cSnap = await db.doc(`unilevel_agents/${opts.cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    const term = (opts.search || '').trim().toLowerCase();
    const rows = docs
      .map((d) => d.data() as ServerAgentRecord)
      .filter((a) =>
        !term
          ? true
          : a.fullName.toLowerCase().includes(term) ||
            a.agentCode.toLowerCase().includes(term) ||
            a.email.toLowerCase().includes(term)
      );
    return {
      rows,
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async listComplianceRecords(pageSize: number, cursor?: string): Promise<CursorPage<ServerComplianceRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(pageSize);
    let q = db.collection('agent_compliance').orderBy('updatedAtIso', 'desc').limit(size + 1);
    if (cursor) {
      const cSnap = await db.doc(`agent_compliance/${cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => d.data() as ServerComplianceRecord),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async listDirectAgents(sponsorUid: string, pageSize: number, cursor?: string): Promise<CursorPage<ServerAgentRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(pageSize);
    let q = db
      .collection('unilevel_agents')
      .where('sponsorUid', '==', sponsorUid)
      .orderBy('uid')
      .limit(size + 1);
    if (cursor) {
      const cSnap = await db.doc(`unilevel_agents/${cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => d.data() as ServerAgentRecord),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async getTransaction(id: string): Promise<ServerTransactionRecord | null> {
    const db = await this.getDb();
    const snap = await db.doc(`unilevel_transactions/${id}`).get();
    return snap.exists ? (snap.data() as ServerTransactionRecord) : null;
  }

  async listTransactions(opts: {
    sellingAgentUid?: string;
    status?: UnilevelTransactionStatus;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerTransactionRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(opts.pageSize);
    let q: import('firebase-admin/firestore').Query = db.collection('unilevel_transactions');
    if (opts.sellingAgentUid) q = q.where('sellingAgentUid', '==', opts.sellingAgentUid);
    if (opts.status) q = q.where('status', '==', opts.status);
    if (!opts.includeStaging) q = q.where('isStaging', '==', false);
    q = q.orderBy('completedAtIso', 'desc').limit(size + 1);
    if (opts.cursor) {
      const cSnap = await db.doc(`unilevel_transactions/${opts.cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerTransactionRecord, 'id'>) })),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async listAllTransactions(includeStaging = false): Promise<ServerTransactionRecord[]> {
    const rows: ServerTransactionRecord[] = [];
    let cursor: string | undefined;
    while (true) {
      const page = await this.listTransactions({ includeStaging, pageSize: 500, cursor });
      rows.push(...page.rows);
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return rows;
  }

  async listCommissions(opts: {
    beneficiaryUid?: string;
    transactionId?: string;
    status?: UnilevelCommissionStatus;
    levelKey?: UnilevelLevelKey;
    includeStaging?: boolean;
    pageSize: number;
    cursor?: string;
  }): Promise<CursorPage<ServerCommissionRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(opts.pageSize);
    let q: import('firebase-admin/firestore').Query = db.collection('unilevel_commissions');
    if (opts.beneficiaryUid) q = q.where('beneficiaryUid', '==', opts.beneficiaryUid);
    if (opts.transactionId) q = q.where('transactionId', '==', opts.transactionId);
    if (opts.status) q = q.where('status', '==', opts.status);
    if (opts.levelKey) q = q.where('levelKey', '==', opts.levelKey);
    if (!opts.includeStaging) q = q.where('isStaging', '==', false);
    q = q.orderBy('createdAtIso', 'desc').limit(size + 1);
    if (opts.cursor) {
      const cSnap = await db.doc(`unilevel_commissions/${opts.cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerCommissionRecord, 'id'>) })),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async *streamCommissions(opts: {
    beneficiaryUid?: string;
    includeStaging?: boolean;
    batchSize?: number;
  }): AsyncGenerator<ServerCommissionRecord[], void, void> {
    const size = Math.min(500, Math.max(25, opts.batchSize ?? 200));
    let cursor: string | undefined;
    while (true) {
      const page = await this.listCommissions({
        beneficiaryUid: opts.beneficiaryUid,
        includeStaging: opts.includeStaging,
        pageSize: size,
        cursor,
      });
      if (page.rows.length > 0) yield page.rows;
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
  }

  async *streamAgents(batchSize = 200): AsyncGenerator<ServerAgentRecord[], void, void> {
    const db = await this.getDb();
    const size = Math.min(500, Math.max(25, batchSize));
    let lastDoc: import('firebase-admin/firestore').QueryDocumentSnapshot | null = null;
    while (true) {
      let q = db.collection('unilevel_agents').orderBy('uid').limit(size);
      if (lastDoc) q = q.startAfter(lastDoc);
      const snap = await q.get();
      if (snap.empty) break;
      yield snap.docs.map((d) => d.data() as ServerAgentRecord);
      if (snap.docs.length < size) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
  }

  async getCompliance(uid: string): Promise<ServerComplianceRecord | null> {
    const db = await this.getDb();
    const snap = await db.doc(`agent_compliance/${uid}`).get();
    return snap.exists ? (snap.data() as ServerComplianceRecord) : null;
  }

  async listMakerCheckerRequests(
    status: MakerCheckerStatus | undefined,
    pageSize: number,
    cursor?: string
  ): Promise<CursorPage<MakerCheckerRequest>> {
    const db = await this.getDb();
    const size = clampPageSize(pageSize);
    let q: import('firebase-admin/firestore').Query = db.collection('maker_checker_requests');
    if (status) q = q.where('status', '==', status);
    q = q.orderBy('createdAtIso', 'desc').limit(size + 1);
    if (cursor) {
      const cSnap = await db.doc(`maker_checker_requests/${cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MakerCheckerRequest, 'id'>) })),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async listAuditLogs(pageSize: number, cursor?: string): Promise<CursorPage<ServerAuditLogRecord>> {
    const db = await this.getDb();
    const size = clampPageSize(pageSize);
    let q = db.collection('audit_logs').orderBy('createdAtIso', 'desc').limit(size + 1);
    if (cursor) {
      const cSnap = await db.doc(`audit_logs/${cursor}`).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }
    const snap = await q.get();
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerAuditLogRecord, 'id'>) })),
      nextCursor: hasMore ? docs[docs.length - 1].id : null,
      hasMore,
    };
  }

  async computeTotals(includeStaging = false) {
    const transactions = await this.listAllTransactions(includeStaging);
    const commissions: ServerCommissionRecord[] = [];
    for await (const batch of this.streamCommissions({ includeStaging, batchSize: 500 })) {
      commissions.push(...batch);
    }
    return {
      transactionCount: transactions.length,
      commissionCount: commissions.length,
      transactions,
      commissions,
    };
  }
}

export function createUnilevelStore(config: UnilevelServerConfig): UnilevelStore {
  if (config.firebaseAdminEnabled) {
    return new FirestoreAdminUnilevelStore(config);
  }
  return new InMemoryUnilevelStore();
}
