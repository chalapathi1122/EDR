import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Award,
  Bell,
  Briefcase,
  Check,
  Copy,
  Download,
  FileText,
  Gift,
  GitBranch,
  LayoutGrid,
  Menu,
  Settings,
  Share2,
  ShieldCheck,
  Trophy,
  UserPlus,
} from 'lucide-react';
import {
  DEFAULT_UNILEVEL_CONFIG,
  UNILEVEL_COMPLIANCE_RULES,
  UNILEVEL_LEVEL_LABELS,
  UNILEVEL_REWARD_TIERS,
  bpsToPercent,
  computeMonthlyIncomeStatements,
  computeUnilevelRewardsProgress,
  formatPaiseINR,
  getTotalConfigBps,
  paiseToRupees,
  percentToBps,
  rupeesToPaise,
  type UnilevelLevelKey,
  type UnilevelPlanConfig,
} from '../lib/unilevelPlan';
import {
  fetchAgentCompliance,
  fetchUnilevelCommissions,
  fetchUnilevelDirectAgents,
  fetchUnilevelSettings,
  fetchUnilevelTransactions,
  submitOwnComplianceProfile,
} from '../lib/unilevelService';
import {
  exportToCsv,
  formatDateLabel,
  formatINR,
  formatINRCompact,
  statusLabel,
  statusPillClass,
} from '../lib/finance';
import {
  fetchCommissions,
  fetchInquiries,
  fetchPlots,
  fetchPurchases,
  fetchReferrals,
  submitInquiry,
  updateOwnProfile,
} from '../lib/firestoreService';
import type {
  AgentComplianceRecord,
  CommissionRecord,
  InquiryRecord,
  Plot,
  ProgramSettings,
  Purchase,
  ReferralRewardRecord,
  UnilevelAgentNode,
  UnilevelCommissionRecord,
  UnilevelTransactionRecord,
  UserProfile,
} from '../lib/types';
import { buildAgentReminders } from '../lib/notifications';
import { UnilevelNetworkTree } from './UnilevelNetworkTree';
import { MarketingBrochureModal } from './MarketingBrochureModal';
import { NotificationCenterModal } from './NotificationCenterModal';
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';
import { HistoricalArchiveView } from './agent/HistoricalArchiveView';
import { StagingModeBanner } from './agent/StagingModeBanner';
import { UnilevelCalculator } from './agent/UnilevelCalculator';
import { unilevelApi, type BackendPublicStatus } from '../lib/unilevelApi';

interface AgentDashboardProps {
  profile: UserProfile;
  settings: ProgramSettings;
  onProfileRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToHome: () => void;
}

type AgentTab = 'overview' | 'offers' | 'team' | 'sales' | 'commissions' | 'leads' | 'referrals' | 'profile';

