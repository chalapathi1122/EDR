import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Gift,
  Layers,
  Loader2,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MASTERPLAN_PLOTS,
  PROJECT_BLUEPRINT,
  SHOWCASE_PROJECTS,
  type ProjectKey,
} from '../lib/catalog';
import { formatINRCompact } from '../lib/finance';
import { generateMarketingBrochurePdf } from '../lib/marketingPdf';
import type { Plot, ProgramSettings, UserProfile } from '../lib/types';

interface MarketingBrochureModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  settings: ProgramSettings;
  plots?: Plot[];
  allowAgentOffersPage?: boolean;
  defaultIncludeAgentOffers?: boolean;
}

export function MarketingBrochureModal({
  open,
  onClose,
  profile,
  settings,
  plots,
  allowAgentOffersPage = true,
  defaultIncludeAgentOffers = false,
}: MarketingBrochureModalProps) {
  const [selectedProjectKey, setSelectedProjectKey] = useState<ProjectKey | 'all'>('all');
  const [includePlotSummary, setIncludePlotSummary] = useState(true);
  const [includeReturnTable, setIncludeReturnTable] = useState(true);
  const [includeAgentOffers, setIncludeAgentOffers] = useState(defaultIncludeAgentOffers);
  const [agentName, setAgentName] = useState(profile.fullName || 'EDR Advisory Desk');
  const [agentPhone, setAgentPhone] = useState(profile.phone || settings.supportPhone || '+91 91602 32405');
  const [agentCode, setAgentCode] = useState(profile.agentCode || '');
  const [generating, setGenerating] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAgentName(profile.fullName || 'EDR Advisory Desk');
    setAgentPhone(profile.phone || settings.supportPhone || '+91 91602 32405');
    setAgentCode(profile.agentCode || '');
    setDownloadedFile(null);
    setErrorMsg(null);
  }, [open, profile, settings.supportPhone]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pageCount =
    1 +
    (includePlotSummary ? 1 : 0) +
    (includeReturnTable ? 1 : 0) +
    (allowAgentOffersPage && includeAgentOffers ? 1 : 0);

  const previewProjects =
    selectedProjectKey === 'all'
      ? SHOWCASE_PROJECTS
      : SHOWCASE_PROJECTS.filter((p) => p.map3DKey === selectedProjectKey);

  const totalOpenPlots = previewProjects.reduce(
    (sum, p) => sum + MASTERPLAN_PLOTS[p.map3DKey].filter((m) => m.status === 'available').length,
    0
  );
  const totalPlots = previewProjects.reduce(
    (sum, p) => sum + PROJECT_BLUEPRINT[p.map3DKey].totalPlots,
    0
  );

  const handleDownloadPdf = async () => {
    setGenerating(true);
    setErrorMsg(null);
    setDownloadedFile(null);
    try {
      const file = await generateMarketingBrochurePdf({
        settings,
        selectedProjectKey,
        includePlotSummary,
        includeReturnTable,
        includeAgentOffers: allowAgentOffersPage && includeAgentOffers,
        agentName: agentName.trim() || 'EDR Advisory Desk',
        agentPhone: agentPhone.trim() || settings.supportPhone || '+91 91602 32405',
        agentCode: agentCode.trim(),
        referralCode: profile.referralCode,
        customPlots: plots,
      });
      setDownloadedFile(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate PDF brochure.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071321]/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Download Printable Marketing Brochure PDF"
    >
      <div className="bg-white rounded-2xl border border-[#CBD5E1] shadow-2xl max-w-4xl w-full my-6 overflow-hidden">
        {/* Luxury Gradient Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#0F2438] via-[#12334D] to-[#0D6B57] border-b-2 border-[#C9A24B] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#DFB457]/20 border border-[#DFB457]/50 flex items-center justify-center text-[#F0D284] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#E8C675]">
                Print-Ready A4 PDF Generator
              </p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Marketing Brochure PDF ({pageCount} {pageCount === 1 ? 'Page' : 'Pages'})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brochure generator"
            className="p-2 rounded-lg text-[#CBD5E1] hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-0">
          {/* Left: Brochure Settings */}
          <div className="lg:col-span-5 p-6 bg-[#F8FAFC] border-b lg:border-b-0 lg:border-r border-[#E2E8EE] space-y-5">
            <div>
              <label className="block text-xs font-bold text-[#0F2438] mb-1.5">
                Choose Project Coverage
              </label>
              <select
                value={selectedProjectKey}
                onChange={(e) => setSelectedProjectKey(e.target.value as ProjectKey | 'all')}
                className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-[#CBD5E1] bg-white text-[#0F2438] focus:border-[#0D6B57] focus:outline-none"
              >
                <option value="all">All Active Projects ({SHOWCASE_PROJECTS.length} Communities)</option>
                {SHOWCASE_PROJECTS.map((p) => (
                  <option key={p.id} value={p.map3DKey}>
                    {p.name} ({PROJECT_BLUEPRINT[p.map3DKey].totalPlots} Plots)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#0F2438]">Pages to Include</p>
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#DCE5E1] cursor-pointer hover:border-[#0D6B57] transition-colors">
                <input
                  type="checkbox"
                  checked={includePlotSummary}
                  onChange={(e) => setIncludePlotSummary(e.target.checked)}
                  className="mt-0.5 accent-[#0D6B57]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#0F2438] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#0D6B57]" />
                    Projects &amp; Plot Availability
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Shows Available / Reserved / Sold counts &amp; Block A–D hierarchy.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#DCE5E1] cursor-pointer hover:border-[#0D6B57] transition-colors">
                <input
                  type="checkbox"
                  checked={includeReturnTable}
                  onChange={(e) => setIncludeReturnTable(e.target.checked)}
                  className="mt-0.5 accent-[#0D6B57]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#0F2438] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
                    24-Month Return &amp; Referral Table
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    10 easy-to-explain payout examples (₹10K to ₹5 Cr) &amp; FAQ.
                  </p>
                </div>
              </label>

              {allowAgentOffersPage && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] cursor-pointer hover:border-[#B45309] transition-colors">
                  <input
                    type="checkbox"
                    checked={includeAgentOffers}
                    onChange={(e) => setIncludeAgentOffers(e.target.checked)}
                    className="mt-0.5 accent-[#B45309]"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#92400E] inline-flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#B45309]" />
                      Agent-Only Limited Offers (Internal)
                    </p>
                    <p className="text-[11px] text-[#92400E]/80">
                      Keep OFF when printing for buyers. Turn ON for agent team meetings.
                    </p>
                  </div>
                </label>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E2E8EE]">
              <p className="text-xs font-bold text-[#0F2438]">Personalize Contact Card</p>
              <div>
                <label className="block text-[11px] text-[#64748B] mb-1">Advisor / Agent Name</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0D6B57] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={agentPhone}
                    onChange={(e) => setAgentPhone(e.target.value)}
                    placeholder="+91..."
                    className="w-full px-3 py-1.5 text-xs font-mono-num rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">Agent / Ref Code</label>
                  <input
                    type="text"
                    value={agentCode}
                    onChange={(e) => setAgentCode(e.target.value.toUpperCase())}
                    placeholder={profile.referralCode}
                    className="w-full px-3 py-1.5 text-xs font-mono-num uppercase rounded-lg border border-[#CBD5E1] bg-white focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Mini Preview of Cover & Download Actions */}
          <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Cover Sheet Preview
                </p>
                <span className="text-[11px] font-semibold text-[#0D6B57]">
                  A4 Print-Ready · {totalOpenPlots} of {totalPlots} Plots Open
                </span>
              </div>

              <div className="rounded-xl overflow-hidden border border-[#CBD5E1] shadow-md bg-white">
                <div className="p-5 bg-gradient-to-br from-[#0B1826] via-[#0F2438] to-[#0D5244] text-white border-b-4 border-[#C9A24B]">
                  <p className="text-[9.5px] font-bold tracking-[0.16em] text-[#E8C675] uppercase">
                    Official Customer Marketing Brochure
                  </p>
                  <h3 className="font-display text-xl font-bold mt-1">{settings.companyName}</h3>
                  <p className="text-xs text-[#CBD5E1] mt-1">
                    {selectedProjectKey === 'all'
                      ? 'Clear-Title Gated Layouts · 96 to 200 Plots per Community'
                      : `${previewProjects[0].name} · ${previewProjects[0].location}`}
                  </p>
                  <div className="grid grid-cols-3 gap-2 mt-4">
                    <div className="rounded-lg bg-white/10 p-2 text-[10px]">
                      <p className="text-[#E8C675] font-semibold">Projects</p>
                      <p className="font-bold text-white mt-0.5">{previewProjects.length} Active</p>
                    </div>
                    <div className="rounded-lg bg-white/10 p-2 text-[10px]">
                      <p className="text-[#E8C675] font-semibold">Return Plan</p>
                      <p className="font-bold text-white mt-0.5">
                        {settings.totalReturnPercent}% / {settings.payoutMonths} Mo
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/10 p-2 text-[10px]">
                      <p className="text-[#E8C675] font-semibold">Min Entry</p>
                      <p className="font-bold text-white mt-0.5 font-mono-num">
                        {formatINRCompact(settings.minInvestment)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F2438]">
                    <span>Included in this PDF:</span>
                    <span className="text-[#0D6B57] font-mono-num">{pageCount} A4 pages</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569]">
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8EE] px-2.5 py-1.5">
                      1. Brand Cover &amp; Advisor Card
                    </div>
                    {includePlotSummary && (
                      <div className="rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1.5 text-[#065F46] font-medium">
                        2. Plot Hierarchy &amp; Status
                      </div>
                    )}
                    {includeReturnTable && (
                      <div className="rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] px-2.5 py-1.5 text-[#0369A1] font-medium">
                        3. 24-Mo Return Comparison
                      </div>
                    )}
                    {allowAgentOffersPage && includeAgentOffers && (
                      <div className="rounded-lg bg-[#FFFBEB] border border-[#FCD34D] px-2.5 py-1.5 text-[#92400E] font-medium">
                        4. Agent Offers (Internal)
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg bg-[#0F2438] text-white px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate">
                      <strong className="text-[#E8C675]">{agentName || 'Advisor'}</strong> · {agentPhone}
                    </span>
                    {(agentCode || profile.referralCode) && (
                      <span className="font-mono-num font-bold text-[#6EE7B7] shrink-0">
                        {agentCode || profile.referralCode}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {downloadedFile && (
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] text-xs font-medium text-[#065F46] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
                  <span>
                    Downloaded <strong>{downloadedFile}</strong>. Ready to print on A4 paper or share via WhatsApp!
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-[#E2E8EE]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#0F2438]/30 text-[#0F2438] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Page
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold edr-btn-gold cursor-pointer disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {generating ? 'Building PDF...' : 'Download Brochure PDF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
