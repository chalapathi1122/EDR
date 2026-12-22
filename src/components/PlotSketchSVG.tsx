import type { MasterplanPlot } from '../lib/catalog';

interface PlotSketchSVGProps {
  plot: MasterplanPlot;
  compact?: boolean;
}

/**
 * Architectural brochure-style 2D plot diagram showing exact 4-sided dimensions
 * (North, South, East, West in feet), road frontage highlights, corner splay cuts,
 * and tapered cross/irregular plot angles.
 */
export function PlotSketchSVG({ plot, compact = false }: PlotSketchSVGProps) {
  // Normalized base bounding box inside SVG viewBox (0..260 x 0..176)
  const cx = 130;
  const cy = 88;
  const maxDim = Math.max(plot.sideNorthFt, plot.sideSouthFt, plot.sideEastFt, plot.sideWestFt, 40);
  const scale = compact ? 74 / maxDim : 84 / maxDim;

  const nHalf = (plot.sideNorthFt * scale) / 2;
  const sHalf = (plot.sideSouthFt * scale) / 2;
  const eHalf = (plot.sideEastFt * scale) / 2;
  const wHalf = (plot.sideWestFt * scale) / 2;

  // Taper offsets to visually represent cross / irregular plots faithfully
  const topLeftX = cx - nHalf;
  const topLeftY = cy - wHalf;
  const topRightX = cx + nHalf;
  const topRightY = cy - eHalf;
  const botRightX = cx + sHalf;
  const botRightY = cy + eHalf;
  const botLeftX = cx - sHalf;
  const botLeftY = cy + wHalf;

  // Build SVG polygon points with optional corner splay cut
  let pts: [number, number][] = [
    [topLeftX, topLeftY],
    [topRightX, topRightY],
    [botRightX, botRightY],
    [botLeftX, botLeftY],
  ];

  const splayPx = plot.splayFt ? Math.min(20, Math.max(12, plot.splayFt * scale * 1.15)) : 0;
  if (splayPx > 0) {
    const f = plot.facingShort;
    if (f === 'NE') {
      pts = [
        [topLeftX, topLeftY],
        [topRightX - splayPx, topRightY],
        [topRightX, topRightY + splayPx],
        [botRightX, botRightY],
        [botLeftX, botLeftY],
      ];
    } else if (f === 'NW') {
      pts = [
        [topLeftX + splayPx, topLeftY],
        [topRightX, topRightY],
        [botRightX, botRightY],
        [botLeftX, botLeftY],
        [topLeftX, topLeftY + splayPx],
      ];
    } else if (f === 'SE') {
      pts = [
        [topLeftX, topLeftY],
        [topRightX, topRightY],
        [botRightX, botRightY - splayPx],
        [botRightX - splayPx, botRightY],
        [botLeftX, botLeftY],
      ];
    } else {
      // SW or default corner chamfer
      pts = [
        [topLeftX, topLeftY],
        [topRightX, topRightY],
        [botRightX, botRightY],
        [botLeftX + splayPx, botLeftY],
        [botLeftX, botLeftY - splayPx],
      ];
    }
  }

  const polyStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const fillColor =
    plot.status === 'sold'
      ? '#FEE2E2'
      : plot.status === 'reserved'
      ? '#FEF3C7'
      : plot.plotShape === 'cross-odd'
      ? '#E0F2FE'
      : plot.plotShape === 'corner-splay'
      ? '#CCFBF1'
      : '#D1FAE5';

  const strokeColor =
    plot.status === 'sold'
      ? '#B91C1C'
      : plot.status === 'reserved'
      ? '#B45309'
      : plot.plotShape === 'cross-odd'
      ? '#0F2438'
      : plot.plotShape === 'corner-splay'
      ? '#0D6B57'
      : '#047857';

  const hasNorthRoad = plot.roadSides.includes('N');
  const hasSouthRoad = plot.roadSides.includes('S');
  const hasEastRoad = plot.roadSides.includes('E');
  const hasWestRoad = plot.roadSides.includes('W');

  const topY = Math.min(topLeftY, topRightY);
  const botY = Math.max(botLeftY, botRightY);
  const leftX = Math.min(topLeftX, botLeftX);
  const rightX = Math.max(topRightX, botRightX);

  return (
    <div className="rounded-xl bg-[#F4F7FA] border border-[#CFD9E3] p-2.5">
      <svg
        viewBox="0 0 260 176"
        className={`w-full ${compact ? 'h-36' : 'h-44'} select-none`}
        role="img"
        aria-label={`Survey sketch for Plot #${plot.plotNumber}: North ${plot.sideNorthFt} ft, South ${plot.sideSouthFt} ft, East ${plot.sideEastFt} ft, West ${plot.sideWestFt} ft`}
      >
        <defs>
          <pattern id={`hatch-${plot.id}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke={strokeColor} strokeOpacity="0.12" strokeWidth="1" />
          </pattern>
        </defs>

        {/* Subtle blueprint grid */}
        <g stroke="#CBD5E1" strokeOpacity="0.45" strokeWidth="0.6">
          {[40, 80, 120, 160, 200, 240].map((x) => (
            <line key={`vx-${x}`} x1={x} y1="6" x2={x} y2="170" />
          ))}
          {[32, 64, 96, 128, 160].map((y) => (
            <line key={`hy-${y}`} x1="6" y1={y} x2="254" y2={y} />
          ))}
        </g>

        {/* Compass rose indicator top-right */}
        <g transform="translate(234, 24)">
          <circle r="13" fill="#FFFFFF" stroke="#0F2438" strokeWidth="1" />
          <path d="M0,-9 L3,2 L0,0 L-3,2 Z" fill="#0F2438" />
          <text x="0" y="9" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#8E6A1E">
            N
          </text>
        </g>

        {/* Highlighted adjacent roads */}
        {hasNorthRoad && (
          <g>
            <rect x={leftX - 8} y={topY - 22} width={rightX - leftX + 16} height="9" rx="2" fill="#0F2438" fillOpacity="0.88" />
            <text x={cx} y={topY - 15.5} textAnchor="middle" fontSize="6" fontWeight="700" fill="#E8C675" letterSpacing="0.8">
              NORTH ROAD · {plot.roadWidth.toUpperCase()}
            </text>
          </g>
        )}
        {hasSouthRoad && (
          <g>
            <rect x={leftX - 8} y={botY + 13} width={rightX - leftX + 16} height="9" rx="2" fill="#0F2438" fillOpacity="0.88" />
            <text x={cx} y={botY + 19.5} textAnchor="middle" fontSize="6" fontWeight="700" fill="#E8C675" letterSpacing="0.8">
              SOUTH ROAD · {plot.roadWidth.toUpperCase()}
            </text>
          </g>
        )}
        {hasEastRoad && (
          <g transform={`translate(${rightX + 20}, ${cy}) rotate(90)`}>
            <rect x="-34" y="-4.5" width="68" height="9" rx="2" fill="#0F2438" fillOpacity="0.88" />
            <text x="0" y="2" textAnchor="middle" fontSize="5.8" fontWeight="700" fill="#E8C675" letterSpacing="0.6">
              EAST ROAD
            </text>
          </g>
        )}
        {hasWestRoad && (
          <g transform={`translate(${leftX - 20}, ${cy}) rotate(-90)`}>
            <rect x="-34" y="-4.5" width="68" height="9" rx="2" fill="#0F2438" fillOpacity="0.88" />
            <text x="0" y="2" textAnchor="middle" fontSize="5.8" fontWeight="700" fill="#E8C675" letterSpacing="0.6">
              WEST ROAD
            </text>
          </g>
        )}

        {/* Plot polygon with subtle surveyor hatch */}
        <polygon points={polyStr} fill={fillColor} stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points={polyStr} fill={`url(#hatch-${plot.id})`} stroke="none" />

        {/* Center Plot label */}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="13" fontWeight="800" fill="#0F2438" fontFamily="monospace">
          #{plot.plotNumber}
        </text>
        <text x={cx} y={cy + 9} textAnchor="middle" fontSize="7.5" fontWeight="700" fill={strokeColor}>
          {plot.areaSqFt.toLocaleString('en-IN')} sft
        </text>
        <text x={cx} y={cy + 19} textAnchor="middle" fontSize="6.5" fontWeight="600" fill="#475569">
          {plot.areaSqYds} sq.yds
        </text>

        {/* Four exact side length dimension callouts */}
        <text x={cx} y={topY - 4} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0F2438" fontFamily="monospace">
          N: {plot.sideNorthFt}&apos;
        </text>
        <text x={cx} y={botY + 10} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0F2438" fontFamily="monospace">
          S: {plot.sideSouthFt}&apos;
        </text>
        <text
          x={rightX + 5}
          y={cy + 3}
          textAnchor="start"
          fontSize="8.2"
          fontWeight="800"
          fill="#0F2438"
          fontFamily="monospace"
        >
          E: {plot.sideEastFt}&apos;
        </text>
        <text
          x={leftX - 5}
          y={cy + 3}
          textAnchor="end"
          fontSize="8.2"
          fontWeight="800"
          fill="#0F2438"
          fontFamily="monospace"
        >
          W: {plot.sideWestFt}&apos;
        </text>

        {/* Corner splay note */}
        {plot.splayFt && (
          <text x="12" y="168" fontSize="6.8" fontWeight="700" fill="#0D6B57">
            ◢ {plot.splayFt}&apos; Corner Splay Included
          </text>
        )}
        {plot.plotShape === 'cross-odd' && (
          <text x="12" y="168" fontSize="6.8" fontWeight="700" fill="#0F2438">
            ◈ Cross / Irregular Bit · Avg 4-Side Area
          </text>
        )}
        {plot.plotShape === 'regular' && (
          <text x="12" y="168" fontSize="6.8" fontWeight="600" fill="#475569">
            ■ Regular Rectangular Plot
          </text>
        )}
      </svg>
    </div>
  );
}
