import { ShieldAlert, Lock } from 'lucide-react';
import type { BackendPublicStatus } from '../../lib/unilevelApi';

interface StagingModeBannerProps {
  status: BackendPublicStatus | null;
}

export function StagingModeBanner({ status }: StagingModeBannerProps) {
  if (!status || status.realMoneyEnabled) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-5 lg:mx-8 mt-4 rounded-xl border border-[#C9A24B]/60 bg-[#FBF6E6] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[#5E4511]"
    >
      <div className="flex items-start sm:items-center gap-2.5 text-xs">
        <ShieldAlert className="w-4 h-4 text-[#9A6E14] shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">
          <strong className="font-bold tracking-wide text-[#0F2438]">STAGING MODE</strong>
          <span className="mx-2 text-[#9A6E14]" aria-hidden="true">·</span>
          Real-money commission generation and payouts are locked server-side. Synthetic simulations stay isolated from production records.
        </p>
      </div>
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F2438] whitespace-nowrap shrink-0">
        <Lock className="w-3.5 h-3.5 text-[#0D6B57]" />
        <span>
          {status.backendMode === 'firestore-admin' ? 'Admin Firestore' : 'Isolated Staging Store'}
          {status.makerCheckerRequired ? ' · Maker-Checker On' : ''}
        </span>
      </div>
    </div>
  );
}
