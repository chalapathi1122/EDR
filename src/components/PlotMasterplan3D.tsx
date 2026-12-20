import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  FileText,
  MapPin,
  Maximize2,
  RotateCcw,
  RotateCw,
  Search,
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

interface PlotMasterplan3DProps {
  selectedProjectKey: ProjectKey;
  onChangeProject: (key: ProjectKey) => void;
  onBookPlotAmount: (amount: number, plotLabel: string) => void;
  onOpenProjectDetails?: (project: ShowcaseProject) => void;
  referralRate: number;
}

type FacingFilter = 'all' | 'East' | 'North' | 'West' | 'South' | 'Corner';
type StatusFilter = 'all' | 'available' | 'reserved' | 'sold';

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
  const [searchNum, setSearchNum] = useState('');

  useEffect(() => {
    setHoveredPlot(null);
    setLockedPlot(MASTERPLAN_PLOTS[selectedProjectKey][0]);
    setSearchNum('');
  }, [selectedProjectKey]);

  // Smooth real-time 3D camera controls
  const [rotateX, setRotateX] = useState(46);
  const [rotateZ, setRotateZ] = useState(-10);
  const [zoom, setZoom] = useState(1);
  const dragStart = useRef<{ x: number; y: number; rx: number; rz: number } | null>(null);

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
    };
  }, [allPlots]);

  const matchesFilter = (plot: MasterplanPlot) => {
    const q = searchNum.trim();
    if (q && plot.displayCode !== q && !plot.displayCode.startsWith(q)) return false;
    if (statusFilter !== 'all' && plot.status !== statusFilter) return false;
    if (facingFilter === 'Corner' && !plot.corner) return false;
    if (facingFilter !== 'all' && facingFilter !== 'Corner' && !plot.facing.includes(facingFilter)) {
      return false;
    }
    return true;
  };

  const blockA = allPlots.filter((p) => p.block === 'Block A');
  const blockB = allPlots.filter((p) => p.block === 'Block B');
  const blockC = allPlots.filter((p) => p.block === 'Block C');
  const blockD = allPlots.filter((p) => p.block === 'Block D');

  const handleProjectSwitch = (key: ProjectKey) => {
    onChangeProject(key);
    setHoveredPlot(null);
    setLockedPlot(MASTERPLAN_PLOTS[key][0]);
    setSearchNum('');
  };

  const handleSearch = (val: string) => {
    setSearchNum(val.replace(/[^0-9]/g, ''));
    const exact = allPlots.find((p) => p.displayCode === val.trim());
    if (exact) {
      setLockedPlot(exact);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[data-plot-cell="true"]')) return;
    dragStart.current = { x: e.clientX, y: e.clientY, rx: rotateX, rz: rotateZ };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setRotateZ(Math.max(-40, Math.min(40, dragStart.current.rz + dx * 0.16)));
    setRotateX(Math.max(0, Math.min(62, dragStart.current.rx - dy * 0.16)));
  };

  const handlePointerUp = () => {
    dragStart.current = null;
  };

  const getTileClasses = (plot: MasterplanPlot, dim: boolean) => {
    if (dim) return 'bg-[#152523] border-2 border-[#233936] text-[#4C6561] opacity-30';
    if (plot.status === 'sold') {
      return 'bg-[#DC2626] border-2 border-[#7F1D1D] text-white shadow-inner';
    }
    if (plot.status === 'reserved') {
      return 'bg-[#D97706] border-2 border-[#78350F] text-white shadow-sm';
    }
    return plot.corner
      ? 'bg-[#0D9488] border-2 border-[#FDE047] text-white shadow-sm'
      : 'bg-[#059669] border-2 border-[#064E3B] text-white shadow-sm';
  };

  const renderBlock = (title: string, plots: MasterplanPlot[]) => (
    <div className="bg-[#152825] border border-[#C49A3F]/25 rounded-xl p-2.5">
      <div className="flex items-center justify-between text-[9px] font-mono-num text-[#E8C675] mb-1.5 px-1">
        <span className="truncate pr-2">{title.toUpperCase()}</span>
        <span className="opacity-75 shrink-0">
          #{plots[0].plotNumber}–#{plots[plots.length - 1].plotNumber}
        </span>
      </div>
      <div className={`grid ${GRID_COLS_CLASS[blueprint.colsPerBlock]} gap-1`}>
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
              className={`edr-plot-tile relative rounded-md h-10 flex flex-col items-center justify-center leading-none cursor-pointer transition-all ${getTileClasses(
                plot,
                !matched
              )} ${isActive ? 'ring-2 ring-white ring-offset-1 ring-offset-[#132623] z-30 scale-110' : 'z-10'}`}
              title={`Plot ${plot.plotNumber} · ${plot.facing} · ${plot.widthFt}×${plot.depthFt}ft · ${formatINR(plot.pricePerSqFt)}/sft · ${formatINR(plot.totalCost)}`}
              aria-label={`Plot ${plot.plotNumber}, ${plot.facing}, ${plot.areaSqFt} sq.ft, ${formatINR(plot.totalCost)}`}
            >
              <span className="font-mono-num text-[10.5px] font-bold tracking-tight">{plot.plotNumber}</span>
              <span className="text-[7px] font-bold opacity-95 mt-0.5">{plot.facingShort}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <section id="masterplan-3d" className="py-20 lg:py-24 bg-[#0E1F1D] text-white overflow-hidden">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col gap-5 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E8C675] mb-2">
                Bespoke 3D Brochure · {project.name} · {stats.total} Plots
              </p>
              <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white">
                Explore plots #1 to #{stats.total} with live facing &amp; pricing
              </h2>
            </div>

            {onOpenProjectDetails && (
              <button
                type="button"
                onClick={() => onOpenProjectDetails(project)}
                className="inline-flex items-center gap-2 self-start lg:self-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#E8C675]" />
                Full {project.name.replace('EDR ', '')} Details
              </button>
            )}
          </div>

          {/* All 6 Project-Specific Brochure Switcher Tabs */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl bg-white/[0.06] border border-white/12">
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
                      ? 'bg-[#0D6B57] text-white shadow-md ring-1 ring-[#6EE7B7]/35'
                      : 'text-[#C2D4D0] hover:text-white hover:bg-white/[0.08]'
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

        {/* Active Project Brochure Context Bar */}
        <div className="mb-4 rounded-2xl bg-[#112422] border border-white/12 p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={project.image}
              alt={project.name}
              referrerPolicy="no-referrer"
              className="w-14 h-11 rounded-lg object-cover border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{project.name}</p>
              <p className="text-xs text-[#9DB6B0] truncate">
                {project.location} · {project.approval}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <p className="text-[10px] text-[#8FA8A2]">Layout Grid</p>
              <p className="font-mono-num font-semibold text-white">
                4 Zones · {blueprint.colsPerBlock}×{blueprint.rowsPerBlock} Plots/Zone
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#8FA8A2]">Guide Rate</p>
              <p className="font-mono-num font-semibold text-[#F0D284]">
                {project.pricePerSqFtRange}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#8FA8A2]">Extent</p>
              <p className="font-semibold text-white">{project.totalAcres}</p>
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8FA8A2] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchNum}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder={`Find Plot # (1–${stats.total})`}
                className="pl-8 pr-3 py-1.5 w-44 text-xs font-mono-num rounded-lg bg-[#0A1615] border border-white/15 text-white placeholder:text-[#7F9A94] focus:border-[#DFB457] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(['all', 'East', 'North', 'West', 'South', 'Corner'] as FacingFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFacingFilter(f)}
                  className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg cursor-pointer transition-colors ${
                    facingFilter === f
                      ? 'bg-[#DFB457] text-[#0E1F1D]'
                      : 'bg-white/[0.06] text-[#C2D4D0] hover:bg-white/[0.12]'
                  }`}
                >
                  {f === 'all' ? 'All Facing' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'available', 'reserved', 'sold'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-[11px] rounded-lg capitalize cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'bg-[#0D6B57] text-white'
                    : 'bg-white/[0.06] text-[#C2D4D0] hover:bg-white/[0.12]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Interactive 3D Brochure Stage */}
          <div className="lg:col-span-8 rounded-2xl bg-[#112422] border border-white/12 overflow-hidden flex flex-col">
            {/* Camera Controls */}
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 text-[#C7D4D1]">
                <Compass className="w-3.5 h-3.5 text-[#F6C85F]" />
                <span>
                  {project.name} · <strong className="text-[#34D399]">{stats.available}</strong> Open ·{' '}
                  <strong className="text-[#FBBF24]">{stats.reserved}</strong> Held ·{' '}
                  <strong className="text-[#F87171]">{stats.sold}</strong> Sold
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
                  aria-label="Zoom out"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-num text-[11px] text-[#C7D4D1] w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                  aria-label="Zoom in"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotateZ((r) => Math.max(-40, r - 10))}
                  aria-label="Rotate left"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotateZ((r) => Math.min(40, r + 10))}
                  aria-label="Rotate right"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (rotateX > 10) {
                      setRotateX(0);
                      setRotateZ(0);
                    } else {
                      setRotateX(46);
                      setRotateZ(-10);
                      setZoom(1);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  {rotateX > 10 ? 'Top Plan' : '3D Tilt'}
                </button>
              </div>
            </div>

            {/* Drag-to-orbit 3D Masterplan Sheet */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="edr-plot-3d-stage relative py-12 px-4 sm:px-6 overflow-x-auto min-h-[500px] flex items-center justify-center cursor-grab active:cursor-grabbing"
            >
              {/* Floating live hover readout pinned crisply at top of stage (zero clipping!) */}
              {hoveredPlot && (
                <div className="pointer-events-none hidden sm:flex absolute top-3 left-1/2 -translate-x-1/2 z-40 items-center gap-4 rounded-xl bg-[#0E1F1D]/95 border border-[#DFB457]/70 px-4 py-2 shadow-2xl text-xs whitespace-nowrap">
                  <span className="font-mono-num font-bold text-[#E8C675]">
                    Plot #{hoveredPlot.plotNumber}
                  </span>
                  <span className="text-[#C7D4D1]">{hoveredPlot.facing}</span>
                  <span className="font-mono-num text-white">
                    {hoveredPlot.widthFt}×{hoveredPlot.depthFt} ft ({hoveredPlot.areaSqYds} sq.yds)
                  </span>
                  <span className="font-mono-num text-[#72D6BE]">
                    {formatINR(hoveredPlot.pricePerSqFt)}/sft
                  </span>
                  <span className="font-mono-num font-semibold text-white">
                    {formatINR(hoveredPlot.totalCost)}
                  </span>
                </div>
              )}

              <div
                className="edr-plot-3d-board w-full min-w-[680px] max-w-[820px] rounded-2xl bg-[#132623] border border-[#C49A3F]/45 p-4 shadow-[0_36px_80px_-15px_rgba(0,0,0,0.75)]"
                style={{
                  transform: `scale(${zoom}) rotateX(${rotateX}deg) rotateZ(${rotateZ}deg)`,
                }}
              >
                {/* Top Highway Strip */}
                <div className="flex items-center justify-between text-[9px] font-mono-num text-[#E8C675] rounded-lg bg-[#0A1615] px-3 py-1.5 border border-[#C49A3F]/25 mb-3 gap-2">
                  <span>N ↑ · {blueprint.highwayLabel}</span>
                  <span className="truncate">{blueprint.approval.toUpperCase()}</span>
                  <span className="shrink-0">{stats.total} PLOTS</span>
                </div>

                {/* Upper Sector: Block A + Vertical Spine + Block B */}
                <div className="grid grid-cols-[1fr_28px_1fr] gap-2 items-stretch">
                  {renderBlock(blueprint.blockNames[0], blockA)}
                  <div className="rounded-lg bg-[#0A1615] border-x border-dashed border-[#C49A3F]/35 flex items-center justify-center">
                    <span className="text-[7px] font-mono-num tracking-widest text-[#9DB0AB] [writing-mode:vertical-rl] rotate-180">
                      {blueprint.roadSpineLabel}
                    </span>
                  </div>
                  {renderBlock(blueprint.blockNames[1], blockB)}
                </div>

                {/* Grand Central Boulevard + Project-Specific Amenity Centerpiece */}
                <div className="my-2.5 grid grid-cols-[1fr_2.2fr_1fr] gap-2 items-center rounded-lg bg-[#0A1615] border-y border-dashed border-[#C49A3F]/45 px-3 py-2.5">
                  <div className="text-[9px] font-mono-num text-[#E8C675] truncate">
                    {blueprint.gateLabel}
                  </div>
                  <div
                    className={`text-center py-1.5 px-3 rounded-lg text-[9px] font-semibold tracking-wider border ${blueprint.centerpieceClass}`}
                  >
                    {blueprint.centerpieceLabel}
                  </div>
                  <div className="text-right text-[9px] font-mono-num text-[#9DB0AB] truncate">
                    {blueprint.boulevardLabel}
                  </div>
                </div>

                {/* Lower Sector: Block C + Vertical Spine + Block D */}
                <div className="grid grid-cols-[1fr_28px_1fr] gap-2 items-stretch">
                  {renderBlock(blueprint.blockNames[2], blockC)}
                  <div className="rounded-lg bg-[#0A1615] border-x border-dashed border-[#C49A3F]/35 flex items-center justify-center">
                    <span className="text-[7px] font-mono-num tracking-widest text-[#9DB0AB] [writing-mode:vertical-rl] rotate-180">
                      {blueprint.roadSpineLabel}
                    </span>
                  </div>
                  {renderBlock(blueprint.blockNames[3], blockD)}
                </div>
              </div>
            </div>

            {/* Brochure Legend */}
            <div className="px-5 py-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#C7D4D1]">
              <div className="flex flex-wrap items-center gap-5 font-medium text-white">
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-sm bg-[#059669] border-2 border-[#064E3B]" /> Available
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-sm bg-[#0D9488] border-2 border-[#FDE047]" /> Corner Open
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-sm bg-[#D97706] border-2 border-[#78350F]" /> Reserved
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-sm bg-[#DC2626] border-2 border-[#7F1D1D]" /> Sold
                </span>
              </div>
              <span className="text-[11px] text-[#9DB0AB]">
                Drag canvas to tilt · Hover plot # for specs · Click to lock
              </span>
            </div>
          </div>

          {/* Live Plot Inspector Card */}
          <div className="lg:col-span-4 rounded-2xl bg-white text-[#0F1D1B] border border-[#E2E8E5] p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8E5] pb-4">
              <div>
                <p className="text-xs text-[#0D6B57] font-semibold mb-1">
                  {hoveredPlot ? 'Live Mouseover Spec' : 'Selected Plot Brochure'}
                </p>
                <h3 className="font-display text-3xl font-semibold text-[#0F1D1B]">
                  Plot #{activePlot.plotNumber}
                </h3>
                <p className="inline-flex items-center gap-1.5 text-xs text-[#51615D] mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0D6B57] shrink-0" />
                  {activePlot.location}
                </p>
              </div>
              <span
                className={`text-xs font-bold capitalize px-3 py-1 rounded-lg border-2 ${
                  activePlot.status === 'available'
                    ? 'text-white border-[#064E3B] bg-[#059669]'
                    : activePlot.status === 'reserved'
                    ? 'text-white border-[#78350F] bg-[#D97706]'
                    : 'text-white border-[#7F1D1D] bg-[#DC2626]'
                }`}
              >
                {activePlot.status}
              </span>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#51615D]">Facing</dt>
                <dd className="font-semibold text-[#0D6B57]">{activePlot.facing}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#51615D]">Measurements</dt>
                <dd className="font-mono-num font-medium">
                  {activePlot.widthFt} ft × {activePlot.depthFt} ft
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#51615D]">Total Area</dt>
                <dd className="font-mono-num font-medium">
                  {activePlot.areaSqFt.toLocaleString('en-IN')} sft ({activePlot.areaSqYds} sq.yds)
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#51615D]">Price per Sq.Ft</dt>
                <dd className="font-mono-num font-medium">
                  {formatINR(activePlot.pricePerSqFt)} / sft
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#51615D]">Road &amp; Approval</dt>
                <dd className="text-right font-medium">
                  {activePlot.roadWidth} · {activePlot.approval}
                </dd>
              </div>
              <div className="flex justify-between gap-4 pt-3 border-t border-[#E2E8E5]">
                <dt className="font-semibold text-[#0F1D1B]">Total Plot Cost</dt>
                <dd className="font-mono-num text-lg font-bold text-[#0F1D1B]">
                  {formatINR(activePlot.totalCost)}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl p-4 bg-[#F4F6F5] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#51615D]">Monthly Cashback (×24)</span>
                <span className="font-mono-num font-semibold text-[#0D6B57]">
                  {formatINR(cashback.monthlyCashback, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#51615D]">Final 24th Payment</span>
                <span className="font-mono-num font-medium text-[#0F1D1B]">
                  {formatINR(cashback.finalCashback, true)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#DCE5E1]">
                <span className="text-[#51615D]">2% Referral Bonus (Anyone)</span>
                <span className="font-mono-num font-semibold text-[#A67C23]">
                  {formatINR(cashback.referralBonus2Pct, true)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={activePlot.status === 'sold'}
              onClick={() =>
                onBookPlotAmount(
                  activePlot.totalCost,
                  `Plot #${activePlot.plotNumber} · ${project.name}`
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold edr-btn-primary disabled:bg-[#CFD6D3] disabled:text-[#53615D] disabled:shadow-none disabled:hover:transform-none cursor-pointer"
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
          </div>
        </div>
      </div>
    </section>
  );
}
