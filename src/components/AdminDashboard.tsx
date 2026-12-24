import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  Check,
  Database,
  Download,
  FileText,
  Gift,
  GitBranch,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Menu,
  MessageSquare,
  Phone,
  Plus,
  Receipt,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_UNILEVEL_CONFIG,
  UNILEVEL_COMPLIANCE_RULES,
  UNILEVEL_LEVEL_LABELS,
  bpsToPercent,
  buildSponsorNetworkIndex,
  computeDownlineSummaryIndexed,
  computeReconciliationSummary,
  formatPaiseINR,
  getTotalConfigBps,
  paiseToRupees,
  userProfileToSponsorNode,
  validateUnilevelConfig,
  type UnilevelCommissionStatus,
  type UnilevelLevelKey,
  type UnilevelPlanConfig,
} from '../lib/unilevelPlan';
import {
  adminBackfillUnilevelAgentNodes,
  adminMarkRecoverySettled,
  adminPartialRefundUnilevelTransaction,
  adminRecordAndGenerateUnilevelCommissions,
  adminReverseUnilevelTransaction,
  adminReviewAgentCompliance,
  adminUpdateUnilevelCommissionStatus,
  fetchAllAgentComplianceAdmin,
  fetchUnilevelCommissions,
  fetchUnilevelPlanVersions,
  fetchUnilevelSettings,
  fetchUnilevelTransactions,
  saveUnilevelSettings,
} from '../lib/unilevelService';
import {
  exportToCsv,
  formatDateLabel,
  formatDateTimeLabel,
  formatINR,
  formatINRCompact,
  formatPaymentMode,
  getTierRate,
  statusLabel,
  statusPillClass,
  tierBadgeClass,
} from '../lib/finance';
import {
  adminApprovePurchase,
  adminRejectPurchase,
  adminUpdateInquiryStatus,
  adminUpdateUserTierOrRole,
  createOrUpdatePlot,
  deletePlot,
  fetchAllUsersAdmin,
  fetchAuditLogs,
  fetchCommissions,
  fetchInquiries,
  fetchPlots,
  fetchPurchases,
  fetchReferrals,
  fetchTransactions,
  logAuditEvent,
  saveProgramSettings,
  seedCompleteDemoFlow,
  seedSampleCatalog,
} from '../lib/firestoreService';
import {
  type AgentComplianceRecord,
  type AuditCategory,
  type AuditLogRecord,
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
  type TransactionRecord,
  type UnilevelCommissionRecord,
  type UnilevelPlanVersionRecord,
  type UnilevelTransactionRecord,
  type UserProfile,
} from '../lib/types';
import { buildAdminReminders } from '../lib/notifications';
import { AdminSiteMediaManager } from './AdminSiteMediaManager';
import { ConfirmActionModal, type ConfirmActionConfig } from './ConfirmActionModal';
import { MarketingBrochureModal } from './MarketingBrochureModal';
import { NotificationCenterModal } from './NotificationCenterModal';
import { PayoutScheduleModal } from './PayoutScheduleModal';
import { PortalSidebar, type SidebarNavItem } from './PortalSidebar';
import { AgentManagementHub, type AgentHubSection } from './agent/AgentManagementHub';
import { StagingModeBanner } from './agent/StagingModeBanner';
import { unilevelApi, type BackendPublicStatus } from '../lib/unilevelApi';

interface AdminDashboardProps {
  profile: UserProfile;
  settings: ProgramSettings;
  siteContent: SiteContent;
  onSettingsRefresh: () => Promise<void>;
  onSiteContentRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToHome: () => void;
}

const AGENT_HUB_SECTIONS: ReadonlyArray<AgentHubSection> = [
  'agent_overview',
  'agent_all',
  'agent_add',
  'agent_network',
  'agent_ledger',
  'agent_payouts',
  'agent_kyc',
  'agent_reserve',
  'agent_reports',
  'agent_plan',
  'agent_archive',
];

type AdminTab =
  | 'overview'
  | 'plots'
  | 'purchases'
  | AgentHubSection
  | 'reminders'
  | 'users'
  | 'inquiries'
  | 'transactions'
  | 'audit_history'
  | 'site_media'
  | 'settings';

const TABLE_HEAD_ROW =
  'bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider';
const TABLE_ROW_ALT =
  'odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/65 transition-colors';

