import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface UnilevelServerConfig {
  /** Production safety lock: MUST remain false until GCP migration, live Emulator CI, backups, and CA/legal approvals complete. */
  realMoneyEnabled: boolean;
  /** Legal approval gate: customer cashback / return programs remain disabled for live operation until explicitly approved. */
  cashbackLiveEnabled: boolean;
  /** Enables Firebase Admin SDK Firestore storage via Application Default Credentials (requires user-owned GCP project). */
  firebaseAdminEnabled: boolean;
  /** Permits isolated staging simulations (tagged isStaging=true) while REAL_MONEY_ENABLED is false. */
  stagingTestMode: boolean;
  /** Enforces two-person maker-checker approval on sensitive financial mutations. */
  makerCheckerRequired: boolean;
  /** Threshold in integer paise above which payouts always require maker-checker (0 = always require when makerCheckerRequired is true). */
  makerCheckerThresholdPaise: bigint;
  /** Allowed admin email addresses (lowercase). */
  adminEmails: string[];
  /** Allowed checker email addresses (lowercase) for second-person approvals. */
  checkerEmails: string[];
  /** Target GCP/Firebase project ID (from env or firebase-applet-config.json). */
  firebaseProjectId: string;
  /** Named Firestore database ID (explicitly required when not using "(default)"). */
  firestoreDatabaseId: string;
  /** Explicit allowed CORS origins for authenticated backend requests. */
  allowedOrigins: string[];
}

function parseBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function parseEmailList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw || !raw.trim()) return fallback;
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.includes('@'))
    )
  );
}

function parseBigIntNonNegative(raw: string | undefined, fallback: bigint): bigint {
  if (!raw || !raw.trim()) return fallback;
  try {
    const val = BigInt(raw.trim());
    return val >= 0n ? val : fallback;
  } catch {
    return fallback;
  }
}

function readAppletFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  try {
    const configPath = path.resolve(__dirname, '..', '..', 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: unknown;
      firestoreDatabaseId?: unknown;
    };
    return {
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '',
      firestoreDatabaseId:
        typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId.trim() : '(default)',
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)' };
  }
}

export function loadUnilevelServerConfig(env: NodeJS.ProcessEnv = process.env): UnilevelServerConfig {
  const fileCfg = readAppletFirebaseConfig();
  const nodeEnv = (env.NODE_ENV || 'development').toLowerCase();
  const defaultAdmins = ['venkatachalapathi1111@gmail.com'];
  const adminEmails = parseEmailList(env.ADMIN_EMAILS, defaultAdmins);
  const checkerEmails = parseEmailList(env.CHECKER_EMAILS, []);
  const allowedOrigins = (env.ALLOWED_ORIGINS || env.APP_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    // Locked FALSE by default so no real-money payouts/commissions can execute accidentally.
    realMoneyEnabled: parseBool(env.REAL_MONEY_ENABLED, false),
    // Locked FALSE by default until legal sign-off on customer cashback/return programs.
    cashbackLiveEnabled: parseBool(env.CASHBACK_LIVE_ENABLED, false),
    // Off by default on Starter Tier preview where IAM-scoped Admin SDK writes are unavailable.
    firebaseAdminEnabled: parseBool(env.FIREBASE_ADMIN_ENABLED, false),
    // Staging simulation mode defaults ON outside strict prod flag unless explicitly disabled.
    stagingTestMode: parseBool(env.STAGING_TEST_MODE, nodeEnv !== 'production' || !parseBool(env.REAL_MONEY_ENABLED, false)),
    // Maker-checker is enabled by default for financial integrity.
    makerCheckerRequired: parseBool(env.MAKER_CHECKER_REQUIRED, true),
    makerCheckerThresholdPaise: parseBigIntNonNegative(env.MAKER_CHECKER_THRESHOLD_PAISE, 0n),
    adminEmails,
    checkerEmails,
    firebaseProjectId: (env.FIREBASE_PROJECT_ID || fileCfg.projectId || '').trim(),
    firestoreDatabaseId: (env.FIRESTORE_DATABASE_ID || fileCfg.firestoreDatabaseId || '(default)').trim(),
    allowedOrigins,
  };
}
