import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  Home,
  LayoutGrid,
  Menu,
  Plus,
  Receipt,
  Settings,
  Share2,
} from 'lucide-react';
import { ESTATE_IMAGES } from '../lib/catalog';
import {
  exportToCsv,
  formatDateLabel,
  formatINR,
  formatINRCompact,
  formatPaymentMode,
  statusLabel,
  statusPillClass,
} from '../lib/finance';
import {
  fetchCustomerOwnPurchases,
  fetchPlots,
  fetchReferrals,
  fetchTransactions,
  updateOwnProfile,
} from '../lib/firestoreService';
import type {
  Plot,
  PlotStatus,
  ProgramSettings,
  Purchase,
  ReferralRewardRecord,
  TransactionRecord,
  UserProfile,
} from '../lib/types';
import { buildCustomerReminders } from '../lib/notifications';
import { MarketingBrochureModal } from './MarketingBrochureModal';
import { NotificationCenterModal } from './NotificationCenterModal';
import { PayoutScheduleModal } from './PayoutScheduleModal';
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';
import { PurchaseModal } from './PurchaseModal';

const TABLE_HEAD_ROW =
  'bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider';
const TABLE_ROW_ALT =
  'odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors';
const formatSno = (idx: number) => String(idx + 1).padStart(2, '0');

interface CustomerDashboardProps {
  profile: UserProfile;
  settings: ProgramSettings;
  initialBookingAmount?: number;
  onClearInitialBookingAmount?: () => void;
  onProfileRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToHome: () => void;
}

type CustomerTab = 'overview' | 'plots' | 'purchases' | 'transactions' | 'referrals' | 'profile';

