import type { AuthenticatedActor } from './auth.ts';
import type { UnilevelBackendService } from './service.ts';

export type SyntheticLifecycleState = 'active' | 'inactive' | 'suspended';

export interface SyntheticCustomerRecord {
  uid: string;
  customerCode: string;
  fullName: string;
  email: string;
  referredByAgentUid: string;
  isStaging: true;
}

export interface SyntheticProjectRecord {
  id: string;
  name: string;
  location: string;
  approvalType: string;
  plotCount: number;
  isStaging: true;
}

export interface SyntheticPlotRecord {
  id: string;
  projectId: string;
  projectName: string;
  plotNumber: string;
  areaSqYds: number;
  propertyValueINR: number;
  eligibleRevenueINR: number;
  status: 'available' | 'reserved' | 'sold';
  isStaging: true;
}

export interface SyntheticAgentManifestEntry {
  uid: string;
  agentCode: string;
  fullName: string;
  email: string;
  sponsorUid?: string;
  depthFromRoot: number;
  lifecycleState: SyntheticLifecycleState;
  backendStatus: 'active' | 'suspended';
  plannedKyc: 'verified' | 'rejected' | 'pending_review' | 'unsubmitted';
  isStaging: true;
}

export interface UatDatasetManifest {
  datasetId: 'edr-uat-v1';
  agents: SyntheticAgentManifestEntry[];
  customers: SyntheticCustomerRecord[];
  projects: SyntheticProjectRecord[];
  plots: SyntheticPlotRecord[];
  transactionCount: number;
  counts: {
    agents: number;
    activeAgents: number;
    inactiveAgents: number;
    suspendedAgents: number;
    kycVerified: number;
    kycRejected: number;
    kycPending: number;
    kycUnsubmitted: number;
    maxChainDepth: number;
    customers: number;
    projects: number;
    plots: number;
    transactions: number;
  };
}

export interface UatSeedResult {
  alreadySeeded: boolean;
  manifest: UatDatasetManifest;
  seededTransactions: number;
  seededCommissions: number;
  seededPayouts: number;
  seededRefunds: number;
  seededCancellations: number;
  seededRecoveriesSettled: number;
  seededRejections: number;
  summary: string;
}

const DEMO_PROJECTS: Array<{ id: string; name: string; location: string; approvalType: string; basePrice: number }> = [
  { id: 'uat_proj_01', name: '[UAT] EDR Emerald Enclave', location: 'Shadnagar, Hyderabad', approvalType: 'DTCP & RERA', basePrice: 2400000 },
  { id: 'uat_proj_02', name: '[UAT] EDR Sovereign Ridge', location: 'Mokila–Shankarpally', approvalType: 'HMDA Final', basePrice: 5200000 },
  { id: 'uat_proj_03', name: '[UAT] EDR Lotus Courtyard', location: 'ORR Exit 14, Tukkuguda', approvalType: 'HMDA & RERA', basePrice: 4600000 },
  { id: 'uat_proj_04', name: '[UAT] EDR Tirumala Meadows', location: 'Renigunta, Tirupathi', approvalType: 'TUDA & RERA', basePrice: 2100000 },
  { id: 'uat_proj_05', name: '[UAT] EDR Golden Banyan', location: 'Chandragiri, Tirupathi', approvalType: 'DTCP Final', basePrice: 2800000 },
  { id: 'uat_proj_06', name: '[UAT] EDR Crestwood Greens', location: 'Sri City – Naidupeta', approvalType: 'RERA Layout', basePrice: 1950000 },
  { id: 'uat_proj_07', name: '[UAT] EDR Deccan Palms', location: 'Maheshwaram Corridor', approvalType: 'HMDA Draft', basePrice: 3100000 },
  { id: 'uat_proj_08', name: '[UAT] EDR Nallamala Horizon', location: 'Kurnool Highway Belt', approvalType: 'DTCP Approved', basePrice: 1650000 },
  { id: 'uat_proj_09', name: '[UAT] EDR Amaravati Terraces', location: 'Guntur–Vijayawada', approvalType: 'APCRDA Layout', basePrice: 3800000 },
  { id: 'uat_proj_10', name: '[UAT] EDR Coastal Breeze', location: 'Bhogapuram, Vizag', approvalType: 'VMRDA & RERA', basePrice: 3400000 },
];

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Arjun', 'Bhavna', 'Chaitanya', 'Deepak', 'Divya', 'Gautam',
  'Harish', 'Ishita', 'Karthik', 'Kavya', 'Lakshmi', 'Manoj', 'Meera', 'Nandini',
  'Nikhil', 'Pooja', 'Prakash', 'Priya', 'Rajesh', 'Ramesh', 'Rohan', 'Sanjay',
  'Sneha', 'Suresh', 'Swathi', 'Tarun', 'Vikram', 'Zoya',
];

