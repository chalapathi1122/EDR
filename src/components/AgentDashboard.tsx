import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  ANTI_LOSS_POLICY_RULES,
  PAYOUT_RELEASE_STAGES,
  TIER_SAFETY_GUIDELINES,
  computeAgentMilestoneProgress,
} from '../lib/agentRewards';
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
  CommissionRecord,
  InquiryRecord,
  Plot,
  ProgramSettings,
  Purchase,
  ReferralRewardRecord,
  UserProfile,
} from '../lib/types';
import { buildAgentReminders } from '../lib/notifications';
import { AgentMlmTree } from './AgentMlmTree';
import { MarketingBrochureModal } from './MarketingBrochureModal';
import { NotificationCenterModal } from './NotificationCenterModal';
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';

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
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRewardRecord[]>([]);
  const [leads, setLeads] = useState<InquiryRecord[]>([]);
  const [plots, setPlots] = useState<Plot[]>([]);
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

  // Quick commission estimator
  const [estAmount, setEstAmount] = useState(2400000);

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

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [pu, co, rf, lds, pl] = await Promise.all([
        fetchPurchases(profile),
        fetchCommissions(profile),
        fetchReferrals(profile),
        fetchInquiries(profile),
        fetchPlots(),
      ]);
      setPurchases(pu);
      setCommissions(co);
      setReferrals(rf);
      setLeads(lds);
      setPlots(pl);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load agent workspace data.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadData();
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

  const totalSalesVolume = purchases
    .filter((p) => p.status === 'active' || p.status === 'completed')
    .reduce((s, p) => s + p.amount, 0);
  const totalCommission = commissions
    .filter((c) => c.status !== 'cancelled')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const paidCommission = commissions
    .filter((c) => c.status === 'paid')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const pendingCommission = totalCommission - paidCommission;
  const referralTotal = referrals
    .filter((r) => r.status !== 'cancelled')
    .reduce((s, r) => s + r.bonusAmount, 0);
  const milestoneProgress = computeAgentMilestoneProgress(totalSalesVolume);
  const nextGoalStatus = milestoneProgress.nextMilestone
    ? milestoneProgress.items.find((i) => i.milestone.id === milestoneProgress.nextMilestone?.id) || null
    : null;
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
    { id: 'offers', label: 'Limited Offers', group: 'Workspace', icon: <Gift className="w-4 h-4" />, badge: milestoneProgress.unlockedCount || undefined },
    { id: 'team', label: 'My Team & MLM', group: 'Workspace', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'sales', label: 'Sales Pipeline', group: 'Workspace', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'leads', label: 'Assisted Leads', group: 'Workspace', icon: <UserPlus className="w-4 h-4" /> },
    { id: 'commissions', label: 'Commissions', group: 'Earnings', icon: <Download className="w-4 h-4" /> },
    { id: 'referrals', label: 'Referrals', group: 'Earnings', icon: <Share2 className="w-4 h-4" /> },
    { id: 'profile', label: 'Bank & Profile', group: 'Account', icon: <Settings className="w-4 h-4" /> },
  ];

  const shareUrl = `${window.location.origin}/?ref=${profile.referralCode}`;
  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col lg:flex-row">
      <PortalSidebar
        roleLabel="Agent Access"
        roleSubLabel={`${profile.commissionTier} · ${profile.commissionRate}%`}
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
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-1 capitalize">
                    Signed in · Agent Access ({profile.commissionTier} Partner · {profile.commissionRate}%)
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">Welcome, {profile.fullName}</h1>
                  <p className="text-xs text-[#CFE0DC] mt-1.5 font-mono-num">
                    Agent Code: {profile.agentCode} · Referral Code: {profile.referralCode}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Verified Sales Volume</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{formatINRCompact(totalSalesVolume)}</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Total Commission</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-2">{formatINR(totalCommission)}</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Pending Payout</p>
                  <p className="font-mono-num text-2xl font-bold text-[#A67C23] mt-2">{formatINR(pendingCommission)}</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Paid Out</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{formatINR(paidCommission)}</p>
                </div>
              </div>

              {/* Agent-Only Limited-Time Milestone Promo Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#13324D] to-[#0D6B57] border border-[#C9A24B]/50 p-5 sm:p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-2 flex-1 min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F0D284]">
                    <Trophy className="w-3.5 h-3.5" />
                    Agent-Only Limited Offers · Fresh Verified Sales Only
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    {nextGoalStatus
                      ? `Next Gift: ${nextGoalStatus.milestone.title} (${formatINRCompact(nextGoalStatus.remainingFreshVolume)} more fresh business)`
                      : 'All 4 Limited-Time Milestone Rewards Unlocked!'}
                  </h2>
                  {nextGoalStatus && (
                    <div className="max-w-lg space-y-1.5">
                      <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#F0D284] to-[#34D399] transition-all duration-300"
                          style={{ width: `${nextGoalStatus.progressPct}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#CBD5E1] font-mono-num">
                        {nextGoalStatus.progressPct}% complete · Goa Trip (₹10L) → Foreign Trip (+₹25L) → Car Gift (+₹1 Cr) → House Gift (+₹5 Cr)
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('offers')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer whitespace-nowrap"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    View All 4 Offers
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrochureOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/22 border border-white/25 text-white cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Customer PDF
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="edr-surface rounded-2xl p-6 space-y-4">
                  <p className="text-xs font-semibold text-[#0D6B57]">Your Booking &amp; Referral Codes</p>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8E5]">
                    <div>
                      <p className="text-[11px] text-[#51615D]">Agent Booking Code (give to plot buyers)</p>
                      <p className="font-mono-num text-xl font-semibold text-[#0F1D1B]">{profile.agentCode}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(profile.agentCode || '', 'agt')}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[#DCE5E1] hover:border-[#0D6B57] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {copiedKey === 'agt' ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'agt' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#51615D]">Referral Signup Link</p>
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

                {/* Live Commission Estimator */}
                <div className="edr-surface rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#0F5C4D]">Quick Commission Estimator</p>
                    <span className="text-xs font-mono-num text-[#4A5754]">Your Tier: {profile.commissionRate}%</span>
                  </div>
                  <input
                    type="number"
                    min={settings.minInvestment}
                    max={settings.maxInvestment}
                    step={100000}
                    value={estAmount}
                    onChange={(e) => setEstAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-[#E2E6E4]">
                    <div>
                      <p className="text-[#4A5754]">Your Commission</p>
                      <p className="font-mono-num text-lg font-semibold text-[#0F5C4D]">
                        {formatINR(Math.round((estAmount * profile.commissionRate) / 100))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#4A5754]">Client Monthly Return</p>
                      <p className="font-mono-num text-lg font-semibold text-[#111C1A]">
                        {formatINR(Math.round(estAmount / settings.payoutMonths))}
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
                          <th className="py-3 px-4 text-right">Price</th>
                          <th className="py-3 px-4 text-right">Your Est. Commission</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8EE]">
                        {plots.slice(0, 8).map((pl) => (
                          <tr key={pl.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                            <td className="py-2.5 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{pl.plotNumber}</td>
                            <td className="py-2.5 px-4 font-medium text-[#0F2438]">{pl.projectName}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatINR(pl.price)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num text-[#0D6B57] font-bold">
                              {formatINR(Math.round((pl.price * profile.commissionRate) / 100))}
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
                    <Trophy className="w-3.5 h-3.5" />
                    Agent-Only Limited-Time Rewards Campaign
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
                    Grow Fresh Sales &amp; Unlock Exclusive Gifts
                  </h2>
                  <p className="text-xs sm:text-sm text-[#CBD5E1] mt-1.5 max-w-2xl">
                    Verified Sales Volume: <strong className="font-mono-num text-[#6EE7B7]">{formatINR(totalSalesVolume)}</strong> · Unlocked{' '}
                    <strong className="text-[#F0D284]">{milestoneProgress.unlockedCount} of 4</strong> milestone gifts. Every stage requires{' '}
                    <strong>fresh approved plot sales</strong> on top of the previous stage.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBrochureOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  Print / Download Brochure PDF
                </button>
              </div>

              {/* 4 Progressive Milestone Cards */}
              <div className="grid md:grid-cols-2 gap-5">
                {milestoneProgress.items.map(({ milestone: m, completedFreshVolume, remainingFreshVolume, progressPct, unlocked }) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl border-2 overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${m.surfaceClass} ${m.borderClass}`}
                  >
                    <div className={`px-5 py-3.5 bg-gradient-to-r ${m.themeGradient} text-white flex items-center justify-between gap-3`}>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest opacity-90">
                          Stage {m.step} · {m.offerTag}
                        </p>
                        <h3 className="font-display text-lg font-bold">{m.title}</h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-white/20 text-[11px] font-bold uppercase shrink-0">
                        {unlocked ? 'Unlocked' : `${progressPct}%`}
                      </span>
                    </div>

                    <div className="p-5 space-y-4">
                      <div>
                        <p className={`text-sm font-bold ${m.accentTextClass}`}>{m.rewardHeadline}</p>
                        <p className="text-xs text-[#475569] mt-1">{m.rewardDetails}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-white border border-[#DCE5E1] p-3">
                          <p className="text-[10px] font-semibold uppercase text-[#64748B]">Fresh Target Needed</p>
                          <p className="font-mono-num text-base font-extrabold text-[#0F2438] mt-0.5">
                            {formatINRCompact(m.freshTarget)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white border border-[#DCE5E1] p-3">
                          <p className="text-[10px] font-semibold uppercase text-[#64748B]">Cumulative Sales</p>
                          <p className="font-mono-num text-base font-extrabold text-[#0D6B57] mt-0.5">
                            {formatINRCompact(m.cumulativeTarget)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-[#475569]">
                            Fresh completed: <strong className="font-mono-num text-[#0F2438]">{formatINRCompact(completedFreshVolume)}</strong>
                          </span>
                          <span className={unlocked ? 'text-[#059669]' : 'text-[#B45309]'}>
                            {unlocked ? 'Eligible for Claim' : `${formatINRCompact(remainingFreshVolume)} left`}
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${m.themeGradient} transition-all duration-300`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-[#64748B] flex items-center justify-between pt-2 border-t border-[#E2E8EE]">
                        <span>Recommended Tier: <strong className="uppercase text-[#0F2438]">{m.minEligibleTier}</strong></span>
                        <span className="font-mono-num font-semibold text-[#0D6B57]">Cap: {formatINR(m.maxBudget)}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Performance-Gated Tier Ladder */}
              <div className="edr-surface rounded-2xl p-6 space-y-4 border border-[#CBD5E1]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#0F2438] inline-flex items-center gap-2">
                      <Award className="w-5 h-5 text-[#C9A24B]" />
                      Your Agent Tier Ladder (Current Live Rates)
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Higher tiers are earned by cleared sales volume — keeping partner earnings high and company margins sustainable.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-lg bg-[#0F2438] text-[#F0D284] text-xs font-bold uppercase">
                    Your Tier: {profile.commissionTier} ({profile.commissionRate}%)
                  </span>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  {TIER_SAFETY_GUIDELINES.map((tg) => {
                    const liveRate =
                      tg.tier === 'silver'
                        ? settings.silverCommissionRate
                        : tg.tier === 'gold'
                        ? settings.goldCommissionRate
                        : settings.platinumCommissionRate;
                    const isMine = profile.commissionTier === tg.tier;
                    return (
                      <div
                        key={tg.tier}
                        className={`rounded-xl p-4 border transition-all ${
                          isMine
                            ? 'bg-[#ECFDF5] border-2 border-[#059669] shadow-sm'
                            : 'bg-[#F8FAFC] border-[#DCE5E1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#0F2438]">{tg.label}</span>
                          <span className="font-mono-num text-lg font-extrabold text-[#0D6B57]">{liveRate}%</span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#8E6A1E] mt-1">{tg.unlockLabel}</p>
                        <p className="text-xs text-[#475569] mt-1.5">{tg.summary}</p>
                        {isMine && (
                          <p className="text-[10.5px] font-bold uppercase text-[#059669] mt-2">
                            Active On Your Account
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1-Page Market-Standard Plan Poster & Payout Stages */}
              <div className="edr-surface rounded-2xl p-6 border border-[#CBD5E1] grid lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7">
                  <div className="rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#F7F6F1]">
                    <img
                      src="/assets/edr-channel-partner-plan.jpg"
                      alt="EDR GROUPS PVT LTD Channel Partner Plan Poster"
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0D6B57]">
                      Shareable Sample Sheet
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#0F2438] mt-1">
                      How Your Brokerage Is Released
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      Standard Indian plotted-development payout stages — simple, predictable, and clear for every partner.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {PAYOUT_RELEASE_STAGES.map((st) => (
                      <div key={st.stage} className="flex items-center gap-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] px-3.5 py-2.5">
                        <span className="font-mono-num text-sm font-extrabold text-white bg-[#0D6B57] rounded-lg px-2.5 py-1 shrink-0">
                          {st.percent}%
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#0F2438]">{st.title}</p>
                          <p className="text-[11px] text-[#64748B]">{st.trigger}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <a
                    href="/assets/edr-channel-partner-plan.jpg"
                    download="EDR_Channel_Partner_Plan.jpg"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2438] hover:bg-[#1E3A5F] text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-4 h-4 text-[#F0D284]" />
                    Download Plan Poster (JPG)
                  </a>
                </div>
              </div>

              {/* Anti-Loss Eligibility Rules */}
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] p-5 sm:p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-[#0F2438] inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D6B57]" />
                  Fair Qualification &amp; Campaign Terms
                </h3>
                <ul className="grid sm:grid-cols-2 gap-2.5 text-xs text-[#475569]">
                  {ANTI_LOSS_POLICY_RULES.map((rule, i) => (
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
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Commission Ledger</h2>
                {commissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        `EDR_Commissions_${profile.agentCode}.csv`,
                        ['Code', 'Purchase', 'Customer', 'Sale Amount', 'Rate %', 'Commission', 'Status', 'UTR'],
                        commissions.map((c) => [
                          c.commissionCode,
                          c.purchaseCode,
                          c.customerName,
                          c.saleAmount,
                          c.ratePercent,
                          c.commissionAmount,
                          c.status,
                          c.utrReference || '',
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0F5C4D] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>
              {commissions.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  Commissions are auto-generated when Admin approves a plot purchase linked to your Agent Code.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Customer · Plot</th>
                        <th className="py-3.5 px-4 text-right">Sale</th>
                        <th className="py-3.5 px-4 text-right">Rate</th>
                        <th className="py-3.5 px-4 text-right">Commission</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">UTR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {commissions.map((c, idx) => (
                        <tr key={c.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{c.commissionCode}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F2438]">{c.customerName}</p>
                            <p className="text-[11px] text-[#64748B]">{c.plotLabel}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num">{formatINR(c.saleAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num text-xs">{c.ratePercent}%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{formatINR(c.commissionAmount)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(c.status)}>{statusLabel(c.status)}</span></td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{c.utrReference || '—'}</td>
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
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Referral Network Bonuses</h2>
                <span className="font-mono-num text-lg font-semibold text-[#0F5C4D]">{formatINR(referralTotal)}</span>
              </div>
              {referrals.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No referral bonuses recorded yet. Share your link to build your two-tier network.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Referred User</th>
                        <th className="py-3.5 px-4">Level</th>
                        <th className="py-3.5 px-4 text-right">Purchase</th>
                        <th className="py-3.5 px-4 text-right">Bonus</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {referrals.map((r, idx) => (
                        <tr key={r.id} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors">
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-3 px-4 font-semibold text-[#0F2438]">{r.referredName}</td>
                          <td className="py-3 px-4 font-mono-num text-xs">L{r.level} ({r.ratePercent}%)</td>
                          <td className="py-3 px-4 text-right font-mono-num">{formatINR(r.purchaseAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{formatINR(r.bonusAmount)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(r.status)}>{statusLabel(r.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'team' ? (
            <AgentMlmTree
              mode="agent"
              currentUser={profile}
              settings={settings}
              purchases={purchases}
              referrals={referrals}
            />
          ) : tab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="max-w-2xl edr-surface rounded-2xl p-7 space-y-5">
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
