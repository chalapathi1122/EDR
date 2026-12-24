import express, { type Request, type Response } from 'express';
import { sanitizeCsvCell } from '../../src/lib/finance.ts';
import { paiseToRupees } from '../../src/lib/unilevelPlan.ts';
import type {
  UnilevelCommissionStatus,
  UnilevelLevelKey,
  UnilevelTransactionStatus,
} from '../../src/lib/types.ts';
import {
  createAuthMiddleware,
  createOriginGuard,
  requireRole,
  type AuthedRequest,
  type TokenVerifierFn,
} from './auth.ts';
import type { UnilevelServerConfig } from './config.ts';
import { UnilevelBackendService, UnilevelHttpError } from './service.ts';
import { seedSyntheticStagingData } from './stagingSeed.ts';
import type { MakerCheckerStatus } from './types.ts';

function parsePageSize(raw: unknown, fallback = 25): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(200, Math.max(1, Math.floor(num)));
}

function parseBoolFlag(raw: unknown): boolean {
  if (raw === true || raw === 'true' || raw === '1') return true;
  return false;
}

function isStagingHeaderOrBody(req: Request): boolean {
  const headerVal = String(req.headers['x-staging-mode'] || '').toLowerCase();
  if (headerVal === 'true' || headerVal === '1') return true;
  return parseBoolFlag((req.body as { isStaging?: unknown })?.isStaging);
}

