import type { Plot } from './types';

export const ESTATE_IMAGES: Record<string, string> = {
  hero: '/src/assets/images/hero_edr_estate_1797728542106.jpg',
  emerald_enclave: '/src/assets/images/plot_emerald_enclave_1797728543115.jpg',
  sovereign_ridge: '/src/assets/images/plot_sovereign_ridge_1797728543181.jpg',
  lotus_courtyard: '/src/assets/images/plot_lotus_courtyard_1797728540943.jpg',
  tirumala_meadows: '/src/assets/images/edr_verified_title_aerial_1797733913295.jpg',
  golden_banyan: '/src/assets/images/plot_golden_banyan_1797734236696.jpg',
  crestwood_greens: '/src/assets/images/plot_crestwood_greens_1797734237752.jpg',
  buy_sell_handover: '/src/assets/images/edr_buy_sell_handover_1797733901848.jpg',
  verified_title_aerial: '/src/assets/images/edr_verified_title_aerial_1797733913295.jpg',
  clubhouse_lifestyle: '/src/assets/images/edr_clubhouse_lifestyle_1797734239227.jpg',
  family_site_visit: '/src/assets/images/edr_family_site_visit_1797734238269.jpg',
  clear_title_docs: '/src/assets/images/edr_clear_title_docs_1797734239809.jpg',
  emblem_dark: '/src/assets/images/edr_groups_emblem_dark_1797736200500.jpg',
  emblem_light: '/src/assets/images/edr_groups_emblem_light_1797736200392.jpg',
};

export type ProjectKey =
  | 'emerald_enclave'
  | 'sovereign_ridge'
  | 'lotus_courtyard'
  | 'tirumala_meadows'
  | 'golden_banyan'
  | 'crestwood_greens';

export interface BrochureProject {
  key: ProjectKey;
  name: string;
  location: string;
  corridor: string;
  approval: string;
  totalAcres: string;
  totalPlots: string;
  roadWidths: string;
  pricePerSqFtRange: string;
  priceRange: string;
  areaRange: string;
  possession: string;
  description: string;
  fullSummary: string;
  amenities: string[];
  highlights: { label: string; value: string }[];
  image: string;
}

