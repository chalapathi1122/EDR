import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Compass,
  FileText,
  Layers,
  List,
  MapPin,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MASTERPLAN_PLOTS,
  PROJECT_BLUEPRINT,
  SHOWCASE_PROJECTS,
  type MasterplanPlot,
  type ProjectKey,
  type ShowcaseProject,
} from '../lib/catalog';
import { formatINR, formatINRCompact, getCashbackBreakdown } from '../lib/finance';
import { EdrLogo } from './EdrLogo';
import { PlotSketchSVG } from './PlotSketchSVG';

interface PlotMasterplan3DProps {
  selectedProjectKey: ProjectKey;
  onChangeProject: (key: ProjectKey) => void;
  onBookPlotAmount: (amount: number, plotLabel: string) => void;
  onOpenProjectDetails?: (project: ShowcaseProject) => void;
  referralRate: number;
}

type FacingFilter = 'all' | 'East' | 'North' | 'West' | 'South' | 'Corner';
type StatusFilter = 'all' | 'available' | 'reserved' | 'sold';
type ShapeFilter = 'all' | 'regular' | 'corner-splay' | 'cross-odd';
type BlockFilter = 'all' | 'Block A' | 'Block B' | 'Block C' | 'Block D';

const GRID_COLS_CLASS: Record<8 | 9 | 10, string> = {
  8: 'grid-cols-8',
  9: 'grid-cols-9',
  10: 'grid-cols-10',
};