const LAST_NAMES = [
  'Reddy', 'Nair', 'Menon', 'Sharma', 'Rao', 'Iyer', 'Varma', 'Kulkarni',
  'Krishnan', 'Deshmukh', 'Patil', 'Gowda', 'Chandran', 'Joshi', 'Pillai', 'Kumar',
  'Verma', 'Bhat', 'Kapoor', 'Shetty',
];

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function syntheticName(i: number, role: string): string {
  const first = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
  const last = LAST_NAMES[(i * 5 + 3) % LAST_NAMES.length];
  return `${first} ${last} (${role} ${pad3(i)})`;
}

/**
 * Deterministic, pure builder for the isolated UAT staging manifest:
 * - 100 synthetic agents (active: 78, inactive: 12, suspended: 10)
 * - Primary 9-level deep sponsor chain (depth 0..8, beyond 5-level payout cap)
 * - Wide unlimited-width direct branches
 * - 70 verified, 15 rejected, 10 pending_review, 5 unsubmitted KYC records
 * - 50 synthetic customers
 * - 10 demo projects & 100 demo plots (10 per project)
 */
export function buildUatDatasetManifest(): UatDatasetManifest {
  const agents: SyntheticAgentManifestEntry[] = [];
  const depthByIndex = new Map<number, number>();

  for (let i = 1; i <= 100; i++) {
    let sponsorIdx: number | undefined;
    let depth = 0;

    if (i === 1) {
      // Root leader (no sponsor — tests missing sponsor cap)
      sponsorIdx = undefined;
      depth = 0;
    } else if (i >= 2 && i <= 9) {
      // Primary 9-node chain: 001 -> 002 -> ... -> 009 (depth 8; L6, L7, L8 MUST earn 0!)
      sponsorIdx = i - 1;
      depth = i - 1;
    } else if (i >= 10 && i <= 25) {
      // Wide direct referrals under Root uat_ag_001 (unlimited width test)
      sponsorIdx = 1;
      depth = 1;
    } else if (i >= 26 && i <= 40) {
      // Second branch under uat_ag_002
      sponsorIdx = 2;
      depth = 2;
    } else if (i >= 41 && i <= 55) {
      // Third level under uat_ag_010..014
      sponsorIdx = 10 + ((i - 41) % 5);
      depth = (depthByIndex.get(sponsorIdx) ?? 1) + 1;
    } else if (i >= 56 && i <= 70) {
      // Inactive/suspended sponsor branch tests
      if (i === 56) {
        sponsorIdx = 11; // 56 will be inactive; 57..60 sit beneath inactive 56
      } else if (i >= 57 && i <= 60) {
        sponsorIdx = 56;
      } else if (i === 61) {
        sponsorIdx = 12; // 61 will be suspended; 62..65 sit beneath suspended 61
      } else if (i >= 62 && i <= 65) {
        sponsorIdx = 61;
      } else {
        sponsorIdx = 26 + ((i - 66) % 5);
      }
      depth = (depthByIndex.get(sponsorIdx) ?? 1) + 1;
    } else if (i >= 71 && i <= 85) {
      // Deeper chain off uat_ag_009 (extends chain to depth 9!)
      sponsorIdx = i === 71 ? 9 : i - 1 <= 75 ? i - 1 : 41 + ((i - 76) % 10);
      depth = (depthByIndex.get(sponsorIdx) ?? 2) + 1;
    } else {
      // 86..100 spread across active mid-level leaders (with 99 & 100 as independent roots)
      if (i >= 99) {
        sponsorIdx = undefined;
        depth = 0;
      } else {
        sponsorIdx = 20 + ((i - 86) % 13);
        depth = (depthByIndex.get(sponsorIdx) ?? 1) + 1;
      }
    }

    depthByIndex.set(i, depth);

    // Lifecycle distribution: 12 inactive, 10 suspended, 78 active
    let lifecycleState: SyntheticLifecycleState = 'active';
    if (
      i === 56 ||
      (i >= 18 && i <= 21) ||
      (i >= 37 && i <= 40) ||
      i === 69 ||
      i === 70 ||
      i === 85
    ) {
      lifecycleState = 'inactive';
    } else if (
      i === 61 ||
      (i >= 22 && i <= 25) ||
      i === 49 ||
      i === 50 ||
      i === 80 ||
      i === 84 ||
      i === 95
    ) {
      lifecycleState = 'suspended';
    }

    // Ensure primary deep chain 001..009 and 071..075 remain active for pure depth verification
    if ((i >= 1 && i <= 9) || (i >= 71 && i <= 75)) {
      lifecycleState = 'active';
    }

    // KYC distribution: 70 verified, 15 rejected, 10 pending_review, 5 unsubmitted
    let plannedKyc: SyntheticAgentManifestEntry['plannedKyc'] = 'verified';
    if (i >= 71 && i <= 85) {
      // Keep 71..75 active depth sellers verified? Swap rejected band cleanly to 76..90
      plannedKyc = 'verified';
    }
    if (i >= 76 && i <= 90) {
      plannedKyc = 'rejected';
    } else if (i >= 91 && i <= 95) {
      plannedKyc = 'pending_review';
    } else if (i >= 96 && i <= 100) {
      plannedKyc = 'unsubmitted';
    }
    // Also mark 5 earlier inactive/suspended accounts pending_review so active sellers mostly verified
    if (i >= 21 && i <= 25) {
      plannedKyc = 'pending_review';
    }

    agents.push({
      uid: `uat_ag_${pad3(i)}`,
      agentCode: `UAT-${pad3(i)}`,
      fullName: syntheticName(i, lifecycleState === 'active' ? 'Agent' : lifecycleState.toUpperCase()),
      email: `uat.agent${pad3(i)}@staging.sampada.local`,
      sponsorUid: sponsorIdx ? `uat_ag_${pad3(sponsorIdx)}` : undefined,
      depthFromRoot: depth,
      lifecycleState,
      // Backend schema stores non-eligible agents as 'suspended' (no inactive payout allowed)
      backendStatus: lifecycleState === 'active' ? 'active' : 'suspended',
      plannedKyc,
      isStaging: true,
    });
  }

  const customers: SyntheticCustomerRecord[] = [];
  for (let c = 1; c <= 50; c++) {
    const refAgentIdx = ((c - 1) % 55) + 1;
    customers.push({
      uid: `uat_cust_${pad3(c)}`,
      customerCode: `UATC-${pad3(c)}`,
      fullName: syntheticName(c + 200, 'Customer'),
      email: `uat.customer${pad3(c)}@staging.sampada.local`,
      referredByAgentUid: `uat_ag_${pad3(refAgentIdx)}`,
      isStaging: true,
    });
  }

  const projects: SyntheticProjectRecord[] = DEMO_PROJECTS.map((p) => ({
    id: p.id,
    name: p.name,
    location: p.location,
    approvalType: p.approvalType,
    plotCount: 10,
    isStaging: true,
  }));

  const plots: SyntheticPlotRecord[] = [];
  let plotSeq = 1;
  for (const proj of DEMO_PROJECTS) {
    for (let k = 1; k <= 10; k++) {
      const propertyValueINR = proj.basePrice + (k - 1) * 125000;
      // Company's verified eligible revenue collected is strictly a fraction (4%–8% service margin), NEVER full property value
      const marginPct = 0.04 + ((plotSeq % 5) * 0.01);
      const eligibleRevenueINR = Math.round(propertyValueINR * marginPct * 100) / 100;
      const status: SyntheticPlotRecord['status'] =
        plotSeq <= 50 ? 'sold' : plotSeq <= 62 ? 'reserved' : 'available';
      plots.push({
        id: `uat_plot_${pad3(plotSeq)}`,
        projectId: proj.id,
        projectName: proj.name,
        plotNumber: `P-${pad3(plotSeq)}`,
        areaSqYds: 150 + (k % 5) * 50,
        propertyValueINR,
        eligibleRevenueINR,
        status,
        isStaging: true,
      });
      plotSeq += 1;
    }
  }

  const activeAgents = agents.filter((a) => a.lifecycleState === 'active').length;
  const inactiveAgents = agents.filter((a) => a.lifecycleState === 'inactive').length;
  const suspendedAgents = agents.filter((a) => a.lifecycleState === 'suspended').length;
  const kycVerified = agents.filter((a) => a.plannedKyc === 'verified').length;
  const kycRejected = agents.filter((a) => a.plannedKyc === 'rejected').length;
  const kycPending = agents.filter((a) => a.plannedKyc === 'pending_review').length;
  const kycUnsubmitted = agents.filter((a) => a.plannedKyc === 'unsubmitted').length;
  const maxChainDepth = Math.max(...agents.map((a) => a.depthFromRoot));

  return {
    datasetId: 'edr-uat-v1',
    agents,
    customers,
    projects,
    plots,
    transactionCount: 50,
    counts: {
      agents: agents.length,
      activeAgents,
      inactiveAgents,
      suspendedAgents,
      kycVerified,
      kycRejected,
      kycPending,
      kycUnsubmitted,
      maxChainDepth,
      customers: customers.length,
      projects: projects.length,
      plots: plots.length,
      transactions: 50,
    },
  };
}

