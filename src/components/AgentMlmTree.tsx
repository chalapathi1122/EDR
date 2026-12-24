import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Check,
  Clock,
  Copy,
  Download,
  GitBranch,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  BINARY_PLAN_CONFIG,
  BINARY_POLICY_RULES,
  computeBinarySummary,
  splitIntoBinaryLegs,
} from '../lib/binaryPlan';
import { formatINR, formatINRCompact, statusPillClass } from '../lib/finance';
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
  allUsers?: UserProfile[];
}

interface BinaryMemberNode {
  uid: string;
  name: string;
  code: string;
  phone?: string;
  salesVolume: number;
  subTeamCount: number;
  status: string;
}

export function AgentMlmTree({
  mode,
  currentUser,
  settings,
  purchases,
  referrals,
  allUsers = [],
}: AgentMlmTreeProps) {
  const [selectedLeaderUid, setSelectedLeaderUid] = useState<string>(currentUser.uid);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Interactive Binary Earnings Simulator state (in Lakhs)
  const [simDirectLakhs, setSimDirectLakhs] = useState(10);
  const [simLeftLakhs, setSimLeftLakhs] = useState(10);
  const [simRightLakhs, setSimRightLakhs] = useState(12);

  const leaderOptions = useMemo(() => {
    if (mode !== 'admin') return [currentUser];
    const agents = allUsers.filter((u) => u.role === 'agent' || u.role === 'admin');
    const sorted = [...agents].sort((a, b) => a.fullName.localeCompare(b.fullName));
    return sorted.length > 0 ? sorted : [currentUser];
  }, [mode, allUsers, currentUser]);

  const effectiveLeader = useMemo(() => {
    if (mode !== 'admin') return currentUser;
    return leaderOptions.find((u) => u.uid === selectedLeaderUid) || leaderOptions[0] || currentUser;
  }, [mode, leaderOptions, selectedLeaderUid, currentUser]);

  // Build deterministic Left (Leg A) and Right (Leg B) binary legs
  const tree = useMemo(() => {
    const activePurchases = purchases.filter((p) => p.status === 'active' || p.status === 'completed');

    if (mode === 'admin' && allUsers.length > 0) {
      const salesByUser = new Map<string, number>();
      const salesByAgent = new Map<string, number>();
      activePurchases.forEach((p) => {
        salesByUser.set(p.customerUid, (salesByUser.get(p.customerUid) || 0) + p.amount);
        if (p.agentUid) {
          salesByAgent.set(p.agentUid, (salesByAgent.get(p.agentUid) || 0) + p.amount);
        }
      });

      const childrenBySponsor = new Map<string, UserProfile[]>();
      allUsers.forEach((u) => {
        if (u.referredByUid) {
          const list = childrenBySponsor.get(u.referredByUid) || [];
          list.push(u);
          childrenBySponsor.set(u.referredByUid, list);
        }
      });

      const subtreeVolume = (uid: string, depth = 0, visited = new Set<string>()): { vol: number; count: number } => {
        if (depth > 8 || visited.has(uid)) return { vol: 0, count: 0 };
        visited.add(uid);
        const ownVol = (salesByUser.get(uid) || 0) + (salesByAgent.get(uid) || 0);
        const kids = childrenBySponsor.get(uid) || [];
        let vol = ownVol;
        let count = 0;
        kids.forEach((k) => {
          const sub = subtreeVolume(k.uid, depth + 1, visited);
          vol += sub.vol;
          count += 1 + sub.count;
        });
        return { vol, count };
      };

      const directKids = childrenBySponsor.get(effectiveLeader.uid) || [];
      const { left, right } = splitIntoBinaryLegs(directKids);

      const toNodes = (arr: UserProfile[]): BinaryMemberNode[] =>
        arr.map((u) => {
          const sub = subtreeVolume(u.uid);
          return {
            uid: u.uid,
            name: u.fullName,
            code: u.referralCode,
            phone: u.phone,
            salesVolume: sub.vol,
            subTeamCount: sub.count,
            status: u.status,
          };
        });

      const leftNodes = toNodes(left);
      const rightNodes = toNodes(right);
      const leftVolume = leftNodes.reduce((s, n) => s + n.salesVolume, 0);
      const rightVolume = rightNodes.reduce((s, n) => s + n.salesVolume, 0);
      const directSpotVolume = activePurchases
        .filter((p) => p.agentUid === effectiveLeader.uid)
        .reduce((s, p) => s + p.amount, 0);

      // Compute company-wide global binary pool liability check
      const totalCompanySpotRevenue = activePurchases.reduce((s, p) => s + p.amount, 0);
      const totalCompanyRawPairLiability = allUsers.reduce((acc, u) => {
        const kids = childrenBySponsor.get(u.uid) || [];
        if (kids.length < 2) return acc;
        const legs = splitIntoBinaryLegs(kids);
        const lVol = legs.left.reduce((s, c) => s + subtreeVolume(c.uid).vol, 0);
        const rVol = legs.right.reduce((s, c) => s + subtreeVolume(c.uid).vol, 0);
        const pairs = Math.floor(Math.min(lVol, rVol) / BINARY_PLAN_CONFIG.pairUnitAmount);
        return acc + pairs * BINARY_PLAN_CONFIG.pairBonusPerUnit;
      }, 0);

      return {
        directSpotVolume,
        leftNodes,
        rightNodes,
        leftVolume,
        rightVolume,
        totalCompanySpotRevenue,
        totalCompanyRawPairLiability,
      };
    }

    // Agent mode: built strictly from own referrals + attributed purchases (zero PII exposure)
    const directMap = new Map<string, BinaryMemberNode>();
    referrals
      .filter((r) => r.level === 1)
      .forEach((r) => {
        const existing = directMap.get(r.referredUid);
        if (existing) {
          existing.salesVolume += r.purchaseAmount;
        } else {
          directMap.set(r.referredUid, {
            uid: r.referredUid,
            name: r.referredName,
            code: 'L1',
            salesVolume: r.purchaseAmount,
            subTeamCount: 0,
            status: r.status,
          });
        }
      });

    const directList = Array.from(directMap.values());
    const { left, right } = splitIntoBinaryLegs(directList);
    const l2Volume = referrals
      .filter((r) => r.level === 2)
      .reduce((s, r) => s + r.purchaseAmount, 0);

    // Balance L2 volume across Left/Right evenly for clear live preview
    const leftVolume = left.reduce((s, n) => s + n.salesVolume, 0) + Math.ceil(l2Volume / 2);
    const rightVolume = right.reduce((s, n) => s + n.salesVolume, 0) + Math.floor(l2Volume / 2);
    const directSpotVolume = activePurchases.reduce((s, p) => s + p.amount, 0);

    return {
      directSpotVolume,
      leftNodes: left,
      rightNodes: right,
      leftVolume,
      rightVolume,
      totalCompanySpotRevenue: undefined,
      totalCompanyRawPairLiability: undefined,
    };
  }, [mode, allUsers, effectiveLeader, purchases, referrals]);

  const binary = useMemo(
    () =>
      computeBinarySummary({
        leftVolume: tree.leftVolume,
        rightVolume: tree.rightVolume,
        totalCompanySpotRevenue: tree.totalCompanySpotRevenue,
        totalCompanyRawPairLiability: tree.totalCompanyRawPairLiability,
      }),
    [tree]
  );

  // Simulator calculation
  const simResult = useMemo(() => {
    const directAmt = simDirectLakhs * 100000;
    const directBonus = Math.round((directAmt * BINARY_PLAN_CONFIG.directSpotRatePct) / 100);
    const calc = computeBinarySummary({
      leftVolume: simLeftLakhs * 100000,
      rightVolume: simRightLakhs * 100000,
    });
    return {
      directAmt,
      directBonus,
      calc,
      totalEarn: directBonus + calc.cappedPairBonus,
    };
  }, [simDirectLakhs, simLeftLakhs, simRightLakhs]);

  const shareUrl = `${window.location.origin}/?ref=${effectiveLeader.referralCode}`;
  const invitePack = buildInviteMessage({
    senderName: effectiveLeader.fullName,
    referralCode: effectiveLeader.referralCode,
    shareUrl,
    l1Rate: settings.referralL1Rate || BINARY_PLAN_CONFIG.customerReferralRatePct,
    isAgent: true,
  });

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  const legTotal = Math.max(1, binary.leftVolume + binary.rightVolume);
  const leftSharePct = Math.round((binary.leftVolume / legTotal) * 100);
  const rightSharePct = 100 - leftSharePct;

  return (
    <div className="space-y-6">
      {/* Executive Header — Zero Tiers, Instant Spot Binary */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#122D46] to-[#0D5244] text-white p-6 sm:p-7 border border-[#C9A24B]/45 space-y-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F0D284]">
              <Zap className="w-3.5 h-3.5" />
              Instant Spot Payment · No Silver / Gold / Platinum
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
              {BINARY_PLAN_CONFIG.planName} — Left &amp; Right Tree
            </h2>
            <p className="text-xs text-[#CBD5E1] mt-1 max-w-2xl">
              Every partner earns a flat <strong>{BINARY_PLAN_CONFIG.directSpotRatePct}% instant bonus</strong> on direct spot sales plus <strong>₹2,000 per ₹1L Left + ₹1L Right matched pair</strong>—protected by a hard <strong>2.0% Global Pool cap</strong> so company profit stays locked at <strong>92.75%+</strong>.
            </p>
          </div>

          {mode === 'admin' && leaderOptions.length > 0 && (
            <div className="shrink-0">
              <label className="block text-[11px] text-[#CBD5E1] mb-1">Inspect Partner Tree</label>
              <select
                value={effectiveLeader.uid}
                onChange={(e) => setSelectedLeaderUid(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-semibold focus:outline-none focus:border-[#E8C675]"
              >
                {leaderOptions.map((u) => (
                  <option key={u.uid} value={u.uid} className="text-[#0F2438]">
                    {u.fullName} ({u.referralCode})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 4 Core Rule Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/[0.08] border border-white/15 p-4">
            <p className="text-[11px] text-[#CBD5E1]">Direct Spot Sale</p>
            <p className="font-mono-num text-2xl font-bold text-[#F0D284] mt-1">
              {BINARY_PLAN_CONFIG.directSpotRatePct.toFixed(1)}%
            </p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">Flat · Instant spot payout</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/15 p-4">
            <p className="text-[11px] text-[#CBD5E1]">1:1 Pair Bonus</p>
            <p className="font-mono-num text-2xl font-bold text-[#6EE7B7] mt-1">₹2,000</p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">Per ₹1L Left + ₹1L Right</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/15 p-4">
            <p className="text-[11px] text-[#CBD5E1]">Monthly ID Cap</p>
            <p className="font-mono-num text-2xl font-bold text-[#93C5FD] mt-1">₹2 L</p>
            <p className="text-[11px] text-[#9FB0C2] mt-0.5">90-day carry forward</p>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-[#34D399]/40 p-4">
            <p className="text-[11px] text-[#CBD5E1] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
              Company Kept
            </p>
            <p className="font-mono-num text-2xl font-bold text-white mt-1">92.75%+</p>
            <p className="text-[11px] text-[#A7F3D0] mt-0.5">Max 7.25% total out</p>
          </div>
        </div>
      </div>

      {/* Visual Split Tree: YOU -> LEFT (Leg A) vs RIGHT (Leg B) */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-[#0F2438] inline-flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-[#0D6B57]" />
              Live Left &amp; Right Binary Structure
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Unmatched balance on your stronger leg carries forward for <strong>90 days</strong> so nothing is lost.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#6EE7B7] font-mono-num font-bold text-[#047857]">
              {binary.matchedPairs} Pairs Matched
            </span>
            {binary.wasPoolScaled && (
              <span className="px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FCD34D] font-semibold text-[#92400E]">
                Global 2% Pool Scaled ({Math.round(binary.poolScaleFactor * 100)}%)
              </span>
            )}
          </div>
        </div>

        {/* Root Node */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-md rounded-2xl bg-gradient-to-r from-[#0F2438] to-[#1E3A5F] text-white p-4 border-2 border-[#C9A24B] shadow-md text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F0D284]">
              Root Partner · {effectiveLeader.referralCode}
            </p>
            <p className="font-display text-lg font-bold mt-0.5">{effectiveLeader.fullName}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs font-mono-num">
              <span className="px-2.5 py-0.5 rounded-md bg-white/10">
                Direct Spot: {formatINRCompact(tree.directSpotVolume)}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-[#0D6B57]/70 text-[#A7F3D0]">
                Direct Bonus: {formatINR(Math.round((tree.directSpotVolume * 3) / 100))}
              </span>
            </div>
          </div>

          {/* Connecting Lines */}
          <div className="hidden md:block w-[58%] h-7 border-t-2 border-x-2 border-[#CBD5E1] rounded-t-xl relative">
            <div className="w-0.5 h-3 bg-[#C9A24B] absolute left-1/2 -top-3 -translate-x-1/2" />
          </div>
          <div className="md:hidden h-4 w-0.5 bg-[#CBD5E1]" />

          {/* Split LEFT (A) & RIGHT (B) Columns */}
          <div className="w-full grid md:grid-cols-2 gap-5">
            {/* LEFT LEG (A) */}
            <div className="rounded-2xl border-2 border-[#0D6B57]/40 bg-[#F2FBF8] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#0D6B57] text-white text-[10.5px] font-bold uppercase tracking-wider">
                    Left Team · Leg A
                  </span>
                  <p className="font-mono-num text-2xl font-extrabold text-[#0F2438] mt-1.5">
                    {formatINRCompact(binary.leftVolume)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#475569]">{tree.leftNodes.length} Direct</p>
                  {binary.carryForwardLeg === 'left' && binary.carryForwardAmount > 0 && (
                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-bold">
                      <Clock className="w-3 h-3" />
                      CF: {formatINRCompact(binary.carryForwardAmount)}
                    </span>
                  )}
                </div>
              </div>

              {tree.leftNodes.length === 0 ? (
                <p className="rounded-xl bg-white/80 border border-dashed border-[#86EFAC] p-4 text-center text-xs text-[#475569]">
                  No members in Left Leg yet. Share your invite link below to place your first partner.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {tree.leftNodes.map((n) => (
                    <div
                      key={n.uid}
                      className="rounded-xl bg-white border border-[#DCE5E1] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F2438] truncate">{n.name}</p>
                        <p className="text-[11px] text-[#64748B] font-mono-num">
                          {n.code} {n.subTeamCount > 0 ? `· +${n.subTeamCount} team` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div>
                          <p className="text-xs font-mono-num font-bold text-[#0D6B57]">
                            {formatINRCompact(n.salesVolume)}
                          </p>
                          <span className={statusPillClass(n.status)}>{n.status}</span>
                        </div>
                        {mode === 'admin' && n.phone && (
                          <a
                            href={buildWhatsAppUrl(
                              n.phone,
                              `Hello ${n.name}, thank you for growing your Left Team (Leg A) with EDR GROUPS PVT LTD!`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-[#25D366] text-white hover:bg-[#1EB954]"
                            title="WhatsApp Partner"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT LEG (B) */}
            <div className="rounded-2xl border-2 border-[#0369A1]/40 bg-[#F0F9FF] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#0369A1] text-white text-[10.5px] font-bold uppercase tracking-wider">
                    Right Team · Leg B
                  </span>
                  <p className="font-mono-num text-2xl font-extrabold text-[#0F2438] mt-1.5">
                    {formatINRCompact(binary.rightVolume)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#475569]">{tree.rightNodes.length} Direct</p>
                  {binary.carryForwardLeg === 'right' && binary.carryForwardAmount > 0 && (
                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-bold">
                      <Clock className="w-3 h-3" />
                      CF: {formatINRCompact(binary.carryForwardAmount)}
                    </span>
                  )}
                </div>
              </div>

              {tree.rightNodes.length === 0 ? (
                <p className="rounded-xl bg-white/80 border border-dashed border-[#7DD3FC] p-4 text-center text-xs text-[#475569]">
                  No members in Right Leg yet. Balance both legs to unlock ₹2,000 per matched pair.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {tree.rightNodes.map((n) => (
                    <div
                      key={n.uid}
                      className="rounded-xl bg-white border border-[#DBEAFE] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F2438] truncate">{n.name}</p>
                        <p className="text-[11px] text-[#64748B] font-mono-num">
                          {n.code} {n.subTeamCount > 0 ? `· +${n.subTeamCount} team` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div>
                          <p className="text-xs font-mono-num font-bold text-[#0369A1]">
                            {formatINRCompact(n.salesVolume)}
                          </p>
                          <span className={statusPillClass(n.status)}>{n.status}</span>
                        </div>
                        {mode === 'admin' && n.phone && (
                          <a
                            href={buildWhatsAppUrl(
                              n.phone,
                              `Hello ${n.name}, thank you for growing your Right Team (Leg B) with EDR GROUPS PVT LTD!`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-[#25D366] text-white hover:bg-[#1EB954]"
                            title="WhatsApp Partner"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 1:1 Match Summary Bar */}
          <div className="w-full mt-5 rounded-xl bg-gradient-to-r from-[#FFFBEB] via-[#FEF9E7] to-[#ECFDF5] border border-[#C9A24B]/60 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F2438] text-[#F0D284] flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F2438]">
                  Live 1:1 Pair Matching Bridge ({leftSharePct}% Left / {rightSharePct}% Right)
                </p>
                <p className="text-xs text-[#475569]">
                  Matched Volume: <strong className="font-mono-num">{formatINRCompact(binary.matchedVolume)}</strong> ·{' '}
                  <strong>{binary.matchedPairs} Pairs</strong> × ₹2,000{' '}
                  {binary.carryForwardAmount > 0 && (
                    <>
                      · Carry Forward ({binary.carryForwardLeg.toUpperCase()}):{' '}
                      <strong className="font-mono-num">{formatINRCompact(binary.carryForwardAmount)}</strong>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="text-left md:text-right shrink-0">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#8E6A1E]">
                Est. Pair Bonus
              </p>
              <p className="font-mono-num text-2xl font-extrabold text-[#0D6B57]">
                {formatINR(binary.cappedPairBonus)}
              </p>
              {binary.wasMonthlyCapped && (
                <p className="text-[10px] text-[#92400E] font-semibold">Capped at ₹2,00,000 / month</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Official Spot Binary Sample Poster */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 sm:p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7">
          <div className="rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#F7F6F1] shadow-sm">
            <img
              src="/assets/edr-spot-binary-plan.jpg"
              alt="EDR GROUPS PVT LTD Spot Binary Plan Poster"
              className="w-full h-auto block"
            />
          </div>
        </div>
        <div className="lg:col-span-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0D6B57]">
            Download &amp; Share With Agents
          </p>
          <h3 className="font-display text-xl font-bold text-[#0F2438]">
            1-Page Spot Binary Plan Sheet
          </h3>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Zero tier confusion. Every agent gets <strong>3% flat instant payout</strong> on spot clearance, builds <strong>Left + Right teams</strong> for <strong>₹2,000/pair</strong>, and keeps unmatched business for <strong>90 days</strong>.
          </p>
          <a
            href="/assets/edr-spot-binary-plan.jpg"
            download="EDR_Spot_Binary_Plan.jpg"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0F2438] hover:bg-[#1E3A5F] text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4 text-[#F0D284]" />
            Download Binary Poster (JPG)
          </a>
        </div>
      </div>

      {/* Binary Pair Milestone Gifts */}
      <div className="space-y-3">
        <h3 className="font-display text-xl font-bold text-[#0F2438] inline-flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#C9A24B]" />
          Matched Pair Milestone Gifts (Fresh Pairs Only)
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {binary.milestones.map(({ milestone: m, completedPairs, progressPct, unlocked }) => (
            <div
              key={m.id}
              className={`rounded-2xl p-5 border ${m.surfaceClass} ${m.borderClass} space-y-3`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-bold uppercase ${m.badgeClass}`}>
                  {m.pairsFresh} Fresh Pairs
                </span>
                <span className="font-mono-num text-xs font-bold text-[#475569]">
                  Cap {formatINRCompact(m.maxBudget)}
                </span>
              </div>
              <div>
                <p className={`font-display text-lg font-bold ${m.accentTextClass}`}>{m.title}</p>
                <p className="text-[11px] text-[#475569] mt-0.5">{m.rewardDetails}</p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono-num font-semibold text-[#0F2438]">
                  <span>{completedPairs} / {m.pairsFresh} Pairs</span>
                  <span>{unlocked ? 'UNLOCKED' : `${progressPct}%`}</span>
                </div>
                <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${m.themeGradient} transition-all`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Spot Binary Earnings Simulator */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-[#0F2438] inline-flex items-center gap-2">
              <Award className="w-5 h-5 text-[#0D6B57]" />
              Spot Binary Earnings Calculator
            </h3>
            <p className="text-xs text-[#64748B]">
              Move the sliders to estimate your instant Direct Spot Bonus + Left/Right Pair Matching Bonus.
            </p>
          </div>
          <span className="px-3 py-1 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] font-mono-num text-sm font-extrabold text-[#047857]">
            Total Est: {formatINR(simResult.totalEarn)}
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] p-4 space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#0F2438]">Your Direct Spot Sales</span>
              <span className="font-mono-num text-[#8E6A1E]">₹{simDirectLakhs} L</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={simDirectLakhs}
              onChange={(e) => setSimDirectLakhs(Number(e.target.value))}
              className="w-full accent-[#C9A24B]"
            />
            <p className="text-[11px] font-mono-num text-[#475569]">
              3.0% Instant = <strong className="text-[#0F2438]">{formatINR(simResult.directBonus)}</strong>
            </p>
          </div>

          <div className="rounded-xl bg-[#F2FBF8] border border-[#A7F3D0] p-4 space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#0D6B57]">Left Team Volume (Leg A)</span>
              <span className="font-mono-num text-[#0D6B57]">₹{simLeftLakhs} L</span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={1}
              value={simLeftLakhs}
              onChange={(e) => setSimLeftLakhs(Number(e.target.value))}
              className="w-full accent-[#0D6B57]"
            />
            <p className="text-[11px] font-mono-num text-[#475569]">
              {simLeftLakhs} units of ₹1 L
            </p>
          </div>

          <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#0369A1]">Right Team Volume (Leg B)</span>
              <span className="font-mono-num text-[#0369A1]">₹{simRightLakhs} L</span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={1}
              value={simRightLakhs}
              onChange={(e) => setSimRightLakhs(Number(e.target.value))}
              className="w-full accent-[#0369A1]"
            />
            <p className="text-[11px] font-mono-num text-[#475569]">
              {simRightLakhs} units of ₹1 L
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D]/60 p-3">
            <p className="text-[#92400E]">Direct Spot (3%)</p>
            <p className="font-mono-num text-base font-extrabold text-[#0F2438] mt-0.5">
              {formatINR(simResult.directBonus)}
            </p>
          </div>
          <div className="rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] p-3">
            <p className="text-[#047857]">Matched Pairs ({simResult.calc.matchedPairs} × ₹2k)</p>
            <p className="font-mono-num text-base font-extrabold text-[#0D6B57] mt-0.5">
              {formatINR(simResult.calc.cappedPairBonus)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] p-3">
            <p className="text-[#475569]">Carry Forward (90 Days)</p>
            <p className="font-mono-num text-base font-extrabold text-[#0F2438] mt-0.5">
              {formatINRCompact(simResult.calc.carryForwardAmount)}{' '}
              <span className="text-[10px] font-semibold uppercase text-[#64748B]">
                {simResult.calc.carryForwardAmount > 0 ? simResult.calc.carryForwardLeg : ''}
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#0F2438] text-white p-3">
            <p className="text-[#F0D284]">Gift Unlocked</p>
            <p className="font-display text-base font-bold mt-0.5 truncate">
              {simResult.calc.highestUnlocked
                ? `${simResult.calc.highestUnlocked.shortLabel} (${formatINRCompact(simResult.calc.highestUnlocked.maxBudget)})`
                : 'Keep matching pairs'}
            </p>
          </div>
        </div>
      </div>

      {/* Invite & Recruit Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE3EA] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0F2438]">
            Build Your Left &amp; Right Legs · Sponsor Code:{' '}
            <span className="font-mono-num text-[#0D6B57]">{effectiveLeader.referralCode}</span>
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
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F2438] text-xs font-semibold cursor-pointer"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#0D6B57]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedInvite ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      {/* Profit-Lock Policy Rules */}
      <div className="rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] p-5 sm:p-6 space-y-3">
        <h3 className="font-display text-base font-bold text-[#0F2438] inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0D6B57]" />
          Spot Binary Profit-Protection Rules
        </h3>
        <ul className="grid sm:grid-cols-2 gap-2.5 text-xs text-[#475569]">
          {BINARY_POLICY_RULES.map((rule, i) => (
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
