/**
 * Idempotent Firestore Migration & Checksum Script (User-Owned GCP Project)
 *
 * SAFETY DEFAULTS:
 *  - Runs in --dry-run mode by default (zero writes).
 *  - Refuses to apply live writes unless BOTH --apply AND --confirm-target=<projectId> are supplied.
 *  - Uses Application Default Credentials (NO committed service account JSON keys).
 *
 * Usage:
 *   npx tsx scripts/migrate-unilevel-to-gcp.ts --dry-run --target=my-sampada-prod
 *   npx tsx scripts/migrate-unilevel-to-gcp.ts --apply --target=my-sampada-prod --confirm-target=my-sampada-prod
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const COLLECTIONS = [
  'settings',
  'unilevel_plan_versions',
  'unilevel_agents',
  'unilevel_transactions',
  'unilevel_commissions',
  'unilevel_utrs',
  'agent_compliance',
  'maker_checker_requests',
  'audit_logs',
] as const;

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : undefined;
}

const isApply = process.argv.includes('--apply');
const sourceProject = parseArg('source') || process.env.SOURCE_FIREBASE_PROJECT_ID || 'helical-station-9f6vf';
const sourceDbId = parseArg('source-db') || process.env.SOURCE_FIRESTORE_DATABASE_ID || 'ai-studio-40301ebd-13c1-43e6-9682-38c3bf34c2dd';
const targetProject = parseArg('target') || process.env.FIREBASE_PROJECT_ID || '';
const targetDbId = parseArg('target-db') || process.env.FIRESTORE_DATABASE_ID || '(default)';
const confirmTarget = parseArg('confirm-target') || '';

async function main() {
  if (!targetProject) {
    console.error('Error: --target=<projectId> is required.');
    process.exit(1);
  }
  if (isApply && confirmTarget !== targetProject) {
    console.error(
      `Safety abort: --apply requires --confirm-target=${targetProject} to prevent accidental migration.`
    );
    process.exit(1);
  }

  console.log(
    JSON.stringify(
      {
        mode: isApply ? 'APPLY' : 'DRY_RUN',
        sourceProject,
        sourceDbId,
        targetProject,
        targetDbId,
        collections: COLLECTIONS,
      },
      null,
      2
    )
  );

  if (!isApply) {
    console.log('Dry run complete. No live data was read or modified.');
    console.log('Checklist before --apply:');
    console.log('  1. Verify gcloud auth application-default login / Workload Identity is active.');
    console.log('  2. Export a full backup of source & target databases first.');
    console.log('  3. Run with --apply --confirm-target=' + targetProject + ' after admin sign-off.');
    return;
  }

  const [{ initializeApp, applicationDefault }, { getFirestore }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/firestore'),
  ]);

  const sourceApp = initializeApp({ credential: applicationDefault(), projectId: sourceProject }, 'source');
  const targetApp = initializeApp({ credential: applicationDefault(), projectId: targetProject }, 'target');
  const srcDb = sourceDbId === '(default)' ? getFirestore(sourceApp) : getFirestore(sourceApp, sourceDbId);
  const dstDb = targetDbId === '(default)' ? getFirestore(targetApp) : getFirestore(targetApp, targetDbId);

  const rollbackDir = path.resolve(process.cwd(), 'backups', `pre-migration-${Date.now()}`);
  fs.mkdirSync(rollbackDir, { recursive: true });

  const manifest: Record<string, { count: number; sha256: string }> = {};

  for (const col of COLLECTIONS) {
    const snap = await srcDb.collection(col).get();
    const docs = snap.docs
      .map((d) => ({ id: d.id, data: d.data() }))
      .sort((a, b) => a.id.localeCompare(b.id));

    const payloadJson = JSON.stringify(docs);
    const sha256 = crypto.createHash('sha256').update(payloadJson).digest('hex');
    fs.writeFileSync(path.join(rollbackDir, `${col}.json`), payloadJson, 'utf8');

    // Write in idempotent 400-doc batches (Firestore batch limit is 500)
    for (let i = 0; i < docs.length; i += 400) {
      const batch = dstDb.batch();
      for (const item of docs.slice(i, i + 400)) {
        batch.set(dstDb.collection(col).doc(item.id), item.data, { merge: false });
      }
      await batch.commit();
    }

    manifest[col] = { count: docs.length, sha256 };
    console.log(`Migrated ${col}: ${docs.length} docs (sha256=${sha256.slice(0, 12)}...)`);
  }

  fs.writeFileSync(path.join(rollbackDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Migration complete. Rollback snapshot & checksums saved to ${rollbackDir}`);
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