const formatSno = (idx: number) => String(idx + 1).padStart(2, '0');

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
  const [backendStatus, setBackendStatus] = useState<BackendPublicStatus | null>(null);
  const [prefillPurchase, setPrefillPurchase] = useState<Purchase | null>(null);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRewardRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [unilevelConfig, setUnilevelConfig] = useState<UnilevelPlanConfig>(DEFAULT_UNILEVEL_CONFIG);
  const [ulConfigDraft, setUlConfigDraft] = useState<UnilevelPlanConfig>(DEFAULT_UNILEVEL_CONFIG);
  const [ulTransactions, setUlTransactions] = useState<UnilevelTransactionRecord[]>([]);
  const [ulCommissions, setUlCommissions] = useState<UnilevelCommissionRecord[]>([]);
  const [ulPlanVersions, setUlPlanVersions] = useState<UnilevelPlanVersionRecord[]>([]);
  const [agentComplianceList, setAgentComplianceList] = useState<AgentComplianceRecord[]>([]);
  const [ulLevelFilter, setUlLevelFilter] = useState<'all' | UnilevelLevelKey>('all');
  const [ulStatusFilter, setUlStatusFilter] = useState<'all' | UnilevelCommissionStatus>('all');
  const [ulCommSearch, setUlCommSearch] = useState('');
  const [ulCommPage, setUlCommPage] = useState(1);
  const [ulUtrInputs, setUlUtrInputs] = useState<Record<string, string>>({});
  const [ulPartialRefundAmounts, setUlPartialRefundAmounts] = useState<Record<string, string>>({});
  const [ulPartialRefundReasons, setUlPartialRefundReasons] = useState<Record<string, string>>({});
  const [ulRecoveryNotes, setUlRecoveryNotes] = useState<Record<string, string>>({});
  const [ulSavingConfig, setUlSavingConfig] = useState(false);
  const [ulSyncingIndex, setUlSyncingIndex] = useState(false);
  const [ulRecordingTx, setUlRecordingTx] = useState(false);
  const UL_COMM_PAGE_SIZE = 25;
  const [ulTxAgentUid, setUlTxAgentUid] = useState('');
  const [ulTxCustomer, setUlTxCustomer] = useState('');
  const [ulTxProject, setUlTxProject] = useState('EDR Emerald Enclave');
  const [ulTxPlot, setUlTxPlot] = useState('');
  const [ulTxPropertyValue, setUlTxPropertyValue] = useState('');
  const [ulTxRevenue, setUlTxRevenue] = useState('');
  const [ulTxRef, setUlTxRef] = useState('');
  const [ulTxNotes, setUlTxNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'pending' | 'active' | 'completed' | 'rejected'>('all');
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [plotFilter, setPlotFilter] = useState<'all' | PlotStatus>('all');
  const [plotProjectFilter, setPlotProjectFilter] = useState<string>('all');
  const [plotSearch, setPlotSearch] = useState('');
  const [commFilter, setCommFilter] = useState<'all' | 'pending' | 'approved' | 'paid' | 'cancelled'>('all');
  const [commSearch, setCommSearch] = useState('');
  const [refFilter, setRefFilter] = useState<'all' | 'pending' | 'approved' | 'paid' | 'cancelled'>('all');
  const [refSearch, setRefSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'customer' | 'agent' | 'admin' | 'suspended'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [inquiryFilter, setInquiryFilter] = useState<'all' | InquiryStatus>('all');
  const [inquirySearch, setInquirySearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<'all' | AuditCategory>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [schedulePurchase, setSchedulePurchase] = useState<Purchase | null>(null);
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmActionConfig | null>(null);
  const [brochureOpen, setBrochureOpen] = useState(false);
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
  const [addProjectSignal, setAddProjectSignal] = useState(0);

  const totalPlanMonths = settings.coolingMonths + settings.payoutMonths;

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [pl, pu, co, rf, us, iq, tx, al, ulCfg, ulTx, ulComm, ulVers, compList] = await Promise.all([
        fetchPlots(),
        fetchPurchases(profile),
        fetchCommissions(profile),
        fetchReferrals(profile),
        fetchAllUsersAdmin(),
        fetchInquiries(profile),
        fetchTransactions(profile),
        fetchAuditLogs(),
        fetchUnilevelSettings(),
        fetchUnilevelTransactions(profile),
        fetchUnilevelCommissions(profile),
        fetchUnilevelPlanVersions(20),
        fetchAllAgentComplianceAdmin(),
      ]);
      setPlots(pl);
      setPurchases(pu);
      setCommissions(co);
      setReferrals(rf);
      setUsers(us);
      setInquiries(iq);
      setTransactions(tx);
      setAuditLogs(al);
      setUnilevelConfig(ulCfg);
      setUlConfigDraft(ulCfg);
      setUlTransactions(ulTx);
      setUlCommissions(ulComm);
      setUlPlanVersions(ulVers);
      setAgentComplianceList(compList);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadAll();
    void unilevelApi
      .getStatus()
      .then((s) => setBackendStatus(s))
      .catch(() => setBackendStatus(null));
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
      await logAuditEvent({
        actor: profile,
        action: editingPlotId ? 'PLOT_UPDATED' : 'PLOT_CREATED',
        category: 'plots',
        targetId: editingPlotId || pfNumber,
        targetLabel: `${pfNumber} · ${pfProject}`,
        summary: editingPlotId
          ? `Updated plot ${pfNumber} (${formatINR(Number(pfPrice))}, status: ${pfStatus}).`
          : `Added new plot ${pfNumber} (${formatINR(Number(pfPrice))}, ${pfArea} sq.yds, ${pfFacing}).`,
        newValue: `${pfStatus} · ${formatINR(Number(pfPrice))}`,
      });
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

  const requestApprovePurchase = (pu: Purchase) => {
    setConfirmConfig({
      title: 'Approve Plot Purchase',
      description: `Approving ${pu.purchaseCode} will activate the ${pu.coolingMonths + pu.payoutMonths}-month payout schedule, lock the plot as booked, and generate eligible agent commission and referral rewards.`,
      targetLabel: `${pu.customerName} · ${pu.plotLabel} (${formatINR(pu.amount)})`,
      previousValue: statusLabel(pu.status),
      newValue: 'Active Plan',
      confirmLabel: 'Confirm & Approve',
      tone: 'success',
      reasonPlaceholder: 'Optional payment verification note (e.g., UTR matched in HDFC bank)...',
      onConfirm: async (reason) => {
        setBusyId(pu.id);
        setErrorBanner(null);
        try {
          await adminApprovePurchase(pu, settings);
          await logAuditEvent({
            actor: profile,
            action: 'PURCHASE_APPROVED',
            category: 'purchases',
            targetId: pu.id,
            targetLabel: `${pu.purchaseCode} · ${pu.customerName}`,
            summary: `Approved ${formatINR(pu.amount)} purchase for ${pu.plotLabel}.`,
            previousValue: statusLabel(pu.status),
            newValue: 'Active Plan',
            reason,
          });
          showNotice(`Approved ${pu.purchaseCode}. Generated ${pu.coolingMonths + pu.payoutMonths}-month schedule, commission & referral rewards.`);
          await loadAll();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const requestRejectPurchase = (pu: Purchase) => {
    setConfirmConfig({
      title: 'Reject Plot Purchase',
      description: `Rejecting ${pu.purchaseCode} will cancel this booking request without generating payouts, commissions, or referral rewards.`,
      targetLabel: `${pu.customerName} · ${pu.plotLabel} (${formatINR(pu.amount)})`,
      previousValue: statusLabel(pu.status),
      newValue: 'Rejected',
      confirmLabel: 'Confirm Rejection',
      tone: 'danger',
      requireReason: true,
      reasonPlaceholder: 'Required: explain why (e.g., payment UTR not found)...',
      onConfirm: async (reason) => {
        setBusyId(pu.id);
        setErrorBanner(null);
        try {
          await adminRejectPurchase(pu);
          await logAuditEvent({
            actor: profile,
            action: 'PURCHASE_REJECTED',
            category: 'purchases',
            targetId: pu.id,
            targetLabel: `${pu.purchaseCode} · ${pu.customerName}`,
            summary: `Rejected ${formatINR(pu.amount)} purchase for ${pu.plotLabel}.`,
            previousValue: statusLabel(pu.status),
            newValue: 'Rejected',
            reason,
          });
          showNotice(`Rejected ${pu.purchaseCode}.`);
          await loadAll();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  // Active Unilevel commission & legacy settlement requests route exclusively through /api/unilevel/* (AgentManagementHub).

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
      await logAuditEvent({
        actor: profile,
        action: 'SETTINGS_UPDATED',
        category: 'system',
        targetId: 'program',
        targetLabel: 'Program & Commission Rates',
        summary: `Updated Silver ${stForm.silverCommissionRate}%, Gold ${stForm.goldCommissionRate}%, Platinum ${stForm.platinumCommissionRate}%, L1 ${stForm.referralL1Rate}%, L2 ${stForm.referralL2Rate}%.`,
        newValue: `S:${stForm.silverCommissionRate}% G:${stForm.goldCommissionRate}% P:${stForm.platinumCommissionRate}%`,
      });
      await onSettingsRefresh();
      showNotice('Program settings saved.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const requestDeletePlot = (p: Plot) => {
    setConfirmConfig({
      title: 'Delete Plot Listing',
      description: `Are you sure you want to permanently remove ${p.plotNumber} in ${p.projectName}? Plots linked to active purchases are protected automatically.`,
      targetLabel: `${p.plotNumber} · ${p.projectName} (${formatINR(p.price)})`,
      previousValue: statusLabel(p.status),
      newValue: 'Deleted',
      confirmLabel: 'Delete Plot',
      tone: 'danger',
      reasonPlaceholder: 'Optional reason for removing this plot...',
      onConfirm: async (reason) => {
        setBusyId(p.id);
        setErrorBanner(null);
        try {
          await deletePlot(p.id);
          await logAuditEvent({
            actor: profile,
            action: 'PLOT_DELETED',
            category: 'plots',
            targetId: p.id,
            targetLabel: `${p.plotNumber} · ${p.projectName}`,
            summary: `Removed plot ${p.plotNumber} (${formatINR(p.price)}) from catalog.`,
            previousValue: statusLabel(p.status),
            newValue: 'Deleted',
            reason,
          });
          showNotice(`Removed plot ${p.plotNumber}.`);
          await loadAll();
        } finally {
          setBusyId(null);
        }
      },
    });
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

  const qMatch = (q: string, ...fields: (string | undefined)[]) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return fields.some((f) => (f || '').toLowerCase().includes(needle));
  };

  const filteredPurchases = purchases.filter(
    (p) =>
      (purchaseFilter === 'all' || p.status === purchaseFilter) &&
      qMatch(purchaseSearch, p.purchaseCode, p.customerName, p.plotLabel, p.paymentReference, p.agentCode, p.referrerCode)
  );
  const uniquePlotProjects = Array.from(new Set(plots.map((p) => p.projectName))).sort();
  const projectScopedPlots = plots.filter(
    (p) => plotProjectFilter === 'all' || p.projectName === plotProjectFilter
  );
  const filteredPlots = projectScopedPlots.filter(
    (p) =>
      (plotFilter === 'all' || p.status === plotFilter) &&
      qMatch(plotSearch, p.plotNumber, p.projectName, p.location, p.facing, p.approval)
  );
  const plotAvailableCount = projectScopedPlots.filter((p) => p.status === 'available').length;
  const plotReservedCount = projectScopedPlots.filter((p) => p.status === 'reserved').length;
  const plotSoldCount = projectScopedPlots.filter((p) => p.status === 'sold').length;
  const filteredUlCommissions = ulCommissions.filter(
    (c) =>
      (ulLevelFilter === 'all' || c.levelKey === ulLevelFilter) &&
      (ulStatusFilter === 'all' || c.status === ulStatusFilter) &&
      qMatch(
        ulCommSearch,
        c.transactionCode,
        c.beneficiaryName,
        c.beneficiaryAgentCode,
        c.sellingAgentName,
        c.projectName,
        c.plotLabel,
        c.utrReference
      )
  );
  const ulDraftValidation = validateUnilevelConfig(ulConfigDraft);
  const ulActiveTotalPct = bpsToPercent(getTotalConfigBps(unilevelConfig));
  const filteredCommissions = commissions.filter(
    (c) =>
      (commFilter === 'all' || c.status === commFilter) &&
      qMatch(commSearch, c.agentName, c.agentCode, c.purchaseCode, c.customerName, c.utrReference)
  );
  const filteredReferrals = referrals.filter(
    (r) =>
      (refFilter === 'all' || r.status === refFilter) &&
      qMatch(refSearch, r.referrerName, r.referredName, r.referralCode, r.purchaseCode, r.utrReference)
  );
  const filteredUsers = users.filter((u) => {
    const roleMatch =
      userFilter === 'all' ||
      (userFilter === 'suspended' ? u.status === 'suspended' : u.role === userFilter);
    return roleMatch && qMatch(userSearch, u.fullName, u.email, u.phone, u.city, u.referralCode, u.agentCode);
  });
  const filteredInquiries = inquiries.filter(
    (i) =>
      (inquiryFilter === 'all' || i.status === inquiryFilter) &&
      qMatch(inquirySearch, i.name, i.phone, i.email, i.preferredProject, i.agentCode, i.message)
  );
  const filteredTransactions = transactions.filter(
    (t) =>
      (txFilter === 'all' || t.direction === txFilter) &&
      qMatch(txSearch, t.txCode, t.description, t.reference, t.type)
  );
  const filteredAuditLogs = auditLogs.filter(
    (l) =>
      (auditFilter === 'all' || l.category === auditFilter) &&
      qMatch(auditSearch, l.action, l.targetLabel, l.summary, l.reason, l.performedByName, l.performedByEmail, l.previousValue, l.newValue)
  );

  const customerCount = users.filter((u) => u.role === 'customer').length;
  const agentCount = users.filter((u) => u.role === 'agent').length;
  const suspendedCount = users.filter((u) => u.status === 'suspended').length;

  const adminReminders = buildAdminReminders({
    purchases,
    commissions,
    referrals,
    inquiries,
    users,
    settings,
  });

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview', group: 'Workspace', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'reminders', label: 'Reminders & Alerts', group: 'Workspace', icon: <Bell className="w-4 h-4" />, badge: adminReminders.length || undefined },
    { id: 'purchases', label: 'Purchases & Payouts', group: 'Workspace', icon: <CalendarCheck className="w-4 h-4" />, badge: pendingApprovals || undefined },
    { id: 'plots', label: 'Plot Inventory', group: 'Workspace', icon: <Building2 className="w-4 h-4" /> },
    { id: 'agent_overview', label: 'Agent Overview', group: 'Agent Management', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'agent_all', label: 'All Agents', group: 'Agent Management', icon: <Users className="w-4 h-4" /> },
    { id: 'agent_add', label: 'Add Agent', group: 'Agent Management', icon: <UserPlus className="w-4 h-4" /> },
    { id: 'agent_network', label: 'Sponsor Network', group: 'Agent Management', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'agent_ledger', label: 'Commission Ledger', group: 'Agent Management', icon: <Receipt className="w-4 h-4" /> },
    { id: 'agent_payouts', label: 'Payout Management', group: 'Agent Management', icon: <Wallet className="w-4 h-4" /> },
    { id: 'agent_kyc', label: 'KYC and Bank Verification', group: 'Agent Management', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'agent_reserve', label: 'Rewards Reserve', group: 'Agent Management', icon: <Gift className="w-4 h-4" /> },
    { id: 'agent_reports', label: 'Agent Performance Reports', group: 'Agent Management', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'agent_plan', label: 'Plan Settings', group: 'Agent Management', icon: <Settings className="w-4 h-4" /> },
    { id: 'agent_archive', label: 'Historical Archive', group: 'Agent Management', icon: <Archive className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', group: 'Finance & Ledger', icon: <Receipt className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Roles', group: 'Directory & System', icon: <Users className="w-4 h-4" /> },
    { id: 'inquiries', label: 'Inquiries & Leads', group: 'Directory & System', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'audit_history', label: 'History & Audit Log', group: 'Directory & System', icon: <History className="w-4 h-4" /> },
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
              onClick={() => setTab('reminders')}
              aria-label="Open reminders and alerts"
              className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#0F2438] hover:border-[#0D6B57] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-[#0D6B57]" />
              <span className="hidden sm:inline">Alerts</span>
              {adminReminders.length > 0 && (
                <span className="font-mono-num text-[10px] font-bold bg-[#DC2626] text-white px-1.5 py-0.5 rounded-full leading-none">
                  {adminReminders.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setBrochureOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold edr-btn-gold whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Marketing PDF
            </button>
            {tab === 'site_media' ? (
              <button
                type="button"
                onClick={() => setAddProjectSignal((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Project
              </button>
            ) : (
              <button
                type="button"
                onClick={openNewPlotModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold edr-btn-primary whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Plot
              </button>
            )}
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
                    {profile.email} · Full authority over plot inventory, approvals, {totalPlanMonths}-month schedules, and the 5-Level Unilevel Agent Management portal.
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
                  <button type="button" onClick={() => setTab('agent_overview')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Agent Management</p>
                    <p className="font-mono-num text-sm font-bold text-[#0D6B57] mt-1">5-Level Unilevel</p>
                  </button>
                  <button type="button" onClick={() => setTab('agent_archive')} className="p-3.5 rounded-xl bg-[#F4F6F5] hover:bg-[#E9F4F1] transition-colors text-left cursor-pointer">
                    <p className="text-xs text-[#51615D]">Historical Archive</p>
                    <p className="font-mono-num text-lg font-bold text-[#0F1D1B] mt-1">{commissions.length + referrals.length}</p>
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
                  <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className={TABLE_HEAD_ROW}>
                          <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                          <th className="py-3.5 px-4">Code</th>
                          <th className="py-3.5 px-4">Customer</th>
                          <th className="py-3.5 px-4">Plot</th>
                          <th className="py-3.5 px-4 text-right">Amount</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8EE]">
                        {purchases.slice(0, 6).map((pu, idx) => (
                          <tr key={pu.id} className={TABLE_ROW_ALT}>
                            <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                            <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#0F2438]">{pu.purchaseCode}</td>
                            <td className="py-3 px-4 font-medium text-[#0F2438]">{pu.customerName}</td>
                            <td className="py-3 px-4 text-[#4E5E6E]">{pu.plotLabel}</td>
                            <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatINR(pu.amount)}</td>
                            <td className="py-3 px-4">
                              <span className={statusPillClass(pu.status)}>{statusLabel(pu.status)}</span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {pu.status === 'pending' ? (
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => requestApprovePurchase(pu)}
                                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white shadow-xs cursor-pointer disabled:opacity-60"
                                >
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSchedulePurchase(pu)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F2438]/25 text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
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
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Purchases &amp; Monthly Payouts</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    Showing {filteredPurchases.length} of {purchases.length} records · {pendingApprovals} awaiting approval
                  </p>
                </div>
                {purchases.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Purchases.csv',
                        ['Code', 'Date', 'Customer', 'Plot', 'Amount', 'Monthly Payout', 'Months Paid', 'Payment Ref', 'Mode', 'Agent', 'Referrer', 'Status'],
                        filteredPurchases.map((pu) => [
                          pu.purchaseCode,
                          pu.paymentDate,
                          pu.customerName,
                          pu.plotLabel,
                          pu.amount,
                          pu.monthlyPayout,
                          `${pu.monthsPaid}/${pu.payoutMonths}`,
                          pu.paymentReference,
                          pu.paymentMode,
                          pu.agentCode || '',
                          pu.referrerCode || '',
                          pu.status,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0D6B57] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={purchaseSearch}
                    onChange={(e) => setPurchaseSearch(e.target.value)}
                    placeholder="Search code, customer, plot, UTR..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EDF2F0]">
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
                  No purchases match your search or filter.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className={TABLE_HEAD_ROW}>
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Code · Created</th>
                        <th className="py-3.5 px-4">Customer · Plot</th>
                        <th className="py-3.5 px-4">Payment Ref</th>
                        <th className="py-3.5 px-4">Attribution</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {filteredPurchases.map((pu, idx) => (
                        <tr key={pu.id} className={TABLE_ROW_ALT}>
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                          <td className="py-3 px-4">
                            <p className="font-mono-num text-xs font-bold text-[#0F2438]">{pu.purchaseCode}</p>
                            <p className="text-[11px] text-[#64748B]">{pu.paymentDate}</p>
                            {pu.createdAt ? (
                              <p className="text-[10px] text-[#94A3B8]">{formatDateTimeLabel(pu.createdAt)}</p>
                            ) : null}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F2438]">{pu.customerName}</p>
                            <p className="text-[11px] text-[#4E5E6E]">{pu.plotLabel}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-mono-num text-xs font-medium text-[#0F2438]">{pu.paymentReference}</p>
                            <p className="text-[11px] text-[#64748B]">{formatPaymentMode(pu.paymentMode)}</p>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-[#4E5E6E]">
                            {pu.agentCode ? <p>Agent: <span className="font-mono-num font-semibold text-[#8E6A1E]">{pu.agentCode}</span></p> : null}
                            {pu.referrerCode ? <p>Ref: <span className="font-mono-num font-semibold text-[#0D6B57]">{pu.referrerCode}</span></p> : null}
                            {!pu.agentCode && !pu.referrerCode ? <span className="text-[#94A3B8]">Direct</span> : null}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num">
                            <p className="font-bold text-[#0F2438]">{formatINR(pu.amount)}</p>
                            <p className="text-[11px] text-[#0D6B57] font-semibold">{formatINR(pu.monthlyPayout, true)}/mo</p>
                          </td>
                          <td className="py-3 px-4">
                            <span className={statusPillClass(pu.status)}>{statusLabel(pu.status)}</span>
                            <span className="block font-mono-num text-[11px] text-[#64748B] mt-1">
                              {pu.monthsPaid}/{pu.payoutMonths} paid
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {pu.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => requestApprovePurchase(pu)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white cursor-pointer disabled:opacity-60"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === pu.id}
                                  onClick={() => requestRejectPurchase(pu)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FEE2E2] hover:bg-[#DC2626] hover:text-white border border-[#FCA5A5] text-[#B91C1C] transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <>
                                {(pu.status === 'active' || pu.status === 'completed') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPrefillPurchase(pu);
                                      setTab('agent_ledger');
                                    }}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E9F4F1] border border-[#0D6B57]/30 text-[#0D6B57] hover:bg-[#0D6B57] hover:text-white transition-colors cursor-pointer"
                                  >
                                    Register Revenue
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSchedulePurchase(pu)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F2438]/30 text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
                                >
                                  {pu.coolingMonths + pu.payoutMonths}-Mo Payouts
                                </button>
                              </>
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
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Plot Inventory ({plots.length})</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    {plots.filter((p) => p.status === 'available').length} available · {plots.filter((p) => p.status === 'reserved').length} reserved · {plots.filter((p) => p.status === 'sold').length} sold
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {plots.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        exportToCsv(
                          'EDR_Plot_Inventory.csv',
                          ['Plot #', 'Project', 'Location', 'Sq.Yds', 'Facing', 'Approval', 'Price', 'Monthly Payout', 'Status'],
                          filteredPlots.map((p) => [p.plotNumber, p.projectName, p.location, p.areaSqYds, p.facing, p.approval, p.price, p.monthlyPayout, p.status])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0D6B57] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  )}
                  {plots.length === 0 && (
                    <button type="button" onClick={handleSeedCatalog} className="px-4 py-2 rounded-xl text-xs font-medium border border-[#0F5C4D] text-[#0F5C4D] cursor-pointer">
                      Load Sample Catalog
                    </button>
                  )}
                  <button type="button" onClick={openNewPlotModal} className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F5C4D] text-white cursor-pointer">
                    + Add Plot
                  </button>
                </div>
              </div>

              {/* Colorful Status Hierarchy Cards for Quick Plot Filtering */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {([
                  {
                    id: 'all' as const,
                    label: 'All Plots',
                    sub: plotProjectFilter === 'all' ? 'All Projects' : plotProjectFilter,
                    count: projectScopedPlots.length,
                    cls: 'from-[#0F2438] to-[#1B3A57] text-white border-[#334E68]',
                    ring: 'ring-2 ring-[#DFB457] shadow-lg -translate-y-0.5',
                  },
                  {
                    id: 'available' as const,
                    label: 'Available',
                    sub: 'Open to Book · Ready',
                    count: plotAvailableCount,
                    cls: 'from-[#059669] to-[#047857] text-white border-[#6EE7B7]',
                    ring: 'ring-2 ring-[#6EE7B7] shadow-lg -translate-y-0.5',
                  },
                  {
                    id: 'reserved' as const,
                    label: 'Reserved',
                    sub: 'On Hold · Token Paid',
                    count: plotReservedCount,
                    cls: 'from-[#D97706] to-[#B45309] text-white border-[#FDE68A]',
                    ring: 'ring-2 ring-[#FDE68A] shadow-lg -translate-y-0.5',
                  },
                  {
                    id: 'sold' as const,
                    label: 'Sold',
                    sub: 'Allotted · Completed',
                    count: plotSoldCount,
                    cls: 'from-[#DC2626] to-[#991B1B] text-white border-[#FCA5A5]',
                    ring: 'ring-2 ring-[#FCA5A5] shadow-lg -translate-y-0.5',
                  },
                ]).map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setPlotFilter(card.id)}
                    className={`text-left rounded-2xl bg-gradient-to-br border p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                      card.cls
                    } ${plotFilter === card.id ? card.ring : 'opacity-92 hover:opacity-100'}`}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-95">{card.label}</p>
                    <p className="font-mono-num text-2xl font-extrabold mt-1 leading-none">{card.count}</p>
                    <p className="text-[11px] opacity-85 mt-1.5 truncate">{card.sub}</p>
                  </button>
                ))}
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={plotSearch}
                      onChange={(e) => setPlotSearch(e.target.value)}
                      placeholder="Search plot #, project, location..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    />
                  </div>
                  <select
                    value={plotProjectFilter}
                    onChange={(e) => setPlotProjectFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-medium rounded-xl bg-white border border-[#DCE5E1] text-[#0F2438] focus:border-[#0D6B57] focus:outline-none"
                  >
                    <option value="all">All Projects ({plots.length})</option>
                    {uniquePlotProjects.map((name) => (
                      <option key={name} value={name}>
                        {name} ({plots.filter((p) => p.projectName === name).length})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EDF2F0]">
                  {(['all', 'available', 'reserved', 'sold'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPlotFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-all ${
                        plotFilter === f
                          ? f === 'available'
                            ? 'bg-[#059669] text-white shadow-xs'
                            : f === 'reserved'
                            ? 'bg-[#D97706] text-white shadow-xs'
                            : f === 'sold'
                            ? 'bg-[#DC2626] text-white shadow-xs'
                            : 'bg-[#0F2438] text-white shadow-xs'
                          : 'text-[#51615D] hover:text-[#0F1D1B]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className={TABLE_HEAD_ROW}>
                      <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                      <th className="py-3.5 px-4">Plot #</th>
                      <th className="py-3.5 px-4">Project · Location</th>
                      <th className="py-3.5 px-4">Size · Facing</th>
                      <th className="py-3.5 px-4 text-right">Price</th>
                      <th className="py-3.5 px-4 text-right">Monthly (×{settings.payoutMonths})</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {filteredPlots.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-sm text-[#51615D]">No plots match your search or filter.</td>
                      </tr>
                    ) : filteredPlots.map((p, idx) => (
                      <tr key={p.id} className={TABLE_ROW_ALT}>
                        <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                        <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{p.plotNumber}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0F2438]">{p.projectName}</p>
                          <p className="text-[11px] text-[#64748B]">{p.location}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#4E5E6E]">{p.areaSqYds} Sq.Yds · {p.facing}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2438]">{formatINR(p.price)}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">{formatINR(p.monthlyPayout)}</td>
                        <td className="py-3 px-4">
                          <span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openEditPlotModal(p)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F2438]/25 text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeletePlot(p)}
                            aria-label={`Delete ${p.plotNumber}`}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FEE2E2] hover:bg-[#DC2626] hover:text-white border border-[#FCA5A5] text-[#B91C1C] transition-colors cursor-pointer inline-flex items-center align-middle"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (AGENT_HUB_SECTIONS as ReadonlyArray<string>).includes(tab) ? (
            <AgentManagementHub
              section={tab as AgentHubSection}
              profile={profile}
              backendStatus={backendStatus}
              firestoreAuthorizedAgents={users.filter((u) => u.role === 'agent' || u.role === 'admin')}
              prefillPurchase={prefillPurchase}
              onClearPrefillPurchase={() => setPrefillPurchase(null)}
              legacyCommissions={commissions}
              legacyReferrals={referrals}
              onNotify={(msg) => {
                setErrorBanner(null);
                showNotice(msg);
              }}
              onError={(msg) => setErrorBanner(msg)}
              onNavigate={(sec) => setTab(sec)}
            />
          ) : tab === 'reminders' ? (
            <NotificationCenterModal
              open
              embedded
              uid={profile.uid}
              items={adminReminders}
              title="Multi-Channel Reminders & Alerts"
              subtitle="One-tap WhatsApp, Email, and SMS alerts across pending approvals, payouts, leads, and agent milestones."
              onSendLog={async (item, channel) => {
                await logAuditEvent({
                  actor: profile,
                  action: 'REMINDER_SENT',
                  category: item.category === 'leads' ? 'inquiries' : item.category === 'approvals' ? 'purchases' : 'finance',
                  targetId: item.id,
                  targetLabel: item.recipientName,
                  summary: `Opened ${channel.toUpperCase()} reminder for "${item.title}".`,
                  newValue: channel.toUpperCase(),
                });
              }}
            />
          ) : tab === 'users' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Users &amp; Role Assignment</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    New sign-ups start as Customer. Promote members to Agent to automatically issue their partner code.
                  </p>
                </div>
                {users.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Users.csv',
                        ['Name', 'Email', 'Phone', 'City', 'Role', 'Status', 'Referral Code', 'Agent Code', 'Referred By', 'Tier', 'Comm %'],
                        filteredUsers.map((u) => [u.fullName, u.email, u.phone, u.city, u.role, u.status, u.referralCode, u.agentCode || '', u.referredByCode || '', u.commissionTier, u.commissionRate])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0D6B57] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Total Members</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F1D1B] mt-1">{users.length}</p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Customers</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1">{customerCount}</p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Authorized Agents</p>
                  <p className="font-mono-num text-2xl font-bold text-[#A67C23] mt-1">{agentCount}</p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Suspended</p>
                  <p className="font-mono-num text-2xl font-bold text-[#B91C1C] mt-1">{suspendedCount}</p>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, phone, code..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EDF2F0]">
                  {(['all', 'customer', 'agent', 'admin', 'suspended'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        userFilter === f ? 'bg-white text-[#0F1D1B] shadow-xs' : 'text-[#51615D]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Single Source of Truth: 5-Level Unilevel Plan Notice */}
              <div className="rounded-2xl overflow-hidden border border-[#CBD5E1] bg-white shadow-sm">
                <div className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#E8C675]" />
                    <h3 className="text-xs sm:text-sm font-bold tracking-wide">
                      Active Compensation Plan: 5-Level Unilevel (Single Source of Truth)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('agent_all')}
                    className="text-[11px] font-semibold text-[#F0D284] hover:underline cursor-pointer"
                  >
                    Sync &amp; Manage in Agent Management →
                  </button>
                </div>
                <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#334155]">
                  <p className="leading-relaxed">
                    All active agent compensation runs exclusively on the <strong className="text-[#0F2438]">5-Level Unilevel Plan</strong> (Direct <strong className="font-mono-num">4.00%</strong> · L1 <strong className="font-mono-num">1.50%</strong> · L2 <strong className="font-mono-num">1.00%</strong> · L3 <strong className="font-mono-num">0.75%</strong> · L4 <strong className="font-mono-num">0.50%</strong> · L5 <strong className="font-mono-num">0.25%</strong> · Rewards Reserve <strong className="font-mono-num">2.00%</strong> = <strong className="font-mono-num">10.00%</strong> max of verified eligible collected company revenue). Legacy Silver/Gold/Platinum tiers are retired and preserved read-only inside <strong>Historical Archive</strong>.
                  </p>
                  <div className="shrink-0 font-mono-num text-right">
                    <p className="text-[11px] text-[#64748B]">Authorized in Users &amp; Roles</p>
                    <p className="text-lg font-bold text-[#0D6B57]">
                      {users.filter((u) => u.role === 'agent' || u.role === 'admin').length} accounts
                    </p>
                  </div>
                </div>
              </div>

              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className={TABLE_HEAD_ROW}>
                      <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                      <th className="py-3.5 px-4">Member · Joined</th>
                      <th className="py-3.5 px-4">Codes · Referred By</th>
                      <th className="py-3.5 px-4">Role</th>
                      <th className="py-3.5 px-4">Agent Tier</th>
                      <th className="py-3.5 px-4 text-right">Comm %</th>
                      <th className="py-3.5 px-4">Access Status</th>
                      <th className="py-3.5 px-4">Bank / UPI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-sm text-[#51615D]">No users match your search or filter.</td>
                      </tr>
                    ) : filteredUsers.map((u, idx) => (
                      <tr key={u.uid} className={u.status === 'suspended' ? 'bg-[#FEF2F2]/65 hover:bg-[#FEE2E2]/65 transition-colors' : TABLE_ROW_ALT}>
                        <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0F2438]">{u.fullName}</p>
                          <p className="text-[11px] text-[#4E5E6E]">{u.email}</p>
                          <p className="text-[11px] font-mono-num text-[#64748B]">{u.phone} · {u.city}</p>
                          {u.createdAt ? (
                            <p className="text-[10px] text-[#94A3B8] mt-0.5">Joined {formatDateTimeLabel(u.createdAt)}</p>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[11px] text-[#4E5E6E]">
                          <p>Ref: <span className="font-semibold text-[#0F2438]">{u.referralCode}</span></p>
                          {u.agentCode ? <p className="text-[#0D6B57] font-semibold">Agt: {u.agentCode}</p> : null}
                          {u.referredByCode ? <p className="text-[#8E6A1E]">Via: {u.referredByCode}</p> : null}
                        </td>
                        <td className="py-3 px-4">
                          {u.role === 'admin' ? (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#0F2438] text-[#E8C675]">Admin</span>
                          ) : (
                            <select
                              value={u.role}
                              onChange={(e) => {
                                const nextRole = e.target.value as 'customer' | 'agent';
                                if (nextRole === u.role) return;
                                setConfirmConfig({
                                  title: nextRole === 'agent' ? 'Promote Member to Agent' : 'Change Agent to Customer',
                                  description:
                                    nextRole === 'agent'
                                      ? `${u.fullName} will receive an authorized Agent Code and earn ${u.commissionRate}% commission on assisted sales.`
                                      : `${u.fullName} will be switched back to a standard Customer account (their personal referral code remains active).`,
                                  targetLabel: `${u.fullName} (${u.email})`,
                                  previousValue: u.role.toUpperCase(),
                                  newValue: nextRole.toUpperCase(),
                                  confirmLabel: nextRole === 'agent' ? 'Confirm Promotion' : 'Confirm Role Change',
                                  tone: nextRole === 'agent' ? 'warning' : 'info',
                                  reasonPlaceholder: 'Optional note for audit trail...',
                                  onConfirm: async (reason) => {
                                    setErrorBanner(null);
                                    const issued = await adminUpdateUserTierOrRole(u, { role: nextRole });
                                    await logAuditEvent({
                                      actor: profile,
                                      action: nextRole === 'agent' ? 'USER_PROMOTED_AGENT' : 'USER_ROLE_CHANGED',
                                      category: 'users',
                                      targetId: u.uid,
                                      targetLabel: `${u.fullName} (${u.email})`,
                                      summary: issued
                                        ? `Promoted ${u.fullName} to Agent and issued code ${issued}.`
                                        : `Changed ${u.fullName} role from ${u.role} to ${nextRole}.`,
                                      previousValue: u.role,
                                      newValue: issued ? `${nextRole} (${issued})` : nextRole,
                                      reason,
                                    });
                                    showNotice(
                                      issued
                                        ? `Promoted ${u.fullName} to Agent and issued code ${issued}.`
                                        : `Updated ${u.fullName} to ${nextRole}.`
                                    );
                                    await loadAll();
                                  },
                                });
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0D6B57]"
                            >
                              <option value="customer">Customer</option>
                              <option value="agent">Agent</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-0.5">
                          <span className="text-xs font-semibold text-[#0D6B57]">
                            {u.role === 'customer' ? 'Customer (No Commission)' : '5-Level Unilevel'}
                          </span>
                          <p className="text-[10px] text-[#64748B]">
                            Legacy tag: {u.commissionTier.toUpperCase()} (archived)
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-[#475569]">
                          {u.role === 'customer' ? '—' : '4.00% Direct'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap space-y-1.5">
                          <div>
                            <span className={statusPillClass(u.status === 'active' ? 'active' : 'suspended')}>
                              {u.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                          </div>
                          {u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => {
                                const isSuspending = u.status === 'active';
                                const nextStatus = isSuspending ? 'suspended' : 'active';
                                setConfirmConfig({
                                  title: isSuspending ? 'Suspend User Account' : 'Reactivate User Account',
                                  description: isSuspending
                                    ? `${u.fullName} will be temporarily blocked from submitting new plot purchases or agent leads until reactivated. Historical payouts remain preserved.`
                                    : `${u.fullName}'s access will be restored immediately so they can use the portal again.`,
                                  targetLabel: `${u.fullName} (${u.email})`,
                                  previousValue: isSuspending ? 'Active' : 'Suspended',
                                  newValue: isSuspending ? 'Suspended' : 'Active',
                                  confirmLabel: isSuspending ? 'Confirm Suspend' : 'Confirm Reactivate',
                                  tone: isSuspending ? 'danger' : 'success',
                                  requireReason: isSuspending,
                                  reasonPlaceholder: isSuspending
                                    ? 'Required: reason for suspension (recorded in Audit History)...'
                                    : 'Optional reactivation note...',
                                  onConfirm: async (reason) => {
                                    setErrorBanner(null);
                                    await adminUpdateUserTierOrRole(u, { status: nextStatus });
                                    await logAuditEvent({
                                      actor: profile,
                                      action: isSuspending ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
                                      category: 'users',
                                      targetId: u.uid,
                                      targetLabel: `${u.fullName} (${u.email})`,
                                      summary: isSuspending
                                        ? `Suspended account access for ${u.fullName}.`
                                        : `Reactivated account access for ${u.fullName}.`,
                                      previousValue: isSuspending ? 'Active' : 'Suspended',
                                      newValue: isSuspending ? 'Suspended' : 'Active',
                                      reason,
                                    });
                                    showNotice(`${u.fullName} is now ${nextStatus}.`);
                                    await loadAll();
                                  },
                                });
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors ${
                                u.status === 'active'
                                  ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C] hover:bg-[#DC2626] hover:text-white'
                                  : 'bg-[#DCFCE7] border-[#86EFAC] text-[#0D6B57] hover:bg-[#0D6B57] hover:text-white'
                              }`}
                            >
                              {u.status === 'active' ? (
                                <>
                                  <ShieldAlert className="w-3 h-3" /> Suspend
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3" /> Reactivate
                                </>
                              )}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] font-mono-num text-[#4E5E6E]">
                          {u.bankAccountNumber ? `${u.bankAccountNumber} / ${u.bankIfsc}` : u.upiId || <span className="text-[#94A3B8]">Not set</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'inquiries' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Inquiries &amp; Agent Leads ({inquiries.length})</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    {inquiries.filter((i) => i.status === 'new').length} new leads awaiting follow-up
                  </p>
                </div>
                {inquiries.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Inquiries.csv',
                        ['Name', 'Phone', 'Email', 'Project', 'Budget', 'Source', 'Agent Code', 'Status', 'Message'],
                        filteredInquiries.map((inq) => [inq.name, inq.phone, inq.email || '', inq.preferredProject, inq.investmentRange, inq.source, inq.agentCode || '', inq.status, inq.message])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0D6B57] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={inquirySearch}
                    onChange={(e) => setInquirySearch(e.target.value)}
                    placeholder="Search prospect, phone, project..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EDF2F0]">
                  {(['all', 'new', 'contacted', 'converted', 'closed'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setInquiryFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        inquiryFilter === f ? 'bg-white text-[#0F1D1B] shadow-xs' : 'text-[#51615D]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredInquiries.length === 0 ? (
                <div className="edr-surface rounded-2xl p-10 text-center text-sm text-[#51615D]">
                  No inquiries match your search or filter.
                </div>
              ) : (
                <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className={TABLE_HEAD_ROW}>
                        <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                        <th className="py-3.5 px-4">Prospect · Created</th>
                        <th className="py-3.5 px-4">Project · Budget</th>
                        <th className="py-3.5 px-4">Source</th>
                        <th className="py-3.5 px-4">Notes</th>
                        <th className="py-3.5 px-4">Quick Contact</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8EE]">
                      {filteredInquiries.map((inq, idx) => {
                        const cleanPhone = inq.phone.replace(/[^\d]/g, '');
                        return (
                          <tr key={inq.id} className={TABLE_ROW_ALT}>
                            <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#0F2438]">{inq.name}</p>
                              <p className="text-[11px] font-mono-num text-[#4E5E6E]">{inq.phone}</p>
                              {inq.createdAt ? (
                                <p className="text-[10px] text-[#94A3B8]">{formatDateTimeLabel(inq.createdAt)}</p>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#4E5E6E]">{inq.preferredProject} · <span className="font-semibold text-[#0F2438]">{inq.investmentRange}</span></td>
                            <td className="py-3 px-4 text-xs">
                              {inq.source === 'agent_assisted' ? (
                                <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FBF3DC] text-[#8E6A1E] border border-[#C9A24B]/50">
                                  Agent {inq.agentCode || ''}
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#E0F2FE] text-[#0369A1]">
                                  Landing Page
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#4E5E6E] max-w-xs truncate">{inq.message}</td>
                            <td className="py-3 px-4 whitespace-nowrap space-x-1.5">
                              <a
                                href={`tel:${inq.phone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-[11px] font-semibold text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors"
                              >
                                <Phone className="w-3 h-3" /> Call
                              </a>
                              {cleanPhone.length >= 10 && (
                                <a
                                  href={`https://wa.me/${cleanPhone}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] text-white text-[11px] font-semibold hover:bg-[#1FB858]"
                                >
                                  WhatsApp
                                </a>
                              )}
                            </td>
                            <td className="py-3 px-4 space-y-1">
                              <div>
                                <span className={statusPillClass(inq.status)}>{statusLabel(inq.status)}</span>
                              </div>
                              <select
                                value={inq.status}
                                onChange={async (e) => {
                                  const nextSt = e.target.value as InquiryStatus;
                                  setErrorBanner(null);
                                  try {
                                    await adminUpdateInquiryStatus(inq.id, nextSt);
                                    await logAuditEvent({
                                      actor: profile,
                                      action: 'INQUIRY_STATUS_UPDATED',
                                      category: 'inquiries',
                                      targetId: inq.id,
                                      targetLabel: `${inq.name} (${inq.phone})`,
                                      summary: `Updated inquiry status from ${inq.status} to ${nextSt}.`,
                                      previousValue: statusLabel(inq.status),
                                      newValue: statusLabel(nextSt),
                                    });
                                    showNotice('Inquiry status updated.');
                                    await loadAll();
                                  } catch (err) {
                                    setErrorBanner(err instanceof Error ? err.message : 'Unable to update inquiry status.');
                                  }
                                }}
                                className="px-2 py-1 text-[11px] rounded-lg border border-[#CBD5E1] bg-white"
                              >
                                <option value="new">New Lead</option>
                                <option value="contacted">Contacted</option>
                                <option value="converted">Converted</option>
                                <option value="closed">Closed</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : tab === 'transactions' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#111C1A]">Master Financial Ledger</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    Showing {filteredTransactions.length} of {transactions.length} entries
                  </p>
                </div>
                {transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Master_Transactions.csv',
                        ['Code', 'Date', 'Type', 'Direction', 'Amount', 'Status', 'Reference', 'Description'],
                        filteredTransactions.map((t) => [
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#D4DBD7] bg-white hover:border-[#0D6B57] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                )}
              </div>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search TX code, reference, description..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF2F0]">
                  {(['all', 'credit', 'debit'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTxFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        txFilter === f ? 'bg-white text-[#0F1D1B] shadow-xs' : 'text-[#51615D]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className={TABLE_HEAD_ROW}>
                      <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                      <th className="py-3.5 px-4">TX Code</th>
                      <th className="py-3.5 px-4">Description · Date &amp; Time</th>
                      <th className="py-3.5 px-4">Reference</th>
                      <th className="py-3.5 px-4 text-right">Amount</th>
                      <th className="py-3.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-[#51615D]">No transactions match your search or filter.</td>
                      </tr>
                    ) : filteredTransactions.map((t, idx) => (
                      <tr key={t.id} className={TABLE_ROW_ALT}>
                        <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                        <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#0F2438]">{t.txCode}</td>
                        <td className="py-3 px-4 text-xs">
                          <p className="text-[#0F2438] font-semibold">{t.description}</p>
                          <p className="text-[#64748B] mt-0.5">{formatDateTimeLabel(t.createdAt)} · {t.type}</p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{t.reference}</td>
                        <td className={`py-3 px-4 text-right font-mono-num font-bold ${t.direction === 'credit' ? 'text-[#0D6B57]' : 'text-[#0F2438]'}`}>
                          {t.direction === 'credit' ? '+' : '-'}{formatINR(t.amount, !Number.isInteger(t.amount))}
                        </td>
                        <td className="py-3 px-4">
                          <span className={statusPillClass(t.status)}>{statusLabel(t.status)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'audit_history' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#0F2438]">History &amp; Audit Log</h2>
                  <p className="text-xs text-[#51615D] mt-0.5">
                    Permanent, read-only trail showing exact date/time, admin name, before → after changes, and reason for every action.
                  </p>
                </div>
                {auditLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportToCsv(
                        'EDR_Audit_History.csv',
                        ['S.No', 'Date & Time', 'Category', 'Action', 'Target', 'Summary', 'Before', 'After', 'Reason', 'Done By', 'Email'],
                        filteredAuditLogs.map((l, idx) => [
                          formatSno(idx),
                          formatDateTimeLabel(l.createdAt),
                          l.category,
                          l.action,
                          l.targetLabel,
                          l.summary,
                          l.previousValue || '',
                          l.newValue || '',
                          l.reason || '',
                          l.performedByName,
                          l.performedByEmail,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#0F2438]/25 bg-white text-[#0F2438] hover:bg-[#0F2438] hover:text-white transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Audit CSV
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Total Logged Actions</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">{auditLogs.length}</p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">User &amp; Role Changes</p>
                  <p className="font-mono-num text-2xl font-bold text-[#8E6A1E] mt-1">
                    {auditLogs.filter((l) => l.category === 'users').length}
                  </p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Purchase &amp; Payout Actions</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1">
                    {auditLogs.filter((l) => l.category === 'purchases' || l.category === 'finance').length}
                  </p>
                </div>
                <div className="edr-surface rounded-2xl p-4">
                  <p className="text-[11px] font-medium text-[#51615D]">Latest Entry</p>
                  <p className="text-xs font-semibold text-[#0F2438] mt-2 truncate">
                    {auditLogs[0] ? formatDateTimeLabel(auditLogs[0].createdAt) : 'No entries yet'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#6B7C78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search user, action, reason, admin..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E2E8EE]">
                  {(['all', 'users', 'purchases', 'finance', 'plots', 'inquiries', 'system'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAuditFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        auditFilter === f ? 'bg-[#0F2438] text-[#F0D284] shadow-xs' : 'text-[#4E5E6E] hover:text-[#0F2438]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="edr-surface rounded-2xl overflow-hidden overflow-x-auto border border-[#CBD5E1]">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className={TABLE_HEAD_ROW}>
                      <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                      <th className="py-3.5 px-4">When (Date &amp; Time)</th>
                      <th className="py-3.5 px-4">Action</th>
                      <th className="py-3.5 px-4">Target Record</th>
                      <th className="py-3.5 px-4">Change Details &amp; Reason</th>
                      <th className="py-3.5 px-4">Done By (Admin)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-sm text-[#51615D]">
                          No audit entries recorded yet. Every suspend, promotion, approval, rejection, payout, or plot edit will appear here automatically.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((l, idx) => {
                        const isDanger = l.action.includes('SUSPEND') || l.action.includes('REJECT') || l.action.includes('DELETE');
                        const isGood = l.action.includes('APPROV') || l.action.includes('REACTIVAT') || l.action.includes('CREAT');
                        const badgeCls = isDanger
                          ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
                          : isGood
                          ? 'bg-[#DCFCE7] text-[#0D6B57] border-[#86EFAC]'
                          : 'bg-[#FBF3DC] text-[#8E6A1E] border-[#C9A24B]/60';
                        return (
                          <tr key={l.id} className={TABLE_ROW_ALT}>
                            <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">{formatSno(idx)}</td>
                            <td className="py-3 px-4 font-mono-num text-[11px] font-medium text-[#334155] whitespace-nowrap">
                              {formatDateTimeLabel(l.createdAt)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                                {l.action.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <p className="text-xs font-semibold text-[#0F2438]">{l.targetLabel}</p>
                              <p className="text-[10px] uppercase tracking-wider text-[#64748B]">{l.category}</p>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#334155] max-w-sm">
                              <p>{l.summary}</p>
                              {(l.previousValue || l.newValue) && (
                                <p className="text-[11px] font-mono-num text-[#64748B] mt-0.5">
                                  {l.previousValue || '—'} → <strong className="text-[#0F2438]">{l.newValue || '—'}</strong>
                                </p>
                              )}
                              {l.reason && (
                                <p className="text-[11px] text-[#8E6A1E] italic mt-0.5">Reason: “{l.reason}”</p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <p className="text-xs font-semibold text-[#0F2438]">{l.performedByName}</p>
                              <p className="text-[11px] text-[#64748B]">{l.performedByEmail}</p>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'site_media' ? (
            <AdminSiteMediaManager
              siteContent={siteContent}
              onSiteContentRefresh={async () => {
                await onSiteContentRefresh();
                await logAuditEvent({
                  actor: profile,
                  action: 'SITE_MEDIA_UPDATED',
                  category: 'system',
                  targetId: 'global',
                  targetLabel: 'Site Media & Projects',
                  summary: 'Published updated Home Page images, videos, or project visibility settings.',
                });
                await loadAll();
              }}
              onNotice={showNotice}
              onError={setErrorBanner}
              openAddProjectSignal={addProjectSignal}
            />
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

              <div className="pt-4 border-t border-[#E2E6E4] space-y-3">
                <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F2438]">Commission Rates Managed via Trusted Backend</p>
                    <p className="text-[#475569] mt-0.5">
                      Legacy Silver, Gold, Platinum, and L1/L2 referral inputs are retired. Manage the active 5-Level Unilevel Plan with version history and maker-checker approval inside Plan Settings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('agent_plan')}
                    className="px-3.5 py-2 rounded-xl bg-[#0F2438] text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Open Plan Settings →
                  </button>
                </div>
                <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
                  <strong>Cashback &amp; Investment Programs Gate:</strong> Live cashback/return schedule generation is currently{' '}
                  <strong>{backendStatus?.cashbackLiveEnabled ? 'ENABLED' : 'DISABLED (Pending Legal Approval)'}</strong>. Existing signed historical customer agreements remain preserved.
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

      <ConfirmActionModal
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />

      <MarketingBrochureModal
        open={brochureOpen}
        onClose={() => setBrochureOpen(false)}
        profile={profile}
        settings={settings}
        plots={plots}
        allowAgentOffersPage
        defaultIncludeAgentOffers={(AGENT_HUB_SECTIONS as ReadonlyArray<string>).includes(tab)}
      />
    </div>
  );
}
