# Sampada — Backup, Disaster Recovery & Rollback Runbook

> **Execution Status:** Scripts and configuration templates are ready in this repository. Enabling 7-day PITR, creating the versioned GCS bucket, and configuring Cloud Scheduler / Cloud Monitoring alerts **require administrator access to the user-owned GCP/Firebase project** (not executed inside AI Studio preview).

## 1. Recovery Objectives
- **RPO (Recovery Point Objective):** ≤ 1 minute via Firestore Point-In-Time Recovery (PITR, 7-day window); ≤ 24 hours via daily scheduled managed export.
- **RTO (Recovery Time Objective):** ≤ 45 minutes to restore into a clean database ID and re-point Cloud Run env `FIRESTORE_DATABASE_ID`.

## 2. One-Time User-Owned GCP Setup (Admin Executes)
1. Enable 7-day PITR:
   ```bash
   gcloud firestore databases update \
     --project="${FIREBASE_PROJECT_ID}" \
     --database="${FIRESTORE_DATABASE_ID}" \
     --enable-pitr
   ```
2. Create a versioned, uniform-access backup bucket in the same region (with 90-day warm / 7-year cold retention for financial compliance):
   ```bash
   gcloud storage buckets create "${BACKUP_BUCKET}" \
     --project="${FIREBASE_PROJECT_ID}" \
     --location=asia-south1 \
     --uniform-bucket-level-access
   gcloud storage buckets update "${BACKUP_BUCKET}" --versioning
   ```
3. Schedule `scripts/export-and-verify-backup.sh` daily at `02:00 IST` via Cloud Scheduler + Cloud Run Job (using least-privilege SA holding `roles/datastore.importExportAdmin` and `roles/storage.objectCreator`).

## 3. Quarterly Restore Drill Procedure
1. Create an isolated staging database (`restore-drill-YYYYMMDD`).
2. Import the latest export into that staging database (never overwrite production!):
   ```bash
   gcloud firestore import "${BACKUP_BUCKET}/sampada-firestore/<STAMP>" \
     --project="${FIREBASE_PROJECT_ID}" \
     --database="restore-drill-YYYYMMDD"
   ```
3. Verify document counts and call `GET /api/unilevel/reconciliation` against the restored copy; confirm `variancePaise === "0"` and `reconciled === true`.
4. Delete the temporary drill database after signing off the drill log.

## 4. Production Rollback Procedure
1. Immediately flip `REAL_MONEY_ENABLED=false` on the Cloud Run service to freeze commission generation and payouts.
2. Roll back the Cloud Run revision to the last known good digest:
   ```bash
   gcloud run services update-traffic sampada-api --to-revisions=<PREV_REVISION>=100
   ```
3. If data corruption occurred, import the pre-migration snapshot from `backups/pre-migration-<TS>/` or recover to a PITR timestamp prior to the incident.
4. Keep `infra/firestore.prod.rules` locked (`allow create, update, delete: if false`) throughout recovery.

## 5. Monitoring & Alerting Rules (Recommended)
- `HTTP 5xx rate > 1%` over 5 minutes on `/api/unilevel/*`.
- Any occurrence of `code: "MAKER_CHECKER_VIOLATION"` or `code: "REAL_MONEY_LOCKED"` in Cloud Logging.
- `variancePaise != "0"` in daily reconciliation check job.
- Failed daily Firestore export job (`Cloud Scheduler` non-zero exit).
- Sudden spike in `403`/`401` auth rejections (> 50/min per IP).