/**
 * Seeds the complete isolated, idempotent 100-agent / 50-customer / 10-project / 100-plot /
 * 50-transaction staging dataset into the provided UnilevelBackendService.
 * Strictly tagged isStaging=true — sends ZERO notifications and executes ZERO real payouts.
 */
export async function seedFullUatDataset(
  service: UnilevelBackendService,
  actor: AuthenticatedActor
): Promise<UatSeedResult> {
  const manifest = buildUatDatasetManifest();

  // Idempotency sentinel check
  const existing = await service.listTransactions(actor, { includeStaging: true, pageSize: 200 });
  if (existing.rows.some((t) => t.id === 'stg_uat_tx_001')) {
    return {
      alreadySeeded: true,
      manifest,
      seededTransactions: 50,
      seededCommissions: 0,
      seededPayouts: 0,
      seededRefunds: 0,
      seededCancellations: 0,
      seededRecoveriesSettled: 0,
      seededRejections: 0,
      summary: 'Isolated 100-agent UAT staging dataset already seeded (idempotent no-op).',
    };
  }

  // 1. Register all 100 agents in topological order (roots -> children)
  for (const ag of manifest.agents) {
    await service.registerOrSyncAgent(actor, {
      uid: ag.uid,
      agentCode: ag.agentCode,
      fullName: ag.fullName,
      email: ag.email,
      role: 'agent',
      status: ag.backendStatus,
      sponsorUid: ag.sponsorUid,
    });
  }

  // 2. Register compliance KYC records (verified, rejected, pending_review; unsubmitted skipped)
  for (let idx = 0; idx < manifest.agents.length; idx++) {
    const ag = manifest.agents[idx];
    if (ag.plannedKyc === 'unsubmitted') continue;
    const subActor: AuthenticatedActor = {
      uid: ag.uid,
      email: ag.email,
      displayName: ag.fullName,
      emailVerified: true,
      role: 'agent',
      isAdmin: false,
      isChecker: false,
    };
    const numPart = String(1000 + idx).slice(-4);
    await service.submitOwnCompliance(subActor, {
      panNumber: `ABCDE${numPart}F`,
      bankAccountName: ag.fullName.slice(0, 60),
      bankAccountNumber: `6020003000${pad3(idx + 1)}`,
      bankIfsc: idx % 2 === 0 ? 'HDFC0001234' : 'ICIC0000456',
    });

    if (ag.plannedKyc === 'verified') {
      await service.reviewCompliance(actor, ag.uid, {
        kycStatus: 'verified',
        bankVerified: true,
        reviewNote: 'Synthetic UAT KYC verified',
      });
    } else if (ag.plannedKyc === 'rejected') {
      await service.reviewCompliance(actor, ag.uid, {
        kycStatus: 'rejected',
        bankVerified: false,
        reviewNote: 'Synthetic UAT KYC rejected: mismatch in test document',
      });
    }
  }

  // 3. Seed 50 deterministic property transactions covering every business scenario
  const verifiedSellerPool = manifest.agents
    .filter((a) => a.lifecycleState === 'active' && a.plannedKyc === 'verified')
    .map((a) => a.uid);

  let seededCommissions = 0;
  let seededPayouts = 0;
  let seededRefunds = 0;
  let seededCancellations = 0;
  let seededRecoveriesSettled = 0;
  let seededRejections = 0;

  for (let txNum = 1; txNum <= 50; txNum++) {
    const plot = manifest.plots[txNum - 1];
    const customer = manifest.customers[txNum - 1];
    const txId = `stg_uat_tx_${pad3(txNum)}`;

    // Pick sellers deliberately to cover deep chains, inactive/suspended uplines, roots, odd paise
    let sellerUid: string;
    let revenueINR: number | string = plot.eligibleRevenueINR;
    let notes = `UAT TX #${pad3(txNum)}`;

    if (txNum === 1) {
      sellerUid = 'uat_ag_009'; // Depth 8 -> L6 (003), L7 (002), L8 (001) MUST be excluded
      revenueINR = 100000;
      notes = 'Depth-8 sale: verifies L1-L5 paid and L6-L8 excluded';
    } else if (txNum === 2) {
      sellerUid = 'uat_ag_075'; // Depth 13!
      revenueINR = 123456.78;
      notes = 'Depth-13 sale with fractional paise rounding check';
    } else if (txNum === 3) {
      sellerUid = 'uat_ag_057'; // Sponsor uat_ag_056 is INACTIVE
      revenueINR = 85000;
      notes = 'Inactive L1 sponsor skip test (no level shift)';
    } else if (txNum === 4) {
      sellerUid = 'uat_ag_062'; // Sponsor uat_ag_061 is SUSPENDED
      revenueINR = 92500;
      notes = 'Suspended L1 sponsor skip test (no level shift)';
    } else if (txNum === 5) {
      sellerUid = 'uat_ag_001'; // Root agent (missing sponsor)
      revenueINR = 150000;
      notes = 'Root agent sale (no uplines -> only Direct + Rewards allocated)';
    } else if (txNum === 6) {
      sellerUid = 'uat_ag_099'; // Second root agent (unsubmitted KYC)
      revenueINR = 60000;
      notes = 'Root agent with unsubmitted KYC (payout blocked by KYC gate)';
    } else if (txNum === 7) {
      sellerUid = 'uat_ag_008';
      revenueINR = 33333.33;
      notes = 'Odd fractional paise revenue test';
    } else if (txNum === 8) {
      sellerUid = 'uat_ag_007';
      revenueINR = 77777.77;
      notes = 'Odd fractional paise partial refund test';
    } else {
      sellerUid = verifiedSellerPool[(txNum - 1) % verifiedSellerPool.length];
    }

    const res = await service.registerVerifiedTransaction(actor, {
      transactionId: txId,
      sourcePurchaseId: `UAT-PUR-${pad3(txNum)}`,
      customerName: customer.fullName,
      projectName: plot.projectName,
      plotLabel: `${plot.plotNumber} · ${plot.areaSqYds} sq.yd`,
      propertyValue: plot.propertyValueINR,
      eligibleRevenueCollected: revenueINR,
      sellingAgentUid: sellerUid,
      paymentReference: `UATPAY${pad3(txNum)}REF`,
      notes,
      isStaging: true,
    });
    seededCommissions += res.commissions.length;

    const direct = res.commissions.find((c) => c.levelKey === 'direct');
    const l1 = res.commissions.find((c) => c.levelKey === 'L1');
    const sellerManifest = manifest.agents.find((a) => a.uid === sellerUid);
    const canPayDirect = Boolean(
      direct && sellerManifest?.plannedKyc === 'verified' && sellerManifest.lifecycleState === 'active'
    );

    // Lifecycle distribution across the 50 transactions:
    if (txNum >= 1 && txNum <= 15 && direct && canPayDirect) {
      // Approved & simulated paid (unique UTR per payout)
      await service.approveCommission(actor, direct.id);
      await service.recordCommissionPayout(actor, direct.id, `UATUTR${pad3(txNum)}DIR`, {
        bypassMakerChecker: true,
      });
      seededPayouts += 1;
      if (l1) {
        const l1Manifest = manifest.agents.find((a) => a.uid === l1.beneficiaryUid);
        await service.approveCommission(actor, l1.id);
        if (l1Manifest?.plannedKyc === 'verified') {
          await service.recordCommissionPayout(actor, l1.id, `UATUTR${pad3(txNum)}L1`, {
            bypassMakerChecker: true,
          });
          seededPayouts += 1;
        }
      }
    } else if (txNum >= 16 && txNum <= 22 && direct && canPayDirect) {
      // Pay first, then apply PARTIAL refund (40%) -> generates recovery_due on paid entry
      await service.approveCommission(actor, direct.id);
      await service.recordCommissionPayout(actor, direct.id, `UATUTR${pad3(txNum)}PR`, {
        bypassMakerChecker: true,
      });
      seededPayouts += 1;
      const partialAmt = Math.floor(Number(revenueINR) * 0.4 * 100) / 100;
      await service.refundTransaction(
        actor,
        res.transaction.id,
        { type: 'partial', refundAmountINR: partialAmt, reason: `UAT partial refund 40% (#${pad3(txNum)})` },
        { bypassMakerChecker: true }
      );
      seededRefunds += 1;
      // Settle recovery on even-numbered partial refund cases (16, 18, 20)
      if (txNum <= 20 && txNum % 2 === 0) {
        const ledger = await service.listCommissions(actor, {
          transactionId: res.transaction.id,
          includeStaging: true,
          pageSize: 50,
        });
        const recRow = ledger.rows.find((c) => c.isReversal && c.recoveryStatus === 'recovery_due');
        if (recRow) {
          await service.settleRecovery(
            actor,
            recRow.id,
            `UAT recovery settled via offset (${pad3(txNum)})`,
            { bypassMakerChecker: true }
          );
          seededRecoveriesSettled += 1;
        }
      }
    } else if (txNum >= 23 && txNum <= 26) {
      // Full cancellation / reversal
      await service.refundTransaction(
        actor,
        res.transaction.id,
        { type: 'cancelled', reason: `UAT booking cancellation (#${pad3(txNum)})` },
        { bypassMakerChecker: true }
      );
      seededCancellations += 1;
    } else if (txNum >= 27 && txNum <= 30 && direct) {
      // Commission rejection workflow
      await service.rejectCommission(actor, direct.id, `UAT manual audit hold (#${pad3(txNum)})`);
      seededRejections += 1;
    } else if (txNum >= 31 && txNum <= 40 && direct) {
      // Approved awaiting payout
      await service.approveCommission(actor, direct.id);
    }
    // 41..50 remain pending approval
  }

  return {
    alreadySeeded: false,
    manifest,
    seededTransactions: 50,
    seededCommissions,
    seededPayouts,
    seededRefunds,
    seededCancellations,
    seededRecoveriesSettled,
    seededRejections,
    summary: `Seeded isolated UAT dataset: ${manifest.counts.agents} agents (${manifest.counts.activeAgents} active / ${manifest.counts.inactiveAgents} inactive / ${manifest.counts.suspendedAgents} suspended), ${manifest.counts.customers} customers, ${manifest.counts.projects} projects, ${manifest.counts.plots} plots, 50 transactions, ${seededCommissions} commission/reserve/reversal entries, ${seededPayouts} simulated payouts.`,
  };
}
