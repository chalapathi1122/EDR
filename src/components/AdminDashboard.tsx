import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  CalendarCheck,
  Check,
  Database,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Menu,
  MessageSquare,
  Plus,
  Receipt,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ESTATE_IMAGES, SHOWCASE_PROJECTS } from '../lib/catalog';
import {
  exportToCsv,
  formatDateLabel,
  formatINR,
  formatINRCompact,
  formatPaymentMode,
  getTierRate,
  statusBadgeClass,
  statusLabel,
} from '../lib/finance';
import {
  adminApprovePurchase,
  adminDisburseCommission,
  adminDisburseReferral,
  adminRejectPurchase,
  adminUpdateInquiryStatus,
  adminUpdateUserTierOrRole,
  createOrUpdatePlot,
  deletePlot,
  fetchAllUsersAdmin,
  fetchCommissions,
  fetchInquiries,
  fetchPlots,
  fetchPurchases,
  fetchReferrals,
  fetchTransactions,
  saveProgramSettings,
  saveSiteContent,
  seedCompleteDemoFlow,
  seedSampleCatalog,
} from '../lib/firestoreService';
import {
  isSafeImageUrl,
  type CommissionRecord,
  type CommissionTier,
  type InquiryRecord,
  type InquiryStatus,
  type Plot,
  type PlotStatus,
  type ProgramSettings,
  type Purchase,
  type ReferralRewardRecord,
  type SiteContent,
  type SiteProjectOverride,
  type TransactionRecord,
  type UserProfile,
} from '../lib/types';
import { PayoutScheduleModal } from './PayoutScheduleModal';
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';

interface AdminDashboardProps {
  profile: UserProfile;
  settings: ProgramSettings;
  siteContent: SiteContent;
  onSettingsRefresh: () => Promise<void>;
  onSiteContentRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToHome: () => void;
}

type AdminTab =
  | 'overview'
  | 'plots'
  | 'purchases'
  | 'commissions'
  | 'referrals'
  | 'users'
  | 'inquiries'
  | 'transactions'
  | 'site_media'
  | 'settings';