export function CustomerDashboard({
  profile,
  settings,
  initialBookingAmount,
  onClearInitialBookingAmount,
  onProfileRefresh,
  onSignOut,
  onBackToHome,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<CustomerTab>('overview');
  const [plots, setPlots] = useState<Plot[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRewardRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [bookingPlot, setBookingPlot] = useState<Plot | null | undefined>(undefined); // undefined=closed, null=custom
  const [bookingPrefillAmount, setBookingPrefillAmount] = useState<number | undefined>(initialBookingAmount);
  const [schedulePurchase, setSchedulePurchase] = useState<Purchase | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [brochureOpen, setBrochureOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [plotFilter, setPlotFilter] = useState<'all' | PlotStatus>('all');
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof initialBookingAmount === 'number' && Number.isFinite(initialBookingAmount) && initialBookingAmount > 0) {
      setBookingPrefillAmount(initialBookingAmount);
      setBookingPlot(null);
      onClearInitialBookingAmount?.();
    }
  }, [initialBookingAmount, onClearInitialBookingAmount]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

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
      const [pl, pu, tx, rf] = await Promise.all([
        fetchPlots(),
        fetchCustomerOwnPurchases(profile.uid),
        fetchTransactions(profile),
        fetchReferrals(profile),
      ]);
      setPlots(pl);
      setPurchases(pu);
      setTransactions(tx);
      setReferrals(rf);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load your portfolio right now.');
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
      // ignore clipboard errors
    }
  };

  const referralUrl = `${window.location.origin}/?ref=${profile.referralCode}`;

  const activePurchases = purchases.filter((p) => p.status === 'active' || p.status === 'completed');
  const totalInvested = activePurchases.reduce((s, p) => s + p.amount, 0);
  const totalMonthlyReturn = purchases
    .filter((p) => p.status === 'active')
    .reduce((s, p) => s + p.monthlyPayout, 0);
  const totalReturned = purchases.reduce((s, p) => s + p.totalPaidOut, 0);
  const totalRefEarned = referrals
    .filter((r) => r.status !== 'cancelled')
    .reduce((s, r) => s + r.bonusAmount, 0);
  const openPlotsCount = plots.filter((p) => p.status === 'available').length;
  const reservedPlotsCount = plots.filter((p) => p.status === 'reserved').length;
  const soldPlotsCount = plots.filter((p) => p.status === 'sold').length;
  const filteredPlots = plots.filter((p) => plotFilter === 'all' || p.status === plotFilter);
  const customerReminders = buildCustomerReminders({
    profile,
    purchases,
    referrals,
    settings,
  });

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
      showNotice('Profile & payout bank details updated.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', group: 'Portfolio', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'plots', label: 'Browse Plots', group: 'Portfolio', icon: <Home className="w-4 h-4" /> },
    { id: 'purchases', label: 'My Purchases', group: 'Portfolio', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', group: 'Ledger & Rewards', icon: <Receipt className="w-4 h-4" /> },
    { id: 'referrals', label: 'Referrals (2%)', group: 'Ledger & Rewards', icon: <Share2 className="w-4 h-4" /> },
    { id: 'profile', label: 'Bank & Profile', group: 'Account', icon: <Settings className="w-4 h-4" /> },
  ];

  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col lg:flex-row">
      <PortalSidebar
        roleLabel="Customer Access"
        roleIcon={<Home className="w-3.5 h-3.5" />}
        roleTone="emerald"
        items={navItems}
        activeId={tab}
        onSelect={(id) => setTab(id as CustomerTab)}
        userName={profile.fullName}
        userMeta={profile.referralCode}
        onSignOut={onSignOut}
        onBackToHome={onBackToHome}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        storageKey="edr_customer_sidebar_collapsed"
      />

      {/* Main Content */}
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
              <span className="font-semibold text-[#0D6B57]">Customer Access</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{activeNavLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications and reminders"
              className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#0F2438] hover:border-[#0D6B57] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-[#0D6B57]" />
              <span className="hidden sm:inline">Alerts</span>
              {customerReminders.length > 0 && (
                <span className="font-mono-num text-[10px] font-bold bg-[#0D6B57] text-white px-1.5 py-0.5 rounded-full leading-none">
                  {customerReminders.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setBrochureOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold edr-btn-gold whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Brochure PDF
            </button>
            <button
              type="button"
              onClick={() => setBookingPlot(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Book Plot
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
            <div className="py-16 text-center text-sm text-[#51615D]">Loading your portfolio...</div>
          ) : tab === 'overview' ? (
            <>
              <div className="rounded-2xl edr-hero-dark text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_18px_36px_-22px_rgba(14,31,29,0.55)]">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-1">
                    Signed in · Customer Access
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">Welcome, {profile.fullName}</h1>
                  <p className="text-xs text-[#CFE0DC] mt-1.5">
                    {profile.email} · Track your plots, {settings.coolingMonths + settings.payoutMonths}-month cashback schedule, transactions, and {settings.referralL1Rate}% referral rewards.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Active Plot Investment</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">
                    {formatINRCompact(totalInvested)}
                  </p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Monthly Return</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-2">
                    {formatINR(totalMonthlyReturn, true)}
                  </p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Total Returned So Far</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">
                    {formatINR(totalReturned, true)}
                  </p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Referral Bonus Earned</p>
                  <p className="font-mono-num text-2xl font-bold text-[#A67C23] mt-2">
                    {formatINR(totalRefEarned)}
                  </p>
                </div>
              </div>

              {/* Referral Link Bar */}
              <div className="edr-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#CBD5E1]">
                <div>
                  <p className="text-xs text-[#0D6B57] font-semibold mb-1">
                    Earn {settings.referralL1Rate}% L1 · {settings.referralL2Rate}% L2 Referral Rewards
                  </p>
                  <p className="font-mono-num text-sm text-[#0F1D1B] break-all">{referralUrl}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(referralUrl, 'ref')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#DCE5E1] bg-white hover:border-[#0D6B57] whitespace-nowrap cursor-pointer"
                  >
                    {copiedKey === 'ref' ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'ref' ? 'Copied Link' : 'Copy Link'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Explore DTCP/HMDA/TUDA/RERA approved plots with EDR GROUPS PVT LTD. Join using my referral link: ${referralUrl}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#25D366] hover:bg-[#20BD5A] text-white whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" /> WhatsApp Invite
                  </a>
                </div>
              </div>

              {/* Purchases Preview */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-xl font-semibold text-[#111C1A]">Your Plot Plans</h2>
                  <button
                    type="button"
                    onClick={() => setTab('purchases')}
                    className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                  >
                    View all ({purchases.length})
                  </button>
                </div>
                {purchases.length === 0 ? (
                  <div className="bg-white border border-[#E2E6E4] p-10 text-center">
                    <p className="text-sm text-[#4A5754] mb-4">
                      You have not purchased a plot yet. Choose an approved plot from {formatINRCompact(settings.minInvestment)} to {formatINRCompact(settings.maxInvestment)} to start your {settings.payoutMonths}-month return plan.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('plots')}
                      className="px-5 py-2.5 text-sm font-medium bg-[#0F5C4D] text-white cursor-pointer"
                    >
                      Browse Available Plots
                    </button>
                  </div>
                ) : (
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className={TABLE_HEAD_ROW}>
                          <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                          <th className="py-3.5 px-4">Code</th>
                          <th className="py-3.5 px-4">Plot</th>
                          <th className="py-3.5 px-4 text-right">Amount</th>
                          <th className="py-3.5 px-4 text-right">Monthly Payout</th>
                          <th className="py-3.5 px-4">Progress</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Schedule</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8EE]">
                        {purchases.map((pu, idx) => (
                          <tr key={pu.id} className={TABLE_ROW_ALT}>
                            <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                            <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{pu.purchaseCode}</td>
                            <td className="py-3 px-4 font-medium text-[#0F2438]">{pu.plotLabel}</td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatINR(pu.amount)}</td>
                            <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">{formatINR(pu.monthlyPayout, true)}</td>
                            <td className="py-3 px-4 font-mono-num text-xs text-[#4A5754]">
                              {pu.monthsPaid}/{pu.payoutMonths} mo
                            </td>
                            <td className="py-3 px-4">
                              <span className={statusPillClass(pu.status)}>{statusLabel(pu.status)}</span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSchedulePurchase(pu)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F2438]/25 text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
                              >
                                View {pu.coolingMonths + pu.payoutMonths}-Mo
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : tab === 'plots' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Available Plot Inventory</h2>
                  <p className="text-xs text-[#4A5754] mt-1">
                    Every plot includes a {settings.coolingMonths}-month cooling period followed by {settings.payoutMonths} monthly payouts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingPlot(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#0F5C4D] text-[#0F5C4D] hover:bg-[#0F5C4D] hover:text-white transition-colors cursor-pointer"
                >
                  Custom Allocation (₹10K–₹10Cr)
                </button>
              </div>

              {/* Colorful Status Filter Cards */}
              {plots.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {([
                    { id: 'all' as const, label: 'All Plots', sub: 'Full Inventory', count: plots.length, cls: 'from-[#0F2438] to-[#1B3A57] border-[#334E68]', ring: 'ring-2 ring-[#DFB457]' },
                    { id: 'available' as const, label: 'Available', sub: 'Open to Book', count: openPlotsCount, cls: 'from-[#059669] to-[#047857] border-[#6EE7B7]', ring: 'ring-2 ring-[#6EE7B7]' },
                    { id: 'reserved' as const, label: 'Reserved', sub: 'On Hold', count: reservedPlotsCount, cls: 'from-[#D97706] to-[#B45309] border-[#FDE68A]', ring: 'ring-2 ring-[#FDE68A]' },
                    { id: 'sold' as const, label: 'Sold', sub: 'Allotted', count: soldPlotsCount, cls: 'from-[#DC2626] to-[#991B1B] border-[#FCA5A5]', ring: 'ring-2 ring-[#FCA5A5]' },
                  ]).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPlotFilter(c.id)}
                      className={`text-left rounded-2xl bg-gradient-to-br border text-white p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${c.cls} ${
                        plotFilter === c.id ? `${c.ring} shadow-lg -translate-y-0.5` : 'opacity-90 hover:opacity-100'
                      }`}
                    >
                      <p className="text-[10.5px] font-bold uppercase tracking-wider">{c.label}</p>
                      <p className="font-mono-num text-2xl font-extrabold mt-1 leading-none">{c.count}</p>
                      <p className="text-[11px] opacity-85 mt-1">{c.sub}</p>
                    </button>
                  ))}
                </div>
              )}

              {plots.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] rounded-2xl p-10 text-center">
                  <p className="text-sm text-[#4A5754] mb-4">
                    Plot inventory is currently empty. You can still submit a custom plot allocation request for any amount from {formatINRCompact(settings.minInvestment)} to {formatINRCompact(settings.maxInvestment)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setBookingPlot(null)}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold edr-btn-primary cursor-pointer"
                  >
                    Request Custom Plot Allocation
                  </button>
                </div>
              ) : filteredPlots.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] rounded-2xl p-10 text-center text-sm text-[#4A5754]">
                  No plots match the selected status filter.
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPlots.map((plot) => (
                    <article key={plot.id} className="edr-surface edr-surface-hover rounded-2xl overflow-hidden flex flex-col border border-[#CBD5E1]">
                      <div className="aspect-[4/3] bg-[#162624] overflow-hidden relative">
                        <img
                          src={ESTATE_IMAGES[plot.imageKey] || ESTATE_IMAGES.emerald_enclave}
                          alt={plot.projectName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                        />
                        <span className={`absolute top-3 right-3 shadow-md ${statusPillClass(plot.status)}`}>
                          {statusLabel(plot.status)}
                        </span>
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-xs text-[#4A5754] mb-1">
                            {plot.approval} · {plot.facing} · {plot.areaSqYds} Sq.Yds
                          </div>
                          <h3 className="font-display text-lg font-semibold text-[#0F2438]">
                            {plot.plotNumber} · {plot.projectName}
                          </h3>
                          <p className="text-xs text-[#4A5754] mt-1 mb-3">{plot.location}</p>
                          <p className="text-xs text-[#4A5754] leading-relaxed mb-4 line-clamp-2">
                            {plot.description}
                          </p>
                        </div>
                        <div className="pt-4 border-t border-[#E2E6E4] space-y-3">
                          <div className="flex justify-between text-xs">
                            <span className="text-[#4A5754]">Plot Price</span>
                            <span className="font-mono-num font-bold text-[#0F2438]">{formatINR(plot.price)}</span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-[#4A5754]">Monthly Return (×{plot.payoutMonths})</span>
                            <span className="font-mono-num font-bold text-[#0D6B57]">{formatINR(plot.monthlyPayout)}/mo</span>
                          </div>
                          <button
                            type="button"
                            disabled={plot.status !== 'available'}
                            onClick={() => setBookingPlot(plot)}
                            className="w-full py-2.5 rounded-xl text-xs font-semibold edr-btn-primary disabled:bg-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:transform-none transition-colors cursor-pointer"
                          >
                            {plot.status === 'available' ? 'Book This Plot' : statusLabel(plot.status)}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'purchases' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">My Purchases &amp; Schedules</h2>
              {purchases.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No purchases recorded yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className={TABLE_HEAD_ROW}>
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Plot</th>
                        <th className="py-3.5 px-4">Payment Ref</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-4 text-right">Paid Out</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {purchases.map((pu, idx) => (
                        <tr key={pu.id} className={TABLE_ROW_ALT}>
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{pu.purchaseCode}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F2438]">{pu.plotLabel}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {formatDateLabel(pu.createdAt)} · {formatPaymentMode(pu.paymentMode)}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{pu.paymentReference}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatINR(pu.amount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">{formatINR(pu.totalPaidOut)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(pu.status)}>{statusLabel(pu.status)}</span></td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSchedulePurchase(pu)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F2438]/25 text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
                            >
                              {pu.coolingMonths + pu.payoutMonths}-Mo Schedule
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'transactions' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Transaction Ledger</h2>
                {transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Customer_Transactions.csv',
                        ['Code', 'Date', 'Type', 'Direction', 'Amount', 'Status', 'Reference', 'Description'],
                        transactions.map((t) => [
                          t.txCode,
                          formatDateLabel(t.createdAt),
                          t.type,
                          t.direction,
                          t.amount,
                          t.status,
                          t.reference,
                          t.description,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0F5C4D] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>

              {transactions.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No financial transactions recorded yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className={TABLE_HEAD_ROW}>
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">TX Code</th>
                        <th className="py-3.5 px-4">Description</th>
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {transactions.map((t, idx) => (
                        <tr key={t.id} className={TABLE_ROW_ALT}>
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{t.txCode}</td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#0F2438]">{t.description}</p>
                            <p className="text-[11px] text-[#64748B]">{formatDateLabel(t.createdAt)} · {formatPaymentMode(t.paymentMode)}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{t.reference}</td>
                          <td className={`py-3 px-4 text-right font-mono-num font-bold ${t.direction === 'credit' ? 'text-[#0D6B57]' : 'text-[#0F2438]'}`}>
                            {t.direction === 'credit' ? '+' : '-'}{formatINR(t.amount, !Number.isInteger(t.amount))}
                          </td>
                          <td className="py-3 px-4"><span className={statusPillClass(t.status)}>{statusLabel(t.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'referrals' ? (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Referral Network &amp; Rewards</h2>
                <p className="text-xs text-[#4A5754] mt-1">
                  Share your code to earn {settings.referralL1Rate}% on direct approved purchases (L1) and {settings.referralL2Rate}% on indirect purchases (L2).
                </p>
              </div>
              <div className="grid md:grid-cols-3 gap-5">
                <div className="edr-surface rounded-2xl p-6 md:col-span-2 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#51615D] mb-1">Your Personal Referral Code</p>
                      <span className="font-mono-num text-2xl font-bold text-[#0F1D1B]">
                        {profile.referralCode}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(profile.referralCode, 'code')}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#DCE5E1] bg-white hover:border-[#0D6B57] cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === 'code' ? 'Code Copied' : 'Copy Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(referralUrl, 'link')}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0B1726] hover:bg-[#13283F] text-white cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Share2 className="w-3.5 h-3.5" />}
                        {copiedKey === 'link' ? 'Link Copied' : 'Copy Invite Link'}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`Explore DTCP/TUDA/HMDA/RERA verified plots with EDR GROUPS PVT LTD. Join using my referral link: ${referralUrl}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#25D366] hover:bg-[#20BD5A] text-white inline-flex items-center gap-1.5"
                      >
                        <Share2 className="w-3.5 h-3.5" /> WhatsApp Share
                      </a>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F4F6F8] border border-[#E2E8E5] text-[11px] font-mono-num text-[#4E5E6E] truncate">
                    {referralUrl}
                  </div>
                  {profile.referredByCode && (
                    <p className="text-[11px] text-[#51615D]">
                      Joined via invite code <span className="font-mono-num font-semibold text-[#0D6B57]">{profile.referredByCode}</span>
                    </p>
                  )}
                </div>
                <div className="edr-surface rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-[#51615D] mb-1">Total Referral Bonuses</p>
                    <p className="font-mono-num text-3xl font-bold text-[#0D6B57]">
                      {formatINR(totalRefEarned)}
                    </p>
                  </div>
                  <p className="text-[11px] text-[#51615D] mt-4">
                    {referrals.length} reward {referrals.length === 1 ? 'record' : 'records'} · L1 {settings.referralL1Rate}% / L2 {settings.referralL2Rate}%
                  </p>
                </div>
              </div>
              {referrals.length === 0 ? (
                <div className="bg-white border border-[#E2E6E4] p-10 text-center text-sm text-[#4A5754]">
                  No referral bonuses earned yet. Share your referral link with prospective plot buyers.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className={TABLE_HEAD_ROW}>
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Referred Buyer</th>
                        <th className="py-3.5 px-4">Tier</th>
                        <th className="py-3.5 px-4 text-right">Purchase Value</th>
                        <th className="py-3.5 px-4 text-right">Bonus</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">UTR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {referrals.map((r, idx) => (
                        <tr key={r.id} className={TABLE_ROW_ALT}>
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                          <td className="py-3 px-4 font-semibold text-[#0F2438]">{r.referredName}</td>
                          <td className="py-3 px-4 text-xs font-mono-num">L{r.level} · {r.ratePercent}%</td>
                          <td className="py-3 px-4 text-right font-mono-num">{formatINR(r.purchaseAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0D6B57]">{formatINR(r.bonusAmount)}</td>
                          <td className="py-3 px-4"><span className={statusPillClass(r.status)}>{statusLabel(r.status)}</span></td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{r.utrReference || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="max-w-2xl edr-surface rounded-2xl p-7 space-y-5">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Profile &amp; Payout Bank Details</h2>
              <p className="text-xs text-[#4A5754]">
                Monthly {settings.payoutMonths}-month returns and referral bonuses are transferred to the account below.
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input value={pName} onChange={(e) => setPName(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Phone</label>
                  <input value={pPhone} onChange={(e) => setPPhone(e.target.value)} required className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">City</label>
                  <input value={pCity} onChange={(e) => setPCity(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">UPI ID</label>
                  <input value={pUpi} onChange={(e) => setPUpi(e.target.value)} placeholder="name@bank" className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Bank Account Holder</label>
                  <input value={pBankName} onChange={(e) => setPBankName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Account Number</label>
                  <input value={pBankNo} onChange={(e) => setPBankNo(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">IFSC Code</label>
                  <input value={pIfsc} onChange={(e) => setPIfsc(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none" />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-2.5 text-sm font-medium bg-[#0F5C4D] hover:bg-[#0B473B] text-white disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          )}
        </main>
      </div>

      {bookingPlot !== undefined && (
        <PurchaseModal
          customer={profile}
          plot={bookingPlot}
          prefillAmount={bookingPrefillAmount}
          settings={settings}
          onClose={() => {
            setBookingPlot(undefined);
            setBookingPrefillAmount(undefined);
          }}
          onSuccess={() => {
            setBookingPlot(undefined);
            setBookingPrefillAmount(undefined);
            showNotice('Plot purchase request submitted for Admin verification.');
            void loadData();
          }}
        />
      )}

      {schedulePurchase && (
        <PayoutScheduleModal
          purchase={schedulePurchase}
          isAdmin={false}
          onClose={() => setSchedulePurchase(null)}
          onUpdated={() => void loadData()}
        />
      )}

      <MarketingBrochureModal
        open={brochureOpen}
        onClose={() => setBrochureOpen(false)}
        profile={profile}
        settings={settings}
        plots={plots}
        allowAgentOffersPage={false}
        defaultIncludeAgentOffers={false}
      />

      <NotificationCenterModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        uid={profile.uid}
        items={customerReminders}
        title="My Alerts & Support Reminders"
        subtitle="Check pending bookings, monthly payout schedules, or message EDR support instantly."
      />
    </div>
  );
}
