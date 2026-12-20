import type { Plot } from './types';

export const ESTATE_IMAGES: Record<string, string> = {
  hero: '/src/assets/images/hero_edr_estate_1797728542106.jpg',
  emerald_enclave: '/src/assets/images/plot_emerald_enclave_1797728543115.jpg',
  sovereign_ridge: '/src/assets/images/plot_sovereign_ridge_1797728543181.jpg',
  lotus_courtyard: '/src/assets/images/plot_lotus_courtyard_1797728540943.jpg',
};

export type ProjectKey = 'emerald_enclave' | 'sovereign_ridge' | 'lotus_courtyard';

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
    map3DKey: 'emerald_enclave',
    statusTag: 'Tirupathi Launch',
    name: 'EDR Tirumala Meadows',
    location: 'Renigunta Airport Road, Tirupathi',
    corridor: 'Tirupathi International Airport · 12 mins',
    approval: 'TUDA & RERA Approved',
    totalAcres: '34 Acres',
    totalPlots: '142 Plots',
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
    image: ESTATE_IMAGES.hero,
  },
  {
    id: 'golden_banyan',
    map3DKey: 'sovereign_ridge',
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
    image: ESTATE_IMAGES.sovereign_ridge,
  },
  {
    id: 'crestwood_greens',
    map3DKey: 'lotus_courtyard',
    statusTag: 'Pre-Launch',
    name: 'EDR Crestwood Greens',
    location: 'Sri City – Naidupeta Belt, AP',
    corridor: 'NH-16 Industrial Corridor · 45 mins to Tirupathi',
    approval: 'RERA Registered Layout',
    totalAcres: '62 Acres',
    totalPlots: '210 Mega Plots',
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
    image: ESTATE_IMAGES.emerald_enclave,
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
  areaSqFt: number;
  areaSqYds: number;
  pricePerSqFt: number;
  totalCost: number;
  facing: string;
  facingShort: 'E' | 'W' | 'N' | 'S' | 'NE' | 'SE' | 'NW' | 'SW';
  approval: string;
  status: 'available' | 'reserved' | 'sold';
  corner: boolean;
}

const PROJECT_BLUEPRINT: Record<
  ProjectKey,
  {
    prefix: string;
    cityTag: string;
    approval: string;
    baseRate: number;
    dims: [number, number][];
  }
> = {
  emerald_enclave: {
    prefix: 'EE',
    cityTag: 'Shadnagar Highway Corridor',
    approval: 'DTCP & RERA',
    baseRate: 1150,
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
    dims: [
      [50, 60],
      [60, 75],
      [60, 90],
      [75, 100],
      [80, 100],
      [90, 120],
    ],
  },
};

function generate108Plots(projectKey: ProjectKey): MasterplanPlot[] {
  const cfg = PROJECT_BLUEPRINT[projectKey];
  const plots: MasterplanPlot[] = [];
  const blocks: ('Block A' | 'Block B' | 'Block C' | 'Block D')[] = [
    'Block A',
    'Block B',
    'Block C',
    'Block D',
  ];

  // 4 blocks × 27 plots each = 108 numbered plots (3 rows of 9 plots per block)
  for (let n = 1; n <= 108; n++) {
    const blockIdx = Math.floor((n - 1) / 27);
    const localIdx = (n - 1) % 27;
    const rowInBlock = Math.floor(localIdx / 9); // 0, 1, 2
    const colInBlock = localIdx % 9; // 0..8
    const corner = colInBlock === 0 || colInBlock === 8;

    let facing = 'East';
    let facingShort: MasterplanPlot['facingShort'] = 'E';
    if (rowInBlock === 0) {
      if (colInBlock === 0) {
        facing = 'North-East Corner';
        facingShort = 'NE';
      } else if (colInBlock === 8) {
        facing = 'North-West Corner';
        facingShort = 'NW';
      } else {
        facing = colInBlock % 2 === 0 ? 'North' : 'East';
        facingShort = colInBlock % 2 === 0 ? 'N' : 'E';
      }
    } else if (rowInBlock === 1) {
      if (colInBlock === 0) {
        facing = 'East Corner';
        facingShort = 'E';
      } else if (colInBlock === 8) {
        facing = 'West Corner';
        facingShort = 'W';
      } else {
        facing = colInBlock % 2 === 0 ? 'East' : 'West';
        facingShort = colInBlock % 2 === 0 ? 'E' : 'W';
      }
    } else {
      if (colInBlock === 0) {
        facing = 'South-East Corner';
        facingShort = 'SE';
      } else if (colInBlock === 8) {
        facing = 'South-West Corner';
        facingShort = 'SW';
      } else {
        facing = colInBlock % 2 === 0 ? 'South' : 'East';
        facingShort = colInBlock % 2 === 0 ? 'S' : 'E';
      }
    }

    const [widthFt, depthFt] = cfg.dims[(n + rowInBlock + blockIdx) % cfg.dims.length];
    const areaSqFt = widthFt * depthFt;
    const areaSqYds = Math.round(areaSqFt / 9);
    const roadWidth = corner ? '60 ft Boulevard' : rowInBlock === 1 ? '40 ft Park Avenue' : '40 ft Road';
    const premium = (corner ? 250 : 0) + (facing.includes('East') ? 100 : 0) + (rowInBlock === 1 ? 75 : 0);
    const pricePerSqFt = cfg.baseRate + premium;
    let totalCost = Math.round((areaSqFt * pricePerSqFt) / 10000) * 10000;

    // Make plot #1 in Lotus Courtyard the flagship ₹10 Cr parcel, and plot #1 in Emerald Enclave ₹1L starter demo
    if (projectKey === 'emerald_enclave' && n === 1) totalCost = 100000;
    if (projectKey === 'emerald_enclave' && n === 2) totalCost = 500000;
    if (projectKey === 'emerald_enclave' && n === 3) totalCost = 1000000;
    if (projectKey === 'lotus_courtyard' && n === 108) totalCost = 100000000;

    // Deterministic availability mix (~74 available, ~17 reserved, ~17 sold)
    let status: MasterplanPlot['status'] = 'available';
    if (n % 7 === 0) status = 'sold';
    else if (n % 6 === 0) status = 'reserved';

    plots.push({
      id: `${cfg.prefix.toLowerCase()}-${n}`,
      projectKey,
      plotNumber: n,
      displayCode: String(n),
      block: blocks[blockIdx],
      location: `${blocks[blockIdx]} · Lane ${rowInBlock + 1}, ${cfg.cityTag}`,
      roadWidth,
      widthFt,
      depthFt,
      areaSqFt,
      areaSqYds,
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
  emerald_enclave: generate108Plots('emerald_enclave'),
  sovereign_ridge: generate108Plots('sovereign_ridge'),
  lotus_courtyard: generate108Plots('lotus_courtyard'),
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