export function AgentDashboard({
  profile,
  settings,
  onProfileRefresh,
  onSignOut,
  onBackToHome,
}: AgentDashboardProps) {
  const [tab, setTab] = useState<AgentTab>('overview');
  const [backendStatus, setBackendStatus] = useState<BackendPublicStatus | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRewardRecord[]>([]);
  const [leads, setLeads] = useState<InquiryRecord[]>([]);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [unilevelConfig, setUnilevelConfig] = useState<UnilevelPlanConfig>(DEFAULT_UNILEVEL_CONFIG);
  const [ulTransactions, setUlTransactions] = useState<UnilevelTransactionRecord[]>([]);
  const [ulCommissions, setUlCommissions] = useState<UnilevelCommissionRecord[]>([]);
  const [directAgentNodes, setDirectAgentNodes] = useState<UnilevelAgentNode[]>([]);
  const [compliance, setCompliance] = useState<AgentComplianceRecord | null>(null);
  const [ulLevelFilter, setUlLevelFilter] = useState<'all' | UnilevelLevelKey>('all');
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [brochureOpen, setBrochureOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Quick commission estimator (eligible company revenue collected — never property value)
  const [estRevenue, setEstRevenue] = useState(100000);

  // Assisted lead form
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadRange, setLeadRange] = useState('₹12 L – ₹50 L');
  const [leadProject, setLeadProject] = useState('EDR Emerald Enclave');
  const [leadNotes, setLeadNotes] = useState('');
  const [savingLead, setSavingLead] = useState(false);

  // Profile form
  const [pName, setPName] = useState(profile.fullName);
  const [pPhone, setPPhone] = useState(profile.phone);
  const [pCity, setPCity] = useState(profile.city);
  const [pBankName, setPBankName] = useState(profile.bankAccountName || '');
  const [pBankNo, setPBankNo] = useState(profile.bankAccountNumber || '');
  const [pIfsc, setPIfsc] = useState(profile.bankIfsc || '');
  const [pUpi, setPUpi] = useState(profile.upiId || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // KYC & Bank verification submission form
  const [kycPan, setKycPan] = useState('');
  const [kycAccName, setKycAccName] = useState(profile.bankAccountName || '');
  const [kycAccNo, setKycAccNo] = useState(profile.bankAccountNumber || '');
  const [kycIfsc, setKycIfsc] = useState(profile.bankIfsc || '');
  const [savingKyc, setSavingKyc] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [pu, co, rf, lds, pl, ulCfg, ulTx, ulComm, ulDirect, comp] = await Promise.all([
        fetchPurchases(profile),
        fetchCommissions(profile),
        fetchReferrals(profile),
        fetchInquiries(profile),
        fetchPlots(),
        fetchUnilevelSettings(),
        fetchUnilevelTransactions(profile),
        fetchUnilevelCommissions(profile),
        fetchUnilevelDirectAgents(profile.uid),
        fetchAgentCompliance(profile.uid),
      ]);
      setPurchases(pu);
      setCommissions(co);
      setReferrals(rf);
      setLeads(lds);
      setPlots(pl);
      setUnilevelConfig(ulCfg);
      setUlTransactions(ulTx);
      setUlCommissions(ulComm);
      setDirectAgentNodes(ulDirect);
      setCompliance(comp);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load agent workspace data.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadData();
    void unilevelApi
      .getStatus()
      .then((s) => setBackendStatus(s))
      .catch(() => setBackendStatus(null));
  }, [loadData]);

  const showNotice = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  };

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  // Exact BigInt paise KPIs from the 5-Level Unilevel Commission Ledger
  const ulMetrics = (() => {
    const levelIncomePaise: Record<'direct' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5', bigint> = {
      direct: 0n,
      L1: 0n,
      L2: 0n,
      L3: 0n,
      L4: 0n,
      L5: 0n,
    };
    let totalEarningsPaise = 0n;
    let pendingPaise = 0n;
    let paidPaise = 0n;
    let directSalesPaise = 0n;
    let teamSalesPaise = 0n;
    const seenDirectTx = new Set<string>();
    const seenTeamTx = new Set<string>();
    const activeTeamProducers = new Set<string>();

    for (const c of ulCommissions) {
      if (c.levelKey === 'rewards') continue;
      if (c.isReversal || c.status === 'rejected' || c.status === 'reversed') continue;
      const commPaise = BigInt(c.commissionPaise || '0');
      const revPaise = BigInt(c.eligibleRevenuePaise || '0');

      if (c.levelKey in levelIncomePaise) {
        const key = c.levelKey as 'direct' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
        levelIncomePaise[key] += commPaise;
      }
      totalEarningsPaise += commPaise;
      if (c.status === 'paid') {
        paidPaise += commPaise;
      } else if (c.status === 'pending' || c.status === 'approved') {
        pendingPaise += commPaise;
      }

      if (c.levelKey === 'direct') {
        if (!seenDirectTx.has(c.transactionId)) {
          seenDirectTx.add(c.transactionId);
          directSalesPaise += revPaise;
        }
      } else {
        activeTeamProducers.add(c.sellingAgentUid);
        if (!seenTeamTx.has(c.transactionId)) {
          seenTeamTx.add(c.transactionId);
          teamSalesPaise += revPaise;
        }
      }
    }

    // Fallback direct sales count from verified completed transactions attributed to this agent
    for (const tx of ulTransactions) {
      if (tx.status !== 'completed' && tx.status !== 'partially_refunded') continue;
      if (!seenDirectTx.has(tx.id)) {
        seenDirectTx.add(tx.id);
        const base = BigInt(tx.eligibleRevenuePaise || '0');
        const refunded = BigInt(tx.refundedRevenuePaise || '0');
        directSalesPaise += base > refunded ? base - refunded : 0n;
      }
    }

    const totalDirectAgents = directAgentNodes.length;
    const teamProducerIds = new Set<string>(directAgentNodes.map((n) => n.uid));
    activeTeamProducers.forEach((id) => teamProducerIds.add(id));
    const totalTeamAgents = teamProducerIds.size;

    const totalEligibleRevenueINR = paiseToRupees(directSalesPaise + teamSalesPaise);
    return {
      levelIncomePaise,
      totalEarningsPaise,
      pendingPaise,
      paidPaise,
      directSalesPaise,
      teamSalesPaise,
      totalDirectAgents,
      totalTeamAgents,
      totalEligibleRevenueINR,
    };
  })();

  const rewardsProgress = computeUnilevelRewardsProgress(ulMetrics.totalEligibleRevenueINR);
  const totalAllocationBps = getTotalConfigBps(unilevelConfig);
  const totalAllocationPct = bpsToPercent(totalAllocationBps);

  // Legacy historical totals (preserved read-only, clearly separated)
  const legacyCommissionTotal = commissions
    .filter((c) => c.status !== 'cancelled')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const referralTotal = referrals
    .filter((r) => r.status !== 'cancelled')
    .reduce((s, r) => s + r.bonusAmount, 0);

  const openPlotsCount = plots.filter((p) => p.status === 'available').length;
  const reservedPlotsCount = plots.filter((p) => p.status === 'reserved').length;
  const soldPlotsCount = plots.filter((p) => p.status === 'sold').length;
  const agentReminders = buildAgentReminders({
    profile,
    purchases,
    commissions,
    referrals,
    leads,
    settings,
  });

  const filteredUlCommissions = ulCommissions.filter(
    (c) => ulLevelFilter === 'all' || c.levelKey === ulLevelFilter
  );

  const safeEstRevenuePaise = (() => {
    try {
      return estRevenue > 0 ? rupeesToPaise(estRevenue) : 0n;
    } catch {
      return 0n;
    }
  })();
  const estDirectPaise = (safeEstRevenuePaise * percentToBps(unilevelConfig.directAgentRate) + 5000n) / 10000n;
  const estUplineTotalRateBps =
    percentToBps(unilevelConfig.level1Rate) +
    percentToBps(unilevelConfig.level2Rate) +
    percentToBps(unilevelConfig.level3Rate) +
    percentToBps(unilevelConfig.level4Rate) +
    percentToBps(unilevelConfig.level5Rate);
  const estUplinePoolPaise = (safeEstRevenuePaise * estUplineTotalRateBps + 5000n) / 10000n;

  const handleLogLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLead(true);
    setErrorBanner(null);
    try {
      await submitInquiry({
        name: leadName,
        phone: leadPhone,
        email: leadEmail,
        investmentRange: leadRange,
        preferredProject: leadProject,
        message: leadNotes || 'Agent-assisted booking request.',
        source: 'agent_assisted',
        agentUid: profile.uid,
        agentCode: profile.agentCode,
      });
      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
      setLeadNotes('');
      showNotice('Client lead logged and assigned to your Agent ID.');
      await loadData();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to log client lead.');
    } finally {
      setSavingLead(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorBanner(null);
    try {
      await updateOwnProfile(profile.uid, {
        fullName: pName,
        phone: pPhone,
        city: pCity,
        bankAccountName: pBankName,
        bankAccountNumber: pBankNo,
        bankIfsc: pIfsc,
        upiId: pUpi,
      });
      await onProfileRefresh();
      showNotice('Agent profile & payout account saved.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save agent profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', group: 'Workspace', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'offers', label: 'Unilevel Plan & Rewards', group: 'Workspace', icon: <Gift className="w-4 h-4" /> },
    { id: 'team', label: 'Sponsor Network', group: 'Workspace', icon: <GitBranch className="w-4 h-4" />, badge: ulMetrics.totalDirectAgents || undefined },
    { id: 'sales', label: 'Sales Pipeline', group: 'Workspace', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'leads', label: 'Assisted Leads', group: 'Workspace', icon: <UserPlus className="w-4 h-4" /> },
    { id: 'commissions', label: 'Unilevel Ledger', group: 'Earnings', icon: <Download className="w-4 h-4" /> },
    { id: 'referrals', label: 'Historical Archive', group: 'Earnings', icon: <Archive className="w-4 h-4" /> },
    { id: 'profile', label: 'Bank & Profile', group: 'Account', icon: <Settings className="w-4 h-4" /> },
  ];

  const shareUrl = `${window.location.origin}/?ref=${profile.referralCode}`;
  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col lg:flex-row">
      <PortalSidebar
        roleLabel="Agent Access"
        roleSubLabel={`5-Level Unilevel · ${unilevelConfig.directAgentRate.toFixed(2)}% Direct`}
        roleIcon={<Briefcase className="w-3.5 h-3.5" />}
        roleTone="gold"
        items={navItems}
        activeId={tab}
        onSelect={(id) => setTab(id as AgentTab)}
        userName={profile.fullName}
        userMeta={profile.agentCode || profile.referralCode}
        onSignOut={onSignOut}
        onBackToHome={onBackToHome}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        storageKey="edr_agent_sidebar_collapsed"
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#D4DEE6] px-5 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl text-[#0F2438] hover:bg-[#F4F6F8] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-[11px] text-[#51615D] min-w-0">
              <span className="font-semibold text-[#A67C23]">Agent Access</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{activeNavLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden xl:inline font-mono-num text-xs text-[#51615D]">
              Code: <strong className="text-[#0F1D1B]">{profile.agentCode}</strong>
            </span>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open reminders and alerts"
              className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#0F2438] hover:border-[#0D6B57] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-[#0D6B57]" />
              <span className="hidden sm:inline">Alerts</span>
              {agentReminders.length > 0 && (
                <span className="font-mono-num text-[10px] font-bold bg-[#DC2626] text-white px-1.5 py-0.5 rounded-full leading-none">
                  {agentReminders.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setBrochureOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold edr-btn-gold whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Marketing PDF
            </button>
            <button
              type="button"
              onClick={() => setTab('leads')}
              className="px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap cursor-pointer"
            >
              Log Client Lead
            </button>
          </div>
        </header>

        <StagingModeBanner status={backendStatus} />

        {toast && (
          <div className="mx-5 lg:mx-8 mt-4 p-3.5 rounded-xl bg-[#E9F4F1] border border-[#0D6B57]/25 text-xs font-medium text-[#0D6B57]">
            {toast}
          </div>
        )}
        {errorBanner && (
          <div className="mx-5 lg:mx-8 mt-4 p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
            {errorBanner}
          </div>
        )}

        <main className="p-5 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#51615D]">Loading agent workspace...</div>
          ) : tab === 'overview' ? (
            <>
              <div className="rounded-2xl edr-hero-dark text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_18px_36px_-22px_rgba(14,31,29,0.55)]">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-1">
                    5-Level Unilevel Plan · {unilevelConfig.planActive ? 'Active' : 'Paused'} · Unlimited Direct Width
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">Welcome, {profile.fullName}</h1>
                  <p className="text-xs text-[#CFE0DC] mt-1.5 font-mono-num">
                    Agent Code: {profile.agentCode || profile.referralCode} · Referral Code: {profile.referralCode}
                    {profile.referredByCode ? ` · Sponsor: ${profile.referredByCode}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('team')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 border border-white/25 text-white cursor-pointer whitespace-nowrap"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-[#6EE7B7]" />
                    Sponsor Network
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('commissions')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unilevel Ledger
                  </button>
                </div>
              </div>

              {/* Network, Revenue & Payout KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="edr-surface edr-surface-hover rounded-2xl p-5">
                  <p className="text-xs font-medium text-[#51615D]">Total Direct Agents</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1.5">{ulMetrics.totalDirectAgents}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Unlimited width permitted</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-5">
                  <p className="text-xs font-medium text-[#51615D]">Total Team Agents</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1.5">{ulMetrics.totalTeamAgents}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Direct + active L1–L5 producers</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-5">
                  <p className="text-xs font-medium text-[#51615D]">Direct Sales (Eligible Rev.)</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1.5">{formatPaiseINR(ulMetrics.directSalesPaise, false)}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Verified company revenue only</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-5">
                  <p className="text-xs font-medium text-[#51615D]">Team Sales (L1–L5 Rev.)</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0369A1] mt-1.5">{formatPaiseINR(ulMetrics.teamSalesPaise, false)}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Eligible revenue across 5 levels</p>
                </div>
              </div>

              {/* Earnings Summary Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="edr-surface edr-surface-hover rounded-2xl p-5 border-l-4 border-[#0D6B57]">
                  <p className="text-xs font-medium text-[#51615D]">Total Earnings (Unilevel)</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1.5">{formatPaiseINR(ulMetrics.totalEarningsPaise)}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Direct + Levels 1–5 (excl. reversals)</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-5 border-l-4 border-[#D97706]">
                  <p className="text-xs font-medium text-[#51615D]">Pending Commission</p>
                  <p className="font-mono-num text-2xl font-bold text-[#92400E] mt-1.5">{formatPaiseINR(ulMetrics.pendingPaise)}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Pending &amp; approved payouts</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-5 border-l-4 border-[#0F2438]">
                  <p className="text-xs font-medium text-[#51615D]">Paid Commission</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1.5">{formatPaiseINR(ulMetrics.paidPaise)}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">Disbursed with verified UTR</p>
                </div>
              </div>

              {/* Direct & Level-Wise Income Breakdown (Direct + L1–L5) */}
              <div className="edr-surface rounded-2xl p-5 sm:p-6 border border-[#CBD5E1] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D6B57]">
                      Exact Decimal Commission Breakdown
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#0F2438]">
                      Direct &amp; Level 1–5 Income
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg bg-[#E9F4F1] text-[#0D6B57] font-bold">
                    Total Plan Pool: {totalAllocationPct.toFixed(2)}% of Eligible Revenue
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {(
                    [
                      ['direct', 'Direct Income', unilevelConfig.directAgentRate],
                      ['L1', 'Level 1 Income', unilevelConfig.level1Rate],
                      ['L2', 'Level 2 Income', unilevelConfig.level2Rate],
                      ['L3', 'Level 3 Income', unilevelConfig.level3Rate],
                      ['L4', 'Level 4 Income', unilevelConfig.level4Rate],
                      ['L5', 'Level 5 Income', unilevelConfig.level5Rate],
                    ] as Array<['direct' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5', string, number]>
                  ).map(([key, label, rate]) => (
                    <div
                      key={key}
                      className="rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-[#475569]">{label}</span>
                        <span className="font-mono-num text-[10px] font-bold text-[#0D6B57]">{rate.toFixed(2)}%</span>
                      </div>
                      <p className="font-mono-num text-base font-extrabold text-[#0F2438] mt-1.5">
                        {formatPaiseINR(ulMetrics.levelIncomePaise[key])}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rewards Progress Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#13324D] to-[#0D6B57] border border-[#C9A24B]/50 p-5 sm:p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-2 flex-1 min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F0D284]">
                    <Trophy className="w-3.5 h-3.5" />
                    Rewards Progress · {unilevelConfig.rewardsReserveRate.toFixed(2)}% Reserve Pool
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    {rewardsProgress.nextTier
                      ? `Next Milestone: ${rewardsProgress.nextTier.label} (${formatINRCompact(rewardsProgress.remaining)} eligible revenue remaining)`
                      : 'All Unilevel Reward Milestones Achieved!'}
                  </h2>
                  <div className="max-w-lg space-y-1.5">
                    <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#F0D284] to-[#34D399] transition-all duration-300"
                        style={{ width: `${rewardsProgress.progressPct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#CBD5E1] font-mono-num">
                      {rewardsProgress.progressPct}% complete · {formatINRCompact(rewardsProgress.safeRev)} / {formatINRCompact(rewardsProgress.target)} eligible revenue collected
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('offers')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer whitespace-nowrap"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    View Plan &amp; Rewards
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrochureOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/22 border border-white/25 text-white cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Marketing PDF
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="edr-surface rounded-2xl p-6 space-y-4">
                  <p className="text-xs font-semibold text-[#0D6B57]">Your Permanent Sponsor &amp; Booking Codes</p>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8E5]">
                    <div>
                      <p className="text-[11px] text-[#51615D]">Agent Booking Code</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F1D1B]">{profile.agentCode || profile.referralCode}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(profile.agentCode || profile.referralCode, 'agt')}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[#DCE5E1] hover:border-[#0D6B57] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {copiedKey === 'agt' ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'agt' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#51615D]">Sponsor Invite Link (unlimited direct agents)</p>
                      <p className="font-mono-num text-xs text-[#0F1D1B] truncate">{shareUrl}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(shareUrl, 'lnk')}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[#DCE5E1] hover:border-[#0D6B57] cursor-pointer shrink-0"
                    >
                      {copiedKey === 'lnk' ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                {/* Live Eligible Revenue Commission Estimator */}
                <div className="edr-surface rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#0F5C4D]">Eligible Revenue Commission Estimator</p>
                    <span className="text-[11px] font-mono-num text-[#4A5754]">Direct: {unilevelConfig.directAgentRate.toFixed(2)}%</span>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-1">
                      Company Commission Revenue Collected (₹) — NOT Property Value
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={estRevenue}
                      onChange={(e) => setEstRevenue(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3.5 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-[#E2E6E4]">
                    <div>
                      <p className="text-[#4A5754]">Your Direct Commission</p>
                      <p className="font-mono-num text-lg font-semibold text-[#0F5C4D]">
                        {formatPaiseINR(estDirectPaise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4A5754]">Levels 1–5 Upline Pool</p>
                      <p className="font-mono-num text-lg font-semibold text-[#111C1A]">
                        {formatPaiseINR(estUplinePoolPaise)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-xl font-semibold text-[#111C1A]">
                    Active Plot Reference ({plots.length} total)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-[#059669] text-white">
                      {openPlotsCount} Available
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#D97706] text-white">
                      {reservedPlotsCount} Reserved
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#DC2626] text-white">
                      {soldPlotsCount} Sold
                    </span>
                  </div>
                </div>
                {plots.length > 0 && (
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                          <th className="py-3 px-4">Plot</th>
                          <th className="py-3 px-4">Project</th>
                          <th className="py-3 px-4 text-right">Property Price (Ref.)</th>
                          <th className="py-3 px-4 text-right">Area / Facing</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8EE]">
                        {plots.slice(0, 8).map((pl) => (
                          <tr key={pl.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                            <td className="py-2.5 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{pl.plotNumber}</td>
                            <td className="py-2.5 px-4 font-medium text-[#0F2438]">{pl.projectName}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatINR(pl.price)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num text-xs text-[#475569]">
                              {pl.areaSqYds} sq. yds · {pl.facing}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className={statusPillClass(pl.status)}>{statusLabel(pl.status)}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : tab === 'offers' ? (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-r from-[#0B1826] via-[#122D46] to-[#0D5244] border border-[#C9A24B]/50 p-6 sm:p-7 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xl">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F0D284]">
                    <Award className="w-3.5 h-3.5" />
                    Sampada 5-Level Unilevel Commission Plan · Single Leg · Unlimited Width
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
                    {totalAllocationPct.toFixed(2)}% Revenue-Based Allocation Across 5 Levels
                  </h2>
                  <p className="text-xs sm:text-sm text-[#CBD5E1] mt-1.5 max-w-2xl">
                    Commissions are calculated strictly on <strong>actual eligible company commission revenue collected</strong> from verified completed property transactions — never on property value and never for recruitment alone.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('team')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/12 border border-white/25 hover:bg-white/20 text-white cursor-pointer whitespace-nowrap"
                  >
                    <GitBranch className="w-4 h-4 text-[#6EE7B7]" />
                    Open Sponsor Network
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrochureOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" />
                    Marketing PDF
                  </button>
                </div>
              </div>

              {/* 7-Row Revenue-Based Allocation Table */}
              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-3.5 px-4">Beneficiary</th>
                      <th className="py-3.5 px-4 text-right">Commission Rate</th>
                      <th className="py-3.5 px-4 text-right">Example on ₹1,00,000 Revenue</th>
                      <th className="py-3.5 px-4">Eligibility Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {(
                      [
                        ['Direct Selling Agent', unilevelConfig.directAgentRate, 'Verified completed transaction attributed to agent'],
                        ['Level 1 Upline', unilevelConfig.level1Rate, 'Direct active sponsor of selling agent'],
                        ['Level 2 Upline', unilevelConfig.level2Rate, 'Active sponsor at Level 2 in chain'],
                        ['Level 3 Upline', unilevelConfig.level3Rate, 'Active sponsor at Level 3 in chain'],
                        ['Level 4 Upline', unilevelConfig.level4Rate, 'Active sponsor at Level 4 in chain'],
                        ['Level 5 Upline', unilevelConfig.level5Rate, 'Active sponsor at Level 5 in chain'],
                        ['Rewards Reserve', unilevelConfig.rewardsReserveRate, 'Pooled for milestone recognition & rewards'],
                      ] as Array<[string, number, string]>
                    ).map(([label, rate, rule]) => {
                      const exPaise = (10000000n * percentToBps(rate) + 5000n) / 10000n;
                      return (
                        <tr key={label} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-4 font-semibold text-[#0F2438]">{label}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{rate.toFixed(2)}%</td>
                          <td className="py-3 px-4 text-right font-mono-num text-[#0F2438]">{formatPaiseINR(exPaise)}</td>
                          <td className="py-3 px-4 text-xs text-[#475569]">{rule}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#0F2438]/5 font-bold">
                      <td className="py-3.5 px-4 text-[#0F2438]">Total Allocation</td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#0D6B57]">{totalAllocationPct.toFixed(2)}%</td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#0F2438]">
                        {formatPaiseINR((10000000n * totalAllocationBps + 5000n) / 10000n)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569]">Version v{unilevelConfig.version || 1} · {unilevelConfig.planActive ? 'Plan Active' : 'Plan Paused'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Rewards Progress Cards */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {UNILEVEL_REWARD_TIERS.map((tier) => {
                  const unlocked = rewardsProgress.safeRev >= tier.revenueTargetINR;
                  const pct = Math.min(100, Math.round((rewardsProgress.safeRev / tier.revenueTargetINR) * 100));
                  return (
                    <div
                      key={tier.id}
                      className={`rounded-2xl border p-5 space-y-3 ${
                        unlocked ? 'bg-[#ECFDF5] border-[#059669]/40' : 'bg-white border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F2438]">{tier.label}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${unlocked ? 'bg-[#059669] text-white' : 'bg-[#F1F5F9] text-[#475569]'}`}>
                          {unlocked ? 'Achieved' : `${pct}%`}
                        </span>
                      </div>
                      <p className="font-mono-num text-lg font-extrabold text-[#0D6B57]">
                        {formatINRCompact(tier.revenueTargetINR)}
                      </p>
                      <p className="text-xs text-[#475569]">{tier.description}</p>
                      <div className="w-full h-2 rounded-full bg-[#E2E8EE] overflow-hidden">
                        <div className="h-full bg-[#0D6B57] rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compliance & Safeguards */}
              <UnilevelCalculator />

              <div className="rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] p-5 sm:p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-[#0F2438] inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D6B57]" />
                  Financial &amp; Compliance Safeguards
                </h3>
                <ul className="grid sm:grid-cols-2 gap-2.5 text-xs text-[#475569]">
                  {UNILEVEL_COMPLIANCE_RULES.map((rule, i) => (
                    <li key={i} className="flex items-start gap-2 rounded-lg bg-white border border-[#E2E8EE] p-2.5">
                      <span className="font-mono-num font-bold text-[#0D6B57] shrink-0">0{i + 1}.</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : tab === 'sales' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Attributed Plot Sales</h2>
              {purchases.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No sales attributed to code <span className="font-mono-num font-semibold">{profile.agentCode}</span> yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Purchase</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Plot</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {purchases.map((p, idx) => (
                        <tr key={p.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{p.purchaseCode}</td>
                          <td className="py-3 px-4 font-medium text-[#0F2438]">{p.customerName}</td>
                          <td className="py-3 px-4 text-[#475569]">{p.plotLabel}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatINR(p.amount)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'commissions' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">5-Level Unilevel Commission Ledger</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">Calculated in exact paise from verified eligible company commission revenue collected.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ulLevelFilter}
                    onChange={(e) => setUlLevelFilter(e.target.value as 'all' | UnilevelLevelKey)}
                    className="px-3 py-1.5 text-xs border border-[#D4DBD7] bg-white rounded-lg"
                  >
                    <option value="all">All Levels</option>
                    <option value="direct">Direct</option>
                    <option value="L1">Level 1</option>
                    <option value="L2">Level 2</option>
                    <option value="L3">Level 3</option>
                    <option value="L4">Level 4</option>
                    <option value="L5">Level 5</option>
                  </select>
                  {filteredUlCommissions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        exportToCsv(
                          `Sampada_Unilevel_Commissions_${profile.agentCode || profile.referralCode}.csv`,
                          ['Tx Code', 'Plan Ver.', 'Level', 'Seller', 'Project', 'Plot', 'Eligible Revenue', 'Rate %', 'Gross Commission', 'TDS Withheld', 'Net Paid', 'Status', 'Recovery', 'UTR', 'Notes'],
                          filteredUlCommissions.map((c) => [
                            c.transactionCode,
                            c.planVersion ? `v${c.planVersion}` : '—',
                            c.levelLabel,
                            c.sellingAgentName,
                            c.projectName,
                            c.plotLabel,
                            c.eligibleRevenueAmount,
                            c.ratePercent,
                            c.commissionAmount,
                            c.tdsPaise ? paiseToRupees(BigInt(c.tdsPaise)) : 0,
                            c.netPayableAmount ?? (c.status === 'paid' ? c.commissionAmount : 0),
                            c.status,
                            c.recoveryStatus && c.recoveryStatus !== 'not_applicable' ? c.recoveryStatus : '',
                            c.utrReference || '',
                            c.reversalReason || '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0F5C4D] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  )}
                </div>
              </div>

              {/* Monthly Income Statements (Exact BigInt) */}
              {(() => {
                const monthlyStatements = computeMonthlyIncomeStatements(ulCommissions);
                if (monthlyStatements.length === 0) return null;
                return (
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                    <div className="px-5 py-3.5 border-b border-[#E2E8EE] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#0F2438]">Monthly Income Statements</h3>
                        <p className="text-[11px] text-[#64748B]">Excludes Rewards Reserve pool and rejected entries. All figures computed in exact paise.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          exportToCsv(
                            `Sampada_Monthly_Statement_${profile.agentCode || profile.referralCode}.csv`,
                            ['Month', 'Entries', 'Direct INR', 'Upline L1-L5 INR', 'Reversals INR', 'Gross Total INR', 'TDS Withheld INR', 'Net Paid INR'],
                            monthlyStatements.map((m) => [
                              m.month,
                              m.entryCount,
                              paiseToRupees(m.directPaise),
                              paiseToRupees(m.uplinePaise),
                              paiseToRupees(m.reversalsPaise),
                              paiseToRupees(m.grossTotalPaise),
                              paiseToRupees(m.tdsWithheldPaise),
                              paiseToRupees(m.netPaidPaise),
                            ])
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white hover:border-[#0D6B57] rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Statement CSV
                      </button>
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#0F2438] text-white text-[10.5px] font-semibold uppercase tracking-wider">
                          <th className="py-2.5 px-4">Month</th>
                          <th className="py-2.5 px-3 text-center">Entries</th>
                          <th className="py-2.5 px-4 text-right">Direct</th>
                          <th className="py-2.5 px-4 text-right">Upline (L1–L5)</th>
                          <th className="py-2.5 px-4 text-right">Reversals</th>
                          <th className="py-2.5 px-4 text-right">Gross Total</th>
                          <th className="py-2.5 px-4 text-right">TDS</th>
                          <th className="py-2.5 px-4 text-right">Net Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8EE]">
                        {monthlyStatements.map((m) => (
                          <tr key={m.month} className="odd:bg-white even:bg-[#F8FAFC]">
                            <td className="py-2.5 px-4 font-mono-num font-bold text-[#0F2438]">{m.month}</td>
                            <td className="py-2.5 px-3 text-center font-mono-num text-[#64748B]">{m.entryCount}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num">{formatPaiseINR(m.directPaise)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num">{formatPaiseINR(m.uplinePaise)}</td>
                            <td className={`py-2.5 px-4 text-right font-mono-num ${m.reversalsPaise < 0n ? 'text-[#B91C1C] font-semibold' : 'text-[#64748B]'}`}>
                              {formatPaiseINR(m.reversalsPaise)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatPaiseINR(m.grossTotalPaise)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num text-[#92400E]">{formatPaiseINR(m.tdsWithheldPaise)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{formatPaiseINR(m.netPaidPaise)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {filteredUlCommissions.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] rounded-2xl p-10 text-center text-sm text-[#4A5754]">
                  No 5-Level Unilevel commission entries recorded yet. Entries are generated when Admin verifies completed company revenue from a property transaction.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Tx Code</th>
                        <th className="py-3.5 px-4">Level</th>
                        <th className="py-3.5 px-4">Project · Plot</th>
                        <th className="py-3.5 px-4 text-right">Eligible Rev.</th>
                        <th className="py-3.5 px-4 text-right">Rate</th>
                        <th className="py-3.5 px-4 text-right">Gross / Net</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">UTR / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {filteredUlCommissions.map((c, idx) => (
                        <tr key={c.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">
                            {c.transactionCode}
                            {c.planVersion && <span className="block text-[10px] font-normal text-[#64748B]">Plan v{c.planVersion}</span>}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${c.isReversal ? 'bg-[#FEE2E2] text-[#B91C1C]' : c.levelKey === 'direct' ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#EFF6FF] text-[#1D4ED8]'}`}>
                              {UNILEVEL_LEVEL_LABELS[c.levelKey] || c.levelLabel}{c.isReversal ? (c.isPartialRefund ? ' (Partial Rev.)' : ' (Reversal)') : ''}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F2438]">{c.projectName}</p>
                            <p className="text-[11px] text-[#64748B]">{c.plotLabel} · By {c.sellingAgentName}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-xs">{formatPaiseINR(BigInt(c.eligibleRevenuePaise || '0'))}</td>
                          <td className="py-3 px-4 text-right font-mono-num text-xs">{c.ratePercent.toFixed(2)}%</td>
                          <td className={`py-3 px-4 text-right font-mono-num font-bold ${c.isReversal ? 'text-[#B91C1C]' : 'text-[#0D6B57]'}`}>
                            {formatPaiseINR(BigInt(c.commissionPaise || '0'))}
                            {c.tdsPaise && BigInt(c.tdsPaise) > 0n && (
                              <span className="block text-[10px] font-normal text-[#92400E]">
                                TDS -{formatPaiseINR(BigInt(c.tdsPaise))} · Net {formatPaiseINR(BigInt(c.netPayablePaise || '0'))}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className={statusPillClass(c.status)}>{statusLabel(c.status)}</span>
                            {c.recoveryStatus && c.recoveryStatus !== 'not_applicable' && (
                              <span className="block mt-1">
                                <span className={statusPillClass(c.recoveryStatus)}>{statusLabel(c.recoveryStatus)}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">
                            {c.utrReference || c.reversalReason || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'leads' ? (
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              <form onSubmit={handleLogLead} className="lg:col-span-5 edr-surface rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#111C1A]">Log Assisted Client Lead</h2>
                <div>
                  <label className="block text-xs font-medium mb-1">Client Name</label>
                  <input required value={leadName} onChange={(e) => setLeadName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Client Phone</label>
                  <input required value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Client Email (Optional)</label>
                  <input type="email" value={leadEmail} onChange={(e) => setLeadEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Budget Range</label>
                    <select value={leadRange} onChange={(e) => setLeadRange(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] bg-white">
                      <option>₹1 L – ₹12 L</option>
                      <option>₹12 L – ₹50 L</option>
                      <option>₹50 L – ₹2 Cr</option>
                      <option>₹2 Cr – ₹10 Cr</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Project</label>
                    <select value={leadProject} onChange={(e) => setLeadProject(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] bg-white">
                      <option>EDR Emerald Enclave</option>
                      <option>EDR Sovereign Ridge</option>
                      <option>EDR Lotus Courtyard</option>
                      <option>EDR Tirumala Meadows</option>
                      <option>EDR Golden Banyan</option>
                      <option>EDR Crestwood Greens</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Notes</label>
                  <textarea rows={2} value={leadNotes} onChange={(e) => setLeadNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] resize-none" />
                </div>
                <button type="submit" disabled={savingLead} className="w-full py-2.5 text-sm font-medium bg-[#0F5C4D] hover:bg-[#0B473B] text-white cursor-pointer">
                  {savingLead ? 'Submitting...' : 'Submit Client Lead'}
                </button>
              </form>

              <div className="lg:col-span-7 edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                <div className="px-5 py-4 border-b border-[#E2E6E4]">
                  <h3 className="font-display text-lg font-semibold text-[#111C1A]">Your Submitted Leads ({leads.length})</h3>
                </div>
                {leads.length === 0 ? (
                  <p className="p-8 text-sm text-center text-[#4A5754]">No leads submitted yet.</p>
                ) : (
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Project · Budget</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {leads.map((l, idx) => (
                        <tr key={l.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F2438]">{l.name}</p>
                            <p className="text-[11px] font-mono-num text-[#64748B]">{l.phone}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#475569]">{l.preferredProject} · {l.investmentRange}</td>
                          <td className="py-3 px-4 text-xs font-mono-num text-[#475569]">{formatDateLabel(l.createdAt)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(l.status)}>{statusLabel(l.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : tab === 'referrals' ? (
            <HistoricalArchiveView
              legacyCommissions={commissions}
              legacyReferrals={referrals}
              isStaging={backendStatus ? !backendStatus.realMoneyEnabled : true}
              readOnlyRole="agent"
              onNotify={(msg) => showNotice(msg)}
              onError={(msg) => setErrorBanner(msg)}
            />
          ) : tab === 'team' ? (
            <UnilevelNetworkTree
              mode="agent"
              currentUser={profile}
              config={unilevelConfig}
              transactions={ulTransactions}
              commissions={ulCommissions}
              directAgentNodes={directAgentNodes}
            />
          ) : tab === 'profile' ? (
            <div className="space-y-6 max-w-3xl">
              <form onSubmit={handleSaveProfile} className="edr-surface rounded-2xl p-7 space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Agent Profile &amp; Payout Account</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name</label>
                    <input value={pName} onChange={(e) => setPName(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Phone</label>
                    <input value={pPhone} onChange={(e) => setPPhone(e.target.value)} required className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">City</label>
                    <input value={pCity} onChange={(e) => setPCity(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">UPI ID</label>
                    <input value={pUpi} onChange={(e) => setPUpi(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Bank Account Name</label>
                    <input value={pBankName} onChange={(e) => setPBankName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Account Number</label>
                    <input value={pBankNo} onChange={(e) => setPBankNo(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">IFSC Code</label>
                    <input value={pIfsc} onChange={(e) => setPIfsc(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7]" />
                  </div>
                </div>
                <button type="submit" disabled={savingProfile} className="px-6 py-2.5 text-sm font-medium bg-[#0F5C4D] hover:bg-[#0B473B] text-white cursor-pointer">
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </form>

              {/* Agent KYC & Bank Account Verification */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingKyc(true);
                  setErrorBanner(null);
                  try {
                    const updated = await submitOwnComplianceProfile({
                      profile,
                      panNumber: kycPan,
                      bankAccountName: kycAccName,
                      bankAccountNumber: kycAccNo,
                      bankIfsc: kycIfsc,
                    });
                    setCompliance(updated);
                    setKycPan('');
                    showNotice('KYC & bank verification submitted for Admin review (masked details saved).');
                  } catch (err) {
                    setErrorBanner(err instanceof Error ? err.message : 'Unable to submit KYC details.');
                  } finally {
                    setSavingKyc(false);
                  }
                }}
                className="edr-surface rounded-2xl p-7 space-y-5 border border-[#CBD5E1]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#0F2438] inline-flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#0D6B57]" />
                      KYC &amp; Bank Verification
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Only masked PAN (last 4) and bank account last 4 digits are stored for payout compliance &amp; TDS records.
                    </p>
                  </div>
                  <span className={statusPillClass(compliance?.kycStatus || 'not_submitted')}>
                    {statusLabel(compliance?.kycStatus || 'not_submitted')}
                  </span>
                </div>

                {compliance && (
                  <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] border border-[#E2E8EE] rounded-xl p-4">
                    <div>
                      <p className="text-[#64748B]">PAN (Masked)</p>
                      <p className="font-mono-num font-bold text-[#0F2438] mt-0.5">{compliance.panMasked || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Bank Account</p>
                      <p className="font-mono-num font-bold text-[#0F2438] mt-0.5">
                        {compliance.bankAccountLast4 ? `XXXX-${compliance.bankAccountLast4}` : '—'}
                        {compliance.bankIfsc ? ` · ${compliance.bankIfsc}` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Bank Verified</p>
                      <p className={`font-bold mt-0.5 ${compliance.bankVerified ? 'text-[#047857]' : 'text-[#92400E]'}`}>
                        {compliance.bankVerified ? 'Verified for Payout' : 'Awaiting Verification'}
                      </p>
                    </div>
                    {compliance.reviewNote && (
                      <div className="sm:col-span-3 pt-2 border-t border-[#E2E8EE] text-[#475569]">
                        <strong>Reviewer note:</strong> {compliance.reviewNote}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">PAN Number (e.g., ABCDE1234F)</label>
                    <input
                      value={kycPan}
                      onChange={(e) => setKycPan(e.target.value.toUpperCase())}
                      required
                      maxLength={10}
                      placeholder="ABCDE1234F"
                      className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Account Holder Name</label>
                    <input
                      value={kycAccName}
                      onChange={(e) => setKycAccName(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm border border-[#D4DBD7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Bank Account Number</label>
                    <input
                      value={kycAccNo}
                      onChange={(e) => setKycAccNo(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">IFSC Code (11 chars)</label>
                    <input
                      value={kycIfsc}
                      onChange={(e) => setKycIfsc(e.target.value.toUpperCase())}
                      required
                      maxLength={11}
                      placeholder="HDFC0001234"
                      className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingKyc}
                  className="px-6 py-2.5 text-sm font-medium bg-[#0F2438] hover:bg-[#1E3A5F] text-white cursor-pointer"
                >
                  {savingKyc ? 'Submitting...' : compliance ? 'Resubmit for Verification' : 'Submit KYC & Bank Details'}
                </button>
              </form>
            </div>
          ) : null}
        </main>
      </div>

      <MarketingBrochureModal
        open={brochureOpen}
        onClose={() => setBrochureOpen(false)}
        profile={profile}
        settings={settings}
        plots={plots}
        allowAgentOffersPage
        defaultIncludeAgentOffers={false}
      />

      <NotificationCenterModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        uid={profile.uid}
        items={agentReminders}
        title="Partner Reminders & Lead Alerts"
        subtitle="Follow up with leads, celebrate bonuses, or send referral invites in one tap."
      />
    </div>
  );
}
