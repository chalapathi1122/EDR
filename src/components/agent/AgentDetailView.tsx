import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  GitBranch,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { formatPaiseINR } from '../../lib/unilevelPlan';
import { unilevelApi, type ApiAgentDetail } from '../../lib/unilevelApi';

interface AgentDetailViewProps {
  agentUid: string;
  includeStaging: boolean;
  onBack: () => void;
  onSelectAgent: (uid: string) => void;
}

const fmt = (paiseStr?: string) => {
  try {
    return formatPaiseINR(BigInt(paiseStr || '0'));
  } catch {
    return '₹0.00';
  }
};

function StatusText({ status }: { status: string }) {
  const s = status.toLowerCase();
  const cls =
    s === 'paid' || s === 'verified' || s === 'active' || s === 'approved' || s === 'completed' || s === 'recovered'
      ? 'text-[#047857]'
      : s === 'pending' || s === 'pending_review' || s === 'partially_refunded' || s === 'recovery_due'
      ? 'text-[#9A6E14]'
      : 'text-[#B91C1C]';
  return <span className={`text-xs font-semibold capitalize ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

export function AgentDetailView({
  agentUid,
  includeStaging,
  onBack,
  onSelectAgent,
}: AgentDetailViewProps) {
  const [detail, setDetail] = useState<ApiAgentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [activeTab, setActiveTab] = useState<'team' | 'sales' | 'commissions' | 'payouts'>('team');
  const [expandedLevel, setExpandedLevel] = useState<number>(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await unilevelApi.getAgentDetail(agentUid, includeStaging);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load agent profile.');
    } finally {
      setLoading(false);
    }
  }, [agentUid, includeStaging]);

  useEffect(() => {
    void load();
  }, [load]);

  const inviteUrl = detail
    ? `${window.location.origin}/?ref=${encodeURIComponent(detail.inviteCode)}`
    : '';

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-10 text-center text-xs text-[#64748B]">
        <RefreshCw className="w-4 h-4 mx-auto mb-2 animate-spin text-[#0D6B57]" />
        Loading agent profile, sponsor hierarchy, and statements...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F2438] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Agents
        </button>
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 flex items-start justify-between gap-3 text-xs text-[#991B1B]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to Load Agent Detail</p>
              <p className="mt-0.5">{error || 'Agent record not found.'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-lg border border-[#FCA5A5] bg-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { agent, sponsor, directAgents, levelTeams, beyondLevel5Count, compliance, sales, commissions, payouts, totals } = detail;

  return (
    <div className="space-y-5">
      {/* Header / Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#0D6B57] text-xs font-semibold text-[#0F2438] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to All Agents
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#0D6B57] text-xs font-semibold text-[#0F2438] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Canonical Agent Identity Banner */}
      <div className="rounded-2xl bg-[#0F2438] text-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#E8C675]">
              Canonical Agent Record · {agent.role.toUpperCase()}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1">
              {agent.fullName}
            </h2>
            <p className="text-xs text-[#CBD5E1] mt-1 font-mono-num">
              {agent.agentCode} · {agent.email} · Status: {agent.status.toUpperCase()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D6B57] hover:bg-[#0A5747] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#E8C675]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedInvite ? 'Invite Link Copied' : `Copy Invite (${agent.agentCode})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/15 text-xs">
          <div className="space-y-0.5">
            <p className="text-[#9FB0C2]">Permanent Sponsor</p>
            <p className="font-semibold text-white flex items-center gap-1.5">
              {agent.sponsorLocked ? <Lock className="w-3.5 h-3.5 text-[#E8C675]" /> : null}
              {sponsor ? (
                <button
                  type="button"
                  onClick={() => onSelectAgent(sponsor.uid)}
                  className="hover:underline text-left cursor-pointer text-[#F0D284]"
                >
                  {sponsor.fullName} ({sponsor.agentCode})
                </button>
              ) : (
                <span>Root Leader (No Upline)</span>
              )}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-[#9FB0C2]">KYC &amp; Bank Verification</p>
            <p className="font-semibold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7]" />
              {compliance
                ? `${compliance.kycStatus.replace(/_/g, ' ').toUpperCase()} · Bank ${compliance.bankVerified ? 'Verified' : 'Unverified'}${compliance.bankAccountLast4 ? ` (••••${compliance.bankAccountLast4})` : ''}`
                : 'Not Submitted'}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-[#9FB0C2]">Joined Date</p>
            <p className="font-mono-num font-semibold text-white">
              {agent.joinedAtIso.slice(0, 10)}
            </p>
          </div>
        </div>
      </div>

      {/* Exact Paise Financial KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Verified Direct Revenue</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2438] mt-1">{fmt(totals.directRevenuePaise)}</p>
          <p className="text-[11px] text-[#64748B] mt-0.5">{totals.directSalesCount} verified sale(s)</p>
        </div>
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Verified Team Revenue (L1–L5)</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2438] mt-1">{fmt(totals.teamRevenuePaise)}</p>
          <p className="text-[11px] text-[#64748B] mt-0.5">{totals.teamSalesCount} team sale(s)</p>
        </div>
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Direct + Upline Earned</p>
          <p className="font-mono-num text-xl font-bold text-[#0D6B57] mt-1">
            {fmt((BigInt(totals.directCommissionPaise || '0') + BigInt(totals.uplineCommissionPaise || '0')).toString())}
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
            Direct {fmt(totals.directCommissionPaise)} · L1–L5 {fmt(totals.uplineCommissionPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Net Paid / Recovery Due</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2438] mt-1">{fmt(totals.paidNetPaise)}</p>
          <p className="text-[11px] text-[#64748B] mt-0.5 font-mono-num">
            TDS {fmt(totals.tdsWithheldPaise)} · Recovery {fmt(totals.recoveryDuePaise)}
          </p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8EE] pb-3">
        {[
          { id: 'team' as const, label: `Direct & L1–L5 Team (${directAgents.length} direct)`, icon: GitBranch },
          { id: 'sales' as const, label: `Personal Sales (${sales.length})`, icon: Users },
          { id: 'commissions' as const, label: `Commission Statements (${commissions.length})`, icon: Wallet },
          { id: 'payouts' as const, label: `Payout History (${payouts.length})`, icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0F2438] text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#334155] hover:border-[#0D6B57]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'team' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            {levelTeams.map((lt) => (
              <button
                key={lt.level}
                type="button"
                onClick={() => setExpandedLevel(lt.level)}
                className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                  expandedLevel === lt.level
                    ? 'border-[#0D6B57] bg-[#F0FDF9]'
                    : 'border-[#CBD5E1] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <p className="text-[11px] font-semibold text-[#475569]">Level {lt.level}</p>
                <p className="font-mono-num text-xl font-bold text-[#0F2438] mt-0.5">{lt.count}</p>
                <p className="text-[10px] text-[#047857]">{lt.activeCount} active</p>
              </button>
            ))}
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3">
              <p className="text-[11px] font-semibold text-[#64748B]">Level 6+ (Excluded)</p>
              <p className="font-mono-num text-xl font-bold text-[#64748B] mt-0.5">{beyondLevel5Count}</p>
              <p className="text-[10px] text-[#64748B]">0% commission cap</p>
            </div>
          </div>

          {(() => {
            const activeLevel = levelTeams.find((l) => l.level === expandedLevel);
            if (!activeLevel || activeLevel.members.length === 0) {
              return (
                <div className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#64748B]">
                  No team members at Level {expandedLevel} yet. Every agent can sponsor unlimited direct partners.
                </div>
              );
            }
            return (
              <div className="rounded-2xl border border-[#CBD5E1] bg-white overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0F2438] text-white">
                      <th className="py-3 px-4">Agent</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Sponsor</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8EE]">
                    {activeLevel.members.map((m) => (
                      <tr key={m.uid} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-4 font-semibold text-[#0F2438]">{m.fullName}</td>
                        <td className="py-2.5 px-4 font-mono-num text-[#475569]">{m.agentCode}</td>
                        <td className="py-2.5 px-4 font-mono-num text-[#475569]">{m.sponsorCode || 'Root'}</td>
                        <td className="py-2.5 px-4"><StatusText status={m.status} /></td>
                        <td className="py-2.5 px-4 font-mono-num text-[#64748B]">{m.joinedAtIso.slice(0, 10)}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectAgent(m.uid)}
                            className="text-xs font-semibold text-[#0D6B57] hover:underline cursor-pointer"
                          >
                            View →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      ) : activeTab === 'sales' ? (
        sales.length === 0 ? (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#64748B]">
            No verified eligible revenue sales recorded for this agent.
          </div>
        ) : (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Project · Plot</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Eligible Revenue</th>
                  <th className="py-3 px-4 text-right">Refunded</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2438]">{s.transactionCode}</td>
                    <td className="py-2.5 px-4 text-[#334155]">{s.projectName} · {s.plotLabel}</td>
                    <td className="py-2.5 px-4 text-[#334155]">{s.customerName}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#0D6B57]">{fmt(s.eligibleRevenuePaise)}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[#B91C1C]">{fmt(s.refundedRevenuePaise)}</td>
                    <td className="py-2.5 px-4"><StatusText status={s.status} /></td>
                    <td className="py-2.5 px-4 font-mono-num text-[#64748B]">{s.completedAtIso.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'commissions' ? (
        commissions.length === 0 ? (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#64748B]">
            No commission statements generated for this agent yet.
          </div>
        ) : (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2438] text-white">
                  <th className="py-3 px-4">Tx Code</th>
                  <th className="py-3 px-4">Level</th>
                  <th className="py-3 px-4">Plan Ver.</th>
                  <th className="py-3 px-4 text-right">Rate</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8EE]">
                {commissions.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2438]">{c.transactionCode}</td>
                    <td className="py-2.5 px-4 text-[#334155]">{c.levelLabel}</td>
                    <td className="py-2.5 px-4 font-mono-num text-[#64748B]">v{c.planVersion}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[#475569]">{c.ratePercent.toFixed(2)}%</td>
                    <td className={`py-2.5 px-4 text-right font-mono-num font-semibold ${c.isReversal ? 'text-[#B91C1C]' : 'text-[#0D6B57]'}`}>
                      {fmt(c.commissionPaise)}
                    </td>
                    <td className="py-2.5 px-4"><StatusText status={c.status} /></td>
                    <td className="py-2.5 px-4"><StatusText status={c.recoveryStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : payouts.length === 0 ? (
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#64748B]">
          No completed payouts recorded yet. Verified KYC &amp; bank details are mandatory before live payouts.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#CBD5E1] bg-white overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2438] text-white">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Tx Code</th>
                <th className="py-3 px-4">UTR Reference</th>
                <th className="py-3 px-4 text-right">Gross</th>
                <th className="py-3 px-4 text-right">TDS</th>
                <th className="py-3 px-4 text-right">Net Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8EE]">
              {payouts.map((p) => (
                <tr key={p.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-4 font-mono-num text-[#64748B]">{(p.paidAtIso || p.createdAtIso).slice(0, 10)}</td>
                  <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2438]">{p.transactionCode}</td>
                  <td className="py-2.5 px-4 font-mono-num text-[#0D6B57] font-semibold">{p.utrReference || '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num">{fmt(p.grossPaise || p.commissionPaise)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-[#9A6E14]">{fmt(p.tdsPaise)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#0F2438]">{fmt(p.netPayablePaise || p.commissionPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
