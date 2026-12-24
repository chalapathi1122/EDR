import { useMemo, useState } from 'react';
import { Archive, Download, FileCheck2, Lock, Search, X } from 'lucide-react';
import {
  exportToCsv,
  formatINR,
  statusLabel,
  statusPillClass,
} from '../../lib/finance';
import type { CommissionRecord, ReferralRewardRecord } from '../../lib/types';
import { unilevelApi } from '../../lib/unilevelApi';

interface HistoricalArchiveViewProps {
  legacyCommissions: CommissionRecord[];
  legacyReferrals: ReferralRewardRecord[];
  isStaging: boolean;
  readOnlyRole?: 'agent' | 'admin';
  onNotify?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export function HistoricalArchiveView({
  legacyCommissions,
  legacyReferrals,
  isStaging,
  readOnlyRole = 'admin',
  onNotify,
  onError,
}: HistoricalArchiveViewProps) {
  const [activeTab, setActiveTab] = useState<'commissions' | 'referrals'>('commissions');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'paid' | 'cancelled'>('all');
  const [settleTarget, setSettleTarget] = useState<{
    id: string;
    type: 'commission' | 'referral';
    beneficiaryName: string;
    amountINR: number;
    code: string;
  } | null>(null);
  const [settleReason, setSettleReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const commTotal = useMemo(
    () =>
      legacyCommissions
        .filter((c) => c.status !== 'cancelled')
        .reduce((acc, c) => acc + Number(c.commissionAmount || 0), 0),
    [legacyCommissions]
  );

  const refTotal = useMemo(
    () =>
      legacyReferrals
        .filter((r) => r.status !== 'cancelled')
        .reduce((acc, r) => acc + Number(r.bonusAmount || 0), 0),
    [legacyReferrals]
  );

  const unpaidLegacyCount = useMemo(() => {
    const unpaidComms = legacyCommissions.filter((c) => c.status === 'pending' || c.status === 'approved').length;
    const unpaidRefs = legacyReferrals.filter((r) => r.status === 'pending' || r.status === 'approved').length;
    return unpaidComms + unpaidRefs;
  }, [legacyCommissions, legacyReferrals]);

  const filteredComms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return legacyCommissions.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.agentName.toLowerCase().includes(q) ||
        c.agentCode.toLowerCase().includes(q) ||
        c.purchaseCode.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        (c.utrReference || '').toLowerCase().includes(q)
      );
    });
  }, [legacyCommissions, search, statusFilter]);

  const filteredRefs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return legacyReferrals.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.referrerName.toLowerCase().includes(q) ||
        r.referredName.toLowerCase().includes(q) ||
        r.referralCode.toLowerCase().includes(q) ||
        r.purchaseCode.toLowerCase().includes(q) ||
        (r.utrReference || '').toLowerCase().includes(q)
      );
    });
  }, [legacyReferrals, search, statusFilter]);

  const handleSubmitSettlementRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    if (settleReason.trim().length < 10) {
      onError?.('Please provide at least 10 characters documenting the legacy obligation.');
      return;
    }
    setSubmitting(true);
    try {
      const req = await unilevelApi.requestLegacySettlement({
        legacyRecordId: settleTarget.id,
        legacyType: settleTarget.type,
        beneficiaryName: settleTarget.beneficiaryName,
        amountINR: settleTarget.amountINR,
        reason: settleReason.trim(),
        isStaging,
      });
      onNotify?.(`Audited legacy settlement request submitted for maker-checker review (${req.id}).`);
      setSettleTarget(null);
      setSettleReason('');
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Unable to submit legacy settlement request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    if (activeTab === 'commissions') {
      exportToCsv(
        'Sampada_Historical_Legacy_Commissions.csv',
        ['Code', 'Agent', 'Agent Code', 'Customer', 'Plot', 'Sale Amount', 'Historical Rate %', 'Amount', 'Status', 'UTR'],
        filteredComms.map((c) => [
          c.commissionCode,
          c.agentName,
          c.agentCode,
          c.customerName,
          c.plotLabel,
          c.saleAmount,
          c.ratePercent,
          c.commissionAmount,
          c.status,
          c.utrReference || '',
        ])
      );
    } else {
      exportToCsv(
        'Sampada_Historical_Legacy_Referrals.csv',
        ['Referrer', 'Code', 'Referred Buyer', 'Purchase', 'Level', 'Historical Rate %', 'Bonus', 'Status', 'UTR'],
        filteredRefs.map((r) => [
          r.referrerName,
          r.referralCode,
          r.referredName,
          r.purchaseCode,
          `L${r.level}`,
          r.ratePercent,
          r.bonusAmount,
          r.status,
          r.utrReference || '',
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#C9A24B]/50 bg-[#FBF6E6] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E6A1E]">
            <Archive className="w-4 h-4" />
            Read-Only Historical Archive
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#0F2438]">
            Prior-Plan Commissions &amp; Referrals
          </h2>
          <p className="text-xs text-[#5E4511] max-w-2xl leading-relaxed">
            These totals belong exclusively to archived prior plans and signed customer agreements. They are strictly excluded from all active 5-Level Unilevel totals. Direct disbursement buttons are disabled — legitimate outstanding obligations must go through audited maker-checker settlement approval.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2438] bg-white border border-[#C9A24B]/40 rounded-xl px-3.5 py-2 shrink-0">
          <Lock className="w-3.5 h-3.5 text-[#8E6A1E]" />
          Excluded from Unilevel Totals
        </div>
      </div>

      {/* Separated Historical Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
          <p className="text-xs text-[#64748B]">Historical Legacy Commissions</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">{formatINR(commTotal)}</p>
          <p className="text-[11px] text-[#64748B] mt-1">{legacyCommissions.length} archived records</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
          <p className="text-xs text-[#64748B]">Historical Legacy Referrals</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">{formatINR(refTotal)}</p>
          <p className="text-[11px] text-[#64748B] mt-1">{legacyReferrals.length} archived records</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#D4DEE6] p-5">
          <p className="text-xs text-[#64748B]">Combined Archived Prior-Plan Value</p>
          <p className="font-mono-num text-2xl font-bold text-[#8E6A1E] mt-1">{formatINR(commTotal + refTotal)}</p>
          <p className="text-[11px] text-[#64748B] mt-1">{unpaidLegacyCount} unpaid awaiting audit review</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF2F0] w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('commissions')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'commissions' ? 'bg-[#0F2438] text-white' : 'text-[#475569] hover:text-[#0F2438]'
            }`}
          >
            Legacy Commissions ({legacyCommissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('referrals')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'referrals' ? 'bg-[#0F2438] text-white' : 'text-[#475569] hover:text-[#0F2438]'
            }`}
          >
            Legacy Referrals ({legacyReferrals.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, purchase, UTR..."
              className="pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] text-[#0F2438] focus:border-[#0D6B57] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="paid">Paid</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[#CBD5E1] bg-white hover:border-[#0D6B57] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden overflow-x-auto">
        {activeTab === 'commissions' ? (
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className="py-3.5 px-4">Record</th>
                <th className="py-3.5 px-4">Agent</th>
                <th className="py-3.5 px-4">Customer · Plot</th>
                <th className="py-3.5 px-4 text-right">Sale Value</th>
                <th className="py-3.5 px-4 text-right">Prior Rate</th>
                <th className="py-3.5 px-4 text-right">Amount</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Audit Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8EE]">
              {filteredComms.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                    No archived legacy commission records match your filter.
                  </td>
                </tr>
              ) : (
                filteredComms.map((c) => (
                  <tr key={c.id} className="odd:bg-white even:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#0F2438]">{c.commissionCode}</td>
                    <td className="py-3 px-4">
                      <p className="text-xs font-semibold text-[#0F2438]">{c.agentName}</p>
                      <p className="text-[11px] font-mono-num text-[#64748B]">{c.agentCode}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      {c.customerName} · {c.plotLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#475569]">{formatINR(c.saleAmount)}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#64748B]">{c.ratePercent}%</td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-[#0F2438]">
                      {formatINR(c.commissionAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={statusPillClass(c.status)}>{statusLabel(c.status)}</span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {c.status === 'paid' ? (
                        <span className="font-mono-num text-xs text-[#64748B]">{c.utrReference || 'Paid'}</span>
                      ) : c.status === 'cancelled' ? (
                        <span className="text-xs text-[#94A3B8]">Archived</span>
                      ) : readOnlyRole === 'admin' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSettleTarget({
                              id: c.id,
                              type: 'commission',
                              beneficiaryName: c.agentName,
                              amountINR: c.commissionAmount,
                              code: c.commissionCode,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#C9A24B] text-[#8E6A1E] bg-[#FBF6E6] hover:bg-[#F3E5BE] cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" /> Request Settlement
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">Read-Only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#0F2438] text-white text-[11px] font-semibold uppercase tracking-wider">
                <th className="py-3.5 px-4">Referrer</th>
                <th className="py-3.5 px-4">Referred Buyer</th>
                <th className="py-3.5 px-4">Purchase</th>
                <th className="py-3.5 px-4">Prior Slot</th>
                <th className="py-3.5 px-4 text-right">Bonus</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Audit Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8EE]">
              {filteredRefs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    No archived legacy referral records match your filter.
                  </td>
                </tr>
              ) : (
                filteredRefs.map((r) => (
                  <tr key={r.id} className="odd:bg-white even:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="text-xs font-semibold text-[#0F2438]">{r.referrerName}</p>
                      <p className="text-[11px] font-mono-num text-[#64748B]">{r.referralCode}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">{r.referredName}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#475569]">{r.purchaseCode}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#64748B]">L{r.level} · {r.ratePercent}%</td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-[#0F2438]">
                      {formatINR(r.bonusAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={statusPillClass(r.status)}>{statusLabel(r.status)}</span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {r.status === 'paid' ? (
                        <span className="font-mono-num text-xs text-[#64748B]">{r.utrReference || 'Paid'}</span>
                      ) : r.status === 'cancelled' ? (
                        <span className="text-xs text-[#94A3B8]">Archived</span>
                      ) : readOnlyRole === 'admin' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSettleTarget({
                              id: r.id,
                              type: 'referral',
                              beneficiaryName: r.referrerName,
                              amountINR: r.bonusAmount,
                              code: r.referralCode,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#C9A24B] text-[#8E6A1E] bg-[#FBF6E6] hover:bg-[#F3E5BE] cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" /> Request Settlement
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">Read-Only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Maker-Checker Audited Legacy Settlement Request Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F2438]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#D4DEE6] max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#8E6A1E]">Maker-Checker Audited Workflow</p>
                <h3 className="font-display text-lg font-semibold text-[#0F2438]">
                  Request Legacy Obligation Settlement
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8EE] p-3.5 text-xs space-y-1">
              <p>
                <span className="text-[#64748B]">Record:</span>{' '}
                <strong className="font-mono-num text-[#0F2438]">{settleTarget.code}</strong> ({settleTarget.type})
              </p>
              <p>
                <span className="text-[#64748B]">Beneficiary:</span>{' '}
                <strong className="text-[#0F2438]">{settleTarget.beneficiaryName}</strong>
              </p>
              <p>
                <span className="text-[#64748B]">Requested Amount:</span>{' '}
                <strong className="font-mono-num text-[#0D6B57]">{formatINR(settleTarget.amountINR)}</strong>
              </p>
            </div>
            <form onSubmit={handleSubmitSettlementRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">
                  Documented Justification (min 10 characters)
                </label>
                <textarea
                  rows={3}
                  required
                  value={settleReason}
                  onChange={(e) => setSettleReason(e.target.value)}
                  placeholder="Reference signed prior-plan agreement number, payment clearance date, and finance review note..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F2438] text-white hover:bg-[#1B3A57] cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit for Second Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