export const LANDING_PROJECTS: BrochureProject[] = [
  {
    key: 'emerald_enclave',
    name: 'EDR Emerald Enclave',
    location: 'Shadnagar Highway Corridor, Hyderabad',
    corridor: 'NH-44 · 35 mins from RGIA Airport',
    approval: 'DTCP & RERA Approved',
    totalAcres: '28 Acres',
    totalPlots: '108 Plots (Phase I)',
    roadWidths: '40 ft & 60 ft Blacktop Roads',
    pricePerSqFtRange: '₹1,100 – ₹1,450 / sq.ft',
    priceRange: '₹10,000 Share – ₹48 L',
    areaRange: '100 – 400 Sq.Yds',
    possession: 'Immediate Spot Registration',
    description:
      'Tree-lined 40 ft paved avenues, underground utilities, and immediate clear-title registration across 108 numbered plots.',
    fullSummary:
      'EDR Emerald Enclave sits directly along the expanding NH-44 Shadnagar growth belt with finalized DTCP layout sanctions and RERA registration. Every plot features underground electricity, storm-water harvesting pits, demarcated granite corner stones, and 100% clear link title history verified for instant spot registration.',
    amenities: [
      'Grand Stone Entrance Pavilion with 24×7 Security',
      '40 ft & 60 ft Internal Blacktop Avenues with Solar LEDs',
      '2.5-Acre Landscaped Avenue Park & Jogging Track',
      'Underground Drainage, Overhead Water Tank & Bore Wells',
      'Rain-Tree Plantation & Footpath Pavers Along Every Lane',
      'Complete Compound Wall with Clear Plot Demarcation',
    ],
    highlights: [
      { label: 'Airport Access', value: '35 Mins to RGIA' },
      { label: 'Approval No.', value: 'DTCP / TL-2026-EE' },
      { label: 'Clear Title', value: '30-Year EC Verified' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.emerald_enclave,
  },
  {
    key: 'sovereign_ridge',
    name: 'EDR Sovereign Ridge',
    location: 'Mokila–Shankarpally Hills, West Hyderabad',
    corridor: 'Financial District & Kokapet · 25 mins',
    approval: 'HMDA Final Layout',
    totalAcres: '42 Acres',
    totalPlots: '108 Villa Plots',
    roadWidths: '40 ft, 60 ft & 80 ft Boulevards',
    pricePerSqFtRange: '₹2,600 – ₹3,400 / sq.ft',
    priceRange: '₹50 L – ₹3.5 Cr',
    areaRange: '250 – 850 Sq.Yds',
    possession: 'Ready for Villa Construction',
    description:
      'Elevated terraced villa plots surrounding a contemporary architectural clubhouse with landscaped ridge trails and 24/7 gated security.',
    fullSummary:
      'Crafted across naturally elevated terrain in the sought-after Mokila–Shankarpally villa zone, EDR Sovereign Ridge offers expansive corner and east-facing residential parcels built around a signature timber-and-concrete clubhouse pavilion overlooking the western valley.',
    amenities: [
      'Signature 18,000 sq.ft Ridge Clubhouse Pavilion',
      'Temperature-Controlled Deck & Private Lounge Suites',
      'Elevated Terraced Gardens & Sunset Walking Trails',
      'Underground Fiber, Power & Municipal Water Provision',
      'Dedicated EV Charging Bays & Visitor Parking Plaza',
      'Automated Boom Barriers with License-Plate Entry',
    ],
    highlights: [
      { label: 'IT Corridor', value: '25 Mins to Financial Dist.' },
      { label: 'Approval No.', value: 'HMDA / FIN-2026-SR' },
      { label: 'Elevation', value: '1,860 ft Ridge Crest' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.sovereign_ridge,
  },
  {
    key: 'lotus_courtyard',
    name: 'EDR Lotus Courtyard',
    location: 'ORR Exit 14, Tukkuguda, South Hyderabad',
    corridor: 'Outer Ring Road & Fab City · 15 mins to RGIA',
    approval: 'HMDA & RERA Registered',
    totalAcres: '54 Acres',
    totalPlots: '108 Estate Parcels',
    roadWidths: '60 ft & 100 ft Grand Boulevards',
    pricePerSqFtRange: '₹3,900 – ₹4,800 / sq.ft',
    priceRange: '₹1 Cr – ₹10 Cr',
    areaRange: '350 – 2,600 Sq.Yds',
    possession: 'Immediate Registration & Handover',
    description:
      'Flagship low-density estate parcels built around a reflecting water courtyard, limestone walkways, and institutional corner plots.',
    fullSummary:
      'EDR Lotus Courtyard is our flagship low-density estate sanctuary positioned minutes from Outer Ring Road Exit 14 and the international airport. Designed for generational families and institutional investors seeking ₹1 Cr to ₹10 Cr landmark land parcels with serene water-courtyard architecture.',
    amenities: [
      'Central Reflecting Lotus Courtyard & Timber Pergolas',
      'Limestone Promenade Trails & Botanical Groves',
      'Private Helipad-Ready Reserve Lawn & Concierge Gate',
      '100 ft Main Institutional Approach Avenue',
      'Dedicated Rainwater Catchment & Solar Micro-Grid Ready',
      'Full Title Insurance Assistance & Legal Escrow Desk',
    ],
    highlights: [
      { label: 'Airport & ORR', value: '15 Mins to RGIA / Exit 14' },
      { label: 'Approval No.', value: 'HMDA / RERA-2026-LC' },
      { label: 'Density', value: 'Low-Density Estate Lots' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.lotus_courtyard,
  },
];

export interface ShowcaseProject extends Omit<BrochureProject, 'key'> {
  id: string;
  map3DKey: ProjectKey;
  statusTag: string;
  videoUrl?: string;
}

export const SHOWCASE_PROJECTS: ShowcaseProject[] = [
  {
    ...LANDING_PROJECTS[0],
    id: 'emerald_enclave',
    map3DKey: 'emerald_enclave',
    statusTag: 'Ready for Registration',
  },
  {
    ...LANDING_PROJECTS[1],
    id: 'sovereign_ridge',
    map3DKey: 'sovereign_ridge',
    statusTag: 'Fast Selling',
  },
  {
    ...LANDING_PROJECTS[2],
    id: 'lotus_courtyard',
    map3DKey: 'lotus_courtyard',
    statusTag: 'Flagship Estate',
  },
  {
    id: 'tirumala_meadows',
    map3DKey: 'tirumala_meadows',
    statusTag: 'Tirupathi Launch',
    name: 'EDR Tirumala Meadows',
    location: 'Renigunta Airport Road, Tirupathi',
    corridor: 'Tirupathi International Airport · 12 mins',
    approval: 'TUDA & RERA Approved',
    totalAcres: '34 Acres',
    totalPlots: '120 Plots',
    roadWidths: '40 ft & 60 ft Cement Roads',
    pricePerSqFtRange: '₹1,650 – ₹2,100 / sq.ft',
    priceRange: '₹2.5 L – ₹85 L',
    areaRange: '150 – 500 Sq.Yds',
    possession: 'Immediate Spot Registration',
    description:
      'Premier gated plotted enclave minutes from Tirupathi Airport with wide avenues, temple-town connectivity, and underground utilities.',
    fullSummary:
      'EDR Tirumala Meadows is positioned along the rapidly expanding Renigunta Airport corridor in Tirupathi. Backed by TUDA and RERA sanctions, the layout brings together avenue plantations, solar lighting, underground power cabling, and hassle-free clear titles ideal for family homes or appreciation-focused land portfolios.',
    amenities: [
      'Grand Archway Entrance with 24×7 Security Desk',
      '40 ft & 60 ft Internal Paved Boulevards',
      'Central Landscaped Park & Senior Walking Trail',
      'Underground Water Lines & Storm-Water Drains',
      'Children Play Arena & Open Meditation Deck',
      'Full Perimeter Compound Wall & Granite Demarcation',
    ],
    highlights: [
      { label: 'Airport Access', value: '12 Mins to Tirupathi Airport' },
      { label: 'Approval No.', value: 'TUDA / RERA-2026-TM' },
      { label: 'Clear Title', value: '30-Year EC Verified' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.tirumala_meadows,
  },
  {
    id: 'golden_banyan',
    map3DKey: 'golden_banyan',
    statusTag: 'Highway Corridor',
    name: 'EDR Golden Banyan',
    location: 'Chandragiri Heritage Highway, Tirupathi',
    corridor: 'NH-71 · 18 mins from Tirupathi Central',
    approval: 'DTCP Final Layout',
    totalAcres: '26 Acres',
    totalPlots: '96 Villa Plots',
    roadWidths: '40 ft & 50 ft Blacktop Roads',
    pricePerSqFtRange: '₹1,400 – ₹1,850 / sq.ft',
    priceRange: '₹4 L – ₹1.2 Cr',
    areaRange: '180 – 600 Sq.Yds',
    possession: 'Ready for Villa Construction',
    description:
      'Scenic foothills villa plots along the Chandragiri heritage corridor surrounded by mature banyan groves and clean groundwater.',
    fullSummary:
      'Nestled against calm green hills near Chandragiri, EDR Golden Banyan pairs resort-calm residential plots with effortless access to Tirupathi Central and educational institutions. Clear-title parcels are demarcated and ready for immediate villa construction or long-term land banking.',
    amenities: [
      'Tree-Lined Heritage Entrance Drive',
      'Boutique Weekend Clubhouse & Lounge Lawn',
      'Underground Electricity & Street LED Grid',
      'Rainwater Recharge Wells & Avenue Plantations',
      'Dedicated Visitor Bays & Security CCTV Coverage',
      'Spot Registration & Legal Assistance Desk',
    ],
    highlights: [
      { label: 'City Access', value: '18 Mins to Tirupathi' },
      { label: 'Approval No.', value: 'DTCP / AP-2026-GB' },
      { label: 'Terrain', value: 'Elevated Green Foothills' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.golden_banyan,
  },
  {
    id: 'crestwood_greens',
    map3DKey: 'crestwood_greens',
    statusTag: 'Pre-Launch',
    name: 'EDR Crestwood Greens',
    location: 'Sri City – Naidupeta Belt, AP',
    corridor: 'NH-16 Industrial Corridor · 45 mins to Tirupathi',
    approval: 'RERA Registered Layout',
    totalAcres: '62 Acres',
    totalPlots: '200 Mega Plots',
    roadWidths: '60 ft & 80 ft Grand Roads',
    pricePerSqFtRange: '₹950 – ₹1,350 / sq.ft',
    priceRange: '₹1.5 L – ₹2.8 Cr',
    areaRange: '150 – 1,200 Sq.Yds',
    possession: 'Phased Handover 2026',
    description:
      'High-growth highway investment plots targeting the booming Sri City – Naidupeta manufacturing and logistics corridor.',
    fullSummary:
      'Positioned squarely along the high-appreciation NH-16 belt connecting Tirupathi, Sri City, and Chennai, EDR Crestwood Greens delivers scalable residential and institutional land parcels with wide freight-ready approach avenues and transparent legal documentation.',
    amenities: [
      '80 ft Direct Highway Access Boulevard',
      'Large Central Green Spine & Amphitheatre Lawn',
      'Overhead Storage Reservoirs & Underground Power',
      'Gated Security Checkpoints with Boom Barriers',
      'Avenue Greenery & Dedicated Cycle Track',
      'End-to-End Registration & Escrow Support',
    ],
    highlights: [
      { label: 'Highway Belt', value: 'Direct NH-16 Access' },
      { label: 'Approval No.', value: 'RERA / AP-2026-CG' },
      { label: 'Growth Hub', value: 'Sri City & Naidupeta' },
      { label: 'Current Offer', value: '100% Return (Limited)' },
    ],
    image: ESTATE_IMAGES.crestwood_greens,
  },
];

export interface MasterplanPlot {
  id: string;
  projectKey: ProjectKey;
  plotNumber: number; // 1..108
  displayCode: string; // e.g. "1", "2", "108"
  block: 'Block A' | 'Block B' | 'Block C' | 'Block D';
  location: string;
  roadWidth: string;
  widthFt: number;
  depthFt: number;
  plotShape: 'regular' | 'corner-splay' | 'cross-odd';
  shapeLabel: 'Regular Plot' | 'Corner Splay' | 'Cross / Odd-Bit';
  sideNorthFt: number;
  sideSouthFt: number;
  sideEastFt: number;
  sideWestFt: number;
  splayFt?: number;
  roadSides: ('N' | 'S' | 'E' | 'W')[];
  dimensionsShort: string;
  areaSqFt: number;
  areaSqYds: number;
  areaCents: number;
  pricePerSqFt: number;
  totalCost: number;
  facing: string;
  facingShort: 'E' | 'W' | 'N' | 'S' | 'NE' | 'SE' | 'NW' | 'SW';
  approval: string;
  status: 'available' | 'reserved' | 'sold';
  corner: boolean;
}

export interface BlueprintConfig {
  prefix: string;
  cityTag: string;
  approval: string;
  baseRate: number;
  totalPlots: number;
  colsPerBlock: 8 | 9 | 10;
  rowsPerBlock: 3 | 4 | 5;
  blockNames: ['Block A' | string, string, string, string];
  highwayLabel: string;
  roadSpineLabel: string;
  gateLabel: string;
  boulevardLabel: string;
  centerpieceLabel: string;
  centerpieceClass: string;
  soldMod: number;
  reservedMod: number;
  dims: [number, number][];
}

export const PROJECT_BLUEPRINT: Record<ProjectKey, BlueprintConfig> = {
  emerald_enclave: {
    prefix: 'EE',
    cityTag: 'Shadnagar Highway Corridor',
    approval: 'DTCP & RERA',
    baseRate: 1150,
    totalPlots: 108,
    colsPerBlock: 9,
    rowsPerBlock: 3,
    blockNames: ['Sector A', 'Sector B', 'Sector C', 'Sector D'],
    highwayLabel: 'NH-44 SHADNAGAR HIGHWAY',
    roadSpineLabel: '40FT AVENUE',
    gateLabel: 'GRAND STONE GATE →',
    boulevardLabel: '← 60FT BOULEVARD',
    centerpieceLabel: '2.5 ACRE LANDSCAPED PARK · PLAY LAWN & WATER TANK',
    centerpieceClass: 'bg-[#0D6B57] border-[#72D6BE]/40 text-white',
    soldMod: 7,
    reservedMod: 6,
    dims: [
      [30, 30],
      [30, 40],
      [30, 45],
      [35, 45],
      [40, 45],
      [40, 50],
    ],
  },
  sovereign_ridge: {
    prefix: 'SR',
    cityTag: 'Mokila–Shankarpally Hills',
    approval: 'HMDA Final',
    baseRate: 2750,
    totalPlots: 108,
    colsPerBlock: 9,
    rowsPerBlock: 3,
    blockNames: ['Ridge A', 'Ridge B', 'Valley C', 'Valley D'],
    highwayLabel: 'MOKILA–SHANKARPALLY 80FT ROAD',
    roadSpineLabel: '50FT DRIVE',
    gateLabel: 'RIDGE CONCIERGE →',
    boulevardLabel: '← 80FT BOULEVARD',
    centerpieceLabel: '18,000 SFT RIDGE CLUBHOUSE & TERRACE DECK',
    centerpieceClass: 'bg-[#8B6821] border-[#F6D686]/50 text-white',
    soldMod: 5,
    reservedMod: 8,
    dims: [
      [40, 55],
      [45, 60],
      [50, 60],
      [50, 72],
      [60, 60],
      [60, 75],
    ],
  },
  lotus_courtyard: {
    prefix: 'LC',
    cityTag: 'ORR Exit 14, Tukkuguda',
    approval: 'HMDA & RERA',
    baseRate: 4100,
    totalPlots: 108,
    colsPerBlock: 9,
    rowsPerBlock: 3,
    blockNames: ['Court A', 'Court B', 'Estate C', 'Estate D'],
    highwayLabel: 'ORR EXIT 14 · 100FT APPROACH',
    roadSpineLabel: '60FT WALK',
    gateLabel: 'COURTYARD ENTRY →',
    boulevardLabel: '← 100FT GRAND WAY',
    centerpieceLabel: 'CENTRAL LOTUS COURTYARD · WATER POOL & PERGOLA',
    centerpieceClass: 'bg-[#0F766E] border-[#99F6E4]/45 text-white',
    soldMod: 9,
    reservedMod: 5,
    dims: [
      [50, 60],
      [60, 75],
      [60, 90],
      [75, 100],
      [80, 100],
      [90, 120],
    ],
  },
  tirumala_meadows: {
    prefix: 'TM',
    cityTag: 'Renigunta Airport Road, Tirupathi',
    approval: 'TUDA & RERA',
    baseRate: 1700,
    totalPlots: 120,
    colsPerBlock: 10,
    rowsPerBlock: 3,
    blockNames: ['Padmavathi A', 'Govinda B', 'Srinivasa C', 'Balaji D'],
    highwayLabel: 'TIRUPATHI AIRPORT 60FT CORRIDOR',
    roadSpineLabel: '40FT CEMENT',
    gateLabel: 'GOPURAM ARCH →',
    boulevardLabel: '← 60FT MAIN ROAD',
    centerpieceLabel: 'TEMPLE-VIEW AVENUE PARK · MEDITATION DECK & PLAY ARENA',
    centerpieceClass: 'bg-[#9A5B13] border-[#FDE047]/45 text-white',
    soldMod: 8,
    reservedMod: 6,
    dims: [
      [30, 45],
      [35, 45],
      [40, 45],
      [40, 50],
      [45, 60],
      [50, 60],
    ],
  },
  golden_banyan: {
    prefix: 'GB',
    cityTag: 'Chandragiri Highway, Tirupathi',
    approval: 'DTCP Final',
    baseRate: 1450,
    totalPlots: 96,
    colsPerBlock: 8,
    rowsPerBlock: 3,
    blockNames: ['Grove A', 'Grove B', 'Foothill C', 'Foothill D'],
    highwayLabel: 'NH-71 CHANDRAGIRI HERITAGE HIGHWAY',
    roadSpineLabel: '40FT LANE',
    gateLabel: 'HERITAGE GATE →',
    boulevardLabel: '← 50FT BLACKTOP',
    centerpieceLabel: 'BANYAN HERITAGE LAWN · WEEKEND CLUBHOUSE & LOUNGE',
    centerpieceClass: 'bg-[#115E59] border-[#5EEAD4]/40 text-white',
    soldMod: 6,
    reservedMod: 9,
    dims: [
      [36, 45],
      [40, 45],
      [40, 54],
      [45, 60],
      [50, 60],
      [60, 90],
    ],
  },
  crestwood_greens: {
    prefix: 'CG',
    cityTag: 'Sri City – Naidupeta Belt, AP',
    approval: 'RERA Registered',
    baseRate: 1025,
    totalPlots: 200,
    colsPerBlock: 10,
    rowsPerBlock: 5,
    blockNames: ['East Zone A', 'West Zone B', 'North Zone C', 'South Zone D'],
    highwayLabel: 'NH-16 SRI CITY 80FT INDUSTRIAL CORRIDOR',
    roadSpineLabel: '60FT SPINE',
    gateLabel: 'HIGHWAY PLAZA →',
    boulevardLabel: '← 80FT GRAND WAY',
    centerpieceLabel: 'CENTRAL GREEN SPINE · AMPHITHEATRE & CYCLE TRACK',
    centerpieceClass: 'bg-[#1E4F46] border-[#6EE7B7]/40 text-white',
    soldMod: 10,
    reservedMod: 7,
    dims: [
      [30, 45],
      [35, 50],
      [40, 50],
      [40, 60],
      [50, 60],
      [60, 75],
    ],
  },
};

function generateProjectPlots(projectKey: ProjectKey): MasterplanPlot[] {
  const cfg = PROJECT_BLUEPRINT[projectKey];
  const plots: MasterplanPlot[] = [];
  const plotsPerBlock = cfg.colsPerBlock * cfg.rowsPerBlock;
  const canonicalBlocks: ('Block A' | 'Block B' | 'Block C' | 'Block D')[] = [
    'Block A',
    'Block B',
    'Block C',
    'Block D',
  ];

  for (let n = 1; n <= cfg.totalPlots; n++) {
    const blockIdx = Math.floor((n - 1) / plotsPerBlock);
    const localIdx = (n - 1) % plotsPerBlock;
    const rowInBlock = Math.floor(localIdx / cfg.colsPerBlock);
    const colInBlock = localIdx % cfg.colsPerBlock;
    const corner = colInBlock === 0 || colInBlock === cfg.colsPerBlock - 1;

    let facing = 'East';
    let facingShort: MasterplanPlot['facingShort'] = 'E';
    if (rowInBlock === 0) {
      if (colInBlock === 0) {
        facing = 'North-East Corner';
        facingShort = 'NE';
      } else if (colInBlock === cfg.colsPerBlock - 1) {
        facing = 'North-West Corner';
        facingShort = 'NW';
      } else {
        facing = colInBlock % 2 === 0 ? 'North' : 'East';
        facingShort = colInBlock % 2 === 0 ? 'N' : 'E';
      }
    } else if (rowInBlock === cfg.rowsPerBlock - 1) {
      if (colInBlock === 0) {
        facing = 'South-East Corner';
        facingShort = 'SE';
      } else if (colInBlock === cfg.colsPerBlock - 1) {
        facing = 'South-West Corner';
        facingShort = 'SW';
      } else {
        facing = colInBlock % 2 === 0 ? 'South' : 'East';
        facingShort = colInBlock % 2 === 0 ? 'S' : 'E';
      }
    } else {
      if (colInBlock === 0) {
        facing = 'East Corner';
        facingShort = 'E';
      } else if (colInBlock === cfg.colsPerBlock - 1) {
        facing = 'West Corner';
        facingShort = 'W';
      } else {
        facing = (colInBlock + rowInBlock) % 2 === 0 ? 'East' : 'West';
        facingShort = (colInBlock + rowInBlock) % 2 === 0 ? 'E' : 'W';
      }
    }

    const [baseW, baseD] = cfg.dims[(n + rowInBlock + blockIdx) % cfg.dims.length];

    // Determine authentic brochure plot geometry:
    // - Corner splay plots at outer block edges
    // - Cross / irregular odd-bit plots along road bends & end transitions
    // - Standard rectangular plots everywhere else
    const isCrossOdd =
      !corner &&
      (localIdx === cfg.colsPerBlock - 2 ||
        (rowInBlock === 1 && (n + blockIdx) % 5 === 0) ||
        (n % 11 === 0));

    let plotShape: MasterplanPlot['plotShape'] = 'regular';
    let shapeLabel: MasterplanPlot['shapeLabel'] = 'Regular Plot';
    let sideNorthFt = baseW;
    let sideSouthFt = baseW;
    let sideEastFt = baseD;
    let sideWestFt = baseD;
    let splayFt: number | undefined;

    if (corner) {
      plotShape = 'corner-splay';
      shapeLabel = 'Corner Splay';
      splayFt = baseW >= 50 ? 10 : 8;
      // Realistic slight boundary variance on a few corner parcels
      if (n % 3 === 0) {
        sideNorthFt = baseW + 4;
        sideEastFt = baseD + 3;
      }
    } else if (isCrossOdd) {
      plotShape = 'cross-odd';
      shapeLabel = 'Cross / Odd-Bit';
      const varN = [4, 6, -3, 8, 5][(n + blockIdx) % 5];
      const varS = [-2, 0, 3, 2, -4][(n + rowInBlock) % 5];
      const varE = [5, -3, 6, 4, 2][(n + colInBlock) % 5];
      const varW = [0, 3, -2, 0, 4][(n + blockIdx + 1) % 5];
      sideNorthFt = Math.max(24, baseW + varN);
      sideSouthFt = Math.max(24, baseW + varS);
      sideEastFt = Math.max(30, baseD + varE);
      sideWestFt = Math.max(30, baseD + varW);
    }

    // Road edges matching facing & corner orientation
    const roadSides: ('N' | 'S' | 'E' | 'W')[] = [];
    if (facingShort.includes('N')) roadSides.push('N');
    if (facingShort.includes('S')) roadSides.push('S');
    if (facingShort.includes('E')) roadSides.push('E');
    if (facingShort.includes('W')) roadSides.push('W');
    if (corner && roadSides.length === 1) {
      roadSides.push(rowInBlock === 0 ? 'N' : 'S');
    }

    // Surveyor-accurate area calculation:
    // Average opposite sides for cross/irregular plots, minus triangular splay for corner plots
    const avgW = (sideNorthFt + sideSouthFt) / 2;
    const avgD = (sideEastFt + sideWestFt) / 2;
    const rawArea = avgW * avgD - (splayFt ? (splayFt * splayFt) / 2 : 0);
    const areaSqFt = Math.round(rawArea);
    const areaSqYds = Math.round((areaSqFt / 9) * 10) / 10;
    const areaCents = Math.round((areaSqFt / 435.6) * 100) / 100;

    const dimensionsShort =
      plotShape === 'cross-odd'
        ? 'CROSS'
        : `${baseW}×${baseD}`;

    const roadWidth = corner ? '60 ft Boulevard' : rowInBlock === 1 ? '40 ft Park Avenue' : '40 ft Road';
    const premium =
      (corner ? 250 : 0) +
      (facing.includes('East') ? 100 : 0) +
      (rowInBlock === 1 ? 75 : 0) +
      (plotShape === 'cross-odd' ? 40 : 0);
    const pricePerSqFt = cfg.baseRate + premium;
    // Exact honest brochure math: Area × Price per sq.ft (rounded to nearest ₹1,000)
    const totalCost = Math.round((areaSqFt * pricePerSqFt) / 1000) * 1000;

    let status: MasterplanPlot['status'] = 'available';
    if (n % cfg.soldMod === 0) status = 'sold';
    else if (n % cfg.reservedMod === 0) status = 'reserved';

    const displayBlock = cfg.blockNames[blockIdx] || canonicalBlocks[blockIdx];
    plots.push({
      id: `${cfg.prefix.toLowerCase()}-${n}`,
      projectKey,
      plotNumber: n,
      displayCode: String(n),
      block: canonicalBlocks[blockIdx],
      location: `${displayBlock} · Lane ${rowInBlock + 1}, ${cfg.cityTag}`,
      roadWidth,
      widthFt: Math.round(avgW),
      depthFt: Math.round(avgD),
      plotShape,
      shapeLabel,
      sideNorthFt,
      sideSouthFt,
      sideEastFt,
      sideWestFt,
      splayFt,
      roadSides,
      dimensionsShort,
      areaSqFt,
      areaSqYds,
      areaCents,
      pricePerSqFt,
      totalCost,
      facing,
      facingShort,
      approval: cfg.approval,
      status,
      corner,
    });
  }

  return plots;
}

export const MASTERPLAN_PLOTS: Record<ProjectKey, MasterplanPlot[]> = {
  emerald_enclave: generateProjectPlots('emerald_enclave'),
  sovereign_ridge: generateProjectPlots('sovereign_ridge'),
  lotus_courtyard: generateProjectPlots('lotus_courtyard'),
  tirumala_meadows: generateProjectPlots('tirumala_meadows'),
  golden_banyan: generateProjectPlots('golden_banyan'),
  crestwood_greens: generateProjectPlots('crestwood_greens'),
};

export const SAMPLE_PLOTS_SEED: Omit<Plot, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    projectName: 'EDR Emerald Enclave',
    plotNumber: '1',
    location: 'Block A · Shadnagar Highway Corridor',
    areaSqYds: 100,
    price: 100000,
    facing: 'East',
    approval: 'DTCP Approved',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: Math.round((100000 / 24) * 100) / 100,
    imageKey: 'emerald_enclave',
    description: 'Plot #1 starter allocation inside Phase I with clear link documents, 40 ft avenue frontage, and 24-month cashback eligibility.',
  },
  {
    projectName: 'EDR Emerald Enclave',
    plotNumber: '12',
    location: 'Block A · Avenue Lane 2, Shadnagar',
    areaSqYds: 150,
    price: 500000,
    facing: 'North-East Corner',
    approval: 'DTCP & RERA',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: Math.round((500000 / 24) * 100) / 100,
    imageKey: 'emerald_enclave',
    description: 'Corner residential plot adjacent to the avenue park zone.',
  },
  {
    projectName: 'EDR Emerald Enclave',
    plotNumber: '24',
    location: 'Block A · Park Avenue, Shadnagar',
    areaSqYds: 200,
    price: 1000000,
    facing: 'East',
    approval: 'DTCP & RERA',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: Math.round((1000000 / 24) * 100) / 100,
    imageKey: 'emerald_enclave',
    description: 'Popular ₹10 Lakh east-facing family plot returning ₹41,666.67/month after cooling.',
  },
  {
    projectName: 'EDR Emerald Enclave',
    plotNumber: '38',
    location: 'Block B · Central Boulevard, Shadnagar',
    areaSqYds: 267,
    price: 2400000,
    facing: 'North',
    approval: 'DTCP & RERA',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: 100000,
    imageKey: 'emerald_enclave',
    description: 'Prime parcel yielding ₹1,00,000/month for 24 consecutive months post cooling.',
  },
  {
    projectName: 'EDR Sovereign Ridge',
    plotNumber: '14',
    location: 'Block A · Mokila–Shankarpally Hills',
    areaSqYds: 400,
    price: 6000000,
    facing: 'East',
    approval: 'HMDA Final Layout',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: 250000,
    imageKey: 'sovereign_ridge',
    description: 'Elevated hillside villa plot overlooking the western valley and clubhouse pavilion.',
  },
  {
    projectName: 'EDR Sovereign Ridge',
    plotNumber: '52',
    location: 'Block B · Mokila–Shankarpally Hills',
    areaSqYds: 600,
    price: 12000000,
    facing: 'North-East Corner',
    approval: 'HMDA Final Layout',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: 500000,
    imageKey: 'sovereign_ridge',
    description: 'Flagship ridge corner estate plot with panoramic twilight views.',
  },
  {
    projectName: 'EDR Lotus Courtyard',
    plotNumber: '9',
    location: 'Block A · ORR Exit 14, Tukkuguda',
    areaSqYds: 1000,
    price: 36000000,
    facing: 'East',
    approval: 'HMDA & RERA',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: 1500000,
    imageKey: 'lotus_courtyard',
    description: 'Courtyard-facing mansion plot near the international airport growth corridor.',
  },
  {
    projectName: 'EDR Lotus Courtyard',
    plotNumber: '108',
    location: 'Block D · ORR Exit 14, Tukkuguda',
    areaSqYds: 2600,
    price: 100000000,
    facing: 'East Main Corner',
    approval: 'HMDA & RERA',
    status: 'available',
    coolingMonths: 1,
    payoutMonths: 24,
    monthlyPayout: Math.round((100000000 / 24) * 100) / 100,
    imageKey: 'lotus_courtyard',
    description: 'Sovereign institutional flagship parcel (₹10 Cr ceiling) eligible for full 24-month return.',
  },
];
