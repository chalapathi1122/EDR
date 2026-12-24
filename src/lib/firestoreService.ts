import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  buildReturnSchedule,
  DEFAULT_PROGRAM_SETTINGS,
  generateDocId,
  generateShortCode,
  getCashbackBreakdown,
  getTierRate,
  normalizeCode,
} from './finance';
import { SAMPLE_PLOTS_SEED } from './catalog';
import {
  type AuditCategory,
  type AuditLogRecord,
  type CodeRegistryEntry,
  type CommissionRecord,
  type CommissionTier,
  type CustomSiteProject,
  type InquiryRecord,
  type InquiryStatus,
  type PaymentMode,
  type PayoutInstallment,
  type PayoutStatus,
  type Plot,
  type ProgramSettings,
  type Purchase,
  type ReferralRewardRecord,
  type SiteContent,
  type SiteProjectOverride,
  type TransactionRecord,
  type UserProfile,
  type UserRole,
  VALIDATION_LIMITS,
  isSafeImageUrl,
} from './types';

function cleanOptional<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined && val !== null && val !== '') {
      out[key] = val;
    }
  }
  return out as T;
}

export async function fetchProgramSettings(isSignedIn = false): Promise<ProgramSettings> {
  try {
    if (isSignedIn) {
      const fullSnap = await getDoc(doc(db, 'settings', 'program'));
      if (fullSnap.exists()) {
        return {
          ...DEFAULT_PROGRAM_SETTINGS,
          ...(fullSnap.data() as ProgramSettings),
        } as ProgramSettings;
      }
    }
    const publicSnap = await getDoc(doc(db, 'settings', 'public'));
    if (publicSnap.exists()) {
      return {
        ...DEFAULT_PROGRAM_SETTINGS,
        ...(publicSnap.data() as Partial<ProgramSettings>),
        bankName: '',
        accountNumber: '',
        ifscCode: '',
        upiId: '',
      } as ProgramSettings;
    }
    return DEFAULT_PROGRAM_SETTINGS as ProgramSettings;
  } catch (error) {
    console.warn('Using default program settings:', error instanceof Error ? error.message : 'unavailable');
    return DEFAULT_PROGRAM_SETTINGS as ProgramSettings;
  }
}

