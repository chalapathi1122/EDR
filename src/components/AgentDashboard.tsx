import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  Download,
  LayoutGrid,
  Menu,
  Settings,
  Share2,
  UserPlus,
} from 'lucide-react';
import {
  exportToCsv,
  formatDateLabel,
  formatINR,
  formatINRCompact,
  statusBadgeClass,
  statusLabel,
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
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';

interface AgentDashboardProps {
  profile: UserProfile;
  settings: ProgramSettings;
  onProfileRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToHome: () => void;
}

type AgentTab = 'overview' | 'sales' | 'commissions' | 'leads' | 'referrals' | 'profile';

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
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono-num text-xs text-[#51615D]">
              Code: <strong className="text-[#0F1D1B]">{profile.agentCode}</strong>
            </span>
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

              <div>
                <h3 className="font-display text-xl font-semibold text-[#111C1A] mb-3">
                  Active Plot Reference ({plots.filter((p) => p.status === 'available').length} available)
                </h3>
                {plots.length > 0 && (
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                          <th className="py-2.5 px-4">Plot</th>
                          <th className="py-2.5 px-4">Project</th>
                          <th className="py-2.5 px-4 text-right">Price</th>
                          <th className="py-2.5 px-4 text-right">Your Est. Commission</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6E4]">
                        {plots.slice(0, 6).map((pl) => (
                          <tr key={pl.id}>
                            <td className="py-2.5 px-4 font-mono-num text-xs font-medium">{pl.plotNumber}</td>
                            <td className="py-2.5 px-4">{pl.projectName}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num">{formatINR(pl.price)}</td>
                            <td className="py-2.5 px-4 text-right font-mono-num text-[#0F5C4D] font-medium">
                              {formatINR(Math.round((pl.price * profile.commissionRate) / 100))}
                            </td>
                            <td className={`py-2.5 px-4 text-xs ${statusBadgeClass(pl.status)}`}>{statusLabel(pl.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : tab === 'sales' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Attributed Plot Sales</h2>
              {purchases.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No sales attributed to code <span className="font-mono-num font-semibold">{profile.agentCode}</span> yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Purchase</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Plot</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {purchases.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono-num text-xs">{p.purchaseCode}</td>
                          <td className="py-3 px-4">{p.customerName}</td>
                          <td className="py-3 px-4 text-[#4A5754]">{p.plotLabel}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-medium">{formatINR(p.amount)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(p.status)}`}>{statusLabel(p.status)}</td>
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
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Customer · Plot</th>
                        <th className="py-3 px-4 text-right">Sale</th>
                        <th className="py-3 px-4 text-right">Rate</th>
                        <th className="py-3 px-4 text-right">Commission</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">UTR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {commissions.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-4 font-mono-num text-xs">{c.commissionCode}</td>
                          <td className="py-3 px-4">
                            <p className="text-[#111C1A]">{c.customerName}</p>
                            <p className="text-[11px] text-[#4A5754]">{c.plotLabel}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num">{formatINR(c.saleAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num text-xs">{c.ratePercent}%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F5C4D]">{formatINR(c.commissionAmount)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(c.status)}`}>{statusLabel(c.status)}</td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#4A5754]">{c.utrReference || '—'}</td>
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
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-2.5 px-4">Client</th>
                        <th className="py-2.5 px-4">Project · Budget</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {leads.map((l) => (
                        <tr key={l.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111C1A]">{l.name}</p>
                            <p className="text-[11px] font-mono-num text-[#4A5754]">{l.phone}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5754]">{l.preferredProject} · {l.investmentRange}</td>
                          <td className="py-3 px-4 text-xs font-mono-num text-[#4A5754]">{formatDateLabel(l.createdAt)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(l.status)}`}>{statusLabel(l.status)}</td>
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
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Referred User</th>
                        <th className="py-3 px-4">Level</th>
                        <th className="py-3 px-4 text-right">Purchase</th>
                        <th className="py-3 px-4 text-right">Bonus</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {referrals.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4">{r.referredName}</td>
                          <td className="py-3 px-4 font-mono-num text-xs">L{r.level} ({r.ratePercent}%)</td>
                          <td className="py-3 px-4 text-right font-mono-num">{formatINR(r.purchaseAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F5C4D]">{formatINR(r.bonusAmount)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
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
          )}
        </main>
      </div>
    </div>
  );
}