export function PlotMasterplan3D({
  selectedProjectKey,
  onChangeProject,
  onBookPlotAmount,
  onOpenProjectDetails,
  referralRate,
}: PlotMasterplan3DProps) {
  const allPlots = MASTERPLAN_PLOTS[selectedProjectKey];
  const blueprint = PROJECT_BLUEPRINT[selectedProjectKey];
  const project =
    SHOWCASE_PROJECTS.find((p) => p.map3DKey === selectedProjectKey) || SHOWCASE_PROJECTS[0];

  const [hoveredPlot, setHoveredPlot] = useState<MasterplanPlot | null>(null);
  const [lockedPlot, setLockedPlot] = useState<MasterplanPlot>(allPlots[0]);
  const [facingFilter, setFacingFilter] = useState<FacingFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [shapeFilter, setShapeFilter] = useState<ShapeFilter>('all');
  const [blockFilter, setBlockFilter] = useState<BlockFilter>('all');
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({
    'Block A': true,
    'Block B': false,
    'Block C': false,
    'Block D': false,
  });
  const [searchNum, setSearchNum] = useState('');
  const [brochureModalPlot, setBrochureModalPlot] = useState<MasterplanPlot | null>(null);

  // Default to flat Brochure Sheet for effortless customer readability; List & 3D Tilt are 1 click away!
  const [viewMode, setViewMode] = useState<'flat' | 'list' | '3d'>('flat');
  const [rotateX, setRotateX] = useState(0);
  const [rotateZ, setRotateZ] = useState(0);
  const [zoom, setZoom] = useState(1);
  const dragStart = useRef<{ x: number; y: number; rx: number; rz: number } | null>(null);

  useEffect(() => {
    setHoveredPlot(null);
    setLockedPlot(MASTERPLAN_PLOTS[selectedProjectKey][0]);
    setSearchNum('');
    setBlockFilter('all');
  }, [selectedProjectKey]);

  const activePlot =
    hoveredPlot ||
    (lockedPlot.projectKey === selectedProjectKey ? lockedPlot : allPlots[0]);

  const cashback = getCashbackBreakdown(activePlot.totalCost, 1, 24, 100, referralRate);

  const stats = useMemo(() => {
    return {
      total: allPlots.length,
      available: allPlots.filter((p) => p.status === 'available').length,
      reserved: allPlots.filter((p) => p.status === 'reserved').length,
      sold: allPlots.filter((p) => p.status === 'sold').length,
      regular: allPlots.filter((p) => p.plotShape === 'regular').length,
      corner: allPlots.filter((p) => p.plotShape === 'corner-splay').length,
      cross: allPlots.filter((p) => p.plotShape === 'cross-odd').length,
    };
  }, [allPlots]);

  const hasActiveFilter =
    searchNum.trim() !== '' ||
    facingFilter !== 'all' ||
    statusFilter !== 'all' ||
    shapeFilter !== 'all' ||
    blockFilter !== 'all';

  const matchesFilter = (plot: MasterplanPlot) => {
    const q = searchNum.trim();
    if (q && plot.displayCode !== q && !plot.displayCode.startsWith(q)) return false;
    if (blockFilter !== 'all' && plot.block !== blockFilter) return false;
    if (statusFilter !== 'all' && plot.status !== statusFilter) return false;
    if (shapeFilter !== 'all' && plot.plotShape !== shapeFilter) return false;
    if (facingFilter === 'Corner' && !plot.corner) return false;
    if (facingFilter !== 'all' && facingFilter !== 'Corner' && !plot.facing.includes(facingFilter)) {
      return false;
    }
    return true;
  };

  const resetFilters = () => {
    setFacingFilter('all');
    setStatusFilter('all');
    setShapeFilter('all');
    setBlockFilter('all');
    setSearchNum('');
  };

  const blockA = allPlots.filter((p) => p.block === 'Block A');
  const blockB = allPlots.filter((p) => p.block === 'Block B');
  const blockC = allPlots.filter((p) => p.block === 'Block C');
  const blockD = allPlots.filter((p) => p.block === 'Block D');

  const handleProjectSwitch = (key: ProjectKey) => {
    onChangeProject(key);
    setHoveredPlot(null);
    setLockedPlot(MASTERPLAN_PLOTS[key][0]);
    resetFilters();
  };

  const handleSearch = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    setSearchNum(cleaned);
    const exact = allPlots.find((p) => p.displayCode === cleaned);
    if (exact) {
      setLockedPlot(exact);
    }
  };

  const switchViewMode = (mode: 'flat' | 'list' | '3d') => {
    setViewMode(mode);
    if (mode === '3d') {
      setRotateX(42);
      setRotateZ(-8);
    } else {
      setRotateX(0);
      setRotateZ(0);
    }
  };

  const blockGroups = [
    { key: 'Block A' as const, name: blueprint.blockNames[0], plots: blockA },
    { key: 'Block B' as const, name: blueprint.blockNames[1], plots: blockB },
    { key: 'Block C' as const, name: blueprint.blockNames[2], plots: blockC },
    { key: 'Block D' as const, name: blueprint.blockNames[3], plots: blockD },
  ];

  const toggleBlockExpand = (blk: string) => {
    setExpandedBlocks((prev) => ({ ...prev, [blk]: !prev[blk] }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== '3d') return;
    if ((e.target as HTMLElement).closest('button[data-plot-cell="true"]')) return;
    dragStart.current = { x: e.clientX, y: e.clientY, rx: rotateX, rz: rotateZ };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setRotateZ(Math.max(-38, Math.min(38, dragStart.current.rz + dx * 0.16)));
    setRotateX(Math.max(0, Math.min(60, dragStart.current.rx - dy * 0.16)));
  };

  const handlePointerUp = () => {
    dragStart.current = null;
  };

  const getTileClasses = (plot: MasterplanPlot, dim: boolean) => {
    if (dim) return 'bg-[#112232] border border-[#22384C] text-[#4B6175] opacity-30';
    if (plot.status === 'sold') {
      return 'bg-[#B91C1C] border border-[#FCA5A5]/45 text-white';
    }
    if (plot.status === 'reserved') {
      return 'bg-[#D97706] border border-[#FDE68A]/55 text-white';
    }
    if (plot.plotShape === 'cross-odd') {
      return 'bg-[#0369A1] border-2 border-[#7DD3FC] text-white shadow-sm';
    }
    if (plot.plotShape === 'corner-splay') {
      return 'bg-[#0F766E] border-2 border-[#FDE047] text-white shadow-sm';
    }
    return 'bg-[#059669] border border-[#6EE7B7]/45 text-white shadow-sm';
  };

  const renderBlock = (title: string, plots: MasterplanPlot[]) => (
    <div className="bg-[#0F2438] border border-[#C9A24B]/30 rounded-xl p-2.5">
      <div className="flex items-center justify-between text-[9.5px] font-mono-num text-[#E8C675] mb-2 px-1">
        <span className="font-bold truncate pr-2">{title.toUpperCase()}</span>
        <span className="text-[#CBD5E1] shrink-0">
          #{plots[0].plotNumber}–#{plots[plots.length - 1].plotNumber}
        </span>
      </div>
      <div className={`grid ${GRID_COLS_CLASS[blueprint.colsPerBlock]} gap-1.5`}>
        {plots.map((plot) => {
          const matched = matchesFilter(plot);
          const isActive = activePlot.id === plot.id;
          return (
            <button
              key={plot.id}
              type="button"
              data-plot-cell="true"
              data-selected={isActive}
              onMouseEnter={() => setHoveredPlot(plot)}
              onMouseLeave={() => setHoveredPlot(null)}
              onFocus={() => setHoveredPlot(plot)}
              onClick={() => setLockedPlot(plot)}
              className={`edr-plot-tile relative rounded-lg h-12 flex flex-col items-center justify-center leading-none cursor-pointer transition-all px-0.5 ${getTileClasses(
                plot,
                !matched
              )} ${
                isActive
                  ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F2438] z-30 scale-110'
                  : 'z-10'
              }`}
              title={`Plot #${plot.plotNumber} (${plot.shapeLabel}) · ${plot.facing} · N:${plot.sideNorthFt}' S:${plot.sideSouthFt}' E:${plot.sideEastFt}' W:${plot.sideWestFt}' · ${formatINR(plot.totalCost)}`}
              aria-label={`Plot ${plot.plotNumber}, ${plot.shapeLabel}, ${plot.facing}, ${plot.areaSqFt} sq.ft, ${formatINR(plot.totalCost)}`}
            >
              <div className="flex items-center gap-0.5">
                <span className="font-mono-num text-[11px] font-extrabold tracking-tight">
                  {plot.plotNumber}
                </span>
                <span className="text-[7px] font-bold text-[#FDE68A]">{plot.facingShort}</span>
              </div>
              <span className="text-[6.8px] font-mono-num font-semibold opacity-95 mt-1 tracking-tighter">
                {plot.plotShape === 'cross-odd' ? '◈ CROSS' : plot.dimensionsShort}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      id="masterplan-3d"
      className="py-16 lg:py-20 bg-gradient-to-b from-[#0B1826] via-[#0E2031] to-[#0A2220] text-white overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6">
        {/* Clean Customer-First Heading */}
        <div className="flex flex-col gap-5 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E8C675] mb-2">
                Interactive Layout Brochure · {project.name} · {stats.total} Plots
              </p>
              <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white">
                Check exact plot measurements, shapes &amp; pricing
              </h2>
              <p className="text-sm text-[#CBD5E1] mt-2 max-w-2xl">
                Tap any plot to view its 4-side survey sketch (including{' '}
                <strong className="text-[#7DD3FC]">Cross / Odd-Bit</strong> and{' '}
                <strong className="text-[#FDE047]">Corner Splay</strong> dimensions), road frontage,
                and transparent price calculation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenProjectDetails && (
                <button
                  type="button"
                  onClick={() => onOpenProjectDetails(project)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 border border-[#CBD5E1]/25 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-[#E8C675]" />
                  Project Overview
                </button>
              )}
              <button
                type="button"
                onClick={() => setBrochureModalPlot(activePlot)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold edr-btn-gold cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Printable Plot Sheet
              </button>
            </div>
          </div>

          {/* All 6 Project Tabs */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl bg-white/[0.06] border border-[#CBD5E1]/15">
            {SHOWCASE_PROJECTS.map((proj) => {
              const bp = PROJECT_BLUEPRINT[proj.map3DKey];
              const isSelected = selectedProjectKey === proj.map3DKey;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => handleProjectSwitch(proj.map3DKey)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#0D6B57] to-[#0F766E] text-white shadow-md ring-1 ring-[#6EE7B7]/40'
                      : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{proj.name.replace('EDR ', '')}</span>
                  <span
                    className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white/10 text-[#E8C675]'
                    }`}
                  >
                    {bp.totalPlots}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Project Quick Facts Strip */}
        <div className="mb-4 rounded-2xl bg-[#0F2438]/90 border border-[#CBD5E1]/15 p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={project.image}
              alt={project.name}
              referrerPolicy="no-referrer"
              className="w-14 h-11 rounded-lg object-cover border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{project.name}</p>
              <p className="text-xs text-[#94A3B8] truncate">
                {project.location} · {project.approval}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <p className="text-[10px] text-[#94A3B8]">Plot Mix</p>
              <p className="font-mono-num font-semibold text-white">
                {stats.regular} Standard · {stats.corner} Corner ·{' '}
                <span className="text-[#7DD3FC]">{stats.cross} Cross</span>
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#94A3B8]">Guide Rate</p>
              <p className="font-mono-num font-semibold text-[#F0D284]">
                {project.pricePerSqFtRange}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#94A3B8]">Extent</p>
              <p className="font-semibold text-white">{project.totalAcres}</p>
            </div>
          </div>
        </div>

        {/* Colorful Interactive Status Cards (Easy-to-Understand Keywords + Hover Effects) */}
        <div className="mb-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {([
            {
              id: 'all' as StatusFilter,
              label: 'All Plots',
              keyword: 'Complete Project Layout',
              count: stats.total,
              pct: 100,
              baseClass: 'from-[#162C44] to-[#0F2438] border-[#64748B]/40 text-white',
              activeRing: 'ring-2 ring-[#DFB457] shadow-[0_12px_28px_-8px_rgba(223,180,87,0.45)] -translate-y-0.5',
              barClass: 'bg-[#DFB457]',
              subClass: 'text-[#CBD5E1]',
            },
            {
              id: 'available' as StatusFilter,
              label: 'Available',
              keyword: 'Open to Book · Ready Now',
              count: stats.available,
              pct: Math.round((stats.available / stats.total) * 100),
              baseClass: 'from-[#059669] to-[#047857] border-[#6EE7B7]/60 text-white',
              activeRing: 'ring-2 ring-[#A7F3D0] shadow-[0_12px_28px_-8px_rgba(16,185,129,0.55)] -translate-y-0.5',
              barClass: 'bg-[#A7F3D0]',
              subClass: 'text-[#D1FAE5]',
            },
            {
              id: 'reserved' as StatusFilter,
              label: 'Reserved',
              keyword: 'On Hold · Token Paid',
              count: stats.reserved,
              pct: Math.round((stats.reserved / stats.total) * 100),
              baseClass: 'from-[#D97706] to-[#B45309] border-[#FDE68A]/60 text-white',
              activeRing: 'ring-2 ring-[#FDE68A] shadow-[0_12px_28px_-8px_rgba(245,158,11,0.5)] -translate-y-0.5',
              barClass: 'bg-[#FEF3C7]',
              subClass: 'text-[#FEF3C7]',
            },
            {
              id: 'sold' as StatusFilter,
              label: 'Sold',
              keyword: 'Allotted · Completed',
              count: stats.sold,
              pct: Math.round((stats.sold / stats.total) * 100),
              baseClass: 'from-[#DC2626] to-[#991B1B] border-[#FCA5A5]/50 text-white',
              activeRing: 'ring-2 ring-[#FCA5A5] shadow-[0_12px_28px_-8px_rgba(239,68,68,0.5)] -translate-y-0.5',
              barClass: 'bg-[#FECACA]',
              subClass: 'text-[#FEE2E2]',
            },
          ]).map((card) => {
            const isActive = statusFilter === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setStatusFilter(card.id)}
                className={`text-left rounded-2xl bg-gradient-to-br border p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl cursor-pointer ${
                  card.baseClass
                } ${isActive ? card.activeRing : 'opacity-90 hover:opacity-100'}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider">{card.label}</span>
                  <span className="font-mono-num text-xs font-semibold opacity-90">{card.pct}%</span>
                </div>
                <p className="font-mono-num text-2xl sm:text-3xl font-extrabold mt-1 leading-none">
                  {card.count}
                </p>
                <p className={`text-[11px] font-medium mt-1.5 ${card.subClass}`}>{card.keyword}</p>
                <div className="w-full h-1.5 rounded-full bg-black/25 mt-3 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${card.barClass}`}
                    style={{ width: `${card.pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Project -> Block Hierarchy Navigator (e.g., 4 Blocks covering all 100 or 200 Plots) */}
        <div className="mb-4 rounded-2xl bg-[#0D1E2E] border border-[#C9A24B]/25 p-3 flex flex-wrap items-center gap-2">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#E8C675] px-2 shrink-0">
            Hierarchy: {project.name.replace('EDR ', '')} →
          </span>
          <button
            type="button"
            onClick={() => setBlockFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
              blockFilter === 'all'
                ? 'bg-[#DFB457] text-[#0B1726] shadow-sm'
                : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/[0.12]'
            }`}
          >
            All 4 Blocks ({stats.total})
          </button>
          {blockGroups.map((bg) => {
            const bOpen = bg.plots.filter((p) => p.status === 'available').length;
            const isSel = blockFilter === bg.key;
            return (
              <button
                key={bg.key}
                type="button"
                onClick={() => {
                  setBlockFilter(bg.key);
                  setExpandedBlocks((prev) => ({ ...prev, [bg.key]: true }));
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isSel
                    ? 'bg-[#059669] text-white ring-1 ring-[#6EE7B7]'
                    : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/[0.12]'
                }`}
              >
                <span>{bg.name}</span>
                <span className={`font-mono-num text-[10px] ${isSel ? 'text-[#D1FAE5]' : 'text-[#6EE7B7]'}`}>
                  {bOpen} open
                </span>
              </button>
            );
          })}
        </div>

        {/* Easy-to-Use Filter Bar (Search + Shape + Facing + Status) */}
        <div className="mb-5 rounded-2xl bg-white/[0.05] border border-[#CBD5E1]/15 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchNum}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder={`Plot # (1–${stats.total})`}
                  className="pl-8 pr-3 py-1.5 w-36 text-xs font-mono-num rounded-lg bg-[#08131E] border border-[#CBD5E1]/20 text-white placeholder:text-[#7F97A8] focus:border-[#DFB457] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'all', label: 'All Shapes' },
                  { id: 'regular', label: `Regular (${stats.regular})` },
                  { id: 'corner-splay', label: `Corner Splay (${stats.corner})` },
                  { id: 'cross-odd', label: `◈ Cross / Odd (${stats.cross})` },
                ] as { id: ShapeFilter; label: string }[]).map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setShapeFilter(sh.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors ${
                      shapeFilter === sh.id
                        ? sh.id === 'cross-odd'
                          ? 'bg-[#0284C7] text-white'
                          : sh.id === 'corner-splay'
                          ? 'bg-[#0F766E] text-white ring-1 ring-[#FDE047]'
                          : 'bg-[#DFB457] text-[#0B1726]'
                        : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/[0.12]'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] font-semibold text-[#E8C675] hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mr-1">
                Facing:
              </span>
              {(['all', 'East', 'North', 'West', 'South', 'Corner'] as FacingFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFacingFilter(f)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-lg cursor-pointer transition-colors ${
                    facingFilter === f
                      ? 'bg-[#E8C675] text-[#0B1726] font-semibold'
                      : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.12]'
                  }`}
                >
                  {f === 'all' ? 'Any' : f}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mr-1">
                Status:
              </span>
              {(['all', 'available', 'reserved', 'sold'] as StatusFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-[11px] rounded-lg capitalize cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-[#0D6B57] text-white font-semibold'
                      : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.12]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Brochure Layout Grid + Selected Plot Surveyor Inspector */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive Layout Sheet */}
          <div className="lg:col-span-8 rounded-2xl bg-[#0D1E2E] border border-[#CBD5E1]/18 overflow-hidden flex flex-col">
            {/* Toolbar: View Switcher (Brochure Sheet vs 3D Tilt) + Zoom */}
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-[#08131E] border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => switchViewMode('flat')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      viewMode === 'flat'
                        ? 'bg-[#DFB457] text-[#0B1726]'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    Layout Map
                  </button>
                  <button
                    type="button"
                    onClick={() => switchViewMode('list')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      viewMode === 'list'
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <List className="w-3 h-3" />
                    Hierarchy List
                  </button>
                  <button
                    type="button"
                    onClick={() => switchViewMode('3d')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      viewMode === '3d'
                        ? 'bg-[#0D6B57] text-white'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    3D Tilt
                  </button>
                </div>

                <span className="hidden sm:inline-flex items-center gap-1.5 text-[#CBD5E1] pl-2">
                  <Compass className="w-3.5 h-3.5 text-[#F6C85F]" />
                  <strong className="text-[#34D399]">{stats.available}</strong> Open ·{' '}
                  <strong className="text-[#FBBF24]">{stats.reserved}</strong> Held ·{' '}
                  <strong className="text-[#F87171]">{stats.sold}</strong> Sold
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
                  aria-label="Zoom out"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-num text-[11px] text-[#CBD5E1] w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))}
                  aria-label="Zoom in"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {viewMode === '3d' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setRotateZ((r) => Math.max(-38, r - 10))}
                      aria-label="Rotate left"
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateZ((r) => Math.min(38, r + 10))}
                      aria-label="Rotate right"
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Layout Canvas OR Grouped Hierarchy List */}
            {viewMode === 'list' ? (
              <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
                {blockGroups
                  .filter((bg) => blockFilter === 'all' || bg.key === blockFilter)
                  .map((bg) => {
                    const visiblePlots = bg.plots.filter(matchesFilter);
                    const bOpen = bg.plots.filter((p) => p.status === 'available').length;
                    const bHeld = bg.plots.filter((p) => p.status === 'reserved').length;
                    const bSold = bg.plots.filter((p) => p.status === 'sold').length;
                    const isOpen = expandedBlocks[bg.key] || blockFilter !== 'all' || hasActiveFilter;
                    return (
                      <div
                        key={bg.key}
                        className="rounded-xl border border-[#CBD5E1]/20 bg-[#0A1927] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleBlockExpand(bg.key)}
                          className="w-full px-4 py-3 bg-gradient-to-r from-[#0F2438] via-[#14304A] to-[#0E3F39] hover:brightness-110 transition-all flex flex-wrap items-center justify-between gap-3 cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-[#E8C675] shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-[#E8C675] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate">
                                {bg.name}{' '}
                                <span className="font-mono-num text-xs font-normal text-[#CBD5E1]">
                                  (#{bg.plots[0].plotNumber}–#{bg.plots[bg.plots.length - 1].plotNumber})
                                </span>
                              </p>
                              <p className="text-[11px] text-[#94A3B8]">
                                Showing {visiblePlots.length} of {bg.plots.length} plots
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono-num font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-[#059669]/25 text-[#6EE7B7] border border-[#6EE7B7]/30">
                              {bOpen} Open
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#D97706]/25 text-[#FDE68A] border border-[#FDE68A]/30">
                              {bHeld} Held
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#DC2626]/25 text-[#FCA5A5] border border-[#FCA5A5]/30">
                              {bSold} Sold
                            </span>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="overflow-x-auto">
                            {visiblePlots.length === 0 ? (
                              <p className="py-5 px-4 text-xs text-[#94A3B8] text-center">
                                No plots in {bg.name} match your active filters.
                              </p>
                            ) : (
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-[#0F2438]/70 text-[#E8C675] text-[10px] uppercase tracking-wider border-b border-white/10">
                                    <th className="py-2 px-3">Plot #</th>
                                    <th className="py-2 px-3">Shape &amp; Facing</th>
                                    <th className="py-2 px-3">Size (Sq.Ft / Yds)</th>
                                    <th className="py-2 px-3 text-right">Total Cost</th>
                                    <th className="py-2 px-3">Status</th>
                                    <th className="py-2 px-3 text-right">Quick Action</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                  {visiblePlots.map((pl) => {
                                    const isSelected = activePlot.id === pl.id;
                                    return (
                                      <tr
                                        key={pl.id}
                                        onClick={() => setLockedPlot(pl)}
                                        className={`cursor-pointer transition-all duration-150 ${
                                          isSelected
                                            ? 'bg-[#0D6B57]/35 text-white'
                                            : 'hover:bg-white/[0.08] text-[#E2E8F0]'
                                        }`}
                                      >
                                        <td className="py-2.5 px-3 font-mono-num font-bold text-white whitespace-nowrap">
                                          #{pl.plotNumber}
                                        </td>
                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                          <span className="font-semibold text-white">{pl.facing}</span>
                                          <span className="text-[#94A3B8] ml-1.5">· {pl.shapeLabel}</span>
                                        </td>
                                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap text-[#CBD5E1]">
                                          {pl.areaSqFt.toLocaleString('en-IN')} sft ({pl.areaSqYds} yds)
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#F0D284] whitespace-nowrap">
                                          {formatINR(pl.totalCost)}
                                        </td>
                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                          <span
                                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                              pl.status === 'available'
                                                ? 'bg-[#059669] text-white'
                                                : pl.status === 'reserved'
                                                ? 'bg-[#D97706] text-white'
                                                : 'bg-[#DC2626] text-white'
                                            }`}
                                          >
                                            {pl.status === 'available'
                                              ? 'Available'
                                              : pl.status === 'reserved'
                                              ? 'Reserved'
                                              : 'Sold'}
                                          </span>
                                        </td>
                                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setLockedPlot(pl);
                                              setBrochureModalPlot(pl);
                                            }}
                                            className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-white/10 hover:bg-[#DFB457] hover:text-[#0B1726] text-white transition-colors cursor-pointer mr-1"
                                          >
                                            Sketch
                                          </button>
                                          {pl.status !== 'sold' && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onBookPlotAmount(
                                                  pl.totalCost,
                                                  `Plot #${pl.plotNumber} · ${project.name}`
                                                );
                                              }}
                                              className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-[#059669] hover:bg-[#10B981] text-white transition-colors cursor-pointer"
                                            >
                                              Book
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            ) : (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`edr-plot-3d-stage relative py-8 px-4 sm:px-5 overflow-x-auto min-h-[520px] flex items-center justify-center ${
                viewMode === '3d' ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {/* Floating quick readout bar on hover */}
              {hoveredPlot && (
                <div className="pointer-events-none hidden sm:flex absolute top-2.5 left-1/2 -translate-x-1/2 z-40 items-center gap-3 rounded-xl bg-[#08131E]/95 border border-[#DFB457]/75 px-4 py-1.5 shadow-2xl text-[11px] whitespace-nowrap">
                  <span className="font-mono-num font-bold text-[#E8C675]">
                    Plot #{hoveredPlot.plotNumber}
                  </span>
                  <span className="text-[#7DD3FC] font-semibold">{hoveredPlot.shapeLabel}</span>
                  <span className="font-mono-num text-white">
                    N:{hoveredPlot.sideNorthFt}&apos; S:{hoveredPlot.sideSouthFt}&apos; E:{hoveredPlot.sideEastFt}&apos; W:{hoveredPlot.sideWestFt}&apos;
                  </span>
                  <span className="font-mono-num font-bold text-[#6EE7B7]">
                    {formatINR(hoveredPlot.totalCost)}
                  </span>
                </div>
              )}

              <div
                className="edr-plot-3d-board w-full min-w-[700px] max-w-[850px] rounded-2xl bg-[#0E2133] border border-[#C9A24B]/45 p-4 shadow-[0_32px_72px_-16px_rgba(0,0,0,0.75)]"
                style={{
                  transform: `scale(${zoom}) rotateX(${rotateX}deg) rotateZ(${rotateZ}deg)`,
                }}
              >
                {/* Top Highway Strip */}
                <div className="flex items-center justify-between text-[9.5px] font-mono-num text-[#E8C675] rounded-lg bg-[#08131E] px-3 py-1.5 border border-[#C9A24B]/30 mb-3 gap-2">
                  <span>N ↑ · {blueprint.highwayLabel}</span>
                  <span className="truncate">{blueprint.approval.toUpperCase()}</span>
                  <span className="shrink-0">{stats.total} PLOTS</span>
                </div>

                {/* Upper Sector */}
                <div className="grid grid-cols-[1fr_28px_1fr] gap-2 items-stretch">
                  {renderBlock(blueprint.blockNames[0], blockA)}
                  <div className="rounded-lg bg-[#08131E] border-x border-dashed border-[#C9A24B]/35 flex items-center justify-center">
                    <span className="text-[7px] font-mono-num tracking-widest text-[#94A3B8] [writing-mode:vertical-rl] rotate-180">
                      {blueprint.roadSpineLabel}
                    </span>
                  </div>
                  {renderBlock(blueprint.blockNames[1], blockB)}
                </div>

                {/* Central Boulevard & Park */}
                <div className="my-2.5 grid grid-cols-[1fr_2.2fr_1fr] gap-2 items-center rounded-lg bg-[#08131E] border-y border-dashed border-[#C9A24B]/45 px-3 py-2.5">
                  <div className="text-[9px] font-mono-num text-[#E8C675] truncate">
                    {blueprint.gateLabel}
                  </div>
                  <div
                    className={`text-center py-1.5 px-3 rounded-lg text-[9px] font-semibold tracking-wider border ${blueprint.centerpieceClass}`}
                  >
                    {blueprint.centerpieceLabel}
                  </div>
                  <div className="text-right text-[9px] font-mono-num text-[#94A3B8] truncate">
                    {blueprint.boulevardLabel}
                  </div>
                </div>

                {/* Lower Sector */}
                <div className="grid grid-cols-[1fr_28px_1fr] gap-2 items-stretch">
                  {renderBlock(blueprint.blockNames[2], blockC)}
                  <div className="rounded-lg bg-[#08131E] border-x border-dashed border-[#C9A24B]/35 flex items-center justify-center">
                    <span className="text-[7px] font-mono-num tracking-widest text-[#94A3B8] [writing-mode:vertical-rl] rotate-180">
                      {blueprint.roadSpineLabel}
                    </span>
                  </div>
                  {renderBlock(blueprint.blockNames[3], blockD)}
                </div>
              </div>
            </div>
            )}

            {/* Clear Brochure Legend */}
            <div className="px-5 py-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-4 font-medium text-white">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#059669] border border-[#6EE7B7]/60" />
                  Regular
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#0F766E] border-2 border-[#FDE047]" />
                  Corner Splay
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#0369A1] border-2 border-[#7DD3FC]" />
                  Cross / Odd-Bit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#D97706]" />
                  Reserved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#B91C1C]" />
                  Sold
                </span>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                {viewMode === '3d' ? 'Drag to tilt · ' : ''}Click any plot to lock details
              </span>
            </div>
          </div>

          {/* Right: Customer-Friendly Brochure Plot Inspector with 4-Side Survey Diagram */}
          <div className="lg:col-span-4 rounded-2xl bg-white text-[#0F2438] border border-[#D4DEE6] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <p className="text-[11px] text-[#0D6B57] font-semibold uppercase tracking-wide">
                  {hoveredPlot ? 'Live Hover Preview' : 'Selected Plot Brochure'}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <h3 className="font-display text-3xl font-bold text-[#0F2438]">
                    Plot #{activePlot.plotNumber}
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      activePlot.plotShape === 'cross-odd'
                        ? 'bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC]'
                        : activePlot.plotShape === 'corner-splay'
                        ? 'bg-[#CCFBF1] text-[#0F766E] border border-[#5EEAD4]'
                        : 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]'
                    }`}
                  >
                    {activePlot.shapeLabel}
                  </span>
                </div>
                <p className="inline-flex items-center gap-1 text-xs text-[#4E5E6E] mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0D6B57] shrink-0" />
                  {activePlot.location}
                </p>
              </div>
              <span
                className={`text-[11px] font-bold capitalize px-2.5 py-1 rounded-lg border shrink-0 ${
                  activePlot.status === 'available'
                    ? 'text-white border-[#064E3B] bg-[#059669]'
                    : activePlot.status === 'reserved'
                    ? 'text-white border-[#78350F] bg-[#D97706]'
                    : 'text-white border-[#7F1D1D] bg-[#B91C1C]'
                }`}
              >
                {activePlot.status}
              </span>
            </div>

            {/* Live Architectural 4-Side Survey Sketch */}
            <PlotSketchSVG plot={activePlot} compact />

            {/* 4-Side Measurements Grid */}
            <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
              <div className="rounded-lg bg-[#F4F6F8] border border-[#DCE3EA] py-1.5 px-1">
                <p className="text-[9.5px] font-semibold text-[#64748B]">North</p>
                <p className="font-mono-num font-bold text-[#0F2438]">{activePlot.sideNorthFt}&apos;</p>
              </div>
              <div className="rounded-lg bg-[#F4F6F8] border border-[#DCE3EA] py-1.5 px-1">
                <p className="text-[9.5px] font-semibold text-[#64748B]">South</p>
                <p className="font-mono-num font-bold text-[#0F2438]">{activePlot.sideSouthFt}&apos;</p>
              </div>
              <div className="rounded-lg bg-[#F4F6F8] border border-[#DCE3EA] py-1.5 px-1">
                <p className="text-[9.5px] font-semibold text-[#64748B]">East</p>
                <p className="font-mono-num font-bold text-[#0F2438]">{activePlot.sideEastFt}&apos;</p>
              </div>
              <div className="rounded-lg bg-[#F4F6F8] border border-[#DCE3EA] py-1.5 px-1">
                <p className="text-[9.5px] font-semibold text-[#64748B]">West</p>
                <p className="font-mono-num font-bold text-[#0F2438]">{activePlot.sideWestFt}&apos;</p>
              </div>
            </div>

            {/* Exact Surveyor Area & Honest Cost Calculation */}
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-[#4E5E6E]">Facing &amp; Road</dt>
                <dd className="font-semibold text-[#0D6B57] text-right">
                  {activePlot.facing} · {activePlot.roadWidth}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#4E5E6E]">Net Area</dt>
                <dd className="font-mono-num font-semibold text-[#0F2438] text-right">
                  {activePlot.areaSqFt.toLocaleString('en-IN')} sft · {activePlot.areaSqYds} sq.yds
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#4E5E6E]">Land Measure (Cents)</dt>
                <dd className="font-mono-num font-medium text-[#475569]">
                  {activePlot.areaCents} cents
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#4E5E6E]">Rate per Sq.Ft</dt>
                <dd className="font-mono-num font-semibold text-[#0F2438]">
                  {formatINR(activePlot.pricePerSqFt)} / sft
                </dd>
              </div>
              <div className="flex justify-between items-baseline gap-3 pt-2.5 border-t border-[#E2E8F0]">
                <div>
                  <dt className="font-bold text-sm text-[#0F2438]">Total Plot Cost</dt>
                  <p className="text-[10px] text-[#64748B] font-mono-num">
                    {activePlot.areaSqFt.toLocaleString('en-IN')} × {formatINR(activePlot.pricePerSqFt)}
                  </p>
                </div>
                <dd className="font-mono-num text-xl font-extrabold text-[#0F2438]">
                  {formatINR(activePlot.totalCost)}
                </dd>
              </div>
            </dl>

            {/* Optional Limited-Time Cashback Preview */}
            <div className="rounded-xl p-3 bg-gradient-to-br from-[#F4F7FA] to-[#ECF5F2] border border-[#CBD9D5] space-y-1.5 text-[11.5px]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0D6B57]">
                Optional 100% Return Plan (Limited-Time Offer)
              </p>
              <div className="flex justify-between">
                <span className="text-[#4E5E6E]">Monthly Payout (×24)</span>
                <span className="font-mono-num font-bold text-[#0D6B57]">
                  {formatINR(cashback.monthlyCashback, true)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#DCE5E2]">
                <span className="text-[#4E5E6E]">Open 2% Referral Bonus</span>
                <span className="font-mono-num font-bold text-[#8E6A1E]">
                  {formatINR(cashback.referralBonus2Pct, true)}
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={activePlot.status === 'sold'}
                onClick={() =>
                  onBookPlotAmount(
                    activePlot.totalCost,
                    `Plot #${activePlot.plotNumber} · ${project.name}`
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold edr-btn-primary disabled:bg-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:transform-none cursor-pointer"
              >
                {activePlot.status === 'sold' ? (
                  'Plot Sold Out'
                ) : (
                  <>
                    Book Plot #{activePlot.plotNumber} ({formatINRCompact(activePlot.totalCost)})
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setBrochureModalPlot(activePlot)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border border-[#C9D6E2] text-[#0F2438] hover:border-[#0D6B57] hover:bg-[#F4F6F8] transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#0D6B57]" />
                View / Print Official Brochure Sheet
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* In-App Printable Official Plot Brochure Sheet Modal */}
      {brochureModalPlot && (
        <div
          className="fixed inset-0 z-50 bg-[#071321]/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Official Brochure Sheet for Plot #${brochureModalPlot.plotNumber}`}
        >
          <div className="bg-white text-[#0F2438] border border-[#DCE3EA] rounded-2xl max-w-2xl w-full my-6 overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D5244] border-b-2 border-[#C9A24B] text-white flex items-center justify-between gap-4">
              <EdrLogo variant="dark" compact />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#DFB457] text-[#0B1726] text-xs font-bold cursor-pointer hover:brightness-105"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setBrochureModalPlot(null)}
                  aria-label="Close brochure sheet"
                  className="p-2 rounded-lg text-[#CBD5E1] hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#0D6B57]">
                    Official Plot Specification Sheet
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#0F2438] mt-0.5">
                    {project.name} — Plot #{brochureModalPlot.plotNumber}
                  </h3>
                  <p className="text-xs text-[#4E5E6E] mt-1">
                    {brochureModalPlot.location} · {brochureModalPlot.approval}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">Total Cost</p>
                  <p className="font-mono-num text-2xl font-extrabold text-[#0F2438]">
                    {formatINR(brochureModalPlot.totalCost)}
                  </p>
                </div>
              </div>

              <PlotSketchSVG plot={brochureModalPlot} />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#F4F6F8] p-3 border border-[#DCE3EA]">
                  <p className="text-[#64748B]">Shape Type</p>
                  <p className="font-bold text-[#0F2438] mt-0.5">{brochureModalPlot.shapeLabel}</p>
                </div>
                <div className="rounded-xl bg-[#F4F6F8] p-3 border border-[#DCE3EA]">
                  <p className="text-[#64748B]">Facing</p>
                  <p className="font-bold text-[#0D6B57] mt-0.5">{brochureModalPlot.facing}</p>
                </div>
                <div className="rounded-xl bg-[#F4F6F8] p-3 border border-[#DCE3EA]">
                  <p className="text-[#64748B]">Net Area</p>
                  <p className="font-mono-num font-bold text-[#0F2438] mt-0.5">
                    {brochureModalPlot.areaSqFt.toLocaleString('en-IN')} sft
                  </p>
                </div>
                <div className="rounded-xl bg-[#F4F6F8] p-3 border border-[#DCE3EA]">
                  <p className="text-[#64748B]">Sq.Yds / Cents</p>
                  <p className="font-mono-num font-bold text-[#0F2438] mt-0.5">
                    {brochureModalPlot.areaSqYds} / {brochureModalPlot.areaCents}¢
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#DCE3EA] overflow-hidden text-xs">
                <div className="bg-[#0F2438] text-white px-4 py-2 font-semibold flex justify-between">
                  <span>Boundary Measurement Table</span>
                  <span className="text-[#E8C675]">All dimensions in feet</span>
                </div>
                <div className="grid grid-cols-4 divide-x divide-[#DCE3EA] text-center py-3 bg-[#F8FAFC]">
                  <div>
                    <p className="text-[#64748B]">North</p>
                    <p className="font-mono-num font-bold text-[#0F2438] text-sm">{brochureModalPlot.sideNorthFt} ft</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">South</p>
                    <p className="font-mono-num font-bold text-[#0F2438] text-sm">{brochureModalPlot.sideSouthFt} ft</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">East</p>
                    <p className="font-mono-num font-bold text-[#0F2438] text-sm">{brochureModalPlot.sideEastFt} ft</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">West</p>
                    <p className="font-mono-num font-bold text-[#0F2438] text-sm">{brochureModalPlot.sideWestFt} ft</p>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#64748B] flex flex-wrap justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                <span>
                  Advisory Desk: <strong className="text-[#0F2438]">+91 91602 32405</strong> · HQ: Tirupathi, AP
                </span>
                <span>Rate: {formatINR(brochureModalPlot.pricePerSqFt)}/sft · Final survey confirms deed</span>
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