export async function saveProgramSettings(settings: Omit<ProgramSettings, 'updatedAt'>): Promise<void> {
  const companyName = settings.companyName.trim().slice(0, 100);
  const minInvestment = Number(settings.minInvestment);
  const maxInvestment = Number(settings.maxInvestment);
  const coolingMonths = Math.round(Number(settings.coolingMonths));
  const payoutMonths = Math.round(Number(settings.payoutMonths));
  const totalReturnPercent = Number(settings.totalReturnPercent);
  const silverCommissionRate = Number(settings.silverCommissionRate);
  const goldCommissionRate = Number(settings.goldCommissionRate);
  const platinumCommissionRate = Number(settings.platinumCommissionRate);
  const referralL1Rate = Number(settings.referralL1Rate);
  const referralL2Rate = Number(settings.referralL2Rate);

  if (companyName.length < 2) throw new Error('Company name must be at least 2 characters.');
  if (!Number.isFinite(minInvestment) || minInvestment < 1000) {
    throw new Error('Minimum investment must be at least ₹1,000.');
  }
  if (!Number.isFinite(maxInvestment) || maxInvestment < minInvestment || maxInvestment > 1000000000) {
    throw new Error('Maximum investment must be greater than or equal to minimum investment (up to ₹100 Cr).');
  }
  if (!Number.isInteger(coolingMonths) || coolingMonths < 0 || coolingMonths > 12) {
    throw new Error('Cooling months must be between 0 and 12.');
  }
  if (!Number.isInteger(payoutMonths) || payoutMonths < 1 || payoutMonths > 60) {
    throw new Error('Payout months must be between 1 and 60.');
  }
  if (!Number.isFinite(totalReturnPercent) || totalReturnPercent < 1 || totalReturnPercent > 500) {
    throw new Error('Total return percent must be between 1% and 500%.');
  }
  if (
    !Number.isFinite(silverCommissionRate) || silverCommissionRate < 0 || silverCommissionRate > 25 ||
    !Number.isFinite(goldCommissionRate) || goldCommissionRate < 0 || goldCommissionRate > 25 ||
    !Number.isFinite(platinumCommissionRate) || platinumCommissionRate < 0 || platinumCommissionRate > 25
  ) {
    throw new Error('Agent commission rates must be between 0% and 25%.');
  }
  if (!Number.isFinite(referralL1Rate) || referralL1Rate < 0 || referralL1Rate > 20) {
    throw new Error('Referral Level 1 rate must be between 0% and 20%.');
  }
  if (!Number.isFinite(referralL2Rate) || referralL2Rate < 0 || referralL2Rate > 10) {
    throw new Error('Referral Level 2 rate must be between 0% and 10%.');
  }

  const supportPhone = (settings.supportPhone || '').trim().slice(0, 25);
  const supportEmail = (settings.supportEmail || '').trim().slice(0, 120);

  const path = 'settings/program';
  try {
    const batch = writeBatch(db);
    // Private signed-in doc (includes escrow bank/UPI and agent commission tiers)
    batch.set(doc(db, 'settings', 'program'), {
      companyName,
      minInvestment,
      maxInvestment,
      coolingMonths,
      payoutMonths,
      totalReturnPercent,
      silverCommissionRate,
      goldCommissionRate,
      platinumCommissionRate,
      referralL1Rate,
      referralL2Rate,
      bankName: (settings.bankName || '').trim().slice(0, 120),
      accountName: (settings.accountName || '').trim().slice(0, 120),
      accountNumber: (settings.accountNumber || '').trim().slice(0, 40),
      ifscCode: (settings.ifscCode || '').trim().toUpperCase().slice(0, 20),
      upiId: (settings.upiId || '').trim().slice(0, 80),
      supportPhone,
      supportEmail,
      updatedAt: serverTimestamp(),
    });
    // Public landing doc (intentionally excludes bank/UPI credentials and private agent commission rates)
    batch.set(doc(db, 'settings', 'public'), {
      companyName,
      minInvestment,
      maxInvestment,
      coolingMonths,
      payoutMonths,
      totalReturnPercent,
      referralL1Rate,
      referralL2Rate,
      supportPhone,
      supportEmail,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_MAP_3D_KEYS = new Set([
  'emerald_enclave',
  'sovereign_ridge',
  'lotus_courtyard',
  'tirumala_meadows',
  'golden_banyan',
  'crestwood_greens',
]);

function sanitizeCustomProject(raw: unknown): CustomSiteProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<CustomSiteProject>;
  const id = typeof p.id === 'string' && VALIDATION_LIMITS.idPattern.test(p.id.trim()) ? p.id.trim().slice(0, 64) : '';
  const name = typeof p.name === 'string' ? p.name.trim().slice(0, 120) : '';
  const imageUrl = typeof p.imageUrl === 'string' && isSafeImageUrl(p.imageUrl) ? p.imageUrl.trim() : '';
  if (!id || !name) return null;

  const entry: CustomSiteProject = {
    id,
    name,
    location: typeof p.location === 'string' ? p.location.trim().slice(0, 160) : '',
    corridor: typeof p.corridor === 'string' ? p.corridor.trim().slice(0, 120) : '',
    approval: typeof p.approval === 'string' ? p.approval.trim().slice(0, 80) : 'DTCP & RERA Approved',
    totalAcres: typeof p.totalAcres === 'string' ? p.totalAcres.trim().slice(0, 40) : '',
    totalPlots: typeof p.totalPlots === 'string' ? p.totalPlots.trim().slice(0, 40) : '',
    roadWidths: typeof p.roadWidths === 'string' ? p.roadWidths.trim().slice(0, 80) : '40 ft & 60 ft Blacktop Roads',
    pricePerSqFtRange: typeof p.pricePerSqFtRange === 'string' ? p.pricePerSqFtRange.trim().slice(0, 60) : '',
    priceRange: typeof p.priceRange === 'string' ? p.priceRange.trim().slice(0, 60) : '',
    areaRange: typeof p.areaRange === 'string' ? p.areaRange.trim().slice(0, 60) : '',
    possession: typeof p.possession === 'string' ? p.possession.trim().slice(0, 80) : 'Immediate Registration',
    statusTag: typeof p.statusTag === 'string' && p.statusTag.trim() ? p.statusTag.trim().slice(0, 48) : 'New Launch',
    description: typeof p.description === 'string' ? p.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax) : '',
    imageUrl,
    hidden: p.hidden === true,
    map3DKey:
      typeof p.map3DKey === 'string' && VALID_MAP_3D_KEYS.has(p.map3DKey)
        ? p.map3DKey
        : 'emerald_enclave',
  };
  if (typeof p.videoUrl === 'string' && isSafeImageUrl(p.videoUrl)) {
    entry.videoUrl = p.videoUrl.trim();
  }
  return entry;
}

function sanitizeSiteContent(raw: Partial<SiteContent>): SiteContent {
  const out: SiteContent = {};
  const urlFields = [
    'heroImageUrl',
    'buySellImageUrl',
    'clubhouseImageUrl',
    'siteVisitImageUrl',
    'clearTitleImageUrl',
  ] as const;

  for (const field of urlFields) {
    const val = raw[field];
    if (typeof val === 'string' && isSafeImageUrl(val)) {
      out[field] = val.trim();
    }
  }

  if (raw.projectOverrides && typeof raw.projectOverrides === 'object') {
    const cleanOverrides: Record<string, SiteProjectOverride> = {};
    for (const [key, val] of Object.entries(raw.projectOverrides)) {
      if (!VALIDATION_LIMITS.idPattern.test(key) || !val || typeof val !== 'object') continue;
      const entry: SiteProjectOverride = {};
      if (typeof val.imageUrl === 'string' && isSafeImageUrl(val.imageUrl)) {
        entry.imageUrl = val.imageUrl.trim();
      }
      if (typeof val.videoUrl === 'string' && isSafeImageUrl(val.videoUrl)) {
        entry.videoUrl = val.videoUrl.trim();
      }
      if (typeof val.statusTag === 'string' && val.statusTag.trim()) {
        entry.statusTag = val.statusTag.trim().slice(0, 48);
      }
      if (val.hidden === true) {
        entry.hidden = true;
      }
      if (typeof val.name === 'string' && val.name.trim()) {
        entry.name = val.name.trim().slice(0, 120);
      }
      if (typeof val.location === 'string' && val.location.trim()) {
        entry.location = val.location.trim().slice(0, 160);
      }
      if (typeof val.pricePerSqFtRange === 'string' && val.pricePerSqFtRange.trim()) {
        entry.pricePerSqFtRange = val.pricePerSqFtRange.trim().slice(0, 60);
      }
      if (typeof val.description === 'string' && val.description.trim()) {
        entry.description = val.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax);
      }
      if (Object.keys(entry).length > 0) {
        cleanOverrides[key] = entry;
      }
    }
    if (Object.keys(cleanOverrides).length > 0) {
      out.projectOverrides = cleanOverrides;
    }
  }

  if (Array.isArray(raw.hiddenProjectIds)) {
    const cleanHidden = Array.from(
      new Set(
        raw.hiddenProjectIds
          .filter((id): id is string => typeof id === 'string' && VALIDATION_LIMITS.idPattern.test(id.trim()))
          .map((id) => id.trim().slice(0, 64))
      )
    ).slice(0, 50);
    if (cleanHidden.length > 0) {
      out.hiddenProjectIds = cleanHidden;
    }
  }

  if (Array.isArray(raw.customProjects)) {
    const cleanCustom = raw.customProjects
      .map((item) => sanitizeCustomProject(item))
      .filter((item): item is CustomSiteProject => item !== null)
      .slice(0, 20);
    if (cleanCustom.length > 0) {
      out.customProjects = cleanCustom;
    }
  }

  return out;
}

export async function fetchSiteContent(): Promise<SiteContent> {
  try {
    const snap = await getDoc(doc(db, 'site_content', 'global'));
    if (snap.exists()) {
      return sanitizeSiteContent(snap.data() as Partial<SiteContent>);
    }
    return {};
  } catch (error) {
    console.warn('Using default site media:', error instanceof Error ? error.message : 'unavailable');
    return {};
  }
}

export async function saveSiteContent(content: Omit<SiteContent, 'updatedAt'>): Promise<void> {
  const path = 'site_content/global';
  const urlFields = [
    ['heroImageUrl', 'Hero Banner Media'],
    ['buySellImageUrl', 'Buy / Sell Desk Media'],
    ['clubhouseImageUrl', 'Clubhouse Gallery Media'],
    ['siteVisitImageUrl', 'Site Visit Gallery Media'],
    ['clearTitleImageUrl', 'Clear Title Gallery Media'],
  ] as const;

  for (const [key, label] of urlFields) {
    const val = content[key];
    if (typeof val === 'string' && val.trim().length > 0 && !isSafeImageUrl(val)) {
      throw new Error(`${label} must be an https:// URL or a site path starting with "/".`);
    }
  }

  if (content.projectOverrides) {
    for (const [projectKey, override] of Object.entries(content.projectOverrides)) {
      if (
        typeof override.imageUrl === 'string' &&
        override.imageUrl.trim().length > 0 &&
        !isSafeImageUrl(override.imageUrl)
      ) {
        throw new Error(`Project image URL for "${projectKey}" must be an https:// URL or start with "/".`);
      }
      if (
        typeof override.videoUrl === 'string' &&
        override.videoUrl.trim().length > 0 &&
        !isSafeImageUrl(override.videoUrl)
      ) {
        throw new Error(`Project video URL for "${projectKey}" must be an https:// URL or start with "/".`);
      }
    }
  }

  if (content.customProjects) {
    if (content.customProjects.length > 20) {
      throw new Error('You can add up to 20 custom projects.');
    }
    for (const proj of content.customProjects) {
      if (proj.imageUrl && proj.imageUrl.trim() && !isSafeImageUrl(proj.imageUrl)) {
        throw new Error(`Image URL for "${proj.name}" must be an https:// URL or start with "/".`);
      }
      if (proj.videoUrl && proj.videoUrl.trim() && !isSafeImageUrl(proj.videoUrl)) {
        throw new Error(`Video URL for "${proj.name}" must be an https:// URL or start with "/".`);
      }
    }
  }

  const sanitized = sanitizeSiteContent(content);
  try {
    await setDoc(doc(db, 'site_content', 'global'), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function lookupCode(rawCode: string): Promise<CodeRegistryEntry | null> {
  const code = normalizeCode(rawCode);
  if (code.length < 4 || code.length > 32 || !VALIDATION_LIMITS.codePattern.test(code)) {
    return null;
  }
  const path = `codes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'codes', code));
    if (!snap.exists()) return null;
    return snap.data() as CodeRegistryEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserOnboardingProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  referredByCode?: string;
}): Promise<UserProfile> {
  const isBootstrappedAdmin = params.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  // All standard sign-ups begin as Customer; administrators assign Agent/Partner roles from the Admin Console.
  const finalRole: UserRole = isBootstrappedAdmin ? 'admin' : 'customer';
  const referralCode = generateShortCode('EDR-R');
  const agentCode = isBootstrappedAdmin ? generateShortCode('EDR-A') : undefined;

  let resolvedReferrer: CodeRegistryEntry | null = null;
  if (params.referredByCode && params.referredByCode.trim().length > 0) {
    resolvedReferrer = await lookupCode(params.referredByCode);
    if (resolvedReferrer && resolvedReferrer.ownerUid === params.uid) {
      resolvedReferrer = null;
    }
  }

  const profilePayload = cleanOptional({
    uid: params.uid,
    email: params.email.trim().slice(0, VALIDATION_LIMITS.emailMax),
    fullName: params.fullName.trim().slice(0, VALIDATION_LIMITS.nameMax),
    phone: params.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
    city: params.city.trim().slice(0, VALIDATION_LIMITS.cityMax),
    role: finalRole,
    status: 'active' as const,
    referralCode,
    agentCode,
    referredByCode: resolvedReferrer?.code,
    referredByUid: resolvedReferrer?.ownerUid,
    commissionTier: 'silver' as const,
    commissionRate: 3,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.uid), profilePayload);

    batch.set(doc(db, 'codes', referralCode), {
      code: referralCode,
      type: 'referral',
      ownerUid: params.uid,
      displayName: params.fullName.trim().slice(0, VALIDATION_LIMITS.nameMax),
      createdAt: serverTimestamp(),
    });

    if (agentCode) {
      batch.set(doc(db, 'codes', agentCode), {
        code: agentCode,
        type: 'agent',
        ownerUid: params.uid,
        displayName: params.fullName.trim().slice(0, VALIDATION_LIMITS.nameMax),
        commissionTier: 'silver',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const created = await fetchUserProfile(params.uid);
    if (!created) throw new Error('Unable to load newly created user profile.');
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    fullName: string;
    phone: string;
    city: string;
    bankAccountName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    upiId?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: updates.fullName.trim().slice(0, VALIDATION_LIMITS.nameMax),
      phone: updates.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      city: updates.city.trim().slice(0, VALIDATION_LIMITS.cityMax),
      bankAccountName: (updates.bankAccountName || '').trim().slice(0, 120),
      bankAccountNumber: (updates.bankAccountNumber || '').trim().slice(0, 40),
      bankIfsc: (updates.bankIfsc || '').trim().toUpperCase().slice(0, 20),
      upiId: (updates.upiId || '').trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserTierOrRole(
  targetUser: UserProfile,
  updates: {
    role?: UserRole;
    status?: 'active' | 'suspended';
    commissionTier?: CommissionTier;
    commissionRate?: number;
  }
): Promise<string | undefined> {
  const path = `users/${targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    let agentCode = targetUser.agentCode;
    const nextRole = updates.role || targetUser.role;
    const nextTier = updates.commissionTier || targetUser.commissionTier;
    let newlyIssuedCode: string | undefined;

    if (nextRole === 'agent' && !agentCode) {
      agentCode = generateShortCode('EDR-A');
      newlyIssuedCode = agentCode;
      batch.set(doc(db, 'codes', agentCode), {
        code: agentCode,
        type: 'agent',
        ownerUid: targetUser.uid,
        displayName: targetUser.fullName.slice(0, 120),
        commissionTier: nextTier,
        createdAt: serverTimestamp(),
      });
    } else if (agentCode && updates.commissionTier) {
      batch.set(
        doc(db, 'codes', agentCode),
        { commissionTier: nextTier },
        { merge: true }
      );
    }

    batch.update(doc(db, 'users', targetUser.uid), cleanOptional({
      role: nextRole,
      status: updates.status || targetUser.status,
      agentCode,
      commissionTier: nextTier,
      commissionRate:
        typeof updates.commissionRate === 'number'
          ? updates.commissionRate
          : targetUser.commissionRate,
      updatedAt: serverTimestamp(),
    }));

    await batch.commit();
    return newlyIssuedCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPlots(): Promise<Plot[]> {
  const path = 'plots';
  try {
    const q = query(collection(db, 'plots'), limit(60));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plot, 'id'>) }));
    return items.sort((a, b) => a.price - b.price);
  } catch (error) {
    console.warn('Could not load plots:', error);
    return [];
  }
}

export async function createOrUpdatePlot(
  plotData: Omit<Plot, 'id' | 'createdAt' | 'updatedAt' | 'monthlyPayout'>,
  settings: ProgramSettings,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('plot');
  const path = `plots/${id}`;
  const areaSqYds = Number(plotData.areaSqYds);
  const price = Number(plotData.price);
  if (plotData.projectName.trim().length < 2) throw new Error('Project name is required.');
  if (plotData.plotNumber.trim().length < 1) throw new Error('Plot number is required.');
  if (!Number.isFinite(areaSqYds) || areaSqYds <= 0 || areaSqYds > 100000) {
    throw new Error('Plot area must be between 1 and 100,000 Sq.Yds.');
  }
  if (!Number.isFinite(price) || price < 10000 || price > 100000000) {
    throw new Error('Plot price must be between ₹10,000 and ₹10,00,00,000.');
  }
  const safePayoutMonths = Math.max(1, Math.min(60, Math.round(settings.payoutMonths || 24)));
  const monthlyPayout = Math.round(price / safePayoutMonths);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'plots', id), {
        projectName: plotData.projectName.trim().slice(0, 120),
        plotNumber: plotData.plotNumber.trim().slice(0, 40),
        location: plotData.location.trim().slice(0, 160),
        areaSqYds,
        price,
        facing: plotData.facing.trim().slice(0, 40),
        approval: plotData.approval.trim().slice(0, 60),
        status: plotData.status,
        coolingMonths: Math.max(0, Math.min(12, Math.round(Number(plotData.coolingMonths)))),
        payoutMonths: Math.max(1, Math.min(60, Math.round(Number(plotData.payoutMonths)))),
        monthlyPayout,
        imageKey: plotData.imageKey.trim().slice(0, 80),
        description: plotData.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'plots', id), {
        projectName: plotData.projectName.trim().slice(0, 120),
        plotNumber: plotData.plotNumber.trim().slice(0, 40),
        location: plotData.location.trim().slice(0, 160),
        areaSqYds,
        price,
        facing: plotData.facing.trim().slice(0, 40),
        approval: plotData.approval.trim().slice(0, 60),
        status: plotData.status,
        coolingMonths: Math.max(0, Math.min(12, Math.round(Number(plotData.coolingMonths)))),
        payoutMonths: Math.max(1, Math.min(60, Math.round(Number(plotData.payoutMonths)))),
        monthlyPayout,
        imageKey: plotData.imageKey.trim().slice(0, 80),
        description: plotData.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePlot(plotId: string): Promise<void> {
  const plotRef = doc(db, 'plots', plotId);
  try {
    const plotSnap = await getDoc(plotRef);
    if (!plotSnap.exists()) return;
    const plotData = plotSnap.data() as Plot;
    if (plotData.status === 'reserved' || plotData.status === 'sold') {
      throw new Error(`Cannot delete plot ${plotData.plotNumber} because it is marked ${plotData.status}.`);
    }
    const linkedSnap = await getDocs(
      query(collection(db, 'purchases'), where('plotId', '==', plotId), limit(5))
    );
    const hasBlockingPurchase = linkedSnap.docs.some((d) => {
      const st = (d.data() as Purchase).status;
      return st === 'pending' || st === 'active' || st === 'completed';
    });
    if (hasBlockingPurchase) {
      throw new Error(`Cannot delete plot ${plotData.plotNumber} because it has linked purchase records.`);
    }
    await deleteDoc(plotRef);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot delete plot')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `plots/${plotId}`);
  }
}

export async function seedSampleCatalog(): Promise<number> {
  const existing = await fetchPlots();
  if (existing.length > 0) return 0;

  try {
    const batch = writeBatch(db);
    SAMPLE_PLOTS_SEED.forEach((plot, idx) => {
      const id = `edr_plot_0${idx + 1}`;
      batch.set(doc(db, 'plots', id), {
        ...plot,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return SAMPLE_PLOTS_SEED.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'plots');
  }
}

export interface DemoFlowResult {
  plots: number;
  users: number;
  purchases: number;
  commissions: number;
  referrals: number;
  inquiries: number;
  alreadyLoaded: boolean;
}

/**
 * Explicit Admin-triggered idempotent seed for testing end-to-end flows:
 * - Only writes documents that do not already exist so repeat clicks never hit
 *   immutable `createdAt` Firestore rule denials and never overwrite tested approvals/payouts.
 */
export async function seedCompleteDemoFlow(settings: ProgramSettings): Promise<DemoFlowResult> {
  try {
    // Check which fixed demo IDs already exist in parallel
    const checkIds = [
      ...SAMPLE_PLOTS_SEED.map((_, i) => `plots/edr_plot_0${i + 1}`),
      'users/demo_agent_gold',
      'users/demo_agent_silver',
      'users/demo_cust_01',
      'users/demo_cust_02',
      'purchases/pur_demo_active_1',
      'purchases/pur_demo_active_2',
      'purchases/pur_demo_pending_3',
      'commissions/comm_demo_paid',
      'commissions/comm_demo_approved',
      'referrals/ref_demo_l1',
      'referrals/ref_demo_l2',
      'inquiries/inq_demo_landing',
      'inquiries/inq_demo_referred',
      'transactions/tx_demo_p1',
      'transactions/tx_demo_p1_m2',
      'transactions/tx_demo_p1_m3',
      'transactions/tx_demo_p2',
      'transactions/tx_demo_p3',
      'transactions/tx_demo_comm1',
      'transactions/tx_demo_ref2',
    ];
    const snaps = await Promise.all(
      checkIds.map((p) => {
        const [col, id] = p.split('/');
        return getDoc(doc(db, col, id));
      })
    );
    const existsSet = new Set<string>();
    snaps.forEach((s, idx) => {
      if (s.exists()) existsSet.add(checkIds[idx]);
    });

    const result: DemoFlowResult = {
      plots: 0,
      users: 0,
      purchases: 0,
      commissions: 0,
      referrals: 0,
      inquiries: 0,
      alreadyLoaded: false,
    };

    const batch = writeBatch(db);
    let opCount = 0;
    const now = new Date();
    const past2Mo = new Date(now.getFullYear(), now.getMonth() - 2, 10);
    const past1Mo = new Date(now.getFullYear(), now.getMonth() - 1, 10);
    const coolingEnd1 = new Date(past2Mo.getFullYear(), past2Mo.getMonth() + 1, 10);
    const coolingEnd2 = new Date(past1Mo.getFullYear(), past1Mo.getMonth() + 1, 10);

    // 1. Catalog plots (8) — mark Plot #24 & #38 as sold to match active demo plans
    SAMPLE_PLOTS_SEED.forEach((plot, idx) => {
      const id = `edr_plot_0${idx + 1}`;
      if (existsSet.has(`plots/${id}`)) return;
      const isActiveDemoPlot = id === 'edr_plot_03' || id === 'edr_plot_04';
      batch.set(doc(db, 'plots', id), {
        ...plot,
        status: isActiveDemoPlot ? 'sold' : plot.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.plots += 1;
      opCount += 1;
    });

    // 2. Demo Users (2 Agents + 2 Customers with real L1 -> L2 referral chain)
    const demoUsers: Array<{
      uid: string;
      email: string;
      fullName: string;
      phone: string;
      city: string;
      role: UserRole;
      referralCode: string;
      agentCode?: string;
      referredByCode?: string;
      referredByUid?: string;
      commissionTier: CommissionTier;
      commissionRate: number;
      bankAccountName: string;
      bankAccountNumber: string;
      bankIfsc: string;
      upiId: string;
    }> = [
      {
        uid: 'demo_agent_gold',
        email: 'arjun.rao.demo@edrgroups.in',
        fullName: 'Arjun Rao (Demo Gold Agent)',
        phone: '+91 98481 11001',
        city: 'Hyderabad',
        role: 'agent',
        referralCode: 'EDR-R-GOLD01',
        agentCode: 'EDR-A-GOLD01',
        commissionTier: 'gold',
        commissionRate: settings.goldCommissionRate,
        bankAccountName: 'Arjun Rao',
        bankAccountNumber: '50100422119001',
        bankIfsc: 'HDFC0001248',
        upiId: 'arjun.gold@hdfcbank',
      },
      {
        uid: 'demo_agent_silver',
        email: 'kavya.nair.demo@edrgroups.in',
        fullName: 'Kavya Nair (Demo Silver Agent)',
        phone: '+91 98481 11002',
        city: 'Bengaluru',
        role: 'agent',
        referralCode: 'EDR-R-SILV01',
        agentCode: 'EDR-A-SILV01',
        commissionTier: 'silver',
        commissionRate: settings.silverCommissionRate,
        bankAccountName: 'Kavya Nair',
        bankAccountNumber: '50100422119002',
        bankIfsc: 'HDFC0001248',
        upiId: 'kavya.silver@okaxis',
      },
      {
        uid: 'demo_cust_01',
        email: 'suresh.reddy.demo@edrgroups.in',
        fullName: 'Suresh Reddy (Demo Customer)',
        phone: '+91 98482 22001',
        city: 'Hyderabad',
        role: 'customer',
        referralCode: 'EDR-R-CUST01',
        referredByCode: 'EDR-R-GOLD01',
        referredByUid: 'demo_agent_gold',
        commissionTier: 'silver',
        commissionRate: settings.silverCommissionRate,
        bankAccountName: 'Suresh Reddy',
        bankAccountNumber: '60100488221001',
        bankIfsc: 'ICIC0000412',
        upiId: 'suresh.reddy@ybl',
      },
      {
        uid: 'demo_cust_02',
        email: 'meera.iyer.demo@edrgroups.in',
        fullName: 'Meera Iyer (Demo Customer)',
        phone: '+91 98482 22002',
        city: 'Visakhapatnam',
        role: 'customer',
        referralCode: 'EDR-R-CUST02',
        referredByCode: 'EDR-R-CUST01',
        referredByUid: 'demo_cust_01',
        commissionTier: 'silver',
        commissionRate: settings.silverCommissionRate,
        bankAccountName: 'Meera Iyer',
        bankAccountNumber: '60100488221002',
        bankIfsc: 'SBIN0004821',
        upiId: 'meera.iyer@oksbi',
      },
    ];

    demoUsers.forEach((u) => {
      if (existsSet.has(`users/${u.uid}`)) return;
      batch.set(doc(db, 'users', u.uid), cleanOptional({
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        city: u.city,
        role: u.role,
        status: 'active',
        referralCode: u.referralCode,
        agentCode: u.agentCode,
        referredByCode: u.referredByCode,
        referredByUid: u.referredByUid,
        commissionTier: u.commissionTier,
        commissionRate: u.commissionRate,
        bankAccountName: u.bankAccountName,
        bankAccountNumber: u.bankAccountNumber,
        bankIfsc: u.bankIfsc,
        upiId: u.upiId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      result.users += 1;
      opCount += 1;

      batch.set(doc(db, 'codes', u.referralCode), {
        code: u.referralCode,
        type: 'referral',
        ownerUid: u.uid,
        displayName: u.fullName,
        createdAt: serverTimestamp(),
      });
      opCount += 1;

      if (u.agentCode) {
        batch.set(doc(db, 'codes', u.agentCode), {
          code: u.agentCode,
          type: 'agent',
          ownerUid: u.uid,
          displayName: u.fullName,
          commissionTier: u.commissionTier,
          createdAt: serverTimestamp(),
        });
        opCount += 1;
      }
    });

    // 3. Purchase #1 — Active ₹10,00,000 with 2 months already paid (exact paisa ₹41,666.67 × 2 = ₹83,333.34)
    const bd1 = getCashbackBreakdown(1000000, 1, 24, 100, settings.referralL1Rate);
    const sched1 = buildReturnSchedule(1000000, 1, 24, 100, past2Mo);
    const paid2Total = Number((bd1.monthlyCashback * 2).toFixed(2));

    if (!existsSet.has('purchases/pur_demo_active_1')) {
      batch.set(doc(db, 'purchases', 'pur_demo_active_1'), {
        purchaseCode: 'EDR-P-DEMO1',
        customerUid: 'demo_cust_01',
        customerName: 'Suresh Reddy (Demo Customer)',
        plotId: 'edr_plot_03',
        plotLabel: 'Plot #24 · EDR Emerald Enclave',
        projectName: 'EDR Emerald Enclave',
        amount: 1000000,
        coolingMonths: 1,
        payoutMonths: 24,
        monthlyPayout: bd1.monthlyCashback,
        totalReturnTarget: bd1.totalCashback,
        totalPaidOut: paid2Total,
        monthsPaid: 2,
        status: 'active',
        paymentMode: 'rtgs_neft',
        paymentReference: 'HDFCR5202612018842',
        paymentDate: past2Mo.toISOString().slice(0, 10),
        agentUid: 'demo_agent_gold',
        agentCode: 'EDR-A-GOLD01',
        agentName: 'Arjun Rao (Demo Gold Agent)',
        referrerUid: 'demo_agent_gold',
        referrerCode: 'EDR-R-GOLD01',
        notes: 'Demo active plan with 2 payouts disbursed and 22 remaining to test Mark Paid.',
        approvedAt: past2Mo.toISOString(),
        coolingEndsAt: coolingEnd1.toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.purchases += 1;
      opCount += 1;

      sched1.forEach((row) => {
        const payoutId = `m${String(row.monthNumber).padStart(2, '0')}`;
        const isPaidDemo = row.monthNumber === 2 || row.monthNumber === 3;
        batch.set(doc(db, 'purchases', 'pur_demo_active_1', 'payouts', payoutId), cleanOptional({
          purchaseId: 'pur_demo_active_1',
          customerUid: 'demo_cust_01',
          customerName: 'Suresh Reddy (Demo Customer)',
          monthNumber: row.monthNumber,
          dueMonthLabel: row.dueMonthLabel,
          dueDateIso: row.dueDateIso,
          amount: row.payoutAmount,
          status: row.isCooling ? 'cooling' : isPaidDemo ? 'paid' : 'scheduled',
          utrReference: isPaidDemo ? `UTR-DEMO-M0${row.monthNumber}-991` : undefined,
          paidAt: isPaidDemo ? row.dueDateIso : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }));
        opCount += 1;
      });
    }

    // 4. Purchase #2 — Active ₹24,00,000 linked to L1 (Suresh) & L2 (Arjun)
    const bd2 = getCashbackBreakdown(2400000, 1, 24, 100, settings.referralL1Rate);
    const sched2 = buildReturnSchedule(2400000, 1, 24, 100, past1Mo);

    if (!existsSet.has('purchases/pur_demo_active_2')) {
      batch.set(doc(db, 'purchases', 'pur_demo_active_2'), {
        purchaseCode: 'EDR-P-DEMO2',
        customerUid: 'demo_cust_02',
        customerName: 'Meera Iyer (Demo Customer)',
        plotId: 'edr_plot_04',
        plotLabel: 'Plot #38 · EDR Sovereign Ridge',
        projectName: 'EDR Sovereign Ridge',
        amount: 2400000,
        coolingMonths: 1,
        payoutMonths: 24,
        monthlyPayout: bd2.monthlyCashback,
        totalReturnTarget: bd2.totalCashback,
        totalPaidOut: 0,
        monthsPaid: 0,
        status: 'active',
        paymentMode: 'bank_transfer',
        paymentReference: 'SBINR5202612093310',
        paymentDate: past1Mo.toISOString().slice(0, 10),
        agentUid: 'demo_agent_gold',
        agentCode: 'EDR-A-GOLD01',
        agentName: 'Arjun Rao (Demo Gold Agent)',
        referrerUid: 'demo_cust_01',
        referrerCode: 'EDR-R-CUST01',
        referrerL2Uid: 'demo_agent_gold',
        notes: 'Demo active plan showing L1 (2%) and L2 (0.5%) referral payout chain.',
        approvedAt: past1Mo.toISOString(),
        coolingEndsAt: coolingEnd2.toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.purchases += 1;
      opCount += 1;

      sched2.forEach((row) => {
        const payoutId = `m${String(row.monthNumber).padStart(2, '0')}`;
        batch.set(doc(db, 'purchases', 'pur_demo_active_2', 'payouts', payoutId), {
          purchaseId: 'pur_demo_active_2',
          customerUid: 'demo_cust_02',
          customerName: 'Meera Iyer (Demo Customer)',
          monthNumber: row.monthNumber,
          dueMonthLabel: row.dueMonthLabel,
          dueDateIso: row.dueDateIso,
          amount: row.payoutAmount,
          status: row.isCooling ? 'cooling' : 'scheduled',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        opCount += 1;
      });
    }

    // 5. Purchase #3 — Pending ₹5,00,000 ready for Admin to click Approve!
    const bd3 = getCashbackBreakdown(500000, 1, 24, 100, settings.referralL1Rate);
    if (!existsSet.has('purchases/pur_demo_pending_3')) {
      batch.set(doc(db, 'purchases', 'pur_demo_pending_3'), {
        purchaseCode: 'EDR-P-DEMO3',
        customerUid: 'demo_cust_01',
        customerName: 'Suresh Reddy (Demo Customer)',
        plotId: 'edr_plot_02',
        plotLabel: 'Plot #12 · EDR Emerald Enclave',
        projectName: 'EDR Emerald Enclave',
        amount: 500000,
        coolingMonths: 1,
        payoutMonths: 24,
        monthlyPayout: bd3.monthlyCashback,
        totalReturnTarget: bd3.totalCashback,
        totalPaidOut: 0,
        monthsPaid: 0,
        status: 'pending',
        paymentMode: 'upi',
        paymentReference: 'UPI-634918274600',
        paymentDate: now.toISOString().slice(0, 10),
        agentUid: 'demo_agent_silver',
        agentCode: 'EDR-A-SILV01',
        agentName: 'Kavya Nair (Demo Silver Agent)',
        referrerUid: 'demo_agent_gold',
        referrerCode: 'EDR-R-GOLD01',
        notes: 'Click Approve to auto-generate 25 payouts, Silver agent commission, and 2% referral bonus.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.purchases += 1;
      opCount += 1;
    }

    // 6. Demo Agent Commissions (1 paid + 1 approved ready to disburse)
    const commPaidAmt = Math.round((1000000 * settings.goldCommissionRate) / 100);
    const commApprAmt = Math.round((2400000 * settings.goldCommissionRate) / 100);

    if (!existsSet.has('commissions/comm_demo_paid')) {
      batch.set(doc(db, 'commissions', 'comm_demo_paid'), {
        commissionCode: 'COM-DEMO01',
        agentUid: 'demo_agent_gold',
        agentCode: 'EDR-A-GOLD01',
        agentName: 'Arjun Rao (Demo Gold Agent)',
        purchaseId: 'pur_demo_active_1',
        purchaseCode: 'EDR-P-DEMO1',
        customerName: 'Suresh Reddy (Demo Customer)',
        plotLabel: 'Plot #24 · EDR Emerald Enclave',
        saleAmount: 1000000,
        ratePercent: settings.goldCommissionRate,
        commissionAmount: commPaidAmt,
        status: 'paid',
        utrReference: 'HDFC-COM-DEMO101',
        paidAt: past1Mo.toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.commissions += 1;
      opCount += 1;
    }

    if (!existsSet.has('commissions/comm_demo_approved')) {
      batch.set(doc(db, 'commissions', 'comm_demo_approved'), {
        commissionCode: 'COM-DEMO02',
        agentUid: 'demo_agent_gold',
        agentCode: 'EDR-A-GOLD01',
        agentName: 'Arjun Rao (Demo Gold Agent)',
        purchaseId: 'pur_demo_active_2',
        purchaseCode: 'EDR-P-DEMO2',
        customerName: 'Meera Iyer (Demo Customer)',
        plotLabel: 'Plot #38 · EDR Sovereign Ridge',
        saleAmount: 2400000,
        ratePercent: settings.goldCommissionRate,
        commissionAmount: commApprAmt,
        status: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.commissions += 1;
      opCount += 1;
    }

    // 7. Demo Referral Rewards (L1 2% approved ready to disburse + L2 0.5% paid)
    const refL1Amt = Math.round((2400000 * settings.referralL1Rate) / 100);
    const refL2Amt = Math.round((2400000 * settings.referralL2Rate) / 100);

    if (!existsSet.has('referrals/ref_demo_l1')) {
      batch.set(doc(db, 'referrals', 'ref_demo_l1'), {
        referralCode: 'EDR-R-CUST01',
        referrerUid: 'demo_cust_01',
        referrerName: 'Suresh Reddy (Demo Customer)',
        referredUid: 'demo_cust_02',
        referredName: 'Meera Iyer (Demo Customer)',
        level: 1,
        purchaseId: 'pur_demo_active_2',
        purchaseCode: 'EDR-P-DEMO2',
        purchaseAmount: 2400000,
        ratePercent: settings.referralL1Rate,
        bonusAmount: refL1Amt,
        status: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.referrals += 1;
      opCount += 1;
    }

    if (!existsSet.has('referrals/ref_demo_l2')) {
      batch.set(doc(db, 'referrals', 'ref_demo_l2'), {
        referralCode: 'EDR-R-GOLD01',
        referrerUid: 'demo_agent_gold',
        referrerName: 'Arjun Rao (Demo Gold Agent)',
        referredUid: 'demo_cust_02',
        referredName: 'Meera Iyer (Demo Customer)',
        level: 2,
        purchaseId: 'pur_demo_active_2',
        purchaseCode: 'EDR-P-DEMO2',
        purchaseAmount: 2400000,
        ratePercent: settings.referralL2Rate,
        bonusAmount: refL2Amt,
        status: 'paid',
        utrReference: 'HDFC-REF-DEMO202',
        paidAt: now.toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.referrals += 1;
      opCount += 1;
    }

    // 8. Matching Financial Ledger Transactions
    const demoTxns: Array<{
      id: string;
      txCode: string;
      userUid: string;
      purchaseId: string;
      type: TransactionRecord['type'];
      direction: 'debit' | 'credit';
      amount: number;
      status: 'pending' | 'completed' | 'failed';
      paymentMode: string;
      reference: string;
      description: string;
    }> = [
      {
        id: 'tx_demo_p1',
        txCode: 'TXN-DEMO1',
        userUid: 'demo_cust_01',
        purchaseId: 'pur_demo_active_1',
        type: 'purchase_payment',
        direction: 'debit',
        amount: 1000000,
        status: 'completed',
        paymentMode: 'rtgs_neft',
        reference: 'HDFCR5202612018842',
        description: 'Plot purchase booking EDR-P-DEMO1 (Plot #24 · EDR Emerald Enclave)',
      },
      {
        id: 'tx_demo_p1_m2',
        txCode: 'PAY-DEMO1M2',
        userUid: 'demo_cust_01',
        purchaseId: 'pur_demo_active_1',
        type: 'monthly_payout',
        direction: 'credit',
        amount: bd1.monthlyCashback,
        status: 'completed',
        paymentMode: 'rtgs_neft',
        reference: 'UTR-DEMO-M02-991',
        description: 'Monthly return payout (Month 2) · EDR-P-DEMO1',
      },
      {
        id: 'tx_demo_p1_m3',
        txCode: 'PAY-DEMO1M3',
        userUid: 'demo_cust_01',
        purchaseId: 'pur_demo_active_1',
        type: 'monthly_payout',
        direction: 'credit',
        amount: bd1.monthlyCashback,
        status: 'completed',
        paymentMode: 'rtgs_neft',
        reference: 'UTR-DEMO-M03-991',
        description: 'Monthly return payout (Month 3) · EDR-P-DEMO1',
      },
      {
        id: 'tx_demo_p2',
        txCode: 'TXN-DEMO2',
        userUid: 'demo_cust_02',
        purchaseId: 'pur_demo_active_2',
        type: 'purchase_payment',
        direction: 'debit',
        amount: 2400000,
        status: 'completed',
        paymentMode: 'bank_transfer',
        reference: 'SBINR5202612093310',
        description: 'Plot purchase booking EDR-P-DEMO2 (Plot #38 · EDR Sovereign Ridge)',
      },
      {
        id: 'tx_demo_p3',
        txCode: 'TXN-DEMO3',
        userUid: 'demo_cust_01',
        purchaseId: 'pur_demo_pending_3',
        type: 'purchase_payment',
        direction: 'debit',
        amount: 500000,
        status: 'pending',
        paymentMode: 'upi',
        reference: 'UPI-634918274600',
        description: 'Plot purchase booking EDR-P-DEMO3 (Plot #12 · EDR Emerald Enclave)',
      },
      {
        id: 'tx_demo_comm1',
        txCode: 'CTX-DEMO1',
        userUid: 'demo_agent_gold',
        purchaseId: 'pur_demo_active_1',
        type: 'commission_payout',
        direction: 'credit',
        amount: commPaidAmt,
        status: 'completed',
        paymentMode: 'rtgs_neft',
        reference: 'HDFC-COM-DEMO101',
        description: `Agent commission (${settings.goldCommissionRate}%) on EDR-P-DEMO1`,
      },
      {
        id: 'tx_demo_ref2',
        txCode: 'RTX-DEMO2',
        userUid: 'demo_agent_gold',
        purchaseId: 'pur_demo_active_2',
        type: 'referral_payout',
        direction: 'credit',
        amount: refL2Amt,
        status: 'completed',
        paymentMode: 'bank_transfer',
        reference: 'HDFC-REF-DEMO202',
        description: `Level 2 referral bonus (${settings.referralL2Rate}%) from Meera Iyer (Demo Customer)`,
      },
    ];

    demoTxns.forEach((tx) => {
      if (existsSet.has(`transactions/${tx.id}`)) return;
      batch.set(doc(db, 'transactions', tx.id), {
        txCode: tx.txCode,
        userUid: tx.userUid,
        purchaseId: tx.purchaseId,
        type: tx.type,
        direction: tx.direction,
        amount: tx.amount,
        status: tx.status,
        paymentMode: tx.paymentMode,
        reference: tx.reference,
        description: tx.description,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
    });

    // 9. Demo Inquiries (source: 'landing' & status: 'new' satisfies firestore.rules create invariant)
    if (!existsSet.has('inquiries/inq_demo_landing')) {
      batch.set(doc(db, 'inquiries', 'inq_demo_landing'), {
        name: 'Ramesh Kulkarni',
        phone: '+91 98490 55101',
        email: 'ramesh.k@example.com',
        investmentRange: '₹10 L – ₹50 L',
        preferredProject: 'EDR Emerald Enclave',
        message: 'Interested in East-facing corner plots near the central park. Requesting weekend site visit.',
        source: 'landing',
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.inquiries += 1;
      opCount += 1;
    }

    if (!existsSet.has('inquiries/inq_demo_referred')) {
      batch.set(doc(db, 'inquiries', 'inq_demo_referred'), {
        name: 'Ananya Deshmukh',
        phone: '+91 98490 55102',
        email: 'ananya.d@example.com',
        investmentRange: '₹50 L – ₹1 Cr',
        preferredProject: 'EDR Sovereign Ridge',
        message: 'Enquiring about plot #39 availability and the limited-time 100% cashback scheme schedule.',
        source: 'landing',
        agentCode: 'EDR-A-GOLD01',
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.inquiries += 1;
      opCount += 1;
    }

    if (opCount === 0) {
      return { ...result, alreadyLoaded: true };
    }

    await batch.commit();
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_flow');
  }
}

export async function submitPlotPurchase(params: {
  customer: UserProfile;
  plot: Plot | null;
  customAmount?: number;
  customLabel?: string;
  paymentMode: PaymentMode;
  paymentReference: string;
  paymentDate: string;
  agentCodeInput?: string;
  referralCodeInput?: string;
  notes?: string;
  settings: ProgramSettings;
}): Promise<string> {
  if (params.customer.status === 'suspended') {
    throw new Error('Your account is suspended and cannot submit new purchases.');
  }
  const amount = Math.round(params.plot ? params.plot.price : params.customAmount || 0);
  if (!Number.isFinite(amount) || amount < params.settings.minInvestment || amount > params.settings.maxInvestment) {
    throw new Error(
      `Investment amount must be between ₹${params.settings.minInvestment.toLocaleString('en-IN')} and ₹${params.settings.maxInvestment.toLocaleString('en-IN')}.`
    );
  }

  let agentEntry: CodeRegistryEntry | null = null;
  if (params.agentCodeInput && params.agentCodeInput.trim()) {
    const entry = await lookupCode(params.agentCodeInput);
    if (!entry || entry.type !== 'agent') {
      throw new Error('Agent code not found. Leave blank if booking directly.');
    }
    if (entry.ownerUid !== params.customer.uid) {
      agentEntry = entry;
    }
  }

  let referrerUid = params.customer.referredByUid;
  let referrerCode = params.customer.referredByCode;
  if (!referrerUid && params.referralCodeInput && params.referralCodeInput.trim()) {
    const refEntry = await lookupCode(params.referralCodeInput);
    if (!refEntry) {
      throw new Error('Referral code not found. Please check and try again.');
    }
    if (refEntry.ownerUid !== params.customer.uid) {
      referrerUid = refEntry.ownerUid;
      referrerCode = refEntry.code;
    }
  }

  const purchaseId = generateDocId('pur');
  const purchaseCode = generateShortCode('EDR-P');
  const txId = `tx_buy_${purchaseId}`;
  const txCode = generateShortCode('TXN');
  const breakdown = getCashbackBreakdown(
    amount,
    params.settings.coolingMonths,
    params.settings.payoutMonths,
    params.settings.totalReturnPercent,
    params.settings.referralL1Rate
  );
  const totalReturnTarget = breakdown.totalCashback;
  const monthlyPayout = breakdown.monthlyCashback;

  const plotLabel = params.plot
    ? `${params.plot.plotNumber} · ${params.plot.projectName}`
    : (params.customLabel || 'Custom Plot Allocation').trim().slice(0, 160);
  const projectName = params.plot ? params.plot.projectName : 'EDR GROUPS PVT LTD Portfolio';

  const purchaseDoc = cleanOptional({
    purchaseCode,
    customerUid: params.customer.uid,
    customerName: params.customer.fullName.slice(0, 120),
    plotId: params.plot ? params.plot.id : 'custom',
    plotLabel,
    projectName,
    amount,
    coolingMonths: params.settings.coolingMonths,
    payoutMonths: params.settings.payoutMonths,
    monthlyPayout,
    totalReturnTarget,
    totalPaidOut: 0,
    monthsPaid: 0,
    status: 'pending' as const,
    paymentMode: params.paymentMode,
    paymentReference: params.paymentReference.trim().slice(0, VALIDATION_LIMITS.referenceMax),
    paymentDate: params.paymentDate.slice(0, 30),
    agentUid: agentEntry?.ownerUid,
    agentCode: agentEntry?.code,
    agentName: agentEntry?.displayName,
    referrerUid,
    referrerCode,
    notes: (params.notes || '').trim().slice(0, VALIDATION_LIMITS.notesMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const txDoc = {
    txCode,
    userUid: params.customer.uid,
    purchaseId,
    type: 'purchase_payment' as const,
    direction: 'debit' as const,
    amount,
    status: 'pending' as const,
    paymentMode: params.paymentMode,
    reference: params.paymentReference.trim().slice(0, VALIDATION_LIMITS.referenceMax),
    description: `Plot purchase booking ${purchaseCode} (${plotLabel})`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      if (params.plot) {
        const plotRef = doc(db, 'plots', params.plot.id);
        const plotSnap = await tx.get(plotRef);
        if (!plotSnap.exists()) {
          throw new Error('Selected plot is no longer available in inventory.');
        }
        const livePlot = plotSnap.data() as Plot;
        if (livePlot.status !== 'available') {
          throw new Error(`Plot ${livePlot.plotNumber} is currently ${livePlot.status} and cannot be booked.`);
        }
      }
      tx.set(doc(db, 'purchases', purchaseId), purchaseDoc);
      tx.set(doc(db, 'transactions', txId), txDoc);
    });
    return purchaseId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('no longer available') || error.message.includes('cannot be booked'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

export async function adminApprovePurchase(
  purchase: Purchase,
  settings: ProgramSettings
): Promise<void> {
  if (purchase.status !== 'pending') {
    throw new Error('Only pending purchases can be approved.');
  }

  try {
    // Query linked payment transaction IDs outside transaction (queries are disallowed inside transactions)
    const txQuery = query(
      collection(db, 'transactions'),
      where('purchaseId', '==', purchase.id),
      where('type', '==', 'purchase_payment'),
      limit(5)
    );
    const txQuerySnap = await getDocs(txQuery);
    const txRefs = txQuerySnap.docs.map((d) => d.ref);

    // Pre-read referrer L1's referredByUid hint so we can fetch L2 inside the transaction
    let ref2HintUid: string | undefined;
    if (purchase.referrerUid) {
      const ref1HintSnap = await getDoc(doc(db, 'users', purchase.referrerUid));
      if (ref1HintSnap.exists()) {
        const hint = ref1HintSnap.data() as UserProfile;
        if (hint.referredByUid && hint.referredByUid !== purchase.customerUid) {
          ref2HintUid = hint.referredByUid;
        }
      }
    }

    const now = new Date();
    const commDocId = `comm_${purchase.id}`;
    const ref1DocId = `ref1_${purchase.id}`;
    const ref2DocId = `ref2_${purchase.id}`;

    await runTransaction(db, async (tx) => {
      const purchaseRef = doc(db, 'purchases', purchase.id);
      const purchaseSnap = await tx.get(purchaseRef);
      if (!purchaseSnap.exists()) {
        throw new Error('Purchase record not found.');
      }
      const livePurchase = purchaseSnap.data() as Omit<Purchase, 'id'>;
      if (livePurchase.status !== 'pending') {
        throw new Error(`Purchase ${livePurchase.purchaseCode} was already ${livePurchase.status}.`);
      }

      // Guard linked plot availability inside transaction
      const plotRef = livePurchase.plotId && livePurchase.plotId !== 'custom'
        ? doc(db, 'plots', livePurchase.plotId)
        : null;
      const plotSnap = plotRef ? await tx.get(plotRef) : null;
      if (plotSnap && plotSnap.exists() && (plotSnap.data() as Plot).status === 'sold') {
        throw new Error('Linked plot is already marked sold. Reject this duplicate request instead.');
      }

      // Read agent, referrers, and payment tx docs inside transaction
      const agentSnap = livePurchase.agentUid ? await tx.get(doc(db, 'users', livePurchase.agentUid)) : null;
      const ref1Snap = livePurchase.referrerUid ? await tx.get(doc(db, 'users', livePurchase.referrerUid)) : null;
      const ref2Snap = ref2HintUid ? await tx.get(doc(db, 'users', ref2HintUid)) : null;
      const existingCommSnap = livePurchase.agentUid ? await tx.get(doc(db, 'commissions', commDocId)) : null;
      const existingRef1Snap = livePurchase.referrerUid ? await tx.get(doc(db, 'referrals', ref1DocId)) : null;
      const existingRef2Snap = ref2HintUid ? await tx.get(doc(db, 'referrals', ref2DocId)) : null;
      const liveTxSnaps = await Promise.all(txRefs.map((ref) => tx.get(ref)));

      let agentRate = settings.silverCommissionRate;
      if (agentSnap && agentSnap.exists()) {
        const agentData = agentSnap.data() as UserProfile;
        agentRate = agentData.commissionRate || getTierRate(agentData.commissionTier, settings);
      }
      const referrerL1 = ref1Snap && ref1Snap.exists() ? (ref1Snap.data() as UserProfile) : null;
      const referrerL2 =
        referrerL1 &&
        ref2Snap &&
        ref2Snap.exists() &&
        referrerL1.referredByUid === ref2HintUid &&
        ref2HintUid !== livePurchase.customerUid
          ? (ref2Snap.data() as UserProfile)
          : null;

      const coolingEndDate = new Date(
        now.getFullYear(),
        now.getMonth() + livePurchase.coolingMonths,
        Math.min(now.getDate(), 28)
      );
      const schedule = buildReturnSchedule(
        livePurchase.amount,
        livePurchase.coolingMonths,
        livePurchase.payoutMonths,
        settings.totalReturnPercent,
        now
      );

      tx.update(purchaseRef, {
        status: 'active',
        approvedAt: now.toISOString(),
        coolingEndsAt: coolingEndDate.toISOString(),
        updatedAt: serverTimestamp(),
      });

      if (plotRef && plotSnap && plotSnap.exists()) {
        tx.update(plotRef, {
          status: 'sold',
          updatedAt: serverTimestamp(),
        });
      }

      liveTxSnaps.forEach((s) => {
        if (s.exists() && (s.data() as TransactionRecord).status === 'pending') {
          tx.update(s.ref, {
            status: 'completed',
            updatedAt: serverTimestamp(),
          });
        }
      });

      // Generate cooling + monthly payout installments deterministically
      schedule.forEach((row) => {
        const payoutId = `m${String(row.monthNumber).padStart(2, '0')}`;
        tx.set(doc(db, 'purchases', purchase.id, 'payouts', payoutId), {
          purchaseId: purchase.id,
          customerUid: livePurchase.customerUid,
          customerName: livePurchase.customerName,
          monthNumber: row.monthNumber,
          dueMonthLabel: row.dueMonthLabel,
          dueDateIso: row.dueDateIso,
          amount: row.payoutAmount,
          status: row.isCooling ? 'cooling' : 'scheduled',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      // Idempotent Agent Commission (deterministic doc ID)
      if (livePurchase.agentUid && livePurchase.agentCode && existingCommSnap && !existingCommSnap.exists()) {
        const commissionAmount = Math.round((livePurchase.amount * agentRate) / 100);
        tx.set(doc(db, 'commissions', commDocId), {
          commissionCode: generateShortCode('COM'),
          agentUid: livePurchase.agentUid,
          agentCode: livePurchase.agentCode,
          agentName: livePurchase.agentName || 'Partner Agent',
          purchaseId: purchase.id,
          purchaseCode: livePurchase.purchaseCode,
          customerName: livePurchase.customerName,
          plotLabel: livePurchase.plotLabel,
          saleAmount: livePurchase.amount,
          ratePercent: agentRate,
          commissionAmount,
          status: 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Idempotent Level 1 Referral Bonus (No double-dipping: skipped if closing Agent is also the Referrer)
      const isSameAsClosingAgent = Boolean(
        referrerL1 && livePurchase.agentUid && referrerL1.uid === livePurchase.agentUid
      );
      if (referrerL1 && !isSameAsClosingAgent && existingRef1Snap && !existingRef1Snap.exists()) {
        const bonus1 = Math.round((livePurchase.amount * settings.referralL1Rate) / 100);
        tx.set(doc(db, 'referrals', ref1DocId), {
          referralCode: livePurchase.referrerCode || referrerL1.referralCode,
          referrerUid: referrerL1.uid,
          referrerName: referrerL1.fullName,
          referredUid: livePurchase.customerUid,
          referredName: livePurchase.customerName,
          level: 1,
          purchaseId: purchase.id,
          purchaseCode: livePurchase.purchaseCode,
          purchaseAmount: livePurchase.amount,
          ratePercent: settings.referralL1Rate,
          bonusAmount: bonus1,
          status: 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Idempotent Level 2 Referral Bonus (excluded if L2 is the customer or closing agent)
      const isL2AgentConflict = Boolean(
        referrerL2 && livePurchase.agentUid && referrerL2.uid === livePurchase.agentUid
      );
      if (
        referrerL2 &&
        !isL2AgentConflict &&
        settings.referralL2Rate > 0 &&
        existingRef2Snap &&
        !existingRef2Snap.exists()
      ) {
        const bonus2 = Math.round((livePurchase.amount * settings.referralL2Rate) / 100);
        tx.set(doc(db, 'referrals', ref2DocId), {
          referralCode: referrerL2.referralCode,
          referrerUid: referrerL2.uid,
          referrerName: referrerL2.fullName,
          referredUid: livePurchase.customerUid,
          referredName: livePurchase.customerName,
          level: 2,
          purchaseId: purchase.id,
          purchaseCode: livePurchase.purchaseCode,
          purchaseAmount: livePurchase.amount,
          ratePercent: settings.referralL2Rate,
          bonusAmount: bonus2,
          status: 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already') || error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchase.id}`);
  }
}

export async function adminRejectPurchase(purchase: Purchase): Promise<void> {
  try {
    const txQuery = query(
      collection(db, 'transactions'),
      where('purchaseId', '==', purchase.id),
      where('type', '==', 'purchase_payment'),
      limit(5)
    );
    const txQuerySnap = await getDocs(txQuery);
    const txRefs = txQuerySnap.docs.map((d) => d.ref);

    await runTransaction(db, async (tx) => {
      const purchaseRef = doc(db, 'purchases', purchase.id);
      const purchaseSnap = await tx.get(purchaseRef);
      if (!purchaseSnap.exists()) {
        throw new Error('Purchase record not found.');
      }
      const livePurchase = purchaseSnap.data() as Omit<Purchase, 'id'>;
      if (livePurchase.status !== 'pending') {
        throw new Error(`Only pending purchases can be rejected (current status: ${livePurchase.status}).`);
      }

      const plotRef = livePurchase.plotId && livePurchase.plotId !== 'custom'
        ? doc(db, 'plots', livePurchase.plotId)
        : null;
      const plotSnap = plotRef ? await tx.get(plotRef) : null;
      const liveTxSnaps = await Promise.all(txRefs.map((ref) => tx.get(ref)));

      tx.update(purchaseRef, {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });

      if (plotRef && plotSnap && plotSnap.exists() && (plotSnap.data() as Plot).status === 'reserved') {
        tx.update(plotRef, {
          status: 'available',
          updatedAt: serverTimestamp(),
        });
      }

      liveTxSnaps.forEach((s) => {
        if (s.exists() && (s.data() as TransactionRecord).status === 'pending') {
          tx.update(s.ref, { status: 'failed', updatedAt: serverTimestamp() });
        }
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Only pending') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchase.id}`);
  }
}

export async function adminMarkPayoutStatus(params: {
  purchase: Purchase;
  installment: PayoutInstallment;
  status: PayoutStatus;
  utrReference: string;
  currentPaidCount?: number;
}): Promise<void> {
  const { purchase, installment, status, utrReference } = params;
  const path = `purchases/${purchase.id}/payouts/${installment.id}`;
  const cleanUtr = utrReference.trim().slice(0, 100);
  const txDocId = `tx_pay_${purchase.id}_${installment.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const purchaseRef = doc(db, 'purchases', purchase.id);
      const instRef = doc(db, 'purchases', purchase.id, 'payouts', installment.id);
      const ledgerRef = doc(db, 'transactions', txDocId);

      const [purchaseSnap, instSnap, ledgerSnap] = await Promise.all([
        tx.get(purchaseRef),
        tx.get(instRef),
        tx.get(ledgerRef),
      ]);

      if (!purchaseSnap.exists() || !instSnap.exists()) {
        throw new Error('Payout installment record not found.');
      }

      const livePurchase = purchaseSnap.data() as Omit<Purchase, 'id'>;
      const liveInst = instSnap.data() as Omit<PayoutInstallment, 'id'>;

      if (liveInst.status === 'paid' && status === 'paid') {
        throw new Error(`Month ${liveInst.monthNumber} is already marked as paid.`);
      }

      const becomingPaid = status === 'paid' && liveInst.status !== 'paid';

      tx.update(instRef, cleanOptional({
        status,
        utrReference: cleanUtr,
        paidAt: becomingPaid ? new Date().toISOString() : liveInst.paidAt,
        updatedAt: serverTimestamp(),
      }));

      if (becomingPaid && liveInst.amount > 0) {
        const nextMonthsPaid = livePurchase.monthsPaid + 1;
        const nextTotalPaidOut = Number((livePurchase.totalPaidOut + liveInst.amount).toFixed(2));
        const isCompleted = nextMonthsPaid >= livePurchase.payoutMonths;

        tx.update(purchaseRef, {
          totalPaidOut: nextTotalPaidOut,
          monthsPaid: nextMonthsPaid,
          status: isCompleted ? 'completed' : 'active',
          updatedAt: serverTimestamp(),
        });

        if (!ledgerSnap.exists()) {
          tx.set(ledgerRef, {
            txCode: generateShortCode('PAY'),
            userUid: livePurchase.customerUid,
            purchaseId: purchase.id,
            type: 'monthly_payout',
            direction: 'credit',
            amount: liveInst.amount,
            status: 'completed',
            paymentMode: 'rtgs_neft',
            reference: cleanUtr || `MONTH-${liveInst.monthNumber}`,
            description: `Monthly return payout (${liveInst.dueMonthLabel}) · ${livePurchase.purchaseCode}`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already marked') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDisburseCommission(
  commission: CommissionRecord,
  utrReference: string
): Promise<void> {
  const cleanUtr = utrReference.trim().slice(0, 100);
  const txDocId = `tx_comm_${commission.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const commRef = doc(db, 'commissions', commission.id);
      const ledgerRef = doc(db, 'transactions', txDocId);
      const [commSnap, ledgerSnap] = await Promise.all([tx.get(commRef), tx.get(ledgerRef)]);

      if (!commSnap.exists()) {
        throw new Error('Commission record not found.');
      }
      const liveComm = commSnap.data() as Omit<CommissionRecord, 'id'>;
      if (liveComm.status === 'paid' || liveComm.status === 'cancelled') {
        throw new Error(`Commission is already ${liveComm.status}.`);
      }

      tx.update(commRef, {
        status: 'paid',
        utrReference: cleanUtr,
        paidAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });

      if (!ledgerSnap.exists()) {
        tx.set(ledgerRef, {
          txCode: generateShortCode('CTX'),
          userUid: liveComm.agentUid,
          purchaseId: liveComm.purchaseId,
          type: 'commission_payout',
          direction: 'credit',
          amount: liveComm.commissionAmount,
          status: 'completed',
          paymentMode: 'rtgs_neft',
          reference: cleanUtr,
          description: `Agent commission (${liveComm.ratePercent}%) on ${liveComm.purchaseCode}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `commissions/${commission.id}`);
  }
}

export async function adminDisburseReferral(
  referral: ReferralRewardRecord,
  utrReference: string
): Promise<void> {
  const cleanUtr = utrReference.trim().slice(0, 100);
  const txDocId = `tx_ref_${referral.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'referrals', referral.id);
      const ledgerRef = doc(db, 'transactions', txDocId);
      const [refSnap, ledgerSnap] = await Promise.all([tx.get(refDoc), tx.get(ledgerRef)]);

      if (!refSnap.exists()) {
        throw new Error('Referral reward record not found.');
      }
      const liveRef = refSnap.data() as Omit<ReferralRewardRecord, 'id'>;
      if (liveRef.status === 'paid' || liveRef.status === 'cancelled') {
        throw new Error(`Referral reward is already ${liveRef.status}.`);
      }

      tx.update(refDoc, {
        status: 'paid',
        utrReference: cleanUtr,
        paidAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });

      if (!ledgerSnap.exists()) {
        tx.set(ledgerRef, {
          txCode: generateShortCode('RTX'),
          userUid: liveRef.referrerUid,
          purchaseId: liveRef.purchaseId,
          type: 'referral_payout',
          direction: 'credit',
          amount: liveRef.bonusAmount,
          status: 'completed',
          paymentMode: 'bank_transfer',
          reference: cleanUtr,
          description: `Level ${liveRef.level} referral bonus (${liveRef.ratePercent}%) from ${liveRef.referredName}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `referrals/${referral.id}`);
  }
}

export async function fetchPurchases(profile: UserProfile): Promise<Purchase[]> {
  const path = 'purchases';
  try {
    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, 'purchases'), limit(100));
    } else if (profile.role === 'agent') {
      q = query(collection(db, 'purchases'), where('agentUid', '==', profile.uid), limit(100));
    } else {
      q = query(collection(db, 'purchases'), where('customerUid', '==', profile.uid), limit(100));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Purchase, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCustomerOwnPurchases(uid: string): Promise<Purchase[]> {
  try {
    const q = query(collection(db, 'purchases'), where('customerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Purchase, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'purchases');
  }
}

export async function fetchPayoutsForPurchase(purchaseId: string): Promise<PayoutInstallment[]> {
  const path = `purchases/${purchaseId}/payouts`;
  try {
    const q = query(collection(db, 'purchases', purchaseId, 'payouts'), orderBy('monthNumber', 'asc'), limit(36));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutInstallment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTransactions(profile: UserProfile): Promise<TransactionRecord[]> {
  const path = 'transactions';
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'transactions'), limit(150))
        : query(collection(db, 'transactions'), where('userUid', '==', profile.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCommissions(profile: UserProfile): Promise<CommissionRecord[]> {
  const path = 'commissions';
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'commissions'), limit(120))
        : query(collection(db, 'commissions'), where('agentUid', '==', profile.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommissionRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchReferrals(profile: UserProfile): Promise<ReferralRewardRecord[]> {
  const path = 'referrals';
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'referrals'), limit(120))
        : query(collection(db, 'referrals'), where('referrerUid', '==', profile.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRewardRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitInquiry(params: {
  name: string;
  phone: string;
  email?: string;
  investmentRange: string;
  preferredProject: string;
  message: string;
  source: 'landing' | 'agent_assisted';
  agentUid?: string;
  agentCode?: string;
}): Promise<string> {
  const id = generateDocId('inq');
  const path = `inquiries/${id}`;
  try {
    await setDoc(doc(db, 'inquiries', id), cleanOptional({
      name: params.name.trim().slice(0, VALIDATION_LIMITS.nameMax),
      phone: params.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      email: (params.email || '').trim().slice(0, VALIDATION_LIMITS.emailMax),
      investmentRange: params.investmentRange.trim().slice(0, 80),
      preferredProject: params.preferredProject.trim().slice(0, 120),
      message: params.message.trim().slice(0, VALIDATION_LIMITS.messageMax),
      source: params.source,
      agentUid: params.agentUid,
      agentCode: params.agentCode,
      status: 'new' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchInquiries(profile: UserProfile): Promise<InquiryRecord[]> {
  const path = 'inquiries';
  try {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'inquiries'), limit(100))
        : query(collection(db, 'inquiries'), where('agentUid', '==', profile.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InquiryRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateInquiryStatus(inquiryId: string, status: InquiryStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inquiries/${inquiryId}`);
  }
}

export async function logAuditEvent(params: {
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  action: string;
  category: AuditCategory;
  targetId: string;
  targetLabel: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
}): Promise<void> {
  const id = generateDocId('aud');
  const path = `audit_logs/${id}`;
  try {
    await setDoc(
      doc(db, 'audit_logs', id),
      cleanOptional({
        action: params.action.trim().slice(0, 60),
        category: params.category,
        targetId: params.targetId.trim().slice(0, 128),
        targetLabel: params.targetLabel.trim().slice(0, 160),
        summary: params.summary.trim().slice(0, 400),
        previousValue: params.previousValue?.trim().slice(0, 120),
        newValue: params.newValue?.trim().slice(0, 120),
        reason: params.reason?.trim().slice(0, 300),
        performedByUid: params.actor.uid,
        performedByName: params.actor.fullName.trim().slice(0, 120),
        performedByEmail: params.actor.email.trim().slice(0, 160),
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    console.warn('Audit log write warning:', path, error instanceof Error ? error.message : 'failed');
  }
}

export async function fetchAuditLogs(): Promise<AuditLogRecord[]> {
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }));
  } catch (error) {
    console.warn('Unable to load audit logs:', error instanceof Error ? error.message : 'unavailable');
    return [];
  }
}
