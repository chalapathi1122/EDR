import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Mail,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
  Copy,
  Check,
} from 'lucide-react';
import {
  DEFAULT_UNILEVEL_CONFIG,
  UNILEVEL_COMPLIANCE_RULES,
  buildSponsorNetworkIndex,
  computeDownlineSummaryIndexed,
  formatPaiseINR,
  rupeesToPaise,
  userProfileToSponsorNode,
  type SponsorNode,
  type UnilevelPlanConfig,
} from '../lib/unilevelPlan';
import { formatDateLabel, formatINRCompact } from '../lib/finance';
import {
  buildEmailUrl,
  buildInviteMessage,
  buildSmsUrl,
  buildWhatsAppUrl,
} from '../lib/notifications';
import type {
  UnilevelAgentNode,
  UnilevelCommissionRecord,
  UnilevelTransactionRecord,
  UserProfile,
} from '../lib/types';

interface UnilevelNetworkTreeProps {
  mode: 'agent' | 'admin';
  currentUser: UserProfile;
  config?: UnilevelPlanConfig;
  transactions: UnilevelTransactionRecord[];
  commissions: UnilevelCommissionRecord[];
  allUsers?: UserProfile[];
  directAgentNodes?: UnilevelAgentNode[];
}

interface TreeRow {
  uid: string;
  agentCode: string;
  name: string;
  sponsorName: string;
  phone?: string;
  joinedDate: string;
  directCount: number;
  totalDownlineCount: number;
  directSalesPaise: bigint;
  teamSalesPaise: bigint;
  status: 'active' | 'inactive';
  level: number;
  children: TreeRow[];
}