function handleError(res: Response, err: unknown): void {
  if (err instanceof UnilevelHttpError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  console.error('Unilevel API error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: 'An internal server error occurred while processing the request.' });
}

export function createUnilevelRouter(
  service: UnilevelBackendService,
  config: UnilevelServerConfig,
  tokenVerifier: TokenVerifierFn
) {
  const router = express.Router();
  const requireAuth = createAuthMiddleware(config, tokenVerifier, (uid) => service.lookupAgentRole(uid));

  // Simple in-memory per-IP rate limiter for sensitive financial API routes
  const buckets = new Map<string, { count: number; resetAt: number }>();
  router.use((req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (entry.count >= 120) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
      return;
    }
    entry.count += 1;
    next();
  });

  router.use(createOriginGuard(config));
  router.use(express.json({ limit: '128kb' }));

  // Public non-sensitive status (safety lock & backend mode only — zero secrets/PII)
  router.get('/status', (_req: Request, res: Response) => {
    res.json(service.getPublicStatus());
  });

  // All remaining routes require a verified Firebase ID token
  router.use(requireAuth);

  // Plan configuration & immutable version history
  router.get('/plan', async (_req: AuthedRequest, res: Response) => {
    try {
      res.json(await service.getPlan());
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/plan/versions', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      const page = await service.listPlanVersions(
        parsePageSize(req.query.pageSize, 25),
        typeof req.query.cursor === 'string' ? req.query.cursor : undefined
      );
      res.json(page);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/plan', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const result = await service.updatePlan(req.actor!, req.body, {
        isStaging: isStagingHeaderOrBody(req),
      });
      res.status(result.mode === 'pending_approval' ? 202 : 200).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Agents & permanent sponsor relationships
  router.get('/agents', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status = rawStatus === 'active' || rawStatus === 'suspended' ? rawStatus : undefined;
      res.json(
        await service.listAgents({
          status,
          includeCustomers: parseBoolFlag(req.query.includeCustomers),
          search: typeof req.query.search === 'string' ? req.query.search : undefined,
          pageSize: parsePageSize(req.query.pageSize, 25),
          cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/agents', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const agent = await service.registerOrSyncAgent(req.actor!, req.body || {});
      res.status(201).json(agent);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/agents/sync', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const agents = Array.isArray((req.body as { agents?: unknown })?.agents)
        ? (req.body as { agents: Array<Record<string, unknown>> }).agents
        : [];
      const mapped = agents.map((raw) => {
        const rawRole = raw?.role;
        const role: 'admin' | 'agent' | 'customer' | undefined =
          rawRole === 'admin' || rawRole === 'agent' || rawRole === 'customer'
            ? rawRole
            : undefined;
        return {
          uid: String(raw?.uid || ''),
          agentCode: String(raw?.agentCode || ''),
          fullName: String(raw?.fullName || ''),
          email: String(raw?.email || ''),
          role,
          status: raw?.status === 'suspended' ? ('suspended' as const) : ('active' as const),
          sponsorUid: typeof raw?.sponsorUid === 'string' && raw.sponsorUid.trim() ? raw.sponsorUid.trim() : undefined,
        };
      });
      const result = await service.syncAgentsBatch(req.actor!, mapped);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/agents/:uid/detail', async (req: AuthedRequest, res: Response) => {
    try {
      const detail = await service.getAgentDetail(
        req.actor!,
        String(req.params.uid || ''),
        parseBoolFlag(req.query.includeStaging)
      );
      res.json(detail);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/agents/:uid/sponsor', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const agent = await service.assignPermanentSponsor(
        req.actor!,
        String(req.params.uid || ''),
        String((req.body as { sponsorUid?: unknown })?.sponsorUid || '')
      );
      res.json(agent);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/genealogy/:uid', async (req: AuthedRequest, res: Response) => {
    try {
      const data = await service.getGenealogy(
        req.actor!,
        String(req.params.uid || ''),
        parsePageSize(req.query.pageSize, 25),
        typeof req.query.cursor === 'string' ? req.query.cursor : undefined
      );
      res.json(data);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Verified revenue registration & atomic commission generation
  router.post('/transactions', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await service.registerVerifiedTransaction(req.actor!, {
        transactionId: typeof body.transactionId === 'string' ? body.transactionId : undefined,
        sourcePurchaseId: typeof body.sourcePurchaseId === 'string' ? body.sourcePurchaseId : undefined,
        customerName: String(body.customerName || ''),
        projectName: String(body.projectName || ''),
        plotLabel: String(body.plotLabel || ''),
        propertyValue: Number(body.propertyValue || 0),
        eligibleRevenueCollected: body.eligibleRevenueCollected as number | string,
        sellingAgentUid: String(body.sellingAgentUid || ''),
        paymentReference: String(body.paymentReference || ''),
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        isStaging: isStagingHeaderOrBody(req),
        verifiedPayment: body.verifiedPayment === false ? false : true,
        confirmRevenueMatchesProperty: Boolean(body.confirmRevenueMatchesProperty),
      });
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/transactions', async (req: AuthedRequest, res: Response) => {
    try {
      const page = await service.listTransactions(req.actor!, {
        status: typeof req.query.status === 'string' ? (req.query.status as UnilevelTransactionStatus) : undefined,
        includeStaging: parseBoolFlag(req.query.includeStaging),
        pageSize: parsePageSize(req.query.pageSize, 25),
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
      });
      res.json(page);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Partial / full refunds & cancellations
  router.post('/transactions/:id/refund', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawType = String(body.type || 'full');
      const type = rawType === 'partial' || rawType === 'cancelled' ? rawType : 'full';
      const result = await service.refundTransaction(req.actor!, String(req.params.id || ''), {
        type,
        refundAmountINR: body.refundAmountINR as number | string | undefined,
        reason: String(body.reason || ''),
      });
      res.status(result.mode === 'pending_approval' ? 202 : 200).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Commissions ledger (cursor-paginated, role-scoped)
  router.get('/commissions', async (req: AuthedRequest, res: Response) => {
    try {
      const page = await service.listCommissions(req.actor!, {
        transactionId: typeof req.query.transactionId === 'string' ? req.query.transactionId : undefined,
        status: typeof req.query.status === 'string' ? (req.query.status as UnilevelCommissionStatus) : undefined,
        levelKey: typeof req.query.levelKey === 'string' ? (req.query.levelKey as UnilevelLevelKey) : undefined,
        includeStaging: parseBoolFlag(req.query.includeStaging),
        pageSize: parsePageSize(req.query.pageSize, 25),
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
      });
      res.json(page);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/commissions/:id/approve', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(await service.approveCommission(req.actor!, String(req.params.id || '')));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/commissions/:id/reject', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(
        await service.rejectCommission(
          req.actor!,
          String(req.params.id || ''),
          String((req.body as { reason?: unknown })?.reason || '')
        )
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/commissions/:id/pay', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const result = await service.recordCommissionPayout(
        req.actor!,
        String(req.params.id || ''),
        String((req.body as { utrReference?: unknown })?.utrReference || '')
      );
      res.status(result.mode === 'pending_approval' ? 202 : 200).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/commissions/:id/recovery-settle', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const result = await service.settleRecovery(
        req.actor!,
        String(req.params.id || ''),
        String((req.body as { recoveryNote?: unknown })?.recoveryNote || '')
      );
      res.status(result.mode === 'pending_approval' ? 202 : 200).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Compliance (KYC & masked bank account)
  router.get('/compliance', async (req: AuthedRequest, res: Response) => {
    try {
      res.json(
        await service.listCompliance(
          req.actor!,
          parsePageSize(req.query.pageSize, 50),
          typeof req.query.cursor === 'string' ? req.query.cursor : undefined
        )
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/compliance/submit', async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      res.status(201).json(
        await service.submitOwnCompliance(req.actor!, {
          panNumber: String(body.panNumber || ''),
          bankAccountName: String(body.bankAccountName || ''),
          bankAccountNumber: String(body.bankAccountNumber || ''),
          bankIfsc: String(body.bankIfsc || ''),
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/compliance/:uid/review', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      res.json(
        await service.reviewCompliance(req.actor!, String(req.params.uid || ''), {
          kycStatus: body.kycStatus === 'verified' ? 'verified' : 'rejected',
          bankVerified: Boolean(body.bankVerified),
          reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote : undefined,
          tdsOverrideRatePercent:
            body.tdsOverrideRatePercent !== undefined ? Number(body.tdsOverrideRatePercent) : undefined,
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  // Maker-checker approval queue
  router.get('/approvals', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status: MakerCheckerStatus | undefined =
        rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : undefined;
      res.json(
        await service.listMakerCheckerRequests(
          status,
          parsePageSize(req.query.pageSize, 25),
          typeof req.query.cursor === 'string' ? req.query.cursor : undefined
        )
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/approvals/:id/decide', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const decision = body.decision === 'approved' ? 'approved' : 'rejected';
      res.json(
        await service.decideMakerCheckerRequest(
          req.actor!,
          String(req.params.id || ''),
          decision,
          typeof body.note === 'string' ? body.note : undefined
        )
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  // Exact BigInt server-side financial reconciliation
  router.get('/reconciliation', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(await service.getReconciliation(parseBoolFlag(req.query.includeStaging)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/accounting-reconciliation', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(await service.getAccountingReconciliation(parseBoolFlag(req.query.includeStaging)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/dashboard-summary', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(
        await service.getDashboardSummary({
          includeStaging: parseBoolFlag(req.query.includeStaging),
          fromIso: typeof req.query.from === 'string' ? req.query.from : undefined,
          toIso: typeof req.query.to === 'string' ? req.query.to : undefined,
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  // Idempotent 25-agent synthetic staging seed (staging mode ONLY)
  router.post('/staging/seed', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      if (!config.stagingTestMode) {
        res.status(403).json({ error: 'Staging demo seeding is disabled in production mode.', code: 'STAGING_DISABLED' });
        return;
      }
      const seeded = await seedSyntheticStagingData(service, req.actor!);
      res.status(seeded.alreadySeeded ? 200 : 201).json(seeded);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Audited maker-checker workflow for any legitimate outstanding legacy obligation
  router.post('/legacy/settle-request', requireRole(['admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const reqRec = await service.requestLegacySettlement(req.actor!, {
        legacyRecordId: String(body.legacyRecordId || ''),
        legacyType: body.legacyType === 'referral' ? 'referral' : 'commission',
        beneficiaryName: String(body.beneficiaryName || ''),
        amountINR: Number(body.amountINR || 0),
        reason: String(body.reason || ''),
        isStaging: isStagingHeaderOrBody(req),
      });
      res.status(202).json(reqRec);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Streaming chunked CSV exports (NO 300-row truncation cap, formula-injection guarded)
  router.get('/exports/commissions.csv', async (req: AuthedRequest, res: Response) => {
    try {
      const includeStaging = parseBoolFlag(req.query.includeStaging);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sampada-unilevel-commissions.csv"');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const headers = [
        'CommissionID',
        'TransactionCode',
        'Date',
        'BeneficiaryCode',
        'BeneficiaryName',
        'Level',
        'EligibleRevenueINR',
        'RatePercent',
        'GrossCommissionINR',
        'TdsINR',
        'NetPayableINR',
        'Status',
        'RecoveryStatus',
        'UTR',
        'PlanVersion',
        'IsStaging',
      ];
      res.write(`${headers.map(sanitizeCsvCell).join(',')}\n`);

      for await (const batch of service.streamCommissions(req.actor!, includeStaging)) {
        const lines = batch
          .map((c) =>
            [
              c.id,
              c.transactionCode,
              c.createdAtIso,
              c.beneficiaryAgentCode,
              c.beneficiaryName,
              c.levelKey,
              paiseToRupees(BigInt(c.eligibleRevenuePaise || '0')).toFixed(2),
              c.ratePercent.toFixed(2),
              paiseToRupees(BigInt(c.commissionPaise || '0')).toFixed(2),
              paiseToRupees(BigInt(c.tdsPaise || '0')).toFixed(2),
              c.netPayablePaise ? paiseToRupees(BigInt(c.netPayablePaise)).toFixed(2) : '',
              c.status,
              c.recoveryStatus,
              c.utrReference || '',
              c.planVersion,
              c.isStaging ? 'true' : 'false',
            ]
              .map(sanitizeCsvCell)
              .join(',')
          )
          .join('\n');
        res.write(`${lines}\n`);
      }
      res.end();
    } catch (err) {
      if (!res.headersSent) handleError(res, err);
      else res.end();
    }
  });

  router.get('/exports/agents.csv', requireRole(['admin', 'checker']), async (_req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sampada-unilevel-agents.csv"');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const headers = ['UID', 'AgentCode', 'FullName', 'Role', 'Status', 'SponsorUID', 'SponsorCode', 'SponsorLocked', 'JoinedAt'];
      res.write(`${headers.map(sanitizeCsvCell).join(',')}\n`);

      for await (const batch of service.streamAgents()) {
        const lines = batch
          .map((a) =>
            [
              a.uid,
              a.agentCode,
              a.fullName,
              a.role,
              a.status,
              a.sponsorUid || '',
              a.sponsorCode || '',
              a.sponsorLocked ? 'true' : 'false',
              a.joinedAtIso,
            ]
              .map(sanitizeCsvCell)
              .join(',')
          )
          .join('\n');
        res.write(`${lines}\n`);
      }
      res.end();
    } catch (err) {
      if (!res.headersSent) handleError(res, err);
      else res.end();
    }
  });

  // Immutable audit logs
  router.get('/audit-logs', requireRole(['admin', 'checker']), async (req: AuthedRequest, res: Response) => {
    try {
      res.json(
        await service.listAuditLogs(
          parsePageSize(req.query.pageSize, 50),
          typeof req.query.cursor === 'string' ? req.query.cursor : undefined
        )
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}
