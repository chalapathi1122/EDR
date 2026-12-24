import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  GitBranch,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_UNILEVEL_CONFIG,
  UNILEVEL_COMPLIANCE_RULES,
  formatPaiseINR,
  type UnilevelPlanConfig,
} from '../../lib/unilevelPlan';
import {
  unilevelApi,
  type ApiAccountingReconciliation,
  type ApiAgentRecord,
  type ApiCommissionRecord,
  type ApiComplianceRecord,
  type ApiDashboardSummary,
  type ApiMakerCheckerRequest,
  type ApiPlanVersion,
  type ApiTransactionRecord,
  type BackendPublicStatus,
} from '../../lib/unilevelApi';
import type { CommissionRecord, Purchase, ReferralRewardRecord, UserProfile } from '../../lib/types';
import { AgentDetailView } from './AgentDetailView';
import { HistoricalArchiveView } from './HistoricalArchiveView';
import { UnilevelCalculator } from './UnilevelCalculator';

export type AgentHubSection =
  | 'agent_overview'
  | 'agent_all'
  | 'agent_add'
  | 'agent_network'
  | 'agent_ledger'
  | 'agent_payouts'
  | 'agent_kyc'
  | 'agent_reserve'
  | 'agent_reports'
  | 'agent_plan'
  | 'agent_archive';

interface AgentManagementHubProps {
  section: AgentHubSection;
  profile: UserProfile;
  backendStatus: BackendPublicStatus | null;
  firestoreAuthorizedAgents?: UserProfile[];
  prefillPurchase: Purchase | null;
  onClearPrefillPurchase: () => void;
  legacyCommissions: CommissionRecord[];
  legacyReferrals: ReferralRewardRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onNavigate: (section: AgentHubSection) => void;
}

const formatPaiseShort = (paiseStr: string) => {
  try {
    return formatPaiseINR(BigInt(paiseStr || '0'));
  } catch {
    return '₹0.00';
  }
};

