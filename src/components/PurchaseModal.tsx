import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatINR, formatINRCompact, normalizeCode } from '../lib/finance';
import { lookupCode, submitPlotPurchase } from '../lib/firestoreService';
import type { PaymentMode, Plot, ProgramSettings, UserProfile } from '../lib/types';

interface PurchaseModalProps {
  customer: UserProfile;
  plot: Plot | null;
  prefillAmount?: number;
  settings: ProgramSettings;
  onClose: () => void;
  onSuccess: () => void;
}

export function PurchaseModal({
  customer,
  plot,
  prefillAmount,
  settings,
  onClose,
  onSuccess,
}: PurchaseModalProps) {
  const clampedPrefill =
    typeof prefillAmount === 'number' && Number.isFinite(prefillAmount)
      ? Math.min(settings.maxInvestment, Math.max(settings.minInvestment, prefillAmount))
      : settings.minInvestment;
  const [customAmount, setCustomAmount] = useState<number>(clampedPrefill);

  useEffect(() => {
    if (typeof prefillAmount === 'number' && Number.isFinite(prefillAmount)) {
      setCustomAmount(Math.min(settings.maxInvestment, Math.max(settings.minInvestment, prefillAmount)));
    }
  }, [prefillAmount, settings.minInvestment, settings.maxInvestment]);
  const [customLabel, setCustomLabel] = useState('Custom Plot Allocation');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('rtgs_neft');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [agentCode, setAgentCode] = useState('');
  const [agentPreview, setAgentPreview] = useState<string | null>(null);
  const [referralCode, setReferralCode] = useState(customer.referredByCode || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = plot ? plot.price : customAmount;

  const verifyAgentCode = async () => {
    const clean = normalizeCode(agentCode);
    if (!clean) {
      setAgentPreview(null);
      return;
    }
    try {
      const entry = await lookupCode(clean);
      if (entry && entry.type === 'agent') {
        setAgentPreview(`Verified agent · ${entry.displayName} (${entry.commissionTier || 'silver'})`);
      } else {
        setAgentPreview('Agent code not found.');
      }
    } catch {
      setAgentPreview('Could not verify agent code.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (amount < settings.minInvestment || amount > settings.maxInvestment) {
      setError(
        `Amount must be between ${formatINR(settings.minInvestment)} and ${formatINR(settings.maxInvestment)}.`
      );
      return;
    }
    if (paymentReference.trim().length < 4) {
      setError('Please enter your UTR / payment transaction reference.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPlotPurchase({
        customer,
        plot,
        customAmount: amount,
        customLabel,
        paymentMode,
        paymentReference,
        paymentDate,
        agentCodeInput: agentCode,
        referralCodeInput: customer.referredByUid ? undefined : referralCode,
        notes,
        settings,
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit plot purchase.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071321]/72 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#DCE3EA] rounded-2xl max-w-2xl w-full my-8 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-7 py-5 bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D5244] border-b-2 border-[#C9A24B] text-white sticky top-0 z-10">
          <div>
            <p className="text-xs font-semibold text-[#E8C675] mb-1">Plot Purchase Request</p>
            <h2 className="font-display text-2xl font-semibold text-white">
              {plot ? `${plot.plotNumber} · ${plot.projectName}` : 'Custom Plot Allocation'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#CBD5E1] hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-7 space-y-6">
          {/* Summary strip */}
          <div className="grid sm:grid-cols-3 gap-3.5 p-4 rounded-xl bg-[#F4F6F5]">
            <div>
              <p className="text-xs text-[#51615D]">Purchase Value</p>
              <p className="font-mono-num text-lg font-semibold text-[#0F1D1B]">
                {formatINR(amount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#51615D]">Cooling Period</p>
              <p className="font-mono-num text-lg font-semibold text-[#A67C23]">
                {settings.coolingMonths} Month (₹0)
              </p>
            </div>
            <div>
              <p className="text-xs text-[#51615D]">Monthly Cashback (×{settings.payoutMonths})</p>
              <p className="font-mono-num text-lg font-semibold text-[#0D6B57]">
                {formatINR(amount / (settings.payoutMonths || 24), true)}
              </p>
            </div>
          </div>

          {!plot && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#111C1A] mb-1.5">
                  Plot Purchase Amount (₹10,000 – ₹10 Cr)
                </label>
                <input
                  type="number"
                  required
                  min={settings.minInvestment}
                  max={settings.maxInvestment}
                  step={10000}
                  value={customAmount}
                  onChange={(e) => setCustomAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
                />
                <p className="text-[11px] text-[#4A5754] mt-1">{formatINRCompact(customAmount)}</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111C1A] mb-1.5">
                  Preferred Project / Label
                </label>
                <input
                  type="text"
                  required
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Company Bank / UPI Details */}
          <div className="p-4 border border-[#E2E6E4] bg-[#F8F9FA] text-xs space-y-1.5">
            <p className="font-semibold text-[#111C1A] mb-2">EDR GROUPS PVT LTD Escrow Payment Details</p>
            {settings.accountNumber || settings.upiId ? (
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#4A5754]">
                <p>Bank: <span className="text-[#111C1A] font-medium">{settings.bankName || '—'}</span></p>
                <p>Beneficiary: <span className="text-[#111C1A] font-medium">{settings.accountName || settings.companyName}</span></p>
                <p>Account No: <span className="font-mono-num text-[#111C1A] font-medium">{settings.accountNumber || '—'}</span></p>
                <p>IFSC: <span className="font-mono-num text-[#111C1A] font-medium">{settings.ifscCode || '—'}</span></p>
                {settings.upiId && (
                  <p className="sm:col-span-2">UPI ID: <span className="font-mono-num text-[#111C1A] font-medium">{settings.upiId}</span></p>
                )}
              </div>
            ) : (
              <p className="text-[#4A5754] leading-relaxed">
                Escrow bank and UPI instructions are provided by the administrator. Please call{' '}
                <a href={`tel:${(settings.supportPhone || '+919160232405').replace(/[^+\d]/g, '')}`} className="font-mono-num font-semibold text-[#0D6B57] hover:underline">
                  {settings.supportPhone || '+91 91602 32405'}
                </a>{' '}
                to confirm payment details before transferring.
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#111C1A] mb-1.5">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2.5 text-sm border border-[#D4DBD7] bg-white focus:border-[#0F5C4D] focus:outline-none"
              >
                <option value="rtgs_neft">RTGS / NEFT</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111C1A] mb-1.5">
                UTR / Transaction Reference
              </label>
              <input
                type="text"
                required
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="UTR / IMPS / Cheque No."
                className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111C1A] mb-1.5">Payment Date</label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono-num border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#111C1A] mb-1.5">
                Agent Booking Code (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={agentCode}
                  onChange={(e) => setAgentCode(e.target.value.toUpperCase())}
                  placeholder="EDR-A-XXXXXX"
                  className="flex-1 px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={verifyAgentCode}
                  className="px-3 py-2 text-xs font-medium border border-[#D4DBD7] hover:border-[#0F5C4D] cursor-pointer whitespace-nowrap"
                >
                  Check
                </button>
              </div>
              {agentPreview && <p className="text-[11px] text-[#0F5C4D] mt-1">{agentPreview}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111C1A] mb-1.5">
                Referral Code (Optional)
              </label>
              <input
                type="text"
                value={referralCode}
                disabled={Boolean(customer.referredByUid)}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="EDR-R-XXXXXX"
                className="w-full px-3 py-2 text-sm font-mono-num uppercase border border-[#D4DBD7] disabled:bg-[#F1F3F2] focus:border-[#0F5C4D] focus:outline-none"
              />
              {customer.referredByUid && (
                <p className="text-[11px] text-[#4A5754] mt-1">Linked to your account referrer.</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111C1A] mb-1.5">Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Registration preferences or payout bank notes..."
              className="w-full px-3.5 py-2 text-sm border border-[#D4DBD7] focus:border-[#0F5C4D] focus:outline-none resize-none"
            />
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2E6E4]">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-medium border border-[#D4DBD7] text-[#111C1A] hover:bg-[#F8F9FA] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-medium text-white bg-[#0F5C4D] hover:bg-[#0B473B] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Purchase Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