export function AdminDashboard({
  profile,
  settings,
  siteContent,
  onSettingsRefresh,
  onSiteContentRefresh,
  onSignOut,
  onBackToHome,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [plots, setPlots] = useState<Plot[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRewardRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'pending' | 'active' | 'completed' | 'rejected'>('all');
  const [schedulePurchase, setSchedulePurchase] = useState<Purchase | null>(null);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeletePlotId, setConfirmDeletePlotId] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Plot modal
  const [plotModalOpen, setPlotModalOpen] = useState(false);
  const [editingPlotId, setEditingPlotId] = useState<string | undefined>(undefined);
  const [pfProject, setPfProject] = useState('EDR Emerald Enclave');
  const [pfNumber, setPfNumber] = useState('');
  const [pfLocation, setPfLocation] = useState('Shadnagar Highway Corridor');
  const [pfArea, setPfArea] = useState(200);
  const [pfPrice, setPfPrice] = useState(1200000);
  const [pfFacing, setPfFacing] = useState('East');
  const [pfApproval, setPfApproval] = useState('DTCP & RERA');
  const [pfStatus, setPfStatus] = useState<PlotStatus>('available');
  const [pfImageKey, setPfImageKey] = useState('emerald_enclave');
  const [pfDesc, setPfDesc] = useState('');

  // Settings form
  const [stForm, setStForm] = useState<Omit<ProgramSettings, 'updatedAt'>>({
    companyName: settings.companyName,
    minInvestment: settings.minInvestment,
    maxInvestment: settings.maxInvestment,
    coolingMonths: settings.coolingMonths,
    payoutMonths: settings.payoutMonths,
    totalReturnPercent: settings.totalReturnPercent,
    silverCommissionRate: settings.silverCommissionRate,
    goldCommissionRate: settings.goldCommissionRate,
    platinumCommissionRate: settings.platinumCommissionRate,
    referralL1Rate: settings.referralL1Rate,
    referralL2Rate: settings.referralL2Rate,
    bankName: settings.bankName || '',
    accountName: settings.accountName || '',
    accountNumber: settings.accountNumber || '',
    ifscCode: settings.ifscCode || '',
    upiId: settings.upiId || '',
    supportPhone: settings.supportPhone || '',
    supportEmail: settings.supportEmail || '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Site Media & Projects form
  const buildSiteForm = useCallback((sc: SiteContent) => {
    const projectOverrides: Record<string, SiteProjectOverride> = {};
    for (const proj of SHOWCASE_PROJECTS) {
      const ov = sc.projectOverrides?.[proj.id] || {};
      projectOverrides[proj.id] = {
        imageUrl: ov.imageUrl || '',
        name: ov.name || '',
        location: ov.location || '',
        pricePerSqFtRange: ov.pricePerSqFtRange || '',
        description: ov.description || '',
      };
    }
    return {
      heroImageUrl: sc.heroImageUrl || '',
      buySellImageUrl: sc.buySellImageUrl || '',
      clubhouseImageUrl: sc.clubhouseImageUrl || '',
      siteVisitImageUrl: sc.siteVisitImageUrl || '',
      clearTitleImageUrl: sc.clearTitleImageUrl || '',
      projectOverrides,
    };
  }, []);

  const [siteForm, setSiteForm] = useState<SiteContent>(() => buildSiteForm(siteContent));
  const [savingSiteMedia, setSavingSiteMedia] = useState(false);

  useEffect(() => {
    setSiteForm(buildSiteForm(siteContent));
  }, [siteContent, buildSiteForm]);

  const totalPlanMonths = settings.coolingMonths + settings.payoutMonths;

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [pl, pu, co, rf, us, iq, tx] = await Promise.all([
        fetchPlots(),
        fetchPurchases(profile),
        fetchCommissions(profile),
        fetchReferrals(profile),
        fetchAllUsersAdmin(),
        fetchInquiries(profile),
        fetchTransactions(profile),
      ]);
      setPlots(pl);
      setPurchases(pu);
      setCommissions(co);
      setReferrals(rf);
      setUsers(us);
      setInquiries(iq);
      setTransactions(tx);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  };

  const openNewPlotModal = () => {
    setEditingPlotId(undefined);
    setPfProject('EDR Emerald Enclave');
    setPfNumber('');
    setPfLocation('Shadnagar Highway Corridor');
    setPfArea(200);
    setPfPrice(1200000);
    setPfFacing('East');
    setPfApproval('DTCP & RERA');
    setPfStatus('available');
    setPfImageKey('emerald_enclave');
    setPfDesc('');
    setPlotModalOpen(true);
  };

  const openEditPlotModal = (p: Plot) => {
    setEditingPlotId(p.id);
    setPfProject(p.projectName);
    setPfNumber(p.plotNumber);
    setPfLocation(p.location);
    setPfArea(p.areaSqYds);
    setPfPrice(p.price);
    setPfFacing(p.facing);
    setPfApproval(p.approval);
    setPfStatus(p.status);
    setPfImageKey(p.imageKey);
    setPfDesc(p.description);
    setPlotModalOpen(true);
  };

  const handleSavePlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    try {
      await createOrUpdatePlot(
        {
          projectName: pfProject,
          plotNumber: pfNumber,
          location: pfLocation,
          areaSqYds: Number(pfArea),
          price: Number(pfPrice),
          facing: pfFacing,
          approval: pfApproval,
          status: pfStatus,
          coolingMonths: settings.coolingMonths,
          payoutMonths: settings.payoutMonths,
          imageKey: pfImageKey,
          description: pfDesc || `Clear-title EDR GROUPS PVT LTD plot eligible for ${settings.payoutMonths}-month full return program.`,
        },
        settings,
        editingPlotId
      );
      setPlotModalOpen(false);
      showNotice(editingPlotId ? 'Plot updated.' : 'New plot added to catalog.');
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save plot.');
    }
  };

  const handleSeedCatalog = async () => {
    setBusyId('seed');
    setErrorBanner(null);
    try {
      const count = await seedSampleCatalog();
      showNotice(count > 0 ? `Loaded ${count} sample EDR GROUPS PVT LTD plots (₹1L to ₹10Cr).` : 'Catalog already has plots.');
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load sample catalog.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedDemoFlow = async () => {
    setBusyId('demo_flow');
    setErrorBanner(null);
    try {
      const res = await seedCompleteDemoFlow(settings);
      if (res.alreadyLoaded) {
        showNotice(`Demo records are already loaded in Firestore. Use the tabs below to test Approvals, ${totalPlanMonths}-Mo Payouts, Commissions, and Referrals.`);
      } else {
        showNotice(
          `Loaded missing demo records: ${res.plots} plots, ${res.users} users, ${res.purchases} purchases, ${res.commissions} commissions, ${res.referrals} referrals, and ${res.inquiries} leads.`
        );
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to seed demo records.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprovePurchase = async (pu: Purchase) => {
    setBusyId(pu.id);
    setErrorBanner(null);
    try {
      await adminApprovePurchase(pu, settings);
      showNotice(`Approved ${pu.purchaseCode}. Generated ${pu.coolingMonths + pu.payoutMonths}-month schedule, commission & referral rewards.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to approve purchase.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectPurchase = async (pu: Purchase) => {
    setBusyId(pu.id);
    setErrorBanner(null);
    try {
      await adminRejectPurchase(pu);
      showNotice(`Rejected ${pu.purchaseCode}.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reject purchase.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDisburseCommission = async (comm: CommissionRecord) => {
    const utr = (utrInputs[comm.id] || '').trim();
    if (utr.length < 3) {
      setErrorBanner('Enter a UTR reference before disbursing commission.');
      return;
    }
    setBusyId(comm.id);
    setErrorBanner(null);
    try {
      await adminDisburseCommission(comm, utr);
      showNotice(`Disbursed ${formatINR(comm.commissionAmount)} to ${comm.agentName}.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to disburse commission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDisburseReferral = async (ref: ReferralRewardRecord) => {
    const utr = (utrInputs[ref.id] || '').trim();
    if (utr.length < 3) {
      setErrorBanner('Enter a UTR reference before disbursing referral bonus.');
      return;
    }
    setBusyId(ref.id);
    setErrorBanner(null);
    try {
      await adminDisburseReferral(ref, utr);
      showNotice(`Disbursed ${formatINR(ref.bonusAmount)} referral bonus to ${ref.referrerName}.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to disburse referral.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    if (!Number.isFinite(stForm.minInvestment) || stForm.minInvestment < 1000) {
      setErrorBanner('Minimum investment must be at least ₹1,000.');
      return;
    }
    if (!Number.isFinite(stForm.maxInvestment) || stForm.maxInvestment < stForm.minInvestment || stForm.maxInvestment > 1000000000) {
      setErrorBanner('Maximum investment must be greater than or equal to minimum investment (up to ₹100 Cr).');
      return;
    }
    if (!Number.isInteger(stForm.coolingMonths) || stForm.coolingMonths < 0 || stForm.coolingMonths > 12) {
      setErrorBanner('Cooling months must be a whole number between 0 and 12.');
      return;
    }
    if (!Number.isInteger(stForm.payoutMonths) || stForm.payoutMonths < 1 || stForm.payoutMonths > 60) {
      setErrorBanner('Payout months must be a whole number between 1 and 60.');
      return;
    }
    if (!Number.isFinite(stForm.totalReturnPercent) || stForm.totalReturnPercent < 1 || stForm.totalReturnPercent > 500) {
      setErrorBanner('Total return % must be between 1 and 500.');
      return;
    }
    if (
      stForm.silverCommissionRate < 0 || stForm.silverCommissionRate > 25 ||
      stForm.goldCommissionRate < 0 || stForm.goldCommissionRate > 25 ||
      stForm.platinumCommissionRate < 0 || stForm.platinumCommissionRate > 25
    ) {
      setErrorBanner('Agent commission rates must be between 0% and 25%.');
      return;
    }
    if (stForm.referralL1Rate < 0 || stForm.referralL1Rate > 20 || stForm.referralL2Rate < 0 || stForm.referralL2Rate > 10) {
      setErrorBanner('Referral L1 must be 0–20% and L2 must be 0–10%.');
      return;
    }
    setSavingSettings(true);
    try {
      await saveProgramSettings(stForm);
      await onSettingsRefresh();
      showNotice('Program settings saved.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSiteMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const urlsToCheck: [string, string | undefined][] = [
      ['Hero Banner Image', siteForm.heroImageUrl],
      ['Buy & Sell Section Image', siteForm.buySellImageUrl],
      ['Clubhouse Image', siteForm.clubhouseImageUrl],
      ['Site Visit Image', siteForm.siteVisitImageUrl],
      ['Clear Title Docs Image', siteForm.clearTitleImageUrl],
    ];
    for (const [label, val] of urlsToCheck) {
      if (val && val.trim() && !isSafeImageUrl(val)) {
        setErrorBanner(`${label} must start with https:// or / (relative path) and be under 500 characters.`);
        return;
      }
    }
    for (const proj of SHOWCASE_PROJECTS) {
      const ovUrl = siteForm.projectOverrides?.[proj.id]?.imageUrl;
      if (ovUrl && ovUrl.trim() && !isSafeImageUrl(ovUrl)) {
        setErrorBanner(`${proj.name} image URL must start with https:// or / and be under 500 characters.`);
        return;
      }
    }
    setSavingSiteMedia(true);
    try {
      await saveSiteContent(siteForm);
      await onSiteContentRefresh();
      showNotice('Site media & project details saved globally.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save site media.');
    } finally {
      setSavingSiteMedia(false);
    }
  };

  const handleResetSiteMedia = async () => {
    setErrorBanner(null);
    setSavingSiteMedia(true);
    try {
      const empty: SiteContent = {
        heroImageUrl: '',
        buySellImageUrl: '',
        clubhouseImageUrl: '',
        siteVisitImageUrl: '',
        clearTitleImageUrl: '',
        projectOverrides: {},
      };
      await saveSiteContent(empty);
      setSiteForm(buildSiteForm({}));
      await onSiteContentRefresh();
      showNotice('Reset site media and project cards to built-in defaults.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to reset site media.');
    } finally {
      setSavingSiteMedia(false);
    }
  };

  const handleDeletePlotConfirmed = async (p: Plot) => {
    setBusyId(p.id);
    setErrorBanner(null);
    try {
      await deletePlot(p.id);
      setConfirmDeletePlotId(null);
      showNotice(`Removed plot ${p.plotNumber}.`);
      await loadAll();
    } catch (err) {
      setConfirmDeletePlotId(null);
      setErrorBanner(err instanceof Error ? err.message : 'Unable to delete plot.');
    } finally {
      setBusyId(null);
    }
  };

  // KPI calculations
  const activeOrDone = purchases.filter((p) => p.status === 'active' || p.status === 'completed');
  const totalCollections = activeOrDone.reduce((s, p) => s + p.amount, 0);
  const monthlyObligation = purchases
    .filter((p) => p.status === 'active')
    .reduce((s, p) => s + p.monthlyPayout, 0);
  const totalReturnedOut = purchases.reduce((s, p) => s + p.totalPaidOut, 0);
  const pendingApprovals = purchases.filter((p) => p.status === 'pending').length;
  const totalCommissions = commissions.filter((c) => c.status !== 'cancelled').reduce((s, c) => s + c.commissionAmount, 0);
  const totalReferrals = referrals.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.bonusAmount, 0);

  const filteredPurchases =
    purchaseFilter === 'all' ? purchases : purchases.filter((p) => p.status === purchaseFilter);

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', group: 'Workspace', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'purchases', label: 'Purchases & Payouts', group: 'Workspace', icon: <CalendarCheck className="w-4 h-4" />, badge: pendingApprovals || undefined },
    { id: 'plots', label: 'Plot Inventory', group: 'Workspace', icon: <Building2 className="w-4 h-4" /> },
    { id: 'commissions', label: 'Agent Commissions', group: 'Finance & Ledger', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'referrals', label: 'Referral Ledger', group: 'Finance & Ledger', icon: <Share2 className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', group: 'Finance & Ledger', icon: <Receipt className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Agents', group: 'Directory & System', icon: <Users className="w-4 h-4" /> },
    { id: 'inquiries', label: 'Inquiries & Leads', group: 'Directory & System', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'site_media', label: 'Site Media & Projects', group: 'Directory & System', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'settings', label: 'Program Settings', group: 'Directory & System', icon: <Settings className="w-4 h-4" /> },
  ];

  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col lg:flex-row">
      <PortalSidebar
        roleLabel="Admin Access"
        roleSubLabel="Executive"
        roleIcon={<ShieldCheck className="w-3.5 h-3.5" />}
        roleTone="gold"
        items={navItems}
        activeId={tab}
        onSelect={(id) => setTab(id as AdminTab)}
        userName={profile.fullName}
        userMeta={profile.email}
        onSignOut={onSignOut}
        onBackToHome={onBackToHome}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        storageKey="edr_admin_sidebar_collapsed"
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
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-[#51615D]">
                <span className="font-semibold text-[#0D6B57]">Admin Access</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeNavLabel}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={busyId === 'demo_flow'}
              onClick={handleSeedDemoFlow}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#DCE5E1] text-[#0F1D1B] hover:border-[#0D6B57] hover:bg-[#E9F4F1]/60 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5 text-[#0D6B57]" />
              {busyId === 'demo_flow' ? 'Loading...' : 'Load Demo Records'}
            </button>
            <button
              type="button"
              onClick={openNewPlotModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Plot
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
            <div className="py-16 text-center text-sm text-[#51615D]">Loading treasury data...</div>
          ) : tab === 'overview' ? (
            <>
              <div className="rounded-2xl edr-hero-dark text-white p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-[0_18px_36px_-22px_rgba(14,31,29,0.55)]">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#E8C675] mb-1">
                    Signed in · Admin Access
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                    Welcome, {profile.fullName}
                  </h1>
                  <p className="text-xs text-[#CFE0DC] mt-1.5">
                    {profile.email} · Full authority over plot inventory, approvals, {totalPlanMonths}-month payouts, agent commissions, and {settings.referralL1Rate}% referral disbursements.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === 'demo_flow'}
                    onClick={handleSeedDemoFlow}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold edr-btn-gold whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Database className="w-3.5 h-3.5" />
                    {busyId === 'demo_flow' ? 'Loading Demo Flow...' : 'Load Demo Records & Payout Flow'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Verified Plot Collections</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{formatINRCompact(totalCollections)}</p>
                  <p className="text-[11px] text-[#51615D] mt-1">{activeOrDone.length} approved plans</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Active Monthly Payout Obligation</p>
                  <p className="font-mono-num text-2xl font-bold text-[#A67C23] mt-2">{formatINR(monthlyObligation, true)}</p>
                  <p className="text-[11px] text-[#51615D] mt-1">Across active schedules</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Total Returned to Customers</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-2">{formatINR(totalReturnedOut, true)}</p>
                  <p className="text-[11px] text-[#51615D] mt-1">Verified bank disbursements</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Pending Purchase Approvals</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{pendingApprovals}</p>
                  <p className="text-[11px] text-[#A67C23] mt-1">Awaiting review</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Agent Commissions Total</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{formatINR(totalCommissions)}</p>
                  <p className="text-[11px] text-[#51615D] mt-1">{commissions.length} ledger entries</p>
                </div>
                <div className="edr-surface edr-surface-hover rounded-2xl p-6">
                  <p className="text-xs font-medium text-[#51615D]">Referral Bonuses Total</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-2">{formatINR(totalReferrals)}</p>
                  <p className="text-[11px] text-[#51615D] mt-1">{referrals.length} referral records</p>
                </div>
              </div>

              <div className="edr-surface rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#0F1D1B]">End-to-End Flow Verification Checklist</h3>
                    <p className="text-xs text-[#51615D] mt-1">
                      Safe to click multiple times — only missing demo records are added so tested approvals and payouts stay intact.
                    </p>
                  </div>
                  {plots.length === 0 && (
                    <button
                      type="button"
                      disabled={busyId === 'seed'}
                      onClick={handleSeedCatalog}
                      className="px-4 py-2 rounded-xl text-xs font-medium border border-[#0D6B57] text-[#0D6B57] whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {busyId === 'seed' ? 'Loading...' : 'Plots Only (8)'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                  <button type="button" onClick={() => setTab('plots')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Plots</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{plots.length}</p>
                  </button>
                  <button type="button" onClick={() => setTab('users')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Users / Agents</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{users.length}</p>
                  </button>
                  <button type="button" onClick={() => setTab('purchases')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Purchases</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{purchases.length} <span className="text-[11px] font-medium text-[#A67C23]">({pendingApprovals})</span></p>
                  </button>
                  <button type="button" onClick={() => setTab('commissions')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Commissions</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{commissions.length}</p>
                  </button>
                  <button type="button" onClick={() => setTab('referrals')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Referrals ({settings.referralL1Rate}%)</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{referrals.length}</p>
                  </button>
                  <button type="button" onClick={() => setTab('transactions')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Transactions</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{transactions.length}</p>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-xl font-semibold text-[#111C1A]">Recent Plot Purchases</h2>
                  <button type="button" onClick={() => setTab('purchases')} className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer">
                    Manage all
                  </button>
                </div>
                {purchases.length === 0 ? (
                  <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                    No plot purchases submitted yet.
                  </div>
                ) : (
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                          <th className="py-3 px-4">Code</th>
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Plot</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6E4]">
                        {purchases.slice(0, 6).map((pu) => (
                          <tr key={pu.id}>
                            <td className="py-3 px-4 font-mono-num text-xs">{pu.purchaseCode}</td>
                            <td className="py-3 px-4">{pu.customerName}</td>
                            <td className="py-3 px-4 text-[#4A5754]">{pu.plotLabel}</td>
                            <td className="py-3 px-4 text-right font-mono-num font-medium">{formatINR(pu.amount)}</td>
                            <td className={`py-3 px-4 text-xs ${statusBadgeClass(pu.status)}`}>{statusLabel(pu.status)}</td>
                            <td className="py-3 px-4 text-right">
                              {pu.status === 'pending' ? (
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => handleApprovePurchase(pu)}
                                  className="px-3 py-1 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer"
                                >
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSchedulePurchase(pu)}
                                  className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer"
                                >
                                  Payouts
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : tab === 'purchases' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Purchases &amp; Monthly Payouts</h2>
                <div className="flex items-center gap-1 p-1.5 rounded-xl bg-[#EDF2F0]">
                  {(['all', 'pending', 'active', 'completed', 'rejected'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPurchaseFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-all ${
                        purchaseFilter === f ? 'bg-white text-[#0F1D1B] shadow-xs' : 'text-[#51615D] hover:text-[#0F1D1B]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPurchases.length === 0 ? (
                <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                  No purchases match the selected filter.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Code · Date</th>
                        <th className="py-3 px-4">Customer · Plot</th>
                        <th className="py-3 px-4">Payment Ref</th>
                        <th className="py-3 px-4">Attribution</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {filteredPurchases.map((pu) => (
                        <tr key={pu.id}>
                          <td className="py-3 px-4">
                            <p className="font-mono-num text-xs font-medium">{pu.purchaseCode}</p>
                            <p className="text-[11px] text-[#4A5754]">{pu.paymentDate}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111C1A]">{pu.customerName}</p>
                            <p className="text-[11px] text-[#4A5754]">{pu.plotLabel}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-mono-num text-xs">{pu.paymentReference}</p>
                            <p className="text-[11px] text-[#4A5754]">{formatPaymentMode(pu.paymentMode)}</p>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-[#4A5754]">
                            {pu.agentCode ? <p>Agent: <span className="font-mono-num text-[#111C1A]">{pu.agentCode}</span></p> : null}
                            {pu.referrerCode ? <p>Ref: <span className="font-mono-num text-[#111C1A]">{pu.referrerCode}</span></p> : null}
                            {!pu.agentCode && !pu.referrerCode ? 'Direct' : null}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num">
                            <p className="font-semibold text-[#111C1A]">{formatINR(pu.amount)}</p>
                            <p className="text-[11px] text-[#0F5C4D]">{formatINR(pu.monthlyPayout, true)}/mo</p>
                          </td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(pu.status)}`}>
                            {statusLabel(pu.status)}
                            <span className="block font-mono-num text-[11px] text-[#4A5754]">
                              {pu.monthsPaid}/{pu.payoutMonths} paid
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {pu.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => handleApprovePurchase(pu)}
                                  className="px-3 py-1.5 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => handleRejectPurchase(pu)}
                                  className="px-3 py-1.5 text-xs font-medium border border-[#FECACA] text-[#B91C1C] cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSchedulePurchase(pu)}
                                className="px-3 py-1.5 text-xs font-medium border border-[#0F5C4D] text-[#0F5C4D] hover:bg-[#0F5C4D] hover:text-white cursor-pointer"
                              >
                                {pu.coolingMonths + pu.payoutMonths}-Mo Payouts
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'plots' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Plot Inventory ({plots.length})</h2>
                <div className="flex gap-2">
                  {plots.length === 0 && (
                    <button type="button" onClick={handleSeedCatalog} className="px-4 py-2 text-xs font-medium border border-[#0F5C4D] text-[#0F5C4D] cursor-pointer">
                      Load Sample Catalog
                    </button>
                  )}
                  <button type="button" onClick={openNewPlotModal} className="px-4 py-2 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer">
                    Add New Plot
                  </button>
                </div>
              </div>

              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                      <th className="py-3 px-4">Plot #</th>
                      <th className="py-3 px-4">Project · Location</th>
                      <th className="py-3 px-4">Size · Facing</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Monthly (×{settings.payoutMonths})</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E4]">
                    {plots.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono-num text-xs font-medium">{p.plotNumber}</td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#111C1A]">{p.projectName}</p>
                          <p className="text-[11px] text-[#4A5754]">{p.location}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#4A5754]">{p.areaSqYds} Sq.Yds · {p.facing}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-medium">{formatINR(p.price)}</td>
                        <td className="py-3 px-4 text-right font-mono-num text-[#0F5C4D]">{formatINR(p.monthlyPayout)}</td>
                        <td className={`py-3 px-4 text-xs ${statusBadgeClass(p.status)}`}>{statusLabel(p.status)}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button type="button" onClick={() => openEditPlotModal(p)} className="text-xs font-medium text-[#0F5C4D] hover:underline cursor-pointer">
                            Edit
                          </button>
                          {confirmDeletePlotId === p.id ? (
                            <span className="inline-flex items-center gap-1.5 ml-1">
                              <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => void handleDeletePlotConfirmed(p)}
                                className="px-2 py-0.5 rounded bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {busyId === p.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlotId(null)}
                                className="px-2 py-0.5 rounded border border-[#D4DBD7] text-[#4A5754] text-[11px] font-medium cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePlotId(p.id)}
                              aria-label={`Delete ${p.plotNumber}`}
                              className="text-[#B91C1C] hover:opacity-70 cursor-pointer inline-flex align-middle"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'commissions' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Agent Commissions</h2>
              {commissions.length === 0 ? (
                <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                  No agent commissions generated yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Agent</th>
                        <th className="py-3 px-4">Sale · Purchase</th>
                        <th className="py-3 px-4 text-right">Commission</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">UTR Reference</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {commissions.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111C1A]">{c.agentName}</p>
                            <p className="text-[11px] font-mono-num text-[#4A5754]">{c.agentCode}</p>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <p className="font-mono-num">{formatINR(c.saleAmount)} · {c.ratePercent}%</p>
                            <p className="text-[#4A5754]">{c.purchaseCode} · {c.customerName}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F5C4D]">{formatINR(c.commissionAmount)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(c.status)}`}>{statusLabel(c.status)}</td>
                          <td className="py-3 px-4">
                            {c.status === 'paid' ? (
                              <span className="font-mono-num text-xs text-[#4A5754]">{c.utrReference}</span>
                            ) : (
                              <input
                                type="text"
                                placeholder="UTR ref"
                                value={utrInputs[c.id] || ''}
                                onChange={(e) => setUtrInputs((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                className="w-32 px-2 py-1 text-xs font-mono-num border border-[#D4DBD7]"
                              />
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {c.status === 'paid' ? (
                              <span className="inline-flex items-center gap-1 text-xs text-[#0F5C4D]">
                                <Check className="w-3.5 h-3.5" /> Paid
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === c.id}
                                onClick={() => handleDisburseCommission(c)}
                                className="px-3 py-1.5 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer"
                              >
                                Disburse
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'referrals' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Referral Bonus Ledger</h2>
              {referrals.length === 0 ? (
                <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                  No referral rewards recorded yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Referrer</th>
                        <th className="py-3 px-4">Referred Buyer</th>
                        <th className="py-3 px-4">Tier</th>
                        <th className="py-3 px-4 text-right">Bonus</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">UTR</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {referrals.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111C1A]">{r.referrerName}</p>
                            <p className="text-[11px] font-mono-num text-[#4A5754]">{r.referralCode}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5754]">
                            {r.referredName} ({r.purchaseCode})
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs">L{r.level} · {r.ratePercent}%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F5C4D]">{formatINR(r.bonusAmount)}</td>
                          <td className={`py-3 px-4 text-xs ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</td>
                          <td className="py-3 px-4">
                            {r.status === 'paid' ? (
                              <span className="font-mono-num text-xs text-[#4A5754]">{r.utrReference}</span>
                            ) : (
                              <input
                                type="text"
                                placeholder="UTR ref"
                                value={utrInputs[r.id] || ''}
                                onChange={(e) => setUtrInputs((prev) => ({ ...prev, [r.id]: e.target.value }))}
                                className="w-32 px-2 py-1 text-xs font-mono-num border border-[#D4DBD7]"
                              />
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {r.status === 'paid' ? (
                              <span className="text-xs text-[#0F5C4D]">Paid</span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === r.id}
                                onClick={() => handleDisburseReferral(r)}
                                className="px-3 py-1.5 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer"
                              >
                                Disburse
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'users' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Users &amp; Agent Tiers ({users.length})</h2>
              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                      <th className="py-3 px-4">Name · Email</th>
                      <th className="py-3 px-4">Codes</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Agent Tier</th>
                      <th className="py-3 px-4 text-right">Comm %</th>
                      <th className="py-3 px-4">Bank / UPI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E4]">
                    {users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#111C1A]">{u.fullName}</p>
                          <p className="text-[11px] text-[#4A5754]">{u.email} · {u.phone}</p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[11px] text-[#4A5754]">
                          <p>Ref: {u.referralCode}</p>
                          {u.agentCode ? <p className="text-[#0F5C4D]">Agt: {u.agentCode}</p> : null}
                        </td>
                        <td className="py-3 px-4">
                          {u.role === 'admin' ? (
                            <span className="text-xs font-semibold text-[#0F5C4D]">Admin</span>
                          ) : (
                            <select
                              value={u.role}
                              onChange={async (e) => {
                                const nextRole = e.target.value as 'customer' | 'agent';
                                setErrorBanner(null);
                                try {
                                  await adminUpdateUserTierOrRole(u, { role: nextRole });
                                  showNotice(`Updated ${u.fullName} to ${nextRole}.`);
                                  await loadAll();
                                } catch (err) {
                                  setErrorBanner(err instanceof Error ? err.message : 'Unable to update user role.');
                                }
                              }}
                              className="px-2 py-1 text-xs border border-[#D4DBD7] bg-white"
                            >
                              <option value="customer">Customer</option>
                              <option value="agent">Agent</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.commissionTier}
                            onChange={async (e) => {
                              const nextTier = e.target.value as CommissionTier;
                              setErrorBanner(null);
                              try {
                                await adminUpdateUserTierOrRole(u, {
                                  commissionTier: nextTier,
                                  commissionRate: getTierRate(nextTier, settings),
                                });
                                showNotice(`Updated ${u.fullName} to ${nextTier} tier.`);
                                await loadAll();
                              } catch (err) {
                                setErrorBanner(err instanceof Error ? err.message : 'Unable to update commission tier.');
                              }
                            }}
                            className="px-2 py-1 text-xs border border-[#D4DBD7] bg-white capitalize"
                          >
                            <option value="silver">Silver ({settings.silverCommissionRate}%)</option>
                            <option value="gold">Gold ({settings.goldCommissionRate}%)</option>
                            <option value="platinum">Platinum ({settings.platinumCommissionRate}%)</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold">{u.commissionRate}%</td>
                        <td className="py-3 px-4 text-[11px] font-mono-num text-[#4A5754]">
                          {u.bankAccountNumber ? `${u.bankAccountNumber} / ${u.bankIfsc}` : u.upiId || 'Not set'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'inquiries' ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Inquiries &amp; Agent Leads ({inquiries.length})</h2>
              {inquiries.length === 0 ? (
                <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                  No inquiries received yet.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                        <th className="py-3 px-4">Prospect</th>
                        <th className="py-3 px-4">Project · Budget</th>
                        <th className="py-3 px-4">Source</th>
                        <th className="py-3 px-4">Notes</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E4]">
                      {inquiries.map((inq) => (
                        <tr key={inq.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111C1A]">{inq.name}</p>
                            <p className="text-[11px] font-mono-num text-[#4A5754]">{inq.phone}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5754]">{inq.preferredProject} · {inq.investmentRange}</td>
                          <td className="py-3 px-4 text-xs">
                            {inq.source === 'agent_assisted' ? `Agent ${inq.agentCode || ''}` : 'Landing Page'}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5754] max-w-xs truncate">{inq.message}</td>
                          <td className="py-3 px-4">
                            <select
                              value={inq.status}
                              onChange={async (e) => {
                                setErrorBanner(null);
                                try {
                                  await adminUpdateInquiryStatus(inq.id, e.target.value as InquiryStatus);
                                  showNotice('Inquiry status updated.');
                                  await loadAll();
                                } catch (err) {
                                  setErrorBanner(err instanceof Error ? err.message : 'Unable to update inquiry status.');
                                }
                              }}
                              className="px-2 py-1 text-xs border border-[#D4DBD7] bg-white"
                            >
                              <option value="new">New Lead</option>
                              <option value="contacted">Contacted</option>
                              <option value="converted">Converted</option>
                              <option value="closed">Closed</option>
                            </select>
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
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Master Financial Ledger</h2>
                {transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Master_Transactions.csv',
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D4DBD7] bg-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>
              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FA] border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                      <th className="py-3 px-4">TX Code</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E4]">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 px-4 font-mono-num text-xs">{t.txCode}</td>
                        <td className="py-3 px-4 text-xs">
                          <p className="text-[#111C1A] font-medium">{t.description}</p>
                          <p className="text-[#4A5754]">{formatDateLabel(t.createdAt)} · {t.type}</p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-xs text-[#4A5754]">{t.reference}</td>
                        <td className={`py-3 px-4 text-right font-mono-num font-medium ${t.direction === 'credit' ? 'text-[#0F5C4D]' : 'text-[#111C1A]'}`}>
                          {t.direction === 'credit' ? '+' : '-'}{formatINR(t.amount, !Number.isInteger(t.amount))}
                        </td>
                        <td className={`py-3 px-4 text-xs ${statusBadgeClass(t.status)}`}>{statusLabel(t.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'site_media' ? (
            <form onSubmit={handleSaveSiteMedia} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Site Media &amp; Projects</h2>
                  <p className="text-xs text-[#4A5754] mt-1">
                    Update landing page photography and showcase project details globally. Leave any field blank to keep the built-in default. Use <span className="font-mono-num">https://</span> URLs or local <span className="font-mono-num">/assets/...</span> paths (max 500 chars).
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingSiteMedia}
                    onClick={() => void handleResetSiteMedia()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white text-[#4A5754] hover:border-[#B91C1C] hover:text-[#B91C1C] cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset to Defaults
                  </button>
                  <button
                    type="submit"
                    disabled={savingSiteMedia}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-[#0F5C4D] hover:bg-[#0B473B] text-white cursor-pointer disabled:opacity-60"
                  >
                    {savingSiteMedia ? 'Saving...' : 'Save Site Media'}
                  </button>
                </div>
              </div>

              <div className="edr-surface rounded-2xl p-6 space-y-5">
                <h3 className="font-display text-lg font-semibold text-[#111C1A]">Global Section Photography</h3>
                <div className="grid md:grid-cols-2 gap-5">
                  {([
                    { key: 'heroImageUrl', label: 'Hero Banner Image', fallback: ESTATE_IMAGES.hero },
                    { key: 'buySellImageUrl', label: 'Buy & Sell Section Image', fallback: ESTATE_IMAGES.buy_sell_handover },
                    { key: 'clubhouseImageUrl', label: 'Amenities · Clubhouse Image', fallback: ESTATE_IMAGES.clubhouse_lifestyle },
                    { key: 'siteVisitImageUrl', label: 'Hospitality · Site Visit Image', fallback: ESTATE_IMAGES.family_site_visit },
                    { key: 'clearTitleImageUrl', label: 'Verification · Clear Title Image', fallback: ESTATE_IMAGES.clear_title_docs },
                  ] as const).map((slot) => {
                    const currentVal = siteForm[slot.key] || '';
                    const previewSrc = currentVal.trim() && isSafeImageUrl(currentVal) ? currentVal.trim() : slot.fallback;
                    return (
                      <div key={slot.key} className="flex gap-3.5 p-3.5 rounded-xl border border-[#E2E6E4] bg-[#FAFBFB]">
                        <img
                          src={previewSrc}
                          alt={slot.label}
                          referrerPolicy="no-referrer"
                          className="w-24 h-20 object-cover rounded-lg border border-[#DCE5E1] shrink-0 bg-[#EDF2F0]"
                        />
                        <div className="flex-1 min-w-0">
                          <label className="block text-xs font-semibold text-[#111C1A] mb-1">{slot.label}</label>
                          <input
                            type="text"
                            value={currentVal}
                            placeholder="https://... or /assets/..."
                            onChange={(e) => setSiteForm((prev) => ({ ...prev, [slot.key]: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                          />
                          <p className="text-[11px] text-[#51615D] mt-1">
                            {currentVal.trim()
                              ? isSafeImageUrl(currentVal)
                                ? 'Custom URL active'
                                : 'Invalid URL (use https:// or /)'
                              : 'Using built-in default'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="edr-surface rounded-2xl p-6 space-y-5">
                <h3 className="font-display text-lg font-semibold text-[#111C1A]">Showcase Projects (6 Layouts)</h3>
                <div className="grid lg:grid-cols-2 gap-5">
                  {SHOWCASE_PROJECTS.map((proj) => {
                    const ov = siteForm.projectOverrides?.[proj.id] || {};
                    const previewSrc = ov.imageUrl?.trim() && isSafeImageUrl(ov.imageUrl) ? ov.imageUrl.trim() : proj.image;
                    const updateOverride = (patch: Partial<SiteProjectOverride>) => {
                      setSiteForm((prev) => ({
                        ...prev,
                        projectOverrides: {
                          ...(prev.projectOverrides || {}),
                          [proj.id]: {
                            ...(prev.projectOverrides?.[proj.id] || {}),
                            ...patch,
                          },
                        },
                      }));
                    };
                    return (
                      <div key={proj.id} className="p-4 rounded-xl border border-[#E2E6E4] bg-[#FAFBFB] space-y-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={previewSrc}
                            alt={proj.name}
                            referrerPolicy="no-referrer"
                            className="w-20 h-16 object-cover rounded-lg border border-[#DCE5E1] shrink-0 bg-[#EDF2F0]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111C1A] truncate">{proj.name}</p>
                            <p className="text-[11px] text-[#51615D] truncate">{proj.location}</p>
                            <p className="text-[11px] font-mono-num text-[#0D6B57]">{proj.pricePerSqFtRange}</p>
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Image URL</label>
                            <input
                              type="text"
                              value={ov.imageUrl || ''}
                              placeholder={proj.image}
                              onChange={(e) => updateOverride({ imageUrl: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Display Name</label>
                            <input
                              type="text"
                              value={ov.name || ''}
                              placeholder={proj.name}
                              onChange={(e) => updateOverride({ name: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Price / sq.ft Range</label>
                            <input
                              type="text"
                              value={ov.pricePerSqFtRange || ''}
                              placeholder={proj.pricePerSqFtRange}
                              onChange={(e) => updateOverride({ pricePerSqFtRange: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Location</label>
                            <input
                              type="text"
                              value={ov.location || ''}
                              placeholder={proj.location}
                              onChange={(e) => updateOverride({ location: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Short Description</label>
                            <textarea
                              rows={2}
                              value={ov.description || ''}
                              placeholder={proj.description}
                              onChange={(e) => updateOverride({ description: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white resize-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSaveSettings} className="max-w-3xl edr-surface rounded-2xl p-7 space-y-6">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Program &amp; Escrow Settings</h2>
                <p className="text-xs text-[#4A5754] mt-1">
                  Configure investment range, cooling period, return duration, agent commissions, and referral rates.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Min Investment (₹)</label>
                  <input type="number" value={stForm.minInvestment} onChange={(e) => setStForm({ ...stForm, minInvestment: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Max Investment (₹)</label>
                  <input type="number" value={stForm.maxInvestment} onChange={(e) => setStForm({ ...stForm, maxInvestment: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Total Return %</label>
                  <input type="number" value={stForm.totalReturnPercent} onChange={(e) => setStForm({ ...stForm, totalReturnPercent: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Cooling Months</label>
                  <input type="number" value={stForm.coolingMonths} onChange={(e) => setStForm({ ...stForm, coolingMonths: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Payout Months</label>
                  <input type="number" value={stForm.payoutMonths} onChange={(e) => setStForm({ ...stForm, payoutMonths: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-[#E2E6E4]">
                <div>
                  <label className="block text-xs font-medium mb-1">Silver Agent %</label>
                  <input type="number" step="0.1" value={stForm.silverCommissionRate} onChange={(e) => setStForm({ ...stForm, silverCommissionRate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Gold Agent %</label>
                  <input type="number" step="0.1" value={stForm.goldCommissionRate} onChange={(e) => setStForm({ ...stForm, goldCommissionRate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Platinum Agent %</label>
                  <input type="number" step="0.1" value={stForm.platinumCommissionRate} onChange={(e) => setStForm({ ...stForm, platinumCommissionRate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Referral Level 1 %</label>
                  <input type="number" step="0.1" value={stForm.referralL1Rate} onChange={(e) => setStForm({ ...stForm, referralL1Rate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Referral Level 2 %</label>
                  <input type="number" step="0.1" value={stForm.referralL2Rate} onChange={(e) => setStForm({ ...stForm, referralL2Rate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[#E2E6E4]">
                <div>
                  <label className="block text-xs font-medium mb-1">Escrow Bank Name</label>
                  <input value={stForm.bankName} onChange={(e) => setStForm({ ...stForm, bankName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Account Name</label>
                  <input value={stForm.accountName} onChange={(e) => setStForm({ ...stForm, accountName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Account Number</label>
                  <input value={stForm.accountNumber} onChange={(e) => setStForm({ ...stForm, accountNumber: e.target.value })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">IFSC Code</label>
                  <input value={stForm.ifscCode} onChange={(e) => setStForm({ ...stForm, ifscCode: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">UPI ID</label>
                  <input value={stForm.upiId} onChange={(e) => setStForm({ ...stForm, upiId: e.target.value })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Support Phone</label>
                  <input value={stForm.supportPhone} onChange={(e) => setStForm({ ...stForm, supportPhone: e.target.value })} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
              </div>

              <button type="submit" disabled={savingSettings} className="px-6 py-2.5 text-sm font-medium bg-[#0F5C4D] hover:bg-[#0B473B] text-white cursor-pointer">
                {savingSettings ? 'Saving...' : 'Save Program Settings'}
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Add / Edit Plot Modal */}
      {plotModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#071321]/72 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE3EA] rounded-2xl max-w-xl w-full p-7 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-2xl font-semibold text-[#111C1A]">
                {editingPlotId ? 'Edit Plot' : 'Add New Plot'}
              </h3>
              <button type="button" onClick={() => setPlotModalOpen(false)} className="text-[#4A5754] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePlot} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Project Name</label>
                  <input required value={pfProject} onChange={(e) => setPfProject(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Plot Number</label>
                  <input required value={pfNumber} onChange={(e) => setPfNumber(e.target.value)} placeholder="EE-402" className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Location</label>
                  <input required value={pfLocation} onChange={(e) => setPfLocation(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Area (Sq.Yds)</label>
                  <input type="number" required value={pfArea} onChange={(e) => setPfArea(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Price (₹10K – ₹10Cr)</label>
                  <input type="number" required min={10000} max={100000000} value={pfPrice} onChange={(e) => setPfPrice(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono-num border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Facing</label>
                  <input required value={pfFacing} onChange={(e) => setPfFacing(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Approval</label>
                  <input required value={pfApproval} onChange={(e) => setPfApproval(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7]" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select value={pfStatus} onChange={(e) => setPfStatus(e.target.value as PlotStatus)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] bg-white">
                    <option value="available">Available</option>
                    <option value="reserved">Reserved</option>
                    <option value="sold">Sold</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Image Layout Style</label>
                <select value={pfImageKey} onChange={(e) => setPfImageKey(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] bg-white">
                  <option value="emerald_enclave">Emerald Enclave Avenue</option>
                  <option value="sovereign_ridge">Sovereign Ridge Clubhouse</option>
                  <option value="lotus_courtyard">Lotus Courtyard Water Feature</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea rows={2} value={pfDesc} onChange={(e) => setPfDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DBD7] resize-none" />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E6E4]">
                <button type="button" onClick={() => setPlotModalOpen(false)} className="px-4 py-2 text-xs font-medium border border-[#D4DBD7] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#0F5C4D] text-white cursor-pointer">
                  Save Plot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {schedulePurchase && (
        <PayoutScheduleModal
          purchase={schedulePurchase}
          isAdmin={true}
          onClose={() => setSchedulePurchase(null)}
          onUpdated={() => void loadAll()}
        />
      )}
    </div>
  );
}
