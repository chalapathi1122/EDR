import { jsPDF } from 'jspdf';
import { AGENT_MILESTONES, ANTI_LOSS_POLICY_RULES, computeMarginGuard } from './agentRewards';
import {
  MASTERPLAN_PLOTS,
  PROJECT_BLUEPRINT,
  SHOWCASE_PROJECTS,
  type ProjectKey,
} from './catalog';
import { getCashbackBreakdown } from './finance';
import type { Plot, ProgramSettings } from './types';

const BROCHURE_RETURN_PLANS = [
  10000, 50000, 100000, 200000, 500000, 1000000, 1500000, 2500000, 5000000, 10000000,
];

export interface MarketingPdfOptions {
  settings: ProgramSettings;
  selectedProjectKey: ProjectKey | 'all';
  includePlotSummary: boolean;
  includeReturnTable: boolean;
  includeAgentOffers: boolean;
  agentName: string;
  agentPhone: string;
  agentCode: string;
  referralCode?: string;
  customPlots?: Plot[];
}

const COLORS = {
  navy: [15, 36, 56] as [number, number, number],
  navyDeep: [10, 24, 38] as [number, number, number],
  emerald: [13, 107, 87] as [number, number, number],
  emeraldBright: [5, 150, 105] as [number, number, number],
  emeraldSoft: [233, 244, 241] as [number, number, number],
  gold: [201, 162, 75] as [number, number, number],
  goldDark: [142, 106, 30] as [number, number, number],
  goldSoft: [254, 247, 226] as [number, number, number],
  amber: [217, 119, 6] as [number, number, number],
  crimson: [185, 28, 28] as [number, number, number],
  sky: [3, 105, 161] as [number, number, number],
  slate: [71, 85, 105] as [number, number, number],
  border: [212, 222, 230] as [number, number, number],
  surface: [244, 247, 249] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

/** Safe ASCII-friendly INR formatter for standard jsPDF Helvetica font (no missing glyph box for ₹) */
function pdfInr(amount: number, showDecimals = false): string {
  if (!Number.isFinite(amount)) return 'Rs. 0';
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
  return `Rs. ${formatted}`;
}

function pdfCompact(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 10000000) {
    const cr = abs / 10000000;
    return `Rs. ${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  if (abs >= 100000) {
    const l = abs / 100000;
    return `Rs. ${Number.isInteger(l) ? l : l.toFixed(2).replace(/\.?0+$/, '')} L`;
  }
  return pdfInr(amount);
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/assets/aistudio/edr-global-summit-3d-vfx-transparent-4096px_c2e7daa4.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    const imgUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });
      const canvas = document.createElement('canvas');
      const targetW = 360;
      const ratio = img.height / Math.max(1, img.width);
      canvas.width = targetW;
      canvas.height = Math.round(targetW * ratio);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return null;
  }
}

function drawFooter(doc: jsPDF, pageNum: number, totalPages: number, companyName: string, supportPhone: string) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(14, ph - 13, pw - 14, ph - 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.slate);
  doc.text(`${companyName}  |  Advisory Desk: ${supportPhone}  |  HQ: Tirupathi, AP`, 14, ph - 8.5);
  doc.text(`Page ${pageNum} of ${totalPages}`, pw - 14, ph - 8.5, { align: 'right' });
}

function drawSectionHeader(doc: jsPDF, kicker: string, title: string, y: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.emerald);
  doc.text(kicker.toUpperCase(), 14, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...COLORS.navy);
  doc.text(title, 14, y + 6.5);

  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.9);
  doc.line(14, y + 9.2, 46, y + 9.2);
  return y + 14;
}

export async function generateMarketingBrochurePdf(opts: MarketingPdfOptions): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const company = opts.settings.companyName || 'EDR GROUPS PVT LTD';
  const phone = opts.settings.supportPhone || '+91 91602 32405';
  const logoDataUrl = await loadLogoDataUrl();

  const projectsToInclude =
    opts.selectedProjectKey === 'all'
      ? SHOWCASE_PROJECTS
      : SHOWCASE_PROJECTS.filter((p) => p.map3DKey === opts.selectedProjectKey);

  // Total pages calculation
  let totalPages = 1; // Cover
  if (opts.includePlotSummary) totalPages += 1;
  if (opts.includeReturnTable) totalPages += 1;
  if (opts.includeAgentOffers) totalPages += 1;
  let currentPage = 1;

  // =========================================================================
  // PAGE 1 — LUXURY COVER & PERSONALIZED AGENT CARD
  // =========================================================================
  doc.setFillColor(...COLORS.navyDeep);
  doc.rect(0, 0, pw, 128, 'F');

  // Subtle emerald accent diagonal strip at bottom of header block
  doc.setFillColor(...COLORS.emerald);
  doc.rect(0, 124, pw, 4, 'F');
  doc.setFillColor(...COLORS.gold);
  doc.rect(0, 128, pw, 1.8, 'F');

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', 14, 16, 48, 28, undefined, 'FAST');
    } catch {
      // ignore if image encoding fails
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.gold);
  doc.text('OFFICIAL CUSTOMER MARKETING BROCHURE', 14, logoDataUrl ? 56 : 36);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...COLORS.white);
  doc.text(company, 14, logoDataUrl ? 68 : 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(215, 228, 234);
  const subtitle =
    opts.selectedProjectKey === 'all'
      ? 'Clear-Title Plotted Communities · 100 & 200 Plot Layouts · Transparent Pricing'
      : `${projectsToInclude[0].name} · ${projectsToInclude[0].location}`;
  doc.text(subtitle, 14, logoDataUrl ? 77 : 58, { maxWidth: pw - 28 });

  // 4 Hero Trust Stat Boxes inside dark header
  const heroStats = [
    { label: 'APPROVALS', value: 'DTCP · HMDA · TUDA' },
    { label: 'TITLE SAFETY', value: '30-Year EC Clear' },
    { label: 'LAYOUT SCALE', value: '96 to 200 Plots' },
    { label: 'RETURN OPTION', value: `100% in ${opts.settings.payoutMonths} Mo` },
  ];
  const statW = (pw - 28 - 9) / 4;
  heroStats.forEach((st, i) => {
    const x = 14 + i * (statW + 3);
    doc.setFillColor(22, 49, 74);
    doc.roundedRect(x, 93, statW, 20, 2, 2, 'F');
    doc.setDrawColor(...COLORS.gold);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 93, statW, 20, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.gold);
    doc.text(st.label, x + 3.5, 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.white);
    doc.text(st.value, x + 3.5, 107.5);
  });

  // Why Families Choose EDR
  let y = 144;
  y = drawSectionHeader(doc, 'Why Invest With Us', 'Trusted Land Ownership, Made Simple', y);

  const pillars = [
    {
      num: '01',
      title: 'Clear-Title Spot Registration',
      desc: 'Every layout carries verified 30-year encumbrance records (EC), link deeds, and statutory sanction numbers open for legal inspection before booking.',
    },
    {
      num: '02',
      title: 'Ready Infrastructure & Parks',
      desc: '40 ft to 100 ft blacktop/cement avenues, granite corner stones, underground electricity, drainage, overhead water tanks, and landscaped green parks.',
    },
    {
      num: '03',
      title: 'Exact Boundary Transparency',
      desc: 'Standard, Corner (2-Road Splay), and Cross / Odd-Bit plots include individual 4-side foot measurements (North, South, East, West) before deed registration.',
    },
    {
      num: '04',
      title: 'Optional 24-Month 100% Return Plan',
      desc: `Limited-time customer plan: ${opts.settings.coolingMonths} cooling month followed by ${opts.settings.payoutMonths} monthly payouts totaling ${opts.settings.totalReturnPercent}% of eligible purchase amount.`,
    },
  ];

  pillars.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cardW = (pw - 28 - 6) / 2;
    const x = 14 + col * (cardW + 6);
    const cy = y + row * 31;

    doc.setFillColor(...COLORS.surface);
    doc.roundedRect(x, cy, cardW, 27, 2.2, 2.2, 'F');
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, cy, cardW, 27, 2.2, 2.2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.emerald);
    doc.text(`${p.num}.  ${p.title}`, x + 4.5, cy + 7.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.slate);
    doc.text(p.desc, x + 4.5, cy + 13.5, { maxWidth: cardW - 9 });
  });

  // 4-Step Easy Booking Flow
  y += 70;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.navy);
  doc.text('Simple 4-Step Customer Booking Journey', 14, y);
  y += 4;
  const steps = [
    ['Step 1', 'Choose Project & Plot', 'Pick Available plot from 100/200 layout'],
    ['Step 2', 'Free Site Visit', 'Verify roads, park & documents in person'],
    ['Step 3', 'Confirm & Register', 'Transparent sq.ft pricing & spot deed'],
    ['Step 4', 'Track in Portal', 'View payouts, receipts & referral bonus'],
  ];
  const sw = (pw - 28 - 9) / 4;
  steps.forEach((st, i) => {
    const x = 14 + i * (sw + 3);
    doc.setFillColor(...COLORS.emeraldSoft);
    doc.roundedRect(x, y, sw, 20, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.emerald);
    doc.text(st[0].toUpperCase(), x + 3, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(st[1], x + 3, y + 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.slate);
    doc.text(st[2], x + 3, y + 15.2, { maxWidth: sw - 6 });
  });

  // Personalized Agent / Advisor Contact Card (Bottom of Cover)
  const cardY = 247;
  doc.setFillColor(...COLORS.navy);
  doc.roundedRect(14, cardY, pw - 28, 31, 2.5, 2.5, 'F');
  doc.setFillColor(...COLORS.gold);
  doc.rect(14, cardY, 3.2, 31, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.gold);
  doc.text('YOUR AUTHORIZED PROPERTY ADVISOR', 22, cardY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.white);
  doc.text(opts.agentName || 'EDR Advisory Desk', 22, cardY + 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(210, 224, 232);
  doc.text(`Phone: ${opts.agentPhone || phone}   |   HQ: Tirupathi, Andhra Pradesh`, 22, cardY + 21.5);
  doc.text(`Printed on: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 22, cardY + 26.8);

  if (opts.agentCode || opts.referralCode) {
    doc.setFillColor(24, 54, 80);
    doc.roundedRect(pw - 76, cardY + 6, 56, 19, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.gold);
    doc.text(opts.agentCode ? 'AGENT BOOKING CODE' : 'REFERRAL CODE', pw - 48, cardY + 11.5, { align: 'center' });
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.white);
    doc.text(opts.agentCode || opts.referralCode || '', pw - 48, cardY + 18.8, { align: 'center' });
  }

  drawFooter(doc, currentPage, totalPages, company, phone);

  // =========================================================================
  // PAGE 2 — PROJECTS & 100 / 200 PLOT HIERARCHY AVAILABILITY
  // =========================================================================
  if (opts.includePlotSummary) {
    doc.addPage();
    currentPage += 1;

    // Top banner bar
    doc.setFillColor(...COLORS.navy);
    doc.rect(0, 0, pw, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.gold);
    doc.text(`${company}  ·  PROJECTS & PLOT AVAILABILITY`, 14, 10.2);

    let py = drawSectionHeader(
      doc,
      'Project Hierarchy (96 to 200 Plots)',
      'Active Gated Communities & Live Status Snapshot',
      26
    );

    // Table Header
    const colX = [14, 62, 92, 114, 134, 152, 170, 186];
    doc.setFillColor(...COLORS.navy);
    doc.rect(14, py, pw - 28, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.white);
    doc.text('PROJECT & LOCATION', colX[0] + 2, py + 6);
    doc.text('APPROVAL', colX[1] + 1, py + 6);
    doc.text('TOTAL', colX[2] + 1, py + 6);
    doc.text('OPEN', colX[3] + 1, py + 6);
    doc.text('HELD', colX[4] + 1, py + 6);
    doc.text('SOLD', colX[5] + 1, py + 6);
    doc.text('RATE/SFT', colX[6] + 1, py + 6);
    py += 9;

    projectsToInclude.forEach((proj, idx) => {
      const mp = MASTERPLAN_PLOTS[proj.map3DKey];
      const bp = PROJECT_BLUEPRINT[proj.map3DKey];
      const avail = mp.filter((p) => p.status === 'available').length;
      const held = mp.filter((p) => p.status === 'reserved').length;
      const sold = mp.filter((p) => p.status === 'sold').length;

      doc.setFillColor(...(idx % 2 === 0 ? COLORS.white : COLORS.surface));
      doc.rect(14, py, pw - 28, 15, 'F');
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.2);
      doc.line(14, py + 15, pw - 14, py + 15);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...COLORS.navy);
      doc.text(proj.name, colX[0] + 2, py + 5.8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...COLORS.slate);
      doc.text(`${proj.location} · ${proj.totalAcres}`, colX[0] + 2, py + 10.6, { maxWidth: 46 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLORS.slate);
      doc.text(bp.approval, colX[1] + 1, py + 8.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.navy);
      doc.text(`${bp.totalPlots}`, colX[2] + 3, py + 8.5);

      doc.setTextColor(...COLORS.emeraldBright);
      doc.text(`${avail}`, colX[3] + 2, py + 8.5);

      doc.setTextColor(...COLORS.amber);
      doc.text(`${held}`, colX[4] + 2, py + 8.5);

      doc.setTextColor(...COLORS.crimson);
      doc.text(`${sold}`, colX[5] + 2, py + 8.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...COLORS.navy);
      doc.text(proj.pricePerSqFtRange.replace(/₹/g, 'Rs.').replace(' / sq.ft', ''), colX[6] + 1, py + 8.5, { maxWidth: 25 });

      py += 15;
    });

    // Plot Color Legend Strip
    py += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.navy);
    doc.text('Easy Status Color Guide (How to Read Any Layout Map)', 14, py);
    py += 4;
    const legendItems = [
      { label: 'AVAILABLE', sub: 'Open to Book Now', color: COLORS.emeraldBright },
      { label: 'RESERVED', sub: 'On Hold · Token Paid', color: COLORS.amber },
      { label: 'SOLD', sub: 'Allotted · Completed', color: COLORS.crimson },
      { label: 'CROSS / CORNER', sub: 'Special Measurements', color: COLORS.sky },
    ];
    const lw = (pw - 28 - 9) / 4;
    legendItems.forEach((lg, i) => {
      const x = 14 + i * (lw + 3);
      doc.setFillColor(...lg.color);
      doc.roundedRect(x, py, lw, 14, 1.8, 1.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...COLORS.white);
      doc.text(lg.label, x + 3.5, py + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.text(lg.sub, x + 3.5, py + 10.6);
    });

    // Explain Block Hierarchy & Plot Shapes
    py += 23;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.navy);
    doc.text('How Our Plot Hierarchy Is Organized (Example: 100–200 Plot Layout)', 14, py);
    py += 5;

    const focusKey: ProjectKey = opts.selectedProjectKey === 'all' ? 'crestwood_greens' : opts.selectedProjectKey;
    const focusBp = PROJECT_BLUEPRINT[focusKey];
    const focusPlots = MASTERPLAN_PLOTS[focusKey];
    const blocks = ['Block A', 'Block B', 'Block C', 'Block D'] as const;

    const bw = (pw - 28 - 9) / 4;
    blocks.forEach((blk, idx) => {
      const bp = focusPlots.filter((p) => p.block === blk);
      const open = bp.filter((p) => p.status === 'available').length;
      const held = bp.filter((p) => p.status === 'reserved').length;
      const sold = bp.filter((p) => p.status === 'sold').length;
      const x = 14 + idx * (bw + 3);

      doc.setFillColor(...COLORS.surface);
      doc.roundedRect(x, py, bw, 28, 2, 2, 'F');
      doc.setDrawColor(...COLORS.border);
      doc.roundedRect(x, py, bw, 28, 2, 2, 'S');
      doc.setFillColor(...COLORS.navy);
      doc.roundedRect(x, py, bw, 7.5, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.gold);
      doc.text(`${focusBp.blockNames[idx]} (${bp.length})`, x + 3, py + 5.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...COLORS.slate);
      doc.text(`Plots #${bp[0].plotNumber} to #${bp[bp.length - 1].plotNumber}`, x + 3, py + 12.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLORS.emeraldBright);
      doc.text(`Open: ${open}`, x + 3, py + 18.2);
      doc.setTextColor(...COLORS.amber);
      doc.text(`Held: ${held}`, x + 22, py + 18.2);
      doc.setTextColor(...COLORS.crimson);
      doc.text(`Sold: ${sold}`, x + 3, py + 23.6);
    });

    py += 36;
    // Featured inventory sample rows from live Firestore if available, else masterplan preview
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.navy);
    doc.text('Plot Shape & Measurement Guide (Explain to Customer)', 14, py);
    py += 4;
    const shapes = [
      ['Regular Rectangular Plot', 'Equal opposite sides (e.g. 30 ft x 40 ft = 1,200 sft). Ideal for standard villas & duplex homes.'],
      ['Corner Splay Plot (2 Roads)', 'Open on two road sides with a smooth 8-10 ft corner splay for ventilation, parking & higher resale value.'],
      ['Cross / Odd-Bit Plot', 'Irregular 4-side measurements (N, S, E, W). Priced fairly on exact average area minus road splay.'],
    ];
    shapes.forEach((sh) => {
      doc.setFillColor(...COLORS.white);
      doc.roundedRect(14, py, pw - 28, 13, 1.5, 1.5, 'F');
      doc.setDrawColor(...COLORS.border);
      doc.roundedRect(14, py, pw - 28, 13, 1.5, 1.5, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.emerald);
      doc.text(sh[0], 18, py + 5.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLORS.slate);
      doc.text(sh[1], 18, py + 10, { maxWidth: pw - 36 });
      py += 15;
    });

    // Optional live Admin-entered plot highlight note
    if (opts.customPlots && opts.customPlots.length > 0) {
      const availCustom = opts.customPlots.filter((p) => p.status === 'available').length;
      py += 2;
      doc.setFillColor(...COLORS.goldSoft);
      doc.roundedRect(14, py, pw - 28, 12, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.goldDark);
      doc.text(
        `Live Portal Inventory: ${opts.customPlots.length} listed plots (${availCustom} currently Open for immediate booking).`,
        18,
        py + 7.5
      );
    }

    drawFooter(doc, currentPage, totalPages, company, phone);
  }

  // =========================================================================
  // PAGE 3 — TRANSPARENT 24-MONTH RETURN & REFERRAL TABLE
  // =========================================================================
  if (opts.includeReturnTable) {
    doc.addPage();
    currentPage += 1;

    doc.setFillColor(...COLORS.navy);
    doc.rect(0, 0, pw, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.gold);
    doc.text(`${company}  ·  CUSTOMER RETURN & REFERRAL PLAN`, 14, 10.2);

    let ry = drawSectionHeader(
      doc,
      'Transparent Math · No Hidden Fees',
      `Popular Purchase Plans (${opts.settings.coolingMonths} Cooling + ${opts.settings.payoutMonths} Monthly Payouts)`,
      26
    );

    const rows = BROCHURE_RETURN_PLANS;
    // Table Header
    doc.setFillColor(...COLORS.navy);
    doc.rect(14, ry, pw - 28, 9.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.white);
    doc.text('S.NO', 17, ry + 6.2);
    doc.text('PURCHASE AMOUNT', 29, ry + 6.2);
    doc.text('MONTHLY PAYOUT', 75, ry + 6.2);
    doc.text('FINAL MONTH', 110, ry + 6.2);
    doc.text(`TOTAL BACK (${opts.settings.totalReturnPercent}%)`, 139, ry + 6.2);
    doc.text(`${opts.settings.referralL1Rate}% REFERRAL`, 172, ry + 6.2);
    ry += 9.5;

    rows.forEach((amt, idx) => {
      const b = getCashbackBreakdown(
        amt,
        opts.settings.coolingMonths,
        opts.settings.payoutMonths,
        opts.settings.totalReturnPercent,
        opts.settings.referralL1Rate
      );
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.white : COLORS.emeraldSoft));
      doc.rect(14, ry, pw - 28, 10.5, 'F');
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.18);
      doc.line(14, ry + 10.5, pw - 14, ry + 10.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.slate);
      doc.text(String(idx + 1).padStart(2, '0'), 17.5, ry + 6.7);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...COLORS.navy);
      doc.text(pdfInr(amt), 29, ry + 6.7);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...COLORS.emerald);
      doc.text(pdfInr(b.monthlyCashback, true), 75, ry + 6.7);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.slate);
      doc.text(pdfInr(b.finalCashback, true), 110, ry + 6.7);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...COLORS.navy);
      doc.text(pdfInr(b.totalCashback), 139, ry + 6.7);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...COLORS.goldDark);
      doc.text(pdfInr(b.referralBonus2Pct), 172, ry + 6.7);

      ry += 10.5;
    });

    ry += 10;
    // Key Customer FAQs Box
    doc.setFillColor(...COLORS.surface);
    doc.roundedRect(14, ry, pw - 28, 52, 2.5, 2.5, 'F');
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(14, ry, pw - 28, 52, 2.5, 2.5, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.navy);
    doc.text('Quick Answers for Customers', 19, ry + 8);

    const faqs = [
      `• When do payouts start? After ${opts.settings.coolingMonths} cooling month from admin payment verification, payouts run monthly for ${opts.settings.payoutMonths} consecutive months.`,
      `• How do referrals work? Every registered customer & agent gets a Referral Code. Direct referrals earn ${opts.settings.referralL1Rate}% (Level 1) and indirect referrals earn ${opts.settings.referralL2Rate}% (Level 2) on approved plot purchases.`,
      `• Can we inspect documents before paying? Yes. Link deeds, 30-year EC, and layout sanction copies are shared openly during every site visit or video tour.`,
      `• Disclaimer: Return plan figures illustrate the current limited-period promotional offer subject to approved booking terms and written agreement signed with ${company}.`,
    ];
    let fy = ry + 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.slate);
    faqs.forEach((line) => {
      doc.text(line, 19, fy, { maxWidth: pw - 38 });
      fy += 9.5;
    });

    // Referral Callout Card
    ry += 62;
    doc.setFillColor(...COLORS.emerald);
    doc.roundedRect(14, ry, pw - 28, 28, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.white);
    doc.text('Book Your Free Family or NRI Site Visit Today', 20, ry + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(220, 245, 238);
    doc.text(`Call / WhatsApp: ${opts.agentPhone || phone}   |   Ask for ${opts.agentName || 'Property Advisory Desk'}`, 20, ry + 17.5);
    doc.text(`Office: ${company} HQ, Tirupathi, Andhra Pradesh`, 20, ry + 23);

    drawFooter(doc, currentPage, totalPages, company, phone);
  }

  // =========================================================================
  // OPTIONAL PAGE 4 — AGENT-ONLY LIMITED OFFERS & ANTI-LOSS RULES (INTERNAL)
  // =========================================================================
  if (opts.includeAgentOffers) {
    doc.addPage();
    currentPage += 1;

    doc.setFillColor(...COLORS.navyDeep);
    doc.rect(0, 0, pw, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.gold);
    doc.text(`${company}  ·  INTERNAL AGENT PARTNER OFFERS SHEET`, 14, 10.2);

    let ay = drawSectionHeader(
      doc,
      'For Authorized Agents Only · Limited-Time Campaign',
      'Progressive Milestone Gifts (Fresh Verified Business Only)',
      26
    );

    const marginRows = computeMarginGuard(opts.settings, true);

    AGENT_MILESTONES.forEach((m, i) => {
      const mg = marginRows[i];
      doc.setFillColor(...(i % 2 === 0 ? COLORS.surface : COLORS.goldSoft));
      doc.roundedRect(14, ay, pw - 28, 26, 2.2, 2.2, 'F');
      doc.setDrawColor(...COLORS.gold);
      doc.setLineWidth(0.35);
      doc.roundedRect(14, ay, pw - 28, 26, 2.2, 2.2, 'S');

      doc.setFillColor(...COLORS.navy);
      doc.roundedRect(18, ay + 4, 34, 18, 1.8, 1.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...COLORS.gold);
      doc.text(`GOAL ${m.step}`, 35, ay + 10, { align: 'center' });
      doc.setFontSize(9.5);
      doc.setTextColor(...COLORS.white);
      doc.text(pdfCompact(m.freshTarget), 35, ay + 16.8, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...COLORS.navy);
      doc.text(`${m.title} — ${m.rewardHeadline}`, 57, ay + 9.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.slate);
      doc.text(m.rewardDetails, 57, ay + 14.8, { maxWidth: 132 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLORS.emerald);
      doc.text(
        `Cumulative Target: ${pdfCompact(m.cumulativeTarget)}   |   Tier: ${m.minEligibleTier.toUpperCase()} (${mg.baseCommissionRate}%)   |   Capped Gift Budget: ${pdfInr(m.maxBudget)} (${mg.rewardPct}%)`,
        57,
        ay + 21.6
      );

      ay += 30;
    });

    // Tier Rate Strip
    ay += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.navy);
    doc.text('Current Agent Commission Tiers (Configured Live in Admin Settings)', 14, ay);
    ay += 4;
    const tiers = [
      { label: 'SILVER PARTNER', rate: `${opts.settings.silverCommissionRate}%`, sub: 'Entry (Rs. 0 - Rs. 10 L)' },
      { label: 'GOLD PARTNER', rate: `${opts.settings.goldCommissionRate}%`, sub: 'Rs. 10 L+ Verified Sales' },
      { label: 'PLATINUM PARTNER', rate: `${opts.settings.platinumCommissionRate}%`, sub: 'Rs. 35 L+ Verified Sales' },
    ];
    const tw = (pw - 28 - 6) / 3;
    tiers.forEach((t, i) => {
      const x = 14 + i * (tw + 3);
      doc.setFillColor(...(i === 1 ? COLORS.goldSoft : COLORS.surface));
      doc.roundedRect(x, ay, tw, 17, 2, 2, 'F');
      doc.setDrawColor(...COLORS.border);
      doc.roundedRect(x, ay, tw, 17, 2, 2, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.navy);
      doc.text(t.label, x + 4, ay + 6);
      doc.setFontSize(12);
      doc.setTextColor(...COLORS.emerald);
      doc.text(t.rate, x + tw - 4, ay + 8, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLORS.slate);
      doc.text(t.sub, x + 4, ay + 12.6);
    });

    // Anti-Loss Policy Rules Box
    ay += 24;
    doc.setFillColor(...COLORS.surface);
    doc.roundedRect(14, ay, pw - 28, 56, 2.5, 2.5, 'F');
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(14, ay, pw - 28, 56, 2.5, 2.5, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.navy);
    doc.text('Zero-Loss Qualification & Reward Rules', 19, ay + 8);

    let ruleY = ay + 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...COLORS.slate);
    ANTI_LOSS_POLICY_RULES.forEach((rule, idx) => {
      doc.text(`${idx + 1}. ${rule}`, 19, ruleY, { maxWidth: pw - 38 });
      ruleY += 6.7;
    });

    drawFooter(doc, currentPage, totalPages, company, phone);
  }

  const projectSlug =
    opts.selectedProjectKey === 'all' ? 'All_Projects' : opts.selectedProjectKey;
  const filename = `EDR_Marketing_Brochure_${projectSlug}.pdf`;
  doc.save(filename);
  return filename;
}
