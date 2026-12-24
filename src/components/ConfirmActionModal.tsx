import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, X } from 'lucide-react';

export type ConfirmTone = 'danger' | 'warning' | 'success' | 'info';

export interface ConfirmActionConfig {
  title: string;
  description: string;
  targetLabel?: string;
  previousValue?: string;
  newValue?: string;
  confirmLabel: string;
  tone: ConfirmTone;
  reasonPlaceholder?: string;
  requireReason?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}

interface ConfirmActionModalProps {
  config: ConfirmActionConfig | null;
  onClose: () => void;
}

const TONE_STYLES: Record<
  ConfirmTone,
  {
    headerBg: string;
    iconBg: string;
    icon: typeof AlertTriangle;
    confirmBtn: string;
    badge: string;
  }
> = {
  danger: {
    headerBg: 'bg-gradient-to-r from-[#7F1D1D] to-[#B91C1C]',
    iconBg: 'bg-white/15 text-[#FECACA]',
    icon: ShieldAlert,
    confirmBtn: 'bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-[0_8px_18px_-8px_rgba(220,38,38,0.65)]',
    badge: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]',
  },
  warning: {
    headerBg: 'bg-gradient-to-r from-[#0F2438] via-[#1C3246] to-[#8E6A1E]',
    iconBg: 'bg-white/15 text-[#F6DC97]',
    icon: AlertTriangle,
    confirmBtn: 'edr-btn-gold',
    badge: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  success: {
    headerBg: 'bg-gradient-to-r from-[#0F2438] to-[#0D6B57]',
    iconBg: 'bg-white/15 text-[#8EE2CE]',
    icon: CheckCircle2,
    confirmBtn: 'bg-[#0D6B57] hover:bg-[#095243] text-white shadow-[0_8px_18px_-8px_rgba(13,107,87,0.65)]',
    badge: 'bg-[#DCFCE7] text-[#0D6B57] border-[#86EFAC]',
  },
  info: {
    headerBg: 'bg-gradient-to-r from-[#0F2438] to-[#1E3A5F]',
    iconBg: 'bg-white/15 text-[#BAE6FD]',
    icon: AlertTriangle,
    confirmBtn: 'edr-btn-primary',
    badge: 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]',
  },
};

export function ConfirmActionModal({ config, onClose }: ConfirmActionModalProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setReason('');
    setLocalError(null);
    setBusy(false);
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, busy, onClose]);

  if (!config) return null;

  const tone = TONE_STYLES[config.tone];
  const Icon = tone.icon;

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (config.requireReason && trimmed.length < 3) {
      setLocalError('Please enter a short reason (at least 3 characters) for audit history.');
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      await config.onConfirm(trimmed);
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to complete this action.');
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071321]/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={config.title}
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl overflow-hidden border border-[#DCE3EA] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`${tone.headerBg} text-white px-6 py-5 flex items-start justify-between gap-3`}>
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.iconBg}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold leading-tight">{config.title}</h3>
              {config.targetLabel && (
                <p className="text-xs text-white/85 mt-1 font-medium">{config.targetLabel}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close confirmation"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-[#334155] leading-relaxed">{config.description}</p>

          {(config.previousValue || config.newValue) && (
            <div className="rounded-xl bg-[#F4F6F8] border border-[#DCE3EA] p-3 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold">Before</p>
                <p className="font-semibold text-[#334155] truncate">{config.previousValue || '—'}</p>
              </div>
              <span className="text-[#94A3B8] font-bold">→</span>
              <div className="min-w-0 text-right">
                <p className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold">After</p>
                <span className={`inline-flex px-2 py-0.5 rounded-md border font-semibold ${tone.badge}`}>
                  {config.newValue || '—'}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F2438] mb-1.5">
              Audit Note / Reason {config.requireReason ? <span className="text-[#DC2626]">*</span> : <span className="text-[#64748B] font-normal">(optional)</span>}
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={config.reasonPlaceholder || 'Recorded permanently in Audit History with your name & timestamp...'}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] focus:border-[#0D6B57] focus:outline-none resize-none"
              maxLength={300}
            />
          </div>

          {localError && (
            <p className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl px-3 py-2">
              {localError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8EE]">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirm()}
              className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 transition-all ${tone.confirmBtn}`}
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {busy ? 'Applying...' : config.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
