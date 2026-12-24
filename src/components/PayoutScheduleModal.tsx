import { useEffect, useState } from 'react';
import { Check, Download, X } from 'lucide-react';
import {
  exportToCsv,
  formatDateLabel,
  formatINR,
  statusBadgeClass,
  statusLabel,
} from '../lib/finance';
import {
  adminMarkPayoutStatus,
  fetchPayoutsForPurchase,
} from '../lib/firestoreService';
import type { PayoutInstallment, Purchase } from '../lib/types';

interface PayoutScheduleModalProps {
  purchase: Purchase;
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export function PayoutScheduleModal({
  purchase,
  isAdmin,
  onClose,
  onUpdated,
}: PayoutScheduleModalProps) {
  const [installments, setInstallments] = useState<PayoutInstallment[]>([]);
  const [loading, setLoading] = useState(true);
  const [utrDrafts, setUtrDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = async () => {
    setLoading(true);
    try {
      const rows = await fetchPayoutsForPurchase(purchase.id);
      setInstallments(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payout schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSchedule();
  }, [purchase.id]);

  const handleMarkPaid = async (row: PayoutInstallment) => {
    const utr = (utrDrafts[row.id] || '').trim();
    if (utr.length < 3) {
      setError('Please enter a UTR / transfer reference before marking as paid.');
      return;
    }
    setError(null);
    setBusyId(row.id);
    try {
      const currentPaidCount = installments.filter((r) => r.status === 'paid').length;
      await adminMarkPayoutStatus({
        purchase,
        installment: row,
        status: 'paid',
        utrReference: utr,
        currentPaidCount,
      });
      await loadSchedule();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update payout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `EDR_Schedule_${purchase.purchaseCode}.csv`,
      ['Month', 'Due Month', 'Due Date', 'Amount (INR)', 'Status', 'UTR Reference', 'Paid At'],
      installments.map((r) => [
        r.monthNumber,
        r.dueMonthLabel,
        r.dueDateIso,
        r.amount,
        statusLabel(r.status),
        r.utrReference || '',
        r.paidAt || '',
      ])
    );
  };

  const livePaidRows = installments.filter((r) => r.status === 'paid');
  const liveMonthsPaid = installments.length > 0 ? livePaidRows.length : purchase.monthsPaid;
  const liveTotalPaidOut =
    installments.length > 0
      ? Number(livePaidRows.reduce((s, r) => s + r.amount, 0).toFixed(2))
      : purchase.totalPaidOut;

  const recoveryPct =
    purchase.totalReturnTarget > 0
      ? Math.min(100, Math.round((liveTotalPaidOut / purchase.totalReturnTarget) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#0A1615]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E2E8E5] rounded-2xl max-w-4xl w-full my-8 max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-7 py-5 border-b border-[#E2E8E5]">
          <div>
            <p className="text-xs font-mono-num font-semibold text-[#0D6B57] mb-1">
              {purchase.purchaseCode} · {statusLabel(purchase.status)}
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#0F1D1B]">
              {purchase.plotLabel}
            </h2>
            <p className="text-xs text-[#51615D] mt-1">
              Customer: {purchase.customerName} · Approved: {formatDateLabel(purchase.approvedAt)} ·
              Cooling Ends: {formatDateLabel(purchase.coolingEndsAt)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {installments.length > 0 && (
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#DCE5E1] hover:border-[#0D6B57] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 rounded-lg text-[#51615D] hover:bg-[#F4F6F5] hover:text-[#0F1D1B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 border-b border-[#E2E8E5] bg-[#F8FAF9]">
          <div className="rounded-xl bg-white p-3.5 border border-[#EBF0EE]">
            <p className="text-[11px] text-[#51615D]">Principal Amount</p>
            <p className="font-mono-num text-base font-semibold text-[#0F1D1B] mt-0.5">{formatINR(purchase.amount)}</p>
          </div>
          <div className="rounded-xl bg-white p-3.5 border border-[#EBF0EE]">
            <p className="text-[11px] text-[#51615D]">Monthly Return</p>
            <p className="font-mono-num text-base font-semibold text-[#0D6B57] mt-0.5">{formatINR(purchase.monthlyPayout, true)}</p>
          </div>
          <div className="rounded-xl bg-white p-3.5 border border-[#EBF0EE]">
            <p className="text-[11px] text-[#51615D]">Total Paid Out</p>
            <p className="font-mono-num text-base font-semibold text-[#0F1D1B] mt-0.5">{formatINR(liveTotalPaidOut, true)}</p>
          </div>
          <div className="rounded-xl bg-white p-3.5 border border-[#EBF0EE]">
            <p className="text-[11px] text-[#51615D]">Progress</p>
            <p className="font-mono-num text-base font-semibold text-[#0F1D1B] mt-0.5">
              {liveMonthsPaid}/{purchase.payoutMonths} ({recoveryPct}%)
            </p>
          </div>
        </div>

        {error && (
          <div className="px-7 py-3 bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium border-b border-[#FECACA]">
            {error}
          </div>
        )}

        <div className="overflow-auto flex-1">
          {loading ? (
            <div className="p-10 text-center text-sm text-[#4A5754]">
              Loading {purchase.coolingMonths + purchase.payoutMonths}-month payout schedule...
            </div>
          ) : installments.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#4A5754]">
              {purchase.status === 'pending'
                ? 'Schedule will be generated automatically once an administrator approves this purchase.'
                : 'No payout rows found for this purchase.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-white border-b border-[#E2E6E4] text-xs font-medium text-[#4A5754]">
                <tr>
                  <th className="py-3 px-5">Mo.</th>
                  <th className="py-3 px-4">Due Month</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">UTR / Reference</th>
                  {isAdmin && <th className="py-3 px-5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E4]">
                {installments.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8F9FA]/70">
                    <td className="py-3 px-5 font-mono-num font-medium text-[#111C1A]">{row.monthNumber}</td>
                    <td className="py-3 px-4 font-mono-num text-[#4A5754]">
                      {row.dueMonthLabel}
                      <span className="block text-[11px] text-[#788581]">{row.dueDateIso}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-[#111C1A]">
                      {row.status === 'cooling' ? '₹0.00' : formatINR(row.amount, true)}
                    </td>
                    <td className={`py-3 px-4 text-xs ${statusBadgeClass(row.status)}`}>
                      {statusLabel(row.status)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#4A5754]">
                      {row.status === 'paid' ? (
                        <span>{row.utrReference || 'Paid'}</span>
                      ) : row.status === 'cooling' ? (
                        <span className="text-[#9A6300]">Lock-in / Registration</span>
                      ) : isAdmin ? (
                        <input
                          type="text"
                          placeholder="Enter UTR ref"
                          value={utrDrafts[row.id] || ''}
                          onChange={(e) =>
                            setUtrDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                          }
                          className="w-36 px-2.5 py-1 text-xs font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
                        />
                      ) : (
                        <span>Pending</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-5 text-right">
                        {row.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 text-xs text-[#0F5C4D]">
                            <Check className="w-3.5 h-3.5" /> Disbursed
                          </span>
                        ) : row.status === 'cooling' ? (
                          <span className="text-xs text-[#788581]">—</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => handleMarkPaid(row)}
                            className="px-3 py-1.5 text-xs font-medium bg-[#0F5C4D] hover:bg-[#0B473B] text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {busyId === row.id ? 'Saving...' : 'Mark Paid'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