export function UnilevelNetworkTree({
  mode,
  currentUser,
  config = DEFAULT_UNILEVEL_CONFIG,
  transactions,
  commissions,
  allUsers = [],
  directAgentNodes = [],
}: UnilevelNetworkTreeProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRootUid, setSelectedRootUid] = useState(currentUser.uid);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [visibleChildrenCap, setVisibleChildrenCap] = useState<Record<string, number>>({});
  const [dirPage, setDirPage] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  const DIR_PAGE_SIZE = 25;
  const TREE_CHILD_STEP = 25;

  const toggleExpand = (uid: string) => {
    setExpanded((prev) => ({ ...prev, [uid]: prev[uid] === false ? true : false }));
  };

  // Build admin search pool & sponsor tree
  const adminModel = useMemo(() => {
    if (mode !== 'admin' || allUsers.length === 0) return null;

    const usersByUid = new Map<string, UserProfile>();
    const childrenBySponsor = new Map<string, UserProfile[]>();
    const sponsorNodes: SponsorNode[] = [];

    for (const u of allUsers) {
      usersByUid.set(u.uid, u);
      sponsorNodes.push(userProfileToSponsorNode(u));
      if (u.referredByUid) {
        const list = childrenBySponsor.get(u.referredByUid) || [];
        list.push(u);
        childrenBySponsor.set(u.referredByUid, list);
      }
    }

    const sponsorIndex = buildSponsorNetworkIndex(sponsorNodes);

    // Exact BigInt paise sales per agent from verified completed transactions ONLY
    // Net of refundedRevenuePaise on partially_refunded transactions
    const directSalesByAgent = new Map<string, bigint>();
    for (const tx of transactions) {
      if (tx.status !== 'completed' && tx.status !== 'partially_refunded') continue;
      const base = BigInt(tx.eligibleRevenuePaise || rupeesToPaise(tx.eligibleRevenueCollected).toString());
      const refunded = BigInt(tx.refundedRevenuePaise || '0');
      const net = base > refunded ? base - refunded : 0n;
      directSalesByAgent.set(
        tx.sellingAgentUid,
        (directSalesByAgent.get(tx.sellingAgentUid) || 0n) + net
      );
    }

    // Memoized O(N) subtree sales map (guarded against cycles)
    const subtreeSalesCache = new Map<string, bigint>();
    const activeStack = new Set<string>();
    const computeSubtreeSales = (uid: string): bigint => {
      const cached = subtreeSalesCache.get(uid);
      if (cached !== undefined) return cached;
      if (activeStack.has(uid)) return 0n;
      activeStack.add(uid);
      let total = directSalesByAgent.get(uid) || 0n;
      const kids = childrenBySponsor.get(uid) || [];
      for (const k of kids) {
        total += computeSubtreeSales(k.uid);
      }
      activeStack.delete(uid);
      subtreeSalesCache.set(uid, total);
      return total;
    };

    const buildNode = (u: UserProfile, level: number, visited: Set<string>): TreeRow => {
      const nextVisited = new Set(visited);
      nextVisited.add(u.uid);
      const kids = (childrenBySponsor.get(u.uid) || []).filter((k) => !nextVisited.has(k.uid));
      const children =
        level < 6 ? kids.map((k) => buildNode(k, level + 1, nextVisited)) : [];
      const downline = computeDownlineSummaryIndexed(u.uid, sponsorIndex);
      const directSalesPaise = directSalesByAgent.get(u.uid) || 0n;
      const teamSalesPaise = computeSubtreeSales(u.uid) - directSalesPaise;
      const sponsor = u.referredByUid ? usersByUid.get(u.referredByUid) : undefined;
      return {
        uid: u.uid,
        agentCode: u.agentCode || u.referralCode,
        name: u.fullName,
        sponsorName: sponsor ? sponsor.fullName : 'Company Root',
        phone: u.phone,
        joinedDate: formatDateLabel(u.createdAt),
        directCount: downline.directCount,
        totalDownlineCount: downline.totalTeamCount,
        directSalesPaise,
        teamSalesPaise: teamSalesPaise > 0n ? teamSalesPaise : 0n,
        status: u.status === 'active' ? 'active' : 'inactive',
        level,
        children,
      };
    };

    const rootOptions = allUsers
      .filter((u) => u.role === 'agent' || u.role === 'admin' || (childrenBySponsor.get(u.uid)?.length || 0) > 0)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const effectiveRoot =
      usersByUid.get(selectedRootUid) || rootOptions[0] || currentUser;

    const rootTree = buildNode(effectiveRoot, 0, new Set());

    const q = searchQuery.trim().toLowerCase();
    const filteredList = allUsers.filter((u) => {
      if (!q) return u.role === 'agent' || (childrenBySponsor.get(u.uid)?.length || 0) > 0;
      const code = (u.agentCode || u.referralCode || '').toLowerCase();
      return (
        u.fullName.toLowerCase().includes(q) ||
        code.includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });

    const summaryRows = filteredList.map((u) => {
      const downline = computeDownlineSummaryIndexed(u.uid, sponsorIndex);
      const sponsor = u.referredByUid ? usersByUid.get(u.referredByUid) : undefined;
      const directPaise = directSalesByAgent.get(u.uid) || 0n;
      const teamPaise = computeSubtreeSales(u.uid) - directPaise;
      return {
        uid: u.uid,
        agentCode: u.agentCode || u.referralCode,
        name: u.fullName,
        phone: u.phone,
        sponsorName: sponsor ? `${sponsor.fullName} (${sponsor.agentCode || sponsor.referralCode})` : 'Company Root',
        joinedDate: formatDateLabel(u.createdAt),
        directCount: downline.directCount,
        totalDownlineCount: downline.totalTeamCount,
        directSalesPaise: directPaise,
        teamSalesPaise: teamPaise > 0n ? teamPaise : 0n,
        status: u.status === 'active' ? 'active' : 'inactive',
      };
    });

    return { rootOptions, effectiveRoot, rootTree, summaryRows };
  }, [mode, allUsers, transactions, selectedRootUid, searchQuery, currentUser]);

  // Build Agent-scoped (Zero-PII) sponsor genealogy from directAgentNodes + own commissions
  const agentModel = useMemo(() => {
    const directSalesByAgent = new Map<string, bigint>();
    for (const c of commissions) {
      if (c.isReversal || c.status === 'rejected' || c.status === 'reversed') continue;
      const rev = BigInt(c.eligibleRevenuePaise || '0');
      if (c.level >= 1 && c.level <= 5) {
        directSalesByAgent.set(
          c.sellingAgentUid,
          (directSalesByAgent.get(c.sellingAgentUid) || 0n) + rev
        );
      }
    }

    const activeByLevel: Record<number, Map<string, { name: string; code: string; revPaise: bigint }>> = {
      1: new Map(),
      2: new Map(),
      3: new Map(),
      4: new Map(),
      5: new Map(),
    };
    for (const c of commissions) {
      if (c.isReversal || c.status === 'rejected' || c.status === 'reversed' || c.level < 1 || c.level > 5) continue;
      const map = activeByLevel[c.level];
      const existing = map.get(c.sellingAgentUid);
      const rev = BigInt(c.eligibleRevenuePaise || '0');
      if (existing) existing.revPaise += rev;
      else map.set(c.sellingAgentUid, { name: c.sellingAgentName, code: c.sellingAgentCode, revPaise: rev });
    }

    const q = searchQuery.trim().toLowerCase();
    const filteredDirect = directAgentNodes.filter((n) => {
      if (!q) return true;
      return (
        n.displayName.toLowerCase().includes(q) ||
        n.agentCode.toLowerCase().includes(q)
      );
    });

    return {
      directList: filteredDirect,
      totalDirectCount: directAgentNodes.length,
      activeByLevel,
      directSalesByAgent,
    };
  }, [directAgentNodes, commissions, searchQuery]);

  const sponsorCode = currentUser.agentCode || currentUser.referralCode;
  const shareUrl = `${window.location.origin}/?ref=${currentUser.referralCode}`;
  const invitePack = buildInviteMessage({
    senderName: currentUser.fullName,
    referralCode: currentUser.referralCode,
    shareUrl,
    l1Rate: config.level1Rate,
    isAgent: true,
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const renderTreeBranch = (node: TreeRow) => {
    const isOpen = expanded[node.uid] !== false;
    const hasKids = node.children.length > 0;
    const levelLabel = node.level === 0 ? 'Root' : `Level ${node.level}`;
    return (
      <div key={node.uid} className={node.level > 0 ? 'ml-5 sm:ml-8 border-l-2 border-[#CBD5E1] pl-4 pt-2.5' : ''}>
        <div
          className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
            node.level === 0
              ? 'bg-gradient-to-r from-[#0F2438] to-[#0E3F39] text-white border-[#C9A24B]'
              : 'bg-white border-[#DCE3EA] hover:border-[#0D6B57]/50'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {hasKids ? (
                <button
                  type="button"
                  onClick={() => toggleExpand(node.uid)}
                  className={`mt-0.5 p-1 rounded-md cursor-pointer ${
                    node.level === 0 ? 'bg-white/15 text-[#F0D284]' : 'bg-[#F1F5F9] text-[#0F2438]'
                  }`}
                  aria-label={isOpen ? 'Collapse branch' : 'Expand branch'}
                >
                  {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-5 h-5 mt-0.5 shrink-0 flex items-center justify-center text-[#94A3B8]">
                  •
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-bold truncate ${node.level === 0 ? 'text-white' : 'text-[#0F2438]'}`}>
                    {node.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono-num font-bold ${
                      node.level === 0
                        ? 'bg-[#C9A24B] text-[#0F2438]'
                        : 'bg-[#ECFDF5] text-[#047857]'
                    }`}
                  >
                    {levelLabel} · {node.agentCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      node.status === 'active'
                        ? 'bg-[#DCFCE7] text-[#047857]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {node.status}
                  </span>
                </div>
                <p className={`text-[11px] mt-1 ${node.level === 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                  Sponsor: <strong className={node.level === 0 ? 'text-[#F0D284]' : 'text-[#0F2438]'}>{node.sponsorName}</strong>
                  {' '}· Joined {node.joinedDate}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
              <div className={`px-2.5 py-1 rounded-lg ${node.level === 0 ? 'bg-white/10' : 'bg-[#F8FAFC]'}`}>
                <span className={node.level === 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}>Direct: </span>
                <strong className="font-mono-num">{node.directCount}</strong>
                <span className={`mx-1.5 ${node.level === 0 ? 'text-white/30' : 'text-[#CBD5E1]'}`}>|</span>
                <span className={node.level === 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}>Team: </span>
                <strong className="font-mono-num">{node.totalDownlineCount}</strong>
              </div>
              <div className="text-right font-mono-num">
                <p className={`text-xs font-bold ${node.level === 0 ? 'text-[#6EE7B7]' : 'text-[#0D6B57]'}`}>
                  {formatPaiseINR(node.directSalesPaise, false)} direct
                </p>
                <p className={`text-[10.5px] ${node.level === 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                  {formatPaiseINR(node.teamSalesPaise, false)} team
                </p>
              </div>
              {mode === 'admin' && node.phone && node.level > 0 && (
                <a
                  href={buildWhatsAppUrl(node.phone, `Hello ${node.name}, greetings from Sampada / EDR Agent Support.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EB954] text-white"
                  title="WhatsApp Agent"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
        {hasKids && isOpen && (() => {
          const cap = visibleChildrenCap[node.uid] || TREE_CHILD_STEP;
          const visible = node.children.slice(0, cap);
          const remaining = node.children.length - visible.length;
          return (
            <div className="space-y-1">
              {visible.map((child) => renderTreeBranch(child))}
              {remaining > 0 && (
                <div className="ml-5 sm:ml-8 pt-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleChildrenCap((prev) => ({
                        ...prev,
                        [node.uid]: cap + TREE_CHILD_STEP,
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECFDF5] text-xs font-semibold text-[#0F2438] cursor-pointer"
                  >
                    Show {Math.min(remaining, TREE_CHILD_STEP)} more direct agents ({remaining} remaining)
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0D5244] text-white p-6 sm:p-7 border border-[#C9A24B]/40 space-y-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F0D284]">
              <GitBranch className="w-3.5 h-3.5" />
              Single-Leg · Unlimited Width · 5 Upline Levels
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              5-Level Unilevel Sponsor Genealogy
            </h2>
            <p className="text-xs text-[#CBD5E1] mt-1 max-w-2xl">
              Every agent sponsors unlimited direct agents under one permanent sponsor chain. Commissions flow strictly from verified eligible company revenue collected — never from property value or recruitment alone.
            </p>
          </div>
          {mode === 'admin' && adminModel && adminModel.rootOptions.length > 0 && (
            <div className="shrink-0">
              <label className="block text-[11px] text-[#CBD5E1] mb-1">Inspect Sponsor Root</label>
              <select
                value={adminModel.effectiveRoot.uid}
                onChange={(e) => setSelectedRootUid(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-semibold focus:outline-none focus:border-[#E8C675]"
              >
                {adminModel.rootOptions.map((u) => (
                  <option key={u.uid} value={u.uid} className="text-[#0F2438]">
                    {u.fullName} ({u.agentCode || u.referralCode})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 7-Slot Allocation Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
          {[
            { label: 'Direct', rate: config.directAgentRate, tone: 'text-[#F0D284]' },
            { label: 'Level 1', rate: config.level1Rate, tone: 'text-[#6EE7B7]' },
            { label: 'Level 2', rate: config.level2Rate, tone: 'text-[#6EE7B7]' },
            { label: 'Level 3', rate: config.level3Rate, tone: 'text-[#93C5FD]' },
            { label: 'Level 4', rate: config.level4Rate, tone: 'text-[#93C5FD]' },
            { label: 'Level 5', rate: config.level5Rate, tone: 'text-[#93C5FD]' },
            { label: 'Rewards Res.', rate: config.rewardsReserveRate, tone: 'text-[#FCD34D]' },
          ].map((slot) => (
            <div key={slot.label} className="rounded-xl bg-white/[0.08] border border-white/15 px-3 py-2.5">
              <p className="text-[10.5px] text-[#CBD5E1]">{slot.label}</p>
              <p className={`font-mono-num text-lg font-extrabold mt-0.5 ${slot.tone}`}>
                {slot.rate.toFixed(2)}%
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDirPage(1);
            }}
            placeholder={
              mode === 'admin'
                ? 'Search by Agent ID, Name, Mobile, or Email...'
                : 'Filter direct agents by Name or ID...'
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0D6B57]"
          />
        </div>
        <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5">
          <Users className="w-4 h-4 text-[#0D6B57]" />
          {mode === 'admin'
            ? `${adminModel?.summaryRows.length || 0} Matching Agents`
            : `${agentModel.totalDirectCount} Direct Sponsored Agents`}
        </span>
      </div>

      {/* ADMIN VIEW: Dynamic Unlimited-Width Tree + Full Searchable Directory */}
      {mode === 'admin' && adminModel ? (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F2438]">
              Interactive Sponsor Hierarchy Tree
            </h3>
            {renderTreeBranch(adminModel.rootTree)}
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EA] overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-3 text-center text-[#E8C675] w-14">S.No</th>
                  <th className="py-3.5 px-4">Agent &amp; ID</th>
                  <th className="py-3.5 px-4">Permanent Sponsor</th>
                  <th className="py-3.5 px-4">Joined</th>
                  <th className="py-3.5 px-4 text-center">Direct / Team</th>
                  <th className="py-3.5 px-4 text-right">Direct Revenue</th>
                  <th className="py-3.5 px-4 text-right">Team Revenue</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {adminModel.summaryRows
                  .slice((dirPage - 1) * DIR_PAGE_SIZE, dirPage * DIR_PAGE_SIZE)
                  .map((row, idx) => (
                  <tr key={row.uid} className="odd:bg-white even:bg-[#F5F8F7] hover:bg-[#E9F4F1]/60">
                    <td className="py-3 px-3 text-center font-mono-num text-xs font-semibold text-[#64748B]">
                      {String((dirPage - 1) * DIR_PAGE_SIZE + idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedRootUid(row.uid)}
                        className="font-bold text-[#0F2438] hover:text-[#0D6B57] cursor-pointer text-left"
                      >
                        {row.name}
                      </button>
                      <p className="text-[11px] font-mono-num text-[#64748B]">
                        {row.agentCode} {row.phone ? `· ${row.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">{row.sponsorName}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">{row.joinedDate}</td>
                    <td className="py-3 px-4 text-center font-mono-num text-xs font-semibold text-[#0F2438]">
                      {row.directCount} / {row.totalDownlineCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-[#0D6B57]">
                      {formatPaiseINR(row.directSalesPaise, false)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#0369A1]">
                      {formatPaiseINR(row.teamSalesPaise, false)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase ${
                          row.status === 'active'
                            ? 'bg-[#DCFCE7] text-[#047857]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {adminModel.summaryRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-sm text-[#64748B]">
                      No agents match "{searchQuery}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {adminModel.summaryRows.length > DIR_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-[#E2E8EE] bg-[#F8FAFC] text-xs text-[#475569]">
                <span>
                  Showing {(dirPage - 1) * DIR_PAGE_SIZE + 1}–
                  {Math.min(dirPage * DIR_PAGE_SIZE, adminModel.summaryRows.length)} of{' '}
                  {adminModel.summaryRows.length} agents
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={dirPage <= 1}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg border border-[#CBD5E1] bg-white disabled:opacity-40 cursor-pointer font-semibold"
                  >
                    Prev
                  </button>
                  <span className="font-mono-num font-semibold">
                    Page {dirPage} / {Math.ceil(adminModel.summaryRows.length / DIR_PAGE_SIZE)}
                  </span>
                  <button
                    type="button"
                    disabled={dirPage >= Math.ceil(adminModel.summaryRows.length / DIR_PAGE_SIZE)}
                    onClick={() =>
                      setDirPage((p) => Math.min(Math.ceil(adminModel.summaryRows.length / DIR_PAGE_SIZE), p + 1))
                    }
                    className="px-3 py-1 rounded-lg border border-[#CBD5E1] bg-white disabled:opacity-40 cursor-pointer font-semibold"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* AGENT VIEW: Non-PII Direct Referrals + Active Producers by Level (L1-L5) */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#0F2438] inline-flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#0D6B57]" />
                Your Direct Sponsored Agents ({agentModel.directList.length})
              </h3>
              <span className="text-xs font-mono-num text-[#64748B]">
                Sponsor ID: <strong className="text-[#0F2438]">{sponsorCode}</strong>
              </span>
            </div>

            {agentModel.directList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                No direct sponsored agents indexed yet. Share your sponsor link below to build your unlimited-width team.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {agentModel.directList.map((n) => (
                  <div
                    key={n.uid}
                    className="rounded-xl border border-[#DCE3EA] bg-[#F8FAFC] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F2438] truncate">{n.displayName}</p>
                        <p className="text-[11px] font-mono-num text-[#0D6B57]">{n.agentCode}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          n.status === 'active'
                            ? 'bg-[#DCFCE7] text-[#047857]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                        }`}
                      >
                        {n.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Joined {formatDateLabel(n.joinedAtIso)}
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      Sponsor: <strong>{currentUser.fullName}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Producing Agents Across Levels 1–5 */}
          <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F2438]">
              Active Revenue Producers Across Levels 1–5
            </h3>
            <div className="grid md:grid-cols-5 gap-3">
              {[1, 2, 3, 4, 5].map((lvl) => {
                const entries = Array.from(agentModel.activeByLevel[lvl].values());
                return (
                  <div key={lvl} className="rounded-xl border border-[#DCE3EA] bg-[#F8FAFC] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0F2438]">Level {lvl}</span>
                      <span className="text-[11px] font-mono-num font-bold text-[#0D6B57]">
                        {entries.length}
                      </span>
                    </div>
                    {entries.length === 0 ? (
                      <p className="text-[11px] text-[#94A3B8]">No completed deals yet</p>
                    ) : (
                      <div className="space-y-1.5">
                        {entries.map((e) => (
                          <div key={e.code} className="rounded-lg bg-white border border-[#E2E8EE] p-2">
                            <p className="text-[11.5px] font-semibold text-[#0F2438] truncate">{e.name}</p>
                            <p className="text-[10.5px] font-mono-num text-[#0D6B57]">
                              {formatINRCompact(Number(e.revPaise) / 100)} rev
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Permanent Sponsor Invite Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0F2438]">
            Invite Direct Agents (Unlimited Width) · Sponsor Code:{' '}
            <span className="font-mono-num text-[#0D6B57]">{sponsorCode}</span>
          </p>
          <p className="text-xs text-[#64748B] truncate mt-0.5 font-mono-num">{shareUrl}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={buildWhatsAppUrl('', invitePack.message)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1EB954] text-white text-xs font-semibold"
          >
            <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
          </a>
          <a
            href={buildEmailUrl('', invitePack.subject, invitePack.message)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2438] hover:bg-[#1E3A5F] text-white text-xs font-semibold"
          >
            <Mail className="w-3.5 h-3.5" /> Email
          </a>
          <a
            href={buildSmsUrl('', invitePack.sms)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D6B57] hover:bg-[#0B5A49] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> SMS
          </a>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F2438] text-xs font-semibold cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      {/* Compliance Safeguards */}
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
  );
}
