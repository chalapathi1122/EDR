import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  GitBranch,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PAYOUT_RELEASE_STAGES, computeAgentMilestoneProgress } from '../lib/agentRewards';
import { formatINR, formatINRCompact, statusPillClass, tierBadgeClass } from '../lib/finance';
import {
  buildEmailUrl,
  buildInviteMessage,
  buildSmsUrl,
  buildWhatsAppUrl,
} from '../lib/notifications';
import type {
  ProgramSettings,
  Purchase,
  ReferralRewardRecord,
  UserProfile,
} from '../lib/types';

interface AgentMlmTreeProps {
  mode: 'agent' | 'admin';
  currentUser: UserProfile;
  settings: ProgramSettings;
  purchases: Purchase[];
  referrals: ReferralRewardRecord[];
  /** Supplied only in admin mode where full user directory is authorized by Firestore rules. */
  allUsers?: UserProfile[];
}

interface TreeNode {
  uid: string;
  name: string;
  code: string;
  roleLabel: string;
  tier?: 'silver' | 'gold' | 'platinum';
  phone?: string;
  email?: string;
  salesVolume: number;
  bonusAmount: number;
  status?: string;
  children: TreeNode[];
}

export function AgentMlmTree({
  mode,
  currentUser,
  settings,
  purchases,
  referrals,
  allUsers = [],
}: AgentMlmTreeProps) {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [simPartners, setSimPartners] = useState(5);
  const [simAvgDeal, setSimAvgDeal] = useState(1000000);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Admin can inspect any top sponsor/agent node
  const leaderOptions = useMemo(() => {
    if (mode !== 'admin') return [];
    return allUsers
      .filter((u) => u.role === 'agent' || allUsers.some((c) => c.referredByUid === u.uid))
      .sort((a, b) => {
        if (a.role === 'agent' && b.role !== 'agent') return -1;
        if (b.role === 'agent' && a.role !== 'agent') return 1;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [mode, allUsers]);

  const [selectedLeaderUid, setSelectedLeaderUid] = useState<string>('');
  const effectiveLeader = useMemo(() => {
    if (mode !== 'admin') return currentUser;
    if (selectedLeaderUid) {
      const match = leaderOptions.find((u) => u.uid === selectedLeaderUid);
      if (match) return match;
    }
    return leaderOptions[0] || currentUser;
  }, [mode, currentUser, leaderOptions, selectedLeaderUid]);

  // Build hierarchical tree respecting Firestore PII rules
  const treeData = useMemo(() => {
    const salesByCustomer = new Map<string, number>();
    purchases
      .filter((p) => p.status === 'active' || p.status === 'completed')
      .forEach((p) => {
        salesByCustomer.set(p.customerUid, (salesByCustomer.get(p.customerUid) || 0) + p.amount);
        if (p.agentUid) {
          salesByCustomer.set(p.agentUid, (salesByCustomer.get(p.agentUid) || 0) + p.amount);
        }
      });

    if (mode === 'admin' && allUsers.length > 0) {
      const l1Users = allUsers.filter((u) => u.referredByUid === effectiveLeader.uid);
      const l1Nodes: TreeNode[] = l1Users.map((u1) => {
        const l2Users = allUsers.filter((u) => u.referredByUid === u1.uid);
        const l2Nodes: TreeNode[] = l2Users.map((u2) => ({
          uid: u2.uid,
          name: u2.fullName,
          code: u2.agentCode || u2.referralCode,
          roleLabel: u2.role === 'agent' ? 'Partner' : 'Customer',
          tier: u2.commissionTier,
          phone: u2.phone,
          email: u2.email,
          salesVolume: salesByCustomer.get(u2.uid) || 0,
          bonusAmount: referrals
            .filter((r) => r.referredUid === u2.uid && r.referrerUid === effectiveLeader.uid && r.status !== 'cancelled')
            .reduce((s, r) => s + r.bonusAmount, 0),
          status: u2.status,
          children: [],
        }));

        return {
          uid: u1.uid,
          name: u1.fullName,
          code: u1.agentCode || u1.referralCode,
          roleLabel: u1.role === 'agent' ? 'Partner' : 'Customer',
          tier: u1.commissionTier,
          phone: u1.phone,
          email: u1.email,
          salesVolume: salesByCustomer.get(u1.uid) || 0,
          bonusAmount: referrals
            .filter((r) => r.referredUid === u1.uid && r.referrerUid === effectiveLeader.uid && r.status !== 'cancelled')
            .reduce((s, r) => s + r.bonusAmount, 0),
          status: u1.status,
          children: l2Nodes,
        };
      });

      const directVolume = l1Nodes.reduce((s, n) => s + n.salesVolume, 0);
      const l2Count = l1Nodes.reduce((s, n) => s + n.children.length, 0);
      const l2Volume = l1Nodes.reduce(
        (s, n) => s + n.children.reduce((cs, c) => cs + c.salesVolume, 0),
        0
      );
      const personalVolume = purchases
        .filter((p) => p.agentUid === effectiveLeader.uid && (p.status === 'active' || p.status === 'completed'))
        .reduce((s, p) => s + p.amount, 0);

      return {
        personalVolume,
        l1Count: l1Nodes.length,
        l2Count,
        directVolume,
        l2Volume,
        totalBonusEarned: referrals
          .filter((r) => r.referrerUid === effectiveLeader.uid && r.status !== 'cancelled')
          .reduce((s, r) => s + r.bonusAmount, 0),
        l1Nodes,
      };
    }

    // Agent mode: built strictly from own referrals + own sales (zero PII leak)
    const l1Map = new Map<string, TreeNode>();
    const l2Map = new Map<string, TreeNode>();

    referrals
      .filter((r) => r.status !== 'cancelled')
      .forEach((r) => {
        if (r.level === 1) {
          const existing = l1Map.get(r.referredUid);
          if (existing) {
            existing.salesVolume += r.purchaseAmount;
            existing.bonusAmount += r.bonusAmount;
          } else {
            l1Map.set(r.referredUid, {
              uid: r.referredUid,
              name: r.referredName,
              code: r.purchaseCode,
              roleLabel: 'Level 1 Member',
              salesVolume: r.purchaseAmount,
              bonusAmount: r.bonusAmount,
              status: r.status,
              children: [],
            });
          }
        } else if (r.level === 2) {
          const existing = l2Map.get(r.referredUid);
          if (existing) {
            existing.salesVolume += r.purchaseAmount;
            existing.bonusAmount += r.bonusAmount;
          } else {
            l2Map.set(r.referredUid, {
              uid: r.referredUid,
              name: r.referredName,
              code: r.purchaseCode,
              roleLabel: 'Level 2 Member',
              salesVolume: r.purchaseAmount,
              bonusAmount: r.bonusAmount,
              status: r.status,
              children: [],
            });
          }
        }
      });

    const l1Nodes = Array.from(l1Map.values());
    const l2Nodes = Array.from(l2Map.values());
    const personalVolume = purchases
      .filter((p) => p.status === 'active' || p.status === 'completed')
      .reduce((s, p) => s + p.amount, 0);

    return {
      personalVolume,
      l1Count: l1Nodes.length,
      l2Count: l2Nodes.length,
      directVolume: l1Nodes.reduce((s, n) => s + n.salesVolume, 0),
      l2Volume: l2Nodes.reduce((s, n) => s + n.salesVolume, 0),
      totalBonusEarned: referrals
        .filter((r) => r.status !== 'cancelled')
        .reduce((s, r) => s + r.bonusAmount, 0),
      l1Nodes,
      orphanL2Nodes: l2Nodes,
    };
  }, [mode, allUsers, effectiveLeader, purchases, referrals]);

  const personalRate =
    effectiveLeader.commissionRate || settings.silverCommissionRate;
  const maxStackPct = Number(
    (personalRate + settings.referralL1Rate + settings.referralL2Rate + 2).toFixed(2)
  );
  const companyKeepPct = Math.max(0, Number((100 - maxStackPct).toFixed(2)));
  const milestoneProgress = computeAgentMilestoneProgress(treeData.personalVolume);

  const shareUrl = `${window.location.origin}/?ref=${effectiveLeader.referralCode}`;
  const invitePack = buildInviteMessage({
    senderName: effectiveLeader.fullName,
    referralCode: effectiveLeader.referralCode,
    shareUrl,
    l1Rate: settings.referralL1Rate,
    isAgent: true,
  });

  const simPersonal = Math.round((simAvgDeal * personalRate) / 100);
  const simL1 = Math.round((simPartners * simAvgDeal * settings.referralL1Rate) / 100);
  const simL2 = Math.round((simPartners * 2 * simAvgDeal * settings.referralL2Rate) / 100);

  const toggleNode = (uid: string) => {
    setExpandedIds((prev) => ({ ...prev, [uid]: prev[uid] === false ? true : false }));
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* MLM Header & Anti-Loss Summary */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white p-6 sm:p-7 border border-[#C9A24B]/35 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#F0D284] mb-1">
              Multi-Level Channel Partner Network · Zero-Loss Cap
            </p>
            <h2 className="font-display text-2xl font-bold text-white">
              {mode === 'admin'
                ? 'Company Sponsor & Team Tree'
                : 'Your Multi-Level Team & Override Tree'}
            </h2>
            <p className="text-xs text-[#CBD5E1] mt-1 max-w-2xl">
              Clear 2-tier referral structure capped safely inside marketing reserves so every agent,
              sponsor, and the company profits cleanly with zero overpayment risk.
            </p>
          </div>

          {mode === 'admin' && leaderOptions.length > 0 && (
            <div className="shrink-0">
              <label className="block text-[11px] text-[#CBD5E1] mb-1">Inspect Sponsor Leader</label>
              <select
                value={effectiveLeader.uid}
                onChange={(e) => setSelectedLeaderUid(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-semibold focus:outline-none focus:border-[#E8C675]"
              >
                {leaderOptions.map((u) => (
                  <option key={u.uid} value={u.uid} className="text-[#0F2438]">
                    {u.fullName} ({u.role} · {u.referralCode})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 3-Tier Compensation Rule Bar */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/[0.08] border border-white/12 p-4">
            <p className="text-[11px] text-[#CBD5E1]">Personal Sale ({effectiveLeader.commissionTier})</p>
            <p className="font-mono-num text-2xl font-bold text-[#F0D284] mt-1">{personalRate}%</p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">Direct plot closing</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/12 p-4">
            <p className="text-[11px] text-[#CBD5E1]">Level 1 · Direct Sponsor</p>
            <p className="font-mono-num text-2xl font-bold text-[#6EE7B7] mt-1">{settings.referralL1Rate}%</p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">On members you invite</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/12 p-4">
            <p className="text-[11px] text-[#CBD5E1]">Level 2 · Sub-Team Override</p>
            <p className="font-mono-num text-2xl font-bold text-[#93C5FD] mt-1">{settings.referralL2Rate}%</p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">On your team’s invites</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-[#34D399]/35 p-4">
            <p className="text-[11px] text-[#CBD5E1] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
              Company Retained (est.)
            </p>
            <p className="font-mono-num text-2xl font-bold text-white mt-1">~{companyKeepPct}%</p>
            <p className="text-[11px] text-[#A7F3D0] mt-0.5">Incl. 2% max gift reserve</p>
          </div>
        </div>
      </div>

      {/* Market-Standard Visual Plan Poster & 3-Stage Release */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7">
          <div className="rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#F7F6F1] shadow-sm">
            <img
              src="/assets/edr-channel-partner-plan.jpg"
              alt="EDR GROUPS PVT LTD Market-Standard Channel Partner Plan"
              className="w-full h-auto block"
            />
          </div>
        </div>
        <div className="lg:col-span-5 space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0D6B57]">
              Official 1-Page Sample Poster
            </p>
            <h3 className="font-display text-xl font-bold text-[#0F2438] mt-1">
              Simple Market-Standard Plan
            </h3>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              No confusing slabs or hidden deductions. Follows standard Indian plotted-development brokerage with strict <strong>No Double-Dipping</strong> (closing agent and referrer never stack on the same person).
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              Payout Release Schedule
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PAYOUT_RELEASE_STAGES.map((st) => (
                <div
                  key={st.stage}
                  className="rounded-xl bg-[#F8FAFC] border border-[#DCE3EA] p-2.5 text-center"
                >
                  <p className="font-mono-num text-lg font-extrabold text-[#0D6B57]">{st.percent}%</p>
                  <p className="text-[11px] font-semibold text-[#0F2438] leading-tight mt-0.5">
                    {st.title.replace(' Stage', '')}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <a
            href="/assets/edr-channel-partner-plan.jpg"
            download="EDR_Channel_Partner_Plan.jpg"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0F2438] hover:bg-[#1E3A5F] text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4 text-[#F0D284]" />
            Download Plan Poster (JPG)
          </a>
        </div>
      </div>

      {/* Live Network Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5">
          <p className="text-xs text-[#64748B]">Personal Verified Sales</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">
            {formatINRCompact(treeData.personalVolume)}
          </p>
          <p className="text-[11px] text-[#0D6B57] mt-1 font-medium">
            {milestoneProgress.highestUnlocked
              ? `Unlocked: ${milestoneProgress.highestUnlocked.shortLabel}`
              : 'Building toward Goa Trip'}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5">
          <p className="text-xs text-[#64748B]">Level 1 Direct Members</p>
          <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1">{treeData.l1Count}</p>
          <p className="text-[11px] text-[#64748B] mt-1 font-mono-num">
            {formatINRCompact(treeData.directVolume)} volume
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5">
          <p className="text-xs text-[#64748B]">Level 2 Sub-Team</p>
          <p className="font-mono-num text-2xl font-bold text-[#0369A1] mt-1">{treeData.l2Count}</p>
          <p className="text-[11px] text-[#64748B] mt-1 font-mono-num">
            {formatINRCompact(treeData.l2Volume)} volume
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5">
          <p className="text-xs text-[#64748B]">Network Override Earned</p>
          <p className="font-mono-num text-2xl font-bold text-[#92400E] mt-1">
            {formatINRCompact(treeData.totalBonusEarned)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">L1 + L2 bonuses combined</p>
        </div>
      </div>

      {/* Invite & Recruit Partner Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0F2438]">
            Grow Your Network · Sponsor Code:{' '}
            <span className="font-mono-num text-[#0D6B57]">{effectiveLeader.referralCode}</span>
          </p>
          <p className="text-xs text-[#64748B] truncate mt-0.5 font-mono-num">{shareUrl}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#0F2438] hover:bg-[#F1F5F9] cursor-pointer"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedInvite ? 'Copied Link' : 'Copy Link'}
          </button>
          <a
            href={buildWhatsAppUrl(undefined, invitePack.message)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#25D366] hover:bg-[#1FB858] text-white"
          >
            <Send className="w-3.5 h-3.5" />
            WhatsApp
          </a>
          <a
            href={buildEmailUrl(undefined, invitePack.subject, invitePack.message)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0F2438] hover:bg-[#1C3A57] text-white"
          >
            <Mail className="w-3.5 h-3.5" />
            Email
          </a>
          <a
            href={buildSmsUrl(undefined, invitePack.sms)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            SMS
          </a>
        </div>
      </div>

      {/* Visual Sponsor Hierarchy Tree */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] overflow-hidden">
        <div className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#F0D284]" />
            <h3 className="font-display text-base font-bold">
              Visual Sponsor Hierarchy Tree
            </h3>
          </div>
          <span className="text-[11px] font-mono-num text-[#CBD5E1]">
            Root → {treeData.l1Count} L1 → {treeData.l2Count} L2
          </span>
        </div>

        <div className="p-6 space-y-5">
          {/* Root Node */}
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#0F2438]/20 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F2438] to-[#0D6B57] text-[#F0D284] flex items-center justify-center font-display font-bold text-sm shrink-0">
                {effectiveLeader.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <p className="font-display text-sm font-bold text-[#0F2438]">
                  {effectiveLeader.fullName}
                  {mode !== 'admin' ? ' (You)' : ''}
                </p>
                <p className="text-xs text-[#64748B] font-mono-num">
                  Sponsor ID: {effectiveLeader.agentCode || effectiveLeader.referralCode}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg capitalize ${tierBadgeClass(effectiveLeader.commissionTier)}`}>
                {effectiveLeader.commissionTier} · {personalRate}%
              </span>
              <span className="font-mono-num text-sm font-bold text-[#0D6B57]">
                {formatINRCompact(treeData.personalVolume)}
              </span>
            </div>
          </div>

          {/* Level 1 Branch */}
          <div className="pl-4 sm:pl-8 border-l-2 border-[#0D6B57]/30 space-y-3">
            {treeData.l1Nodes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center space-y-1.5">
                <Users className="w-6 h-6 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-semibold text-[#0F2438]">No Level 1 members yet</p>
                <p className="text-xs text-[#64748B]">
                  Share your referral link above via WhatsApp, Email, or SMS to start building your team.
                </p>
              </div>
            ) : (
              treeData.l1Nodes.map((node) => {
                const isOpen = expandedIds[node.uid] !== false;
                return (
                  <div key={node.uid} className="space-y-2.5">
                    <div className="rounded-xl bg-white border border-[#DCE3EA] hover:border-[#0D6B57]/50 p-4 flex flex-wrap items-center justify-between gap-3 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        {node.children.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleNode(node.uid)}
                            className="w-7 h-7 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#0F2438] cursor-pointer shrink-0"
                            aria-label={isOpen ? 'Collapse branch' : 'Expand branch'}
                          >
                            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        ) : (
                          <span className="w-7 h-7 rounded-lg bg-[#E9F4F1] text-[#0D6B57] flex items-center justify-center text-[10px] font-bold shrink-0">
                            L1
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F2438] truncate">{node.name}</p>
                          <p className="text-xs text-[#64748B] font-mono-num">
                            {node.roleLabel} · {node.code}
                            {node.children.length > 0 ? ` · ${node.children.length} in L2` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {node.status && (
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md capitalize ${statusPillClass(node.status)}`}>
                            {node.status}
                          </span>
                        )}
                        <span className="font-mono-num text-xs font-semibold text-[#0F2438]">
                          Sales: {formatINRCompact(node.salesVolume)}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-[#0D6B57]">
                          +{formatINRCompact(node.bonusAmount)}
                        </span>
                        {mode === 'admin' && node.phone && (
                          <a
                            href={buildWhatsAppUrl(
                              node.phone,
                              `Hello ${node.name}, checking in from EDR GROUPS PVT LTD regarding your team progress!`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-semibold"
                          >
                            <Send className="w-3 h-3" />
                            WA
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Level 2 Nested Children (Admin view) */}
                    {isOpen && node.children.length > 0 && (
                      <div className="pl-5 sm:pl-9 border-l-2 border-[#0284C7]/30 space-y-2">
                        {node.children.map((child) => (
                          <div
                            key={child.uid}
                            className="rounded-xl bg-[#F0F9FF]/65 border border-[#BAE6FD] p-3.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-md bg-[#0369A1] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                                L2
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0F2438] truncate">{child.name}</p>
                                <p className="text-[11px] text-[#475569] font-mono-num">
                                  {child.roleLabel} · {child.code}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono-num text-xs text-[#0F2438]">
                                {formatINRCompact(child.salesVolume)}
                              </span>
                              <span className="font-mono-num text-xs font-bold text-[#0369A1]">
                                +{formatINRCompact(child.bonusAmount)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Agent Mode: show L2 referrals cleanly */}
            {'orphanL2Nodes' in treeData && treeData.orphanL2Nodes && treeData.orphanL2Nodes.length > 0 && (
              <div className="pt-3 space-y-2">
                <p className="text-xs font-semibold text-[#0369A1]">
                  Level 2 Indirect Sub-Team ({treeData.orphanL2Nodes.length})
                </p>
                {treeData.orphanL2Nodes.map((child) => (
                  <div
                    key={child.uid}
                    className="rounded-xl bg-[#F0F9FF]/70 border border-[#BAE6FD] p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-md bg-[#0369A1] text-white flex items-center justify-center text-[10px] font-bold">
                        L2
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#0F2438]">{child.name}</p>
                        <p className="text-[11px] text-[#475569] font-mono-num">{child.code}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num text-xs text-[#0F2438]">
                        {formatINRCompact(child.salesVolume)}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-[#0369A1]">
                        +{formatINRCompact(child.bonusAmount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive MLM Earnings Estimator */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#C9A24B]" />
          <h3 className="font-display text-base font-bold text-[#0F2438]">
            Simple Team Earnings Estimator
          </h3>
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          <div>
            <div className="flex justify-between text-xs font-medium text-[#475569] mb-1.5">
              <span>Direct L1 Partners</span>
              <span className="font-mono-num font-bold text-[#0F2438]">{simPartners} partners</span>
            </div>
            <input
              type="range"
              min={1}
              max={25}
              value={simPartners}
              onChange={(e) => setSimPartners(Number(e.target.value))}
              className="w-full edr-slider"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-medium text-[#475569] mb-1.5">
              <span>Average Plot Sale per Partner</span>
              <span className="font-mono-num font-bold text-[#0F2438]">{formatINRCompact(simAvgDeal)}</span>
            </div>
            <input
              type="range"
              min={200000}
              max={5000000}
              step={100000}
              value={simAvgDeal}
              onChange={(e) => setSimAvgDeal(Number(e.target.value))}
              className="w-full edr-slider"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#DCE3EA] p-3.5">
            <p className="text-[#64748B]">1 Personal Closing ({personalRate}%)</p>
            <p className="font-mono-num text-base font-bold text-[#0F2438] mt-1">{formatINR(simPersonal)}</p>
          </div>
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5">
            <p className="text-[#047857]">L1 Team ({simPartners} × {settings.referralL1Rate}%)</p>
            <p className="font-mono-num text-base font-bold text-[#047857] mt-1">{formatINR(simL1)}</p>
          </div>
          <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3.5">
            <p className="text-[#0369A1]">L2 Sub-Team ({simPartners * 2} × {settings.referralL2Rate}%)</p>
            <p className="font-mono-num text-base font-bold text-[#0369A1] mt-1">{formatINR(simL2)}</p>
          </div>
          <div className="rounded-xl bg-[#0F2438] text-white p-3.5">
            <p className="text-[#CBD5E1]">Estimated Total</p>
            <p className="font-mono-num text-base font-bold text-[#F0D284] mt-1">
              {formatINR(simPersonal + simL1 + simL2)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