function StatusChip({ status }: { status: string }) {
  const s = status.toLowerCase();
  const cls =
    s === 'paid' || s === 'verified' || s === 'active' || s === 'approved' || s === 'completed' || s === 'recovered'
      ? 'text-[#047857]'
      : s === 'pending' || s === 'pending_review' || s === 'partially_refunded' || s === 'recovery_due'
      ? 'text-[#9A6E14]'
      : 'text-[#B91C1C]';
  return <span className={`text-xs font-semibold capitalize ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 text-xs text-[#991B1B]">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Trusted Backend Request Failed</p>
          <p className="mt-0.5">{message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#FCA5A5] bg-white text-xs font-semibold text-[#991B1B] cursor-pointer whitespace-nowrap shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Retry
      </button>
    </div>
  );
}

function MonthlyComparisonChart({
  series,
}: {
  series: ApiDashboardSummary['monthlySeries'];
}) {
  if (!series.length) {
    return (
      <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center text-xs text-[#64748B]">
        No verified monthly revenue entries yet. Load the 25-agent staging dataset or register a verified transaction.
      </div>
    );
  }
  const maxVal = Math.max(
    1,
    ...series.flatMap((m) => [m.revenueINR, m.commissionINR, m.reserveINR])
  );
  const w = 680;
  const h = 220;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const groupW = innerW / series.length;
  const barW = Math.min(22, Math.max(8, groupW / 4.2));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#475569]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#0F2438]" /> Eligible Revenue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#0D6B57]" /> Agent Commissions (Direct + L1–L5)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#C9A24B]" /> Rewards Reserve
        </span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[440px] h-56" role="img" aria-label="Monthly revenue, commission, and rewards reserve chart">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + innerH * (1 - t);
            const labelVal = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#E2E8EE" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B">
                  ₹{labelVal >= 100000 ? `${(labelVal / 100000).toFixed(1)}L` : labelVal >= 1000 ? `${(labelVal / 1000).toFixed(0)}k` : labelVal}
                </text>
              </g>
            );
          })}
          {series.map((m, idx) => {
            const gx = padL + idx * groupW + groupW / 2;
            const revH = (m.revenueINR / maxVal) * innerH;
            const comH = (m.commissionINR / maxVal) * innerH;
            const resH = (m.reserveINR / maxVal) * innerH;
            return (
              <g key={m.month}>
                <rect x={gx - barW * 1.6} y={padT + innerH - revH} width={barW} height={revH} rx="3" fill="#0F2438" />
                <rect x={gx - barW * 0.45} y={padT + innerH - comH} width={barW} height={comH} rx="3" fill="#0D6B57" />
                <rect x={gx + barW * 0.7} y={padT + innerH - resH} width={barW} height={resH} rx="3" fill="#C9A24B" />
                <text x={gx} y={h - 10} textAnchor="middle" fontSize="10" fill="#475569">
                  {m.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface LazyNodeData {
  agent: ApiAgentRecord;
  directCount?: number;
  totalTeamCount?: number;
  activeTeamCount?: number;
  children?: ApiAgentRecord[];
  nextCursor?: string | null;
  loaded?: boolean;
  loading?: boolean;
}

export function AgentManagementHub({
  section,
  profile,
  backendStatus,
  firestoreAuthorizedAgents = [],
  prefillPurchase,
  onClearPrefillPurchase,
  legacyCommissions,
  legacyReferrals,
  onNotify,
  onError,
  onNavigate,
}: AgentManagementHubProps) {
  const includeStaging = backendStatus ? !backendStatus.realMoneyEnabled : true;
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedAgentUid, setSelectedAgentUid] = useState<string | null>(null);

  // Overview state
  const [summary, setSummary] = useState<ApiDashboardSummary | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Agents directory & add agent state
  const [agents, setAgents] = useState<ApiAgentRecord[]>([]);
  const [agentsCursor, setAgentsCursor] = useState<string | null>(null);
  const [agentsSearch, setAgentsSearch] = useState('');
  const [agentsStatusFilter, setAgentsStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [agentForm, setAgentForm] = useState({
    uid: '',
    agentCode: '',
    fullName: '',
    email: '',
    sponsorUid: '',
    status: 'active' as 'active' | 'suspended',
  });
  const [allSponsorOptions, setAllSponsorOptions] = useState<ApiAgentRecord[]>([]);

  // Lazy-load sponsor network state
  const [netRootUid, setNetRootUid] = useState('');
  const [netRootSummary, setNetRootSummary] = useState<{ directCount: number; totalTeamCount: number; activeTeamCount: number; levelsPresent: number } | null>(null);
  const [treeNodes, setTreeNodes] = useState<Record<string, LazyNodeData>>({});
  const [rootChildIds, setRootChildIds] = useState<string[]>([]);
  const [rootChildCursor, setRootChildCursor] = useState<string | null>(null);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  // Transactions & Commission Ledger state
  const [transactions, setTransactions] = useState<ApiTransactionRecord[]>([]);
  const [commissions, setCommissions] = useState<ApiCommissionRecord[]>([]);
  const [commCursor, setCommCursor] = useState<string | null>(null);
  const [commStatusFilter, setCommStatusFilter] = useState('');
  const [commLevelFilter, setCommLevelFilter] = useState('');
  const [showTxForm, setShowTxForm] = useState(false);
  const [txForm, setTxForm] = useState({
    sourcePurchaseId: '',
    customerName: '',
    projectName: '',
    plotLabel: '',
    propertyValue: '',
    eligibleRevenueCollected: '',
    sellingAgentUid: '',
    paymentReference: '',
    notes: '',
  });
  const [refundTarget, setRefundTarget] = useState<ApiTransactionRecord | null>(null);
  const [refundType, setRefundType] = useState<'partial' | 'full' | 'cancelled'>('partial');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [recoverTarget, setRecoverTarget] = useState<ApiCommissionRecord | null>(null);
  const [recoverNote, setRecoverNote] = useState('');

  // Payouts & Maker-Checker state
  const [payoutRows, setPayoutRows] = useState<ApiCommissionRecord[]>([]);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [approvals, setApprovals] = useState<ApiMakerCheckerRequest[]>([]);
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});

  // KYC state
  const [complianceRows, setComplianceRows] = useState<ApiComplianceRecord[]>([]);
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});

  // Rewards Reserve state
  const [reserveRows, setReserveRows] = useState<ApiCommissionRecord[]>([]);

  // Reports / Reconciliation state
  const [recon, setRecon] = useState<ApiAccountingReconciliation | null>(null);

  // Plan settings state
  const [planForm, setPlanForm] = useState<UnilevelPlanConfig>(DEFAULT_UNILEVEL_CONFIG);
  const [planVersions, setPlanVersions] = useState<ApiPlanVersion[]>([]);

  // Pre-fill Revenue form when user clicks "Register Verified Revenue" on an approved Purchase
  useEffect(() => {
    if (prefillPurchase && section === 'agent_ledger') {
      setShowTxForm(true);
      setTxForm({
        sourcePurchaseId: prefillPurchase.id,
        customerName: prefillPurchase.customerName,
        projectName: prefillPurchase.projectName,
        plotLabel: prefillPurchase.plotLabel,
        propertyValue: String(prefillPurchase.amount),
        eligibleRevenueCollected: '', // NEVER auto-fill with property value!
        sellingAgentUid: prefillPurchase.agentUid || '',
        paymentReference: prefillPurchase.paymentReference || '',
        notes: `Linked to approved purchase ${prefillPurchase.purchaseCode}. Enter ONLY actual collected company revenue.`,
      });
    }
  }, [prefillPurchase, section]);

  const loadSponsorChoices = useCallback(async () => {
    try {
      const res = await unilevelApi.listAgents({ pageSize: 100 });
      setAllSponsorOptions(res.rows);
      return res.rows;
    } catch {
      return [];
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const data = await unilevelApi.getDashboardSummary({
        includeStaging,
        from: dateFrom || undefined,
        to: dateTo || undefined,
      });
      setSummary(data);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, [includeStaging, dateFrom, dateTo]);

  const loadAgentsPage = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setApiError(null);
      try {
        const res = await unilevelApi.listAgents({
          status: agentsStatusFilter === 'all' ? undefined : agentsStatusFilter,
          search: agentsSearch.trim() || undefined,
          pageSize: 25,
          cursor,
        });
        setAgents(res.rows);
        setAgentsCursor(res.nextCursor);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Unable to load agents.');
      } finally {
        setLoading(false);
      }
    },
    [agentsSearch, agentsStatusFilter]
  );

  const loadRootGenealogy = useCallback(
    async (uid: string, append = false, cursor?: string) => {
      if (!uid) return;
      setLoading(true);
      setApiError(null);
      try {
        const res = await unilevelApi.getGenealogy(uid, 25, cursor);
        setNetRootSummary(res.summary);
        setTreeNodes((prev) => {
          const next = { ...prev };
          for (const child of res.directChildren.rows) {
            if (!next[child.uid]) next[child.uid] = { agent: child };
          }
          return next;
        });
        setRootChildIds((prev) => {
          const incoming = res.directChildren.rows.map((r) => r.uid);
          if (!append) return incoming;
          const seen = new Set(prev);
          return [...prev, ...incoming.filter((id) => !seen.has(id))];
        });
        setRootChildCursor(res.directChildren.nextCursor);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Unable to load sponsor tree.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const toggleExpandLazyNode = async (uid: string) => {
    const isCurrentlyOpen = Boolean(expandedMap[uid]);
    if (isCurrentlyOpen) {
      setExpandedMap((p) => ({ ...p, [uid]: false }));
      return;
    }
    setExpandedMap((p) => ({ ...p, [uid]: true }));
    const existing = treeNodes[uid];
    if (existing?.loaded || existing?.loading) return;
    setTreeNodes((p) => ({ ...p, [uid]: { ...p[uid], loading: true } }));
    try {
      const res = await unilevelApi.getGenealogy(uid, 25);
      setTreeNodes((p) => {
        const next = { ...p };
        for (const c of res.directChildren.rows) {
          if (!next[c.uid]) next[c.uid] = { agent: c };
        }
        next[uid] = {
          ...next[uid],
          directCount: res.summary.directCount,
          totalTeamCount: res.summary.totalTeamCount,
          activeTeamCount: res.summary.activeTeamCount,
          children: res.directChildren.rows,
          nextCursor: res.directChildren.nextCursor,
          loaded: true,
          loading: false,
        };
        return next;
      });
    } catch (err) {
      setTreeNodes((p) => ({ ...p, [uid]: { ...p[uid], loading: false } }));
      onError(err instanceof Error ? err.message : 'Failed to expand node.');
    }
  };

  const loadLedger = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setApiError(null);
      try {
        const [txRes, commRes] = await Promise.all([
          unilevelApi.listTransactions({ includeStaging, pageSize: 25 }),
          unilevelApi.listCommissions({
            includeStaging,
            status: commStatusFilter || undefined,
            levelKey: commLevelFilter || undefined,
            pageSize: 25,
            cursor,
          }),
        ]);
        setTransactions(txRes.rows);
        setCommissions(commRes.rows);
        setCommCursor(commRes.nextCursor);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Unable to load commission ledger.');
      } finally {
        setLoading(false);
      }
    },
    [includeStaging, commStatusFilter, commLevelFilter]
  );

  const loadPayoutsAndApprovals = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [approvedRes, appRes] = await Promise.all([
        unilevelApi.listCommissions({ includeStaging, status: 'approved', pageSize: 50 }),
        unilevelApi.listApprovals(undefined, 40),
      ]);
      setPayoutRows(approvedRes.rows.filter((r) => r.levelKey !== 'rewards'));
      setApprovals(appRes.rows);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load payout queue.');
    } finally {
      setLoading(false);
    }
  }, [includeStaging]);

  const loadCompliance = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await unilevelApi.listCompliance(100);
      setComplianceRows(res.rows);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load KYC records.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReserve = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await unilevelApi.listCommissions({
        includeStaging,
        levelKey: 'rewards',
        pageSize: 100,
      });
      setReserveRows(res.rows);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load Rewards Reserve.');
    } finally {
      setLoading(false);
    }
  }, [includeStaging]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const rec = await unilevelApi.getAccountingReconciliation(includeStaging);
      setRecon(rec);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load accounting reconciliation.');
    } finally {
      setLoading(false);
    }
  }, [includeStaging]);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [cfg, vers] = await Promise.all([
        unilevelApi.getPlan(),
        unilevelApi.getPlanVersions(30),
      ]);
      setPlanForm(cfg);
      setPlanVersions(vers.rows);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load plan settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'agent_overview') {
      void loadOverview();
    } else if (section === 'agent_all') {
      void loadAgentsPage();
    } else if (section === 'agent_add') {
      void loadSponsorChoices();
    } else if (section === 'agent_network') {
      void loadSponsorChoices().then((opts) => {
        const chosen = netRootUid || opts[0]?.uid || '';
        if (chosen) {
          setNetRootUid(chosen);
          void loadRootGenealogy(chosen);
        }
      });
    } else if (section === 'agent_ledger') {
      void loadLedger();
      void loadSponsorChoices();
    } else if (section === 'agent_payouts') {
      void loadPayoutsAndApprovals();
    } else if (section === 'agent_kyc') {
      void loadCompliance();
    } else if (section === 'agent_reserve') {
      void loadReserve();
    } else if (section === 'agent_reports') {
      void loadReports();
    } else if (section === 'agent_plan') {
      void loadPlan();
    }
  }, [
    section,
    loadOverview,
    loadAgentsPage,
    loadSponsorChoices,
    loadRootGenealogy,
    loadLedger,
    loadPayoutsAndApprovals,
    loadCompliance,
    loadReserve,
    loadReports,
    loadPlan,
    netRootUid,
  ]);

  const handleSeedStaging = async () => {
    setBusyId('seed_staging');
    try {
      const res = await unilevelApi.seedStagingData();
      onNotify(res.summary);
      if (section === 'agent_overview') await loadOverview();
      if (section === 'agent_all') await loadAgentsPage();
      if (section === 'agent_ledger') await loadLedger();
      await loadSponsorChoices();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load staging demo dataset.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('add_agent');
    try {
      const created = await unilevelApi.registerAgent({
        uid: agentForm.uid.trim() || `ag_${Date.now()}`,
        agentCode: agentForm.agentCode.trim().toUpperCase(),
        fullName: agentForm.fullName.trim(),
        email: agentForm.email.trim(),
        sponsorUid: agentForm.sponsorUid || undefined,
        status: agentForm.status,
      });
      onNotify(`Agent ${created.fullName} (${created.agentCode}) registered via trusted backend.`);
      setAgentForm({ uid: '', agentCode: '', fullName: '', email: '', sponsorUid: '', status: 'active' });
      await loadSponsorChoices();
      onNavigate('agent_all');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to register agent.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegisterTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const rev = Number(txForm.eligibleRevenueCollected);
    const prop = Number(txForm.propertyValue);
    if (!Number.isFinite(rev) || rev <= 0) {
      onError('Enter actual eligible collected company revenue (> 0).');
      return;
    }
    setBusyId('register_tx');
    try {
      const res = await unilevelApi.registerTransaction({
        sourcePurchaseId: txForm.sourcePurchaseId.trim() || undefined,
        customerName: txForm.customerName.trim(),
        projectName: txForm.projectName.trim(),
        plotLabel: txForm.plotLabel.trim(),
        propertyValue: Number.isFinite(prop) && prop > 0 ? prop : rev,
        eligibleRevenueCollected: rev,
        sellingAgentUid: txForm.sellingAgentUid,
        paymentReference: txForm.paymentReference.trim(),
        notes: txForm.notes.trim() || undefined,
        isStaging: includeStaging,
      });
      onNotify(
        `Verified transaction ${res.transaction.transactionCode} recorded · ${res.commissions.length} ledger rows generated (${res.skipped.length} slots skipped).`
      );
      setShowTxForm(false);
      onClearPrefillPurchase();
      setTxForm({
        sourcePurchaseId: '',
        customerName: '',
        projectName: '',
        plotLabel: '',
        propertyValue: '',
        eligibleRevenueCollected: '',
        sellingAgentUid: '',
        paymentReference: '',
        notes: '',
      });
      await loadLedger();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to register verified transaction.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveComm = async (id: string) => {
    setBusyId(id);
    try {
      await unilevelApi.approveCommission(id);
      onNotify('Commission approved on trusted backend.');
      await loadLedger();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to approve commission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectComm = async (id: string) => {
    setBusyId(id);
    try {
      await unilevelApi.rejectCommission(id, 'Rejected by admin during ledger verification');
      onNotify('Commission rejected.');
      await loadLedger();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to reject commission.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePayComm = async (id: string) => {
    const utr = (utrInputs[id] || '').trim();
    if (utr.length < 6) {
      onError('Enter a unique UTR reference (at least 6 alphanumeric characters).');
      return;
    }
    setBusyId(id);
    try {
      const res = await unilevelApi.payCommission(id, utr);
      if (res.mode === 'pending_approval') {
        onNotify(`Payout queued for second-admin Maker-Checker approval (${res.request.id}).`);
      } else {
        onNotify(`Payout marked Paid with UTR ${utr}.`);
      }
      await loadPayoutsAndApprovals();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to process payout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideApproval = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    try {
      await unilevelApi.decideApproval(id, decision, approvalNotes[id] || undefined);
      onNotify(`Maker-checker request ${decision}.`);
      await loadPayoutsAndApprovals();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to decide approval.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setBusyId('refund_submit');
    try {
      const res = await unilevelApi.refundTransaction(refundTarget.id, {
        type: refundType,
        refundAmountINR: refundType === 'partial' ? Number(refundAmount) : undefined,
        reason: refundReason.trim(),
      });
      if (res.mode === 'pending_approval') {
        onNotify(`Refund queued for Maker-Checker review (${res.request.id}).`);
      } else {
        onNotify(`Refund applied · ${res.reversedCount} reversals created (${res.recoveryDueCount} recovery due).`);
      }
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      await loadLedger();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to apply refund.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoverTarget) return;
    setBusyId('recover_submit');
    try {
      const res = await unilevelApi.settleRecovery(recoverTarget.id, recoverNote.trim());
      if (res.mode === 'pending_approval') {
        onNotify(`Recovery settlement queued for Maker-Checker review (${res.request.id}).`);
      } else {
        onNotify('Recovery balance marked settled.');
      }
      setRecoverTarget(null);
      setRecoverNote('');
      await loadLedger();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to settle recovery.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewKyc = async (uid: string, kycStatus: 'verified' | 'rejected') => {
    setBusyId(uid);
    try {
      await unilevelApi.reviewCompliance(uid, {
        kycStatus,
        bankVerified: kycStatus === 'verified',
        reviewNote: kycNotes[uid] || undefined,
      });
      onNotify(`Agent KYC updated to ${kycStatus}.`);
      await loadCompliance();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to review KYC.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('save_plan');
    try {
      const res = await unilevelApi.updatePlan(planForm, includeStaging);
      if (res.mode === 'pending_approval') {
        onNotify(`Plan update submitted for Maker-Checker approval (${res.request.id}).`);
      } else {
        onNotify(`Plan updated to version v${res.plan.version}. Historical transactions remain unchanged.`);
      }
      await loadPlan();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update plan configuration.');
    } finally {
      setBusyId(null);
    }
  };

  const renderLazyBranch = (uid: string, depth: number): React.ReactNode => {
    const entry = treeNodes[uid];
    if (!entry) return null;
    const isOpen = Boolean(expandedMap[uid]);
    return (
      <div key={uid} className={depth > 0 ? 'ml-5 sm:ml-8 border-l border-[#CBD5E1] pl-3.5 pt-2' : 'pt-2'}>
        <div className="rounded-xl border border-[#DCE3EA] bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => void toggleExpandLazyNode(uid)}
              className="p-1 rounded-md bg-[#F1F5F9] text-[#0F2438] hover:bg-[#E2E8F0] cursor-pointer shrink-0"
              aria-label={isOpen ? 'Collapse children' : 'Expand children'}
            >
              {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0F2438] truncate">
                {entry.agent.fullName}
                <span className="ml-2 font-mono-num text-[11px] font-medium text-[#0D6B57]">
                  {entry.agent.agentCode}
                </span>
              </p>
              <p className="text-[11px] text-[#64748B]">
                Depth {depth} {depth >= 6 ? '· Excluded from payout (L6+)' : depth >= 1 ? `· Upline Level ${depth}` : '· Selected Root'}
                {' · '}
                <StatusChip status={entry.agent.status} />
              </p>
            </div>
          </div>
          <div className="text-xs font-mono-num text-[#475569] flex items-center gap-3 shrink-0">
            {entry.loaded ? (
              <>
                <span>Direct: <strong className="text-[#0F2438]">{entry.directCount ?? 0}</strong></span>
                <span>Team: <strong className="text-[#0F2438]">{entry.totalTeamCount ?? 0}</strong></span>
              </>
            ) : entry.loading ? (
              <span className="text-[#64748B]">Loading...</span>
            ) : (
              <button
                type="button"
                onClick={() => void toggleExpandLazyNode(uid)}
                className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
              >
                Load Downline
              </button>
            )}
          </div>
        </div>
        {isOpen && entry.children && (
          <div>
            {entry.children.length === 0 ? (
              <p className="ml-8 mt-1.5 text-[11px] text-[#94A3B8]">No direct sponsored agents under this branch.</p>
            ) : (
              entry.children.map((c) => renderLazyBranch(c.uid, depth + 1))
            )}
          </div>
        )}
      </div>
    );
  };

  if (section === 'agent_archive') {
    return (
      <HistoricalArchiveView
        legacyCommissions={legacyCommissions}
        legacyReferrals={legacyReferrals}
        isStaging={includeStaging}
        readOnlyRole="admin"
        onNotify={onNotify}
        onError={onError}
      />
    );
  }

  return (
    <div className="space-y-6">
      {apiError && (
        <ErrorCard
          message={apiError}
          onRetry={() => {
            if (section === 'agent_overview') void loadOverview();
            else if (section === 'agent_all') void loadAgentsPage();
            else if (section === 'agent_network' && netRootUid) void loadRootGenealogy(netRootUid);
            else if (section === 'agent_ledger') void loadLedger();
            else if (section === 'agent_payouts') void loadPayoutsAndApprovals();
            else if (section === 'agent_kyc') void loadCompliance();
            else if (section === 'agent_reserve') void loadReserve();
            else if (section === 'agent_reports') void loadReports();
            else if (section === 'agent_plan') void loadPlan();
          }}
        />
      )}

      {/* 1. AGENT OVERVIEW */}
      {section === 'agent_overview' && (
        <>
          <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0D5244] text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#C9A24B]/30">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E8C675]">
                5-Level Unilevel · Trusted Backend Ledger
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1">Agent Overview</h2>
              <p className="text-xs text-[#CFE0DC] mt-1">
                Live revenue-based commission summary separated strictly from Rewards Reserve and historical prior-plan archives.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {includeStaging && (
                <button
                  type="button"
                  disabled={busyId === 'seed_staging'}
                  onClick={handleSeedStaging}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#C9A24B] text-[#0F2438] hover:bg-[#DFB95E] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  {busyId === 'seed_staging' ? 'Seeding...' : 'Load 25-Agent Staging Demo'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('agent_ledger')}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-white/25 text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                Open Commission Ledger
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 bg-white rounded-2xl border border-[#D4DEE6] p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">From Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] text-[#0F2438]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] text-[#0F2438]"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0F2438] text-white cursor-pointer"
              >
                Apply Filter
              </button>
            </div>
            {summary && (
              <p className="text-xs font-medium text-[#475569]">
                Reconciliation:{' '}
                <strong className={summary.reconciled ? 'text-[#0D6B57]' : 'text-[#B91C1C]'}>
                  {summary.reconciled ? 'Zero Variance (₹0.00)' : `Variance ${formatPaiseShort(summary.variancePaise)}`}
                </strong>
              </p>
            )}
          </div>

          {loading && !summary ? (
            <div className="py-12 text-center text-sm text-[#64748B]">Loading Unilevel overview from backend...</div>
          ) : summary ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
                  <p className="text-xs text-[#64748B]">Total / Active Agents</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">
                    {summary.totalAgents} <span className="text-sm font-medium text-[#0D6B57]">/ {summary.activeAgents}</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    {summary.sponsoredAgents} downline · {summary.inactiveAgents} suspended
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
                  <p className="text-xs text-[#64748B]">Verified Net Revenue</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1">
                    {formatPaiseShort(summary.netRevenuePaise)}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Gross {formatPaiseShort(summary.grossRevenuePaise)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
                  <p className="text-xs text-[#64748B]">Direct Commission (4.00%)</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">
                    {formatPaiseShort(summary.directCommissionPaise)}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">L1–L5: {formatPaiseShort(
                    (BigInt(summary.l1Paise) + BigInt(summary.l2Paise) + BigInt(summary.l3Paise) + BigInt(summary.l4Paise) + BigInt(summary.l5Paise)).toString()
                  )}</p>
                </div>
                <div className="bg-[#FBF6E6] rounded-2xl border border-[#C9A24B]/50 p-5">
                  <p className="text-xs font-medium text-[#8E6A1E]">Rewards Reserve (Company Pool)</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">
                    {formatPaiseShort(summary.netRewardsReservePaise)}
                  </p>
                  <p className="text-[11px] text-[#8E6A1E] mt-1">Non-payable · separate from agent income</p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-4">
                  <p className="text-[11px] text-[#64748B]">Pending Payable</p>
                  <p className="font-mono-num text-lg font-bold text-[#9A6E14] mt-0.5">{formatPaiseShort(summary.pendingPayablePaise)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-4">
                  <p className="text-[11px] text-[#64748B]">Approved Ready to Pay</p>
                  <p className="font-mono-num text-lg font-bold text-[#0369A1] mt-0.5">{formatPaiseShort(summary.approvedPayablePaise)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-4">
                  <p className="text-[11px] text-[#64748B]">Paid (Gross / TDS)</p>
                  <p className="font-mono-num text-lg font-bold text-[#0D6B57] mt-0.5">{formatPaiseShort(summary.paidGrossPaise)}</p>
                  <p className="text-[10.5px] font-mono-num text-[#64748B]">TDS withheld: {formatPaiseShort(summary.tdsWithheldPaise)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#D4DEE6] p-4">
                  <p className="text-[11px] text-[#64748B]">Recovery Due (Refunds)</p>
                  <p className="font-mono-num text-lg font-bold text-[#B91C1C] mt-0.5">{formatPaiseShort(summary.recoveryDuePaise)}</p>
                </div>
              </div>

              {/* Level 1-5 Breakdown Strip */}
              <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
                <h3 className="font-display text-base font-semibold text-[#0F2438] mb-3">
                  Upline Commissions by Level (L1–L5)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: 'Level 1 (1.50%)', val: summary.l1Paise },
                    { label: 'Level 2 (1.00%)', val: summary.l2Paise },
                    { label: 'Level 3 (0.75%)', val: summary.l3Paise },
                    { label: 'Level 4 (0.50%)', val: summary.l4Paise },
                    { label: 'Level 5 (0.25%)', val: summary.l5Paise },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] p-3">
                      <p className="text-[11px] text-[#64748B]">{item.label}</p>
                      <p className="font-mono-num text-base font-bold text-[#0F2438] mt-0.5">{formatPaiseShort(item.val)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid lg:grid-cols-5 gap-5">
                <div className="lg:col-span-3 bg-white rounded-2xl border border-[#D4DEE6] p-5">
                  <h3 className="font-display text-base font-semibold text-[#0F2438] mb-3">
                    Monthly Revenue vs Commission vs Reserve
                  </h3>
                  <MonthlyComparisonChart series={summary.monthlySeries} />
                </div>
                <div className="lg:col-span-2 bg-white rounded-2xl border border-[#D4DEE6] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#0F2438]">Recent Verified Transactions</h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('agent_ledger')}
                      className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {summary.recentTransactions.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-6 text-center">No transactions recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E2E8EE]">
                      {summary.recentTransactions.map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F2438] truncate">{tx.transactionCode}</p>
                            <p className="text-[11px] text-[#64748B] truncate">
                              {tx.sellingAgentName} · {tx.plotLabel}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono-num font-bold text-[#0D6B57]">{formatPaiseShort(tx.eligibleRevenuePaise)}</p>
                            <StatusChip status={tx.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </>
      )}

      {/* 2. ALL AGENTS */}
      {section === 'agent_all' && (
        selectedAgentUid ? (
          <AgentDetailView
            agentUid={selectedAgentUid}
            includeStaging={includeStaging}
            onBack={() => setSelectedAgentUid(null)}
            onSelectAgent={(uid) => setSelectedAgentUid(uid)}
          />
        ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#0F2438]">All Onboarded Agents</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Canonical backend directory ({agents.length} shown · {firestoreAuthorizedAgents.length} authorized in Users &amp; Roles). Click any agent to view full L1–L5 team, sales &amp; payouts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {firestoreAuthorizedAgents.length > 0 && (
                <button
                  type="button"
                  disabled={busyId === 'sync_agents'}
                  onClick={async () => {
                    setBusyId('sync_agents');
                    setApiError(null);
                    try {
                      const payload = firestoreAuthorizedAgents.map((u) => ({
                        uid: u.uid,
                        agentCode: u.agentCode || `EDR-${u.uid.slice(0, 6).toUpperCase()}`,
                        fullName: u.fullName,
                        email: u.email,
                        role: u.role === 'admin' ? ('admin' as const) : ('agent' as const),
                        status: u.status === 'suspended' ? ('suspended' as const) : ('active' as const),
                        sponsorUid: u.referredByUid,
                      }));
                      const res = await unilevelApi.syncAgents(payload);
                      onNotify(
                        `Synced authorized agents: ${res.created} added, ${res.updated} updated, ${res.skipped} unchanged${res.conflicts.length ? `, ${res.conflicts.length} conflicts skipped` : ''}.`
                      );
                      await loadAgentsPage();
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Unable to sync authorized agents.';
                      setApiError(msg);
                      onError(msg);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#0D6B57] bg-[#F0FDF9] text-[#0D6B57] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'sync_agents' ? 'animate-spin' : ''}`} />
                  Sync Authorized Agents ({firestoreAuthorizedAgents.length})
                </button>
              )}
              {includeStaging && (
                <button
                  type="button"
                  disabled={busyId === 'seed_staging'}
                  onClick={handleSeedStaging}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#C9A24B] bg-[#FBF6E6] text-[#8E6A1E] cursor-pointer"
                >
                  Load 25-Agent Staging Demo
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('agent_add')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0D6B57] text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add Agent
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={agentsSearch}
                onChange={(e) => setAgentsSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadAgentsPage();
                }}
                placeholder="Search agent ID, name, or email..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
              />
            </div>
            <select
              value={agentsStatusFilter}
              onChange={(e) => setAgentsStatusFilter(e.target.value as typeof agentsStatusFilter)}
              className="px-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] text-[#0F2438]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <button
              type="button"
              onClick={() => void loadAgentsPage()}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0F2438] text-white cursor-pointer"
            >
              Search
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-4">Agent</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Permanent Sponsor</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Sponsor Lock</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                      {loading
                        ? 'Loading agents...'
                        : 'No agents synced into the backend directory yet. Click "Sync Authorized Agents" or "Load 25-Agent Staging Demo".'}
                    </td>
                  </tr>
                ) : (
                  agents.map((ag) => (
                    <tr
                      key={ag.uid}
                      className="odd:bg-white even:bg-[#F8FAFC] hover:bg-[#F0FDF9] transition-colors cursor-pointer"
                      onClick={() => setSelectedAgentUid(ag.uid)}
                    >
                      <td className="py-3 px-4">
                        <p className="text-xs font-semibold text-[#0F2438]">{ag.fullName}</p>
                        <p className="text-[11px] font-mono-num text-[#0D6B57]">{ag.agentCode}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569]">{ag.email}</td>
                      <td className="py-3 px-4 text-xs text-[#475569]">
                        {ag.sponsorName ? `${ag.sponsorName} (${ag.sponsorCode || ag.sponsorUid})` : 'Company Root'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusChip status={ag.status} />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569]">
                        {ag.sponsorLocked ? (
                          <span className="inline-flex items-center gap-1 text-[#0D6B57] font-medium">
                            <Lock className="w-3.5 h-3.5" /> Locked
                          </span>
                        ) : (
                          'Root / Open'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAgentUid(ag.uid);
                          }}
                          className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                        >
                          View Profile →
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {agentsCursor && (
              <div className="px-4 py-3 border-t border-[#E2E8EE] bg-[#F8FAFC] flex justify-end">
                <button
                  type="button"
                  onClick={() => void loadAgentsPage(agentsCursor)}
                  className="px-3.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold cursor-pointer"
                >
                  Load Next Page
                </button>
              </div>
            )}
          </div>
        </div>
        )
      )}

      {/* 3. ADD AGENT */}
      {section === 'agent_add' && (
        <div className="bg-white rounded-2xl border border-[#D4DEE6] p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#0F2438]">Onboard New Agent</h2>
            <p className="text-xs text-[#64748B] mt-1">
              Assign one permanent sponsor during onboarding. Circular sponsorship and post-lock sponsor changes are blocked server-side.
            </p>
          </div>
          <form onSubmit={handleAddAgent} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Full Name</label>
                <input
                  required
                  value={agentForm.fullName}
                  onChange={(e) => setAgentForm({ ...agentForm, fullName: e.target.value })}
                  placeholder="e.g. Suresh Reddy"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Agent Code</label>
                <input
                  required
                  value={agentForm.agentCode}
                  onChange={(e) => setAgentForm({ ...agentForm, agentCode: e.target.value })}
                  placeholder="e.g. SMP-AGT-102"
                  className="w-full px-3.5 py-2 text-xs font-mono-num rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={agentForm.email}
                  onChange={(e) => setAgentForm({ ...agentForm, email: e.target.value })}
                  placeholder="agent@example.com"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Agent UID (Optional)</label>
                <input
                  value={agentForm.uid}
                  onChange={(e) => setAgentForm({ ...agentForm, uid: e.target.value })}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3.5 py-2 text-xs font-mono-num rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Permanent Sponsor</label>
                <select
                  value={agentForm.sponsorUid}
                  onChange={(e) => setAgentForm({ ...agentForm, sponsorUid: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white focus:border-[#0D6B57] focus:outline-none"
                >
                  <option value="">Company Root (No Sponsor)</option>
                  {allSponsorOptions.map((sp) => (
                    <option key={sp.uid} value={sp.uid}>
                      {sp.fullName} ({sp.agentCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Account Status</label>
                <select
                  value={agentForm.status}
                  onChange={(e) => setAgentForm({ ...agentForm, status: e.target.value as 'active' | 'suspended' })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white focus:border-[#0D6B57] focus:outline-none"
                >
                  <option value="active">Active (Eligible)</option>
                  <option value="suspended">Suspended (Skipped in Payouts)</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busyId === 'add_agent'}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#0D6B57] text-white hover:bg-[#0B5A49] cursor-pointer disabled:opacity-60"
              >
                {busyId === 'add_agent' ? 'Registering...' : 'Register Agent on Backend'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('agent_all')}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. SPONSOR NETWORK (Lazy Server-Paginated Tree) */}
      {section === 'agent_network' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D6B57]">
                <GitBranch className="w-4 h-4" /> Single-Leg · Unlimited Width · Lazy Server-Side Pagination
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#0F2438] mt-0.5">
                Interactive Sponsor Network
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                Excludes un-onboarded ordinary customers. Payouts flow strictly up to Level 5; Level 6+ uplines are excluded automatically.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={netRootUid}
                onChange={(e) => {
                  setNetRootUid(e.target.value);
                  setExpandedMap({});
                  void loadRootGenealogy(e.target.value);
                }}
                className="px-3.5 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white text-[#0F2438]"
              >
                {allSponsorOptions.length === 0 ? (
                  <option value="">No onboarded agents yet</option>
                ) : (
                  allSponsorOptions.map((sp) => (
                    <option key={sp.uid} value={sp.uid}>
                      {sp.fullName} ({sp.agentCode})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {netRootSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-[#D4DEE6] p-4">
                <p className="text-[11px] text-[#64748B]">Direct Sponsored</p>
                <p className="font-mono-num text-xl font-bold text-[#0F2438]">{netRootSummary.directCount}</p>
              </div>
              <div className="bg-white rounded-xl border border-[#D4DEE6] p-4">
                <p className="text-[11px] text-[#64748B]">Total Team Size</p>
                <p className="font-mono-num text-xl font-bold text-[#0F2438]">{netRootSummary.totalTeamCount}</p>
              </div>
              <div className="bg-white rounded-xl border border-[#D4DEE6] p-4">
                <p className="text-[11px] text-[#64748B]">Active Team Agents</p>
                <p className="font-mono-num text-xl font-bold text-[#0D6B57]">{netRootSummary.activeTeamCount}</p>
              </div>
              <div className="bg-white rounded-xl border border-[#D4DEE6] p-4">
                <p className="text-[11px] text-[#64748B]">Levels Present</p>
                <p className="font-mono-num text-xl font-bold text-[#8E6A1E]">{netRootSummary.levelsPresent}</p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5 space-y-2">
            {rootChildIds.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#64748B]">
                {loading
                  ? 'Loading sponsor tree...'
                  : 'No direct sponsored agents under this root yet. Load the 25-agent staging dataset to explore a 6-level sponsor chain.'}
              </div>
            ) : (
              <>
                {rootChildIds.map((uid) => renderLazyBranch(uid, 1))}
                {rootChildCursor && (
                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => void loadRootGenealogy(netRootUid, true, rootChildCursor)}
                      className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold cursor-pointer"
                    >
                      Load More Direct Agents
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 5. COMMISSION LEDGER & PURCHASE REVENUE REGISTRATION */}
      {section === 'agent_ledger' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#0F2438]">Commission Ledger</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Server-calculated exact paise commissions generated exclusively from verified eligible collected company revenue.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void unilevelApi.downloadCsv('/exports/commissions.csv', includeStaging, 'Sampada_Unilevel_Commissions.csv').catch((e) => onError(e.message))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => setShowTxForm((v) => !v)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0D6B57] text-white cursor-pointer"
              >
                {showTxForm ? 'Close Revenue Form' : '+ Register Verified Revenue'}
              </button>
            </div>
          </div>

          {showTxForm && (
            <form onSubmit={handleRegisterTransaction} className="bg-white rounded-2xl border border-[#0D6B57]/40 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F2438]">
                    Register Verified Property Revenue
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {txForm.sourcePurchaseId
                      ? `Linked to purchase ${txForm.sourcePurchaseId}. Property value is reference-only — enter actual collected company revenue.`
                      : 'Enter actual eligible company commission revenue collected — never the total property value.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowTxForm(false);
                    onClearPrefillPurchase();
                  }}
                  className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Source Purchase ID</label>
                  <input
                    value={txForm.sourcePurchaseId}
                    onChange={(e) => setTxForm({ ...txForm, sourcePurchaseId: e.target.value })}
                    placeholder="Optional unique purchase ID"
                    className="w-full px-3 py-2 text-xs font-mono-num rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Customer Name</label>
                  <input
                    required
                    value={txForm.customerName}
                    onChange={(e) => setTxForm({ ...txForm, customerName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Direct Selling Agent</label>
                  <select
                    required
                    value={txForm.sellingAgentUid}
                    onChange={(e) => setTxForm({ ...txForm, sellingAgentUid: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="">Select agent...</option>
                    {allSponsorOptions.map((sp) => (
                      <option key={sp.uid} value={sp.uid}>
                        {sp.fullName} ({sp.agentCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Project Name</label>
                  <input
                    required
                    value={txForm.projectName}
                    onChange={(e) => setTxForm({ ...txForm, projectName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Plot Label</label>
                  <input
                    required
                    value={txForm.plotLabel}
                    onChange={(e) => setTxForm({ ...txForm, plotLabel: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Bank Payment Reference</label>
                  <input
                    required
                    value={txForm.paymentReference}
                    onChange={(e) => setTxForm({ ...txForm, paymentReference: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Property Value (Reference Only)</label>
                  <input
                    type="number"
                    min="0"
                    value={txForm.propertyValue}
                    onChange={(e) => setTxForm({ ...txForm, propertyValue: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-num rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0D6B57] mb-1">
                    Eligible Revenue Collected (INR) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={txForm.eligibleRevenueCollected}
                    onChange={(e) => setTxForm({ ...txForm, eligibleRevenueCollected: e.target.value })}
                    placeholder="Actual company revenue ONLY"
                    className="w-full px-3 py-2 text-xs font-mono-num font-bold rounded-xl border-2 border-[#0D6B57]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F2438] mb-1">Notes</label>
                  <input
                    value={txForm.notes}
                    onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={busyId === 'register_tx'}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#0F2438] text-white cursor-pointer disabled:opacity-60"
                >
                  {busyId === 'register_tx' ? 'Generating...' : 'Verify & Generate 5-Level Commissions'}
                </button>
              </div>
            </form>
          )}

          {/* Recent Verified Transactions for Refund/Cancellation */}
          {transactions.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
              <div className="px-4 py-3 border-b border-[#E2E8EE] bg-[#F8FAFC] flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2438]">
                  Verified Revenue Transactions ({transactions.length})
                </h3>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Seller · Plot</th>
                    <th className="py-3 px-4 text-right">Property Ref</th>
                    <th className="py-3 px-4 text-right">Eligible Rev</th>
                    <th className="py-3 px-4 text-right">Refunded</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8EE]">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="odd:bg-white even:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2438]">{tx.transactionCode}</td>
                      <td className="py-2.5 px-4 text-[#475569]">{tx.sellingAgentName} · {tx.plotLabel}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#64748B]">₹{tx.propertyValue.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{formatPaiseShort(tx.eligibleRevenuePaise)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#B91C1C]">{formatPaiseShort(tx.refundedRevenuePaise)}</td>
                      <td className="py-2.5 px-4"><StatusChip status={tx.status} /></td>
                      <td className="py-2.5 px-4 text-right">
                        {tx.status !== 'refunded' && tx.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(tx);
                              setRefundType('partial');
                              setRefundAmount('');
                              setRefundReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#FCA5A5] text-[#B91C1C] font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Commission Rows Filter & Table */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={commStatusFilter}
              onChange={(e) => setCommStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="paid">Paid</option>
              <option value="rejected">Rejected</option>
              <option value="reversed">Reversed</option>
            </select>
            <select
              value={commLevelFilter}
              onChange={(e) => setCommLevelFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
            >
              <option value="">All Slots</option>
              <option value="direct">Direct (4.00%)</option>
              <option value="L1">Level 1 (1.50%)</option>
              <option value="L2">Level 2 (1.00%)</option>
              <option value="L3">Level 3 (0.75%)</option>
              <option value="L4">Level 4 (0.50%)</option>
              <option value="L5">Level 5 (0.25%)</option>
              <option value="rewards">Rewards Reserve (2.00%)</option>
            </select>
            <button
              type="button"
              onClick={() => void loadLedger()}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0F2438] text-white cursor-pointer"
            >
              Apply
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Transaction · Slot</th>
                  <th className="py-3 px-4">Beneficiary</th>
                  <th className="py-3 px-4 text-right">Rate</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {commissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                      {loading ? 'Loading commission ledger...' : 'No commission rows match your filter.'}
                    </td>
                  </tr>
                ) : (
                  commissions.map((c) => (
                    <tr key={c.id} className="odd:bg-white even:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4">
                        <p className="font-mono-num font-semibold text-[#0F2438]">{c.transactionCode}</p>
                        <p className="text-[11px] text-[#64748B]">{c.levelLabel} · v{c.planVersion}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#0F2438]">{c.beneficiaryName}</p>
                        <p className="text-[11px] font-mono-num text-[#64748B]">{c.beneficiaryAgentCode}</p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#475569]">{c.ratePercent.toFixed(2)}%</td>
                      <td className={`py-2.5 px-4 text-right font-mono-num font-bold ${c.isReversal ? 'text-[#B91C1C]' : c.levelKey === 'rewards' ? 'text-[#8E6A1E]' : 'text-[#0D6B57]'}`}>
                        {formatPaiseShort(c.commissionPaise)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusChip status={c.status} />
                        {c.recoveryStatus === 'recovery_due' && (
                          <p className="text-[10.5px] font-mono-num text-[#B91C1C]">
                            Recovery Due: {formatPaiseShort(c.recoveryBalancePaise)}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        {c.status === 'pending' && !c.isReversal && c.levelKey !== 'rewards' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => void handleApproveComm(c.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#0D6B57] text-white font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => void handleRejectComm(c.id)}
                              className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-[#475569] font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {c.recoveryStatus === 'recovery_due' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRecoverTarget(c);
                              setRecoverNote('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-[#C9A24B] bg-[#FBF6E6] text-[#8E6A1E] font-semibold cursor-pointer"
                          >
                            Settle Recovery
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {commCursor && (
              <div className="px-4 py-3 border-t border-[#E2E8EE] bg-[#F8FAFC] flex justify-end">
                <button
                  type="button"
                  onClick={() => void loadLedger(commCursor)}
                  className="px-3.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold cursor-pointer"
                >
                  Load Next Page
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. PAYOUT MANAGEMENT & MAKER-CHECKER QUEUE */}
      {section === 'agent_payouts' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <div className="p-5 border-b border-[#E2E8EE] flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0F2438] inline-flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#0D6B57]" /> Approved Payout Queue ({payoutRows.length})
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Requires unique UTR reference. Maker-checker and KYC verification gates are enforced server-side.
                </p>
              </div>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Beneficiary</th>
                  <th className="py-3 px-4">Transaction · Slot</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Unique UTR Reference</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {payoutRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#64748B]">
                      No approved commissions awaiting payout.
                    </td>
                  </tr>
                ) : (
                  payoutRows.map((p) => (
                    <tr key={p.id} className="odd:bg-white even:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0F2438]">{p.beneficiaryName}</p>
                        <p className="text-[11px] font-mono-num text-[#64748B]">{p.beneficiaryAgentCode}</p>
                      </td>
                      <td className="py-3 px-4 text-[#475569]">{p.transactionCode} · {p.levelLabel}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0D6B57]">
                        {formatPaiseShort(p.commissionPaise)}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          value={utrInputs[p.id] || ''}
                          onChange={(e) => setUtrInputs({ ...utrInputs, [p.id]: e.target.value })}
                          placeholder="e.g. STGUTR202601"
                          className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] font-mono-num text-xs w-44"
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handlePayComm(p.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F2438] text-white font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {includeStaging ? 'Simulate Payout' : 'Mark Paid'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <div className="p-5 border-b border-[#E2E8EE]">
              <h3 className="font-display text-lg font-semibold text-[#0F2438]">
                Maker-Checker Approvals Queue ({approvals.length})
              </h3>
              <p className="text-xs text-[#64748B]">
                Signed in as {profile.email}. Self-approval by the original maker is strictly blocked server-side.
              </p>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Type · Summary</th>
                  <th className="py-3 px-4">Maker</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Checker Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {approvals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#64748B]">
                      No maker-checker approval requests queued.
                    </td>
                  </tr>
                ) : (
                  approvals.map((req) => (
                    <tr key={req.id} className="odd:bg-white even:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0F2438]">{req.actionType.replace(/_/g, ' ')}</p>
                        <p className="text-[11px] text-[#64748B]">{req.summary}</p>
                      </td>
                      <td className="py-3 px-4 text-[#475569]">{req.makerEmail}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">
                        {req.amountPaise ? formatPaiseShort(req.amountPaise) : '—'}
                      </td>
                      <td className="py-3 px-4"><StatusChip status={req.status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {req.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              value={approvalNotes[req.id] || ''}
                              onChange={(e) => setApprovalNotes({ ...approvalNotes, [req.id]: e.target.value })}
                              placeholder="Note"
                              className="px-2 py-1 text-xs border border-[#CBD5E1] rounded-lg w-28"
                            />
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => void handleDecideApproval(req.id, 'approved')}
                              className="px-2.5 py-1 rounded-lg bg-[#0D6B57] text-white font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => void handleDecideApproval(req.id, 'rejected')}
                              className="px-2.5 py-1 rounded-lg border border-[#FCA5A5] text-[#B91C1C] font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#64748B]">{req.checkerEmail || 'Reviewed'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. KYC & BANK VERIFICATION */}
      {section === 'agent_kyc' && (
        <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
          <div className="p-5 border-b border-[#E2E8EE]">
            <h2 className="font-display text-2xl font-semibold text-[#0F2438] inline-flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0D6B57]" /> KYC &amp; Bank Verification
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              PAN and bank account numbers are masked server-side; raw unmasked sensitive identifiers are never returned to the browser.
            </p>
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Agent</th>
                <th className="py-3 px-4">Masked PAN</th>
                <th className="py-3 px-4">Bank Account / IFSC</th>
                <th className="py-3 px-4">KYC Status</th>
                <th className="py-3 px-4 text-right">Review Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8EE]">
              {complianceRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                    No KYC submissions found yet.
                  </td>
                </tr>
              ) : (
                complianceRows.map((row) => (
                  <tr key={row.uid} className="odd:bg-white even:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F2438]">{row.fullName}</p>
                      <p className="text-[11px] font-mono-num text-[#64748B]">{row.agentCode}</p>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#475569]">{row.panMasked || '—'}</td>
                    <td className="py-3 px-4 text-[#475569]">
                      <p className="font-mono-num">XXXX-{row.bankAccountLast4 || '----'} · {row.bankIfsc || '—'}</p>
                      <p className="text-[11px] text-[#64748B]">{row.bankAccountName || '—'}</p>
                    </td>
                    <td className="py-3 px-4"><StatusChip status={row.kycStatus} /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          value={kycNotes[row.uid] || ''}
                          onChange={(e) => setKycNotes({ ...kycNotes, [row.uid]: e.target.value })}
                          placeholder="Review note"
                          className="px-2 py-1 border border-[#CBD5E1] rounded-lg text-xs w-28"
                        />
                        <button
                          type="button"
                          disabled={busyId === row.uid}
                          onClick={() => void handleReviewKyc(row.uid, 'verified')}
                          className="px-2.5 py-1 rounded-lg bg-[#0D6B57] text-white font-semibold cursor-pointer"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          disabled={busyId === row.uid}
                          onClick={() => void handleReviewKyc(row.uid, 'rejected')}
                          className="px-2.5 py-1 rounded-lg border border-[#FCA5A5] text-[#B91C1C] font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 8. REWARDS RESERVE (Company-Controlled Isolated Pool) */}
      {section === 'agent_reserve' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#C9A24B]/60 bg-[#FBF6E6] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8E6A1E]">Isolated Company-Controlled Pool</p>
              <h2 className="font-display text-2xl font-semibold text-[#0F2438]">Rewards Reserve (2.00%)</h2>
              <p className="text-xs text-[#5E4511] mt-1">
                Strictly non-payable company reserve for approved recognition programs. Never treated as payable individual agent commission income.
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-[#8E6A1E]">Net Reserve Balance</p>
              <p className="font-mono-num text-2xl font-bold text-[#0F2438]">
                {formatPaiseShort(
                  reserveRows.reduce((acc, r) => acc + BigInt(r.commissionPaise || '0'), 0n).toString()
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Transaction</th>
                  <th className="py-3 px-4">Project · Plot</th>
                  <th className="py-3 px-4 text-right">Eligible Rev</th>
                  <th className="py-3 px-4 text-right">Reserve (2.00%)</th>
                  <th className="py-3 px-4">Entry Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {reserveRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#64748B]">
                      No Rewards Reserve entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  reserveRows.map((r) => (
                    <tr key={r.id} className="odd:bg-white even:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2438]">{r.transactionCode}</td>
                      <td className="py-2.5 px-4 text-[#475569]">{r.projectName} · {r.plotLabel}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#475569]">{formatPaiseShort(r.eligibleRevenuePaise)}</td>
                      <td className={`py-2.5 px-4 text-right font-mono-num font-bold ${r.isReversal ? 'text-[#B91C1C]' : 'text-[#8E6A1E]'}`}>
                        {formatPaiseShort(r.commissionPaise)}
                      </td>
                      <td className="py-2.5 px-4 text-[#475569]">{r.isReversal ? 'Reversal Adjustment' : 'Reserve Allocation'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 9. AGENT PERFORMANCE REPORTS & RECONCILIATION */}
      {section === 'agent_reports' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#D4DEE6] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#0F2438] inline-flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#0D6B57]" /> Company Accounting Reconciliation
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Exact integer-paise verification comparing transactions, commission liabilities, payouts, TDS, recoveries, and isolated reserve.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void unilevelApi.downloadCsv('/exports/commissions.csv', includeStaging, 'Sampada_Commissions_Report.csv').catch((e) => onError(e.message))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Commissions CSV
                </button>
                <button
                  type="button"
                  onClick={() => void unilevelApi.downloadCsv('/exports/agents.csv', includeStaging, 'Sampada_Agents_Report.csv').catch((e) => onError(e.message))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Agents CSV
                </button>
              </div>
            </div>

            {recon && (
              <>
                <div className={`rounded-xl p-3.5 flex items-center justify-between text-xs border ${recon.reconciled ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    {recon.reconciled ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                    {recon.reconciled ? 'Ledger Reconciled — Zero Variance & Zero Duplicates' : `Variance Detected: ${formatPaiseShort(recon.variancePaise)}`}
                  </span>
                  <span className="font-mono-num">
                    Duplicate Tx: {recon.duplicateTxCount} · Duplicate Comm: {recon.duplicateCommCount}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {[
                    { k: 'Gross Eligible Cash Inflow (+)', v: recon.cashInflowGrossPaise },
                    { k: 'Refund Outflows (-)', v: recon.refundOutflowPaise },
                    { k: 'Net Eligible Revenue', v: recon.netEligibleRevenuePaise },
                    { k: 'Gross Commissions Accrued', v: recon.grossCommissionAccruedPaise },
                    { k: 'Commission Reversals', v: recon.commissionReversalsPaise },
                    { k: 'Net Agent Liability', v: recon.netAgentLiabilityPaise },
                    { k: 'TDS Withheld Payable', v: recon.tdsWithheldPaise },
                    { k: 'Net Cash Disbursed', v: recon.netCashDisbursedPaise },
                    { k: 'Recovery Receivable', v: recon.recoveryReceivablePaise },
                    { k: 'Rewards Reserve Liability', v: recon.rewardsReserveLiabilityPaise },
                    { k: 'Pending Payable', v: recon.pendingPayablePaise },
                    { k: 'Approved Ready Payable', v: recon.approvedPayablePaise },
                  ].map((item) => (
                    <div key={item.k} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] p-3">
                      <p className="text-[11px] text-[#64748B]">{item.k}</p>
                      <p className="font-mono-num text-sm font-bold text-[#0F2438] mt-0.5">{formatPaiseShort(item.v)}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <UnilevelCalculator />
        </div>
      )}

      {/* 10. PLAN SETTINGS */}
      {section === 'agent_plan' && (
        <div className="space-y-6">
          <form onSubmit={handleSavePlan} className="bg-white rounded-2xl border border-[#D4DEE6] p-6 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#0F2438]">
                5-Level Unilevel Plan Settings (v{planForm.version})
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                Future version edits never retroactively alter historical transactions or past commission records.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs">
              {[
                { key: 'directAgentRate' as const, label: 'Direct Agent %' },
                { key: 'level1Rate' as const, label: 'Level 1 %' },
                { key: 'level2Rate' as const, label: 'Level 2 %' },
                { key: 'level3Rate' as const, label: 'Level 3 %' },
                { key: 'level4Rate' as const, label: 'Level 4 %' },
                { key: 'level5Rate' as const, label: 'Level 5 %' },
                { key: 'rewardsReserveRate' as const, label: 'Rewards Reserve %' },
                { key: 'tdsRatePercent' as const, label: 'TDS Rate %' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block font-semibold text-[#0F2438] mb-1">{f.label}</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={Number(planForm[f.key] ?? 0)}
                    onChange={(e) => setPlanForm({ ...planForm, [f.key]: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono-num rounded-xl border border-[#CBD5E1]"
                  />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">TDS Rate Pending Chartered Accountant (CA) Approval</p>
                <p className="mt-0.5">
                  Do not assume 5% is correct for statutory filings. Confirm the exact TDS section and rate with a licensed CA before enabling live deductions. Live payouts always lock KYC &amp; bank verification ON.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs text-[#0F2438]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={planForm.planActive}
                  onChange={(e) => setPlanForm({ ...planForm, planActive: e.target.checked })}
                />
                Plan Active
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(planForm.tdsEnabled)}
                  onChange={(e) => setPlanForm({ ...planForm, tdsEnabled: e.target.checked })}
                />
                Enable TDS Deduction
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(planForm.tdsCaApproved)}
                  onChange={(e) => setPlanForm({ ...planForm, tdsCaApproved: e.target.checked })}
                />
                CA Approval Verified for TDS Rate
              </label>
              <label className={`inline-flex items-center gap-2 ${backendStatus?.realMoneyEnabled ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  disabled={Boolean(backendStatus?.realMoneyEnabled)}
                  checked={backendStatus?.realMoneyEnabled ? true : Boolean(planForm.requireKycForPayout)}
                  onChange={(e) => setPlanForm({ ...planForm, requireKycForPayout: e.target.checked })}
                />
                Require Verified KYC + Bank for Payout{backendStatus?.realMoneyEnabled ? ' (Locked Mandatory)' : ''}
              </label>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8EE]">
              <span className="text-xs font-mono-num text-[#475569]">
                Total Allocation:{' '}
                <strong className="text-[#0F2438]">
                  {(
                    planForm.directAgentRate +
                    planForm.level1Rate +
                    planForm.level2Rate +
                    planForm.level3Rate +
                    planForm.level4Rate +
                    planForm.level5Rate +
                    planForm.rewardsReserveRate
                  ).toFixed(2)}%
                </strong>
              </span>
              <button
                type="submit"
                disabled={busyId === 'save_plan'}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#0F2438] text-white cursor-pointer disabled:opacity-60"
              >
                {busyId === 'save_plan' ? 'Saving...' : 'Save New Plan Version'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#E2E8EE]">
              <h3 className="font-display text-base font-semibold text-[#0F2438]">Immutable Plan Version History</h3>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Version</th>
                  <th className="py-3 px-4 text-right">Direct</th>
                  <th className="py-3 px-4 text-right">L1</th>
                  <th className="py-3 px-4 text-right">L2</th>
                  <th className="py-3 px-4 text-right">L3</th>
                  <th className="py-3 px-4 text-right">L4</th>
                  <th className="py-3 px-4 text-right">L5</th>
                  <th className="py-3 px-4 text-right">Reserve</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {planVersions.map((v) => (
                  <tr key={v.id} className="odd:bg-white even:bg-[#F8FAFC] font-mono-num">
                    <td className="py-2.5 px-4 font-semibold text-[#0F2438]">v{v.version}</td>
                    <td className="py-2.5 px-4 text-right">{v.directAgentRate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right">{v.level1Rate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right">{v.level2Rate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right">{v.level3Rate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right">{v.level4Rate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right">{v.level5Rate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right text-[#8E6A1E]">{v.rewardsReserveRate.toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[#0D6B57]">{(v.totalBps / 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl bg-[#F8FAFC] border border-[#D4DEE6] p-5">
            <h3 className="font-display text-sm font-semibold text-[#0F2438] mb-2.5">
              Active Compliance Safeguards
            </h3>
            <ul className="grid sm:grid-cols-2 gap-2 text-xs text-[#475569]">
              {UNILEVEL_COMPLIANCE_RULES.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono-num font-semibold text-[#0D6B57]">0{idx + 1}.</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Refund / Cancellation Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F2438]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#D4DEE6] max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#0F2438]">
              Refund / Reversal · {refundTarget.transactionCode}
            </h3>
            <form onSubmit={handleRefundSubmit} className="space-y-3 text-xs">
              <select
                value={refundType}
                onChange={(e) => setRefundType(e.target.value as typeof refundType)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white"
              >
                <option value="partial">Partial Refund (Pro-rata reversal)</option>
                <option value="full">Full Refund (100% remaining revenue)</option>
                <option value="cancelled">Cancellation</option>
              </select>
              {refundType === 'partial' && (
                <input
                  type="number"
                  required
                  min="1"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Refund amount in INR"
                  className="w-full px-3 py-2 font-mono-num rounded-xl border border-[#CBD5E1]"
                />
              )}
              <textarea
                rows={3}
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Document refund/cancellation reason..."
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1]"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRefundTarget(null)} className="px-4 py-2 rounded-xl border border-[#CBD5E1] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busyId === 'refund_submit'} className="px-4 py-2 rounded-xl bg-[#B91C1C] text-white font-semibold cursor-pointer">
                  {busyId === 'refund_submit' ? 'Applying...' : 'Apply Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recovery Settlement Modal */}
      {recoverTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F2438]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#D4DEE6] max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#0F2438]">
              Settle Recovery Due · {formatPaiseShort(recoverTarget.recoveryBalancePaise)}
            </h3>
            <form onSubmit={handleRecoverSubmit} className="space-y-3 text-xs">
              <textarea
                rows={3}
                required
                value={recoverNote}
                onChange={(e) => setRecoverNote(e.target.value)}
                placeholder="Recovery UTR / adjustment reference..."
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1]"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRecoverTarget(null)} className="px-4 py-2 rounded-xl border border-[#CBD5E1] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busyId === 'recover_submit'} className="px-4 py-2 rounded-xl bg-[#0D6B57] text-white font-semibold cursor-pointer">
                  Mark Recovered
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
