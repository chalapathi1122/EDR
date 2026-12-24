#!/usr/bin/env bash
# Scheduled Firestore Export & PITR Configuration Script (User-Owned GCP Project)
# Requires gcloud CLI authenticated with roles/datastore.importExportAdmin.
# Usage:
#   FIREBASE_PROJECT_ID=my-sampada-prod BACKUP_BUCKET=gs://my-sampada-backups ./scripts/export-and-verify-backup.sh
set -euo pipefail

PROJECT_ID="${FIREBASE_PROJECT_ID:-}"
DATABASE_ID="${FIRESTORE_DATABASE_ID:-(default)}"
BUCKET="${BACKUP_BUCKET:-}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

if [[ -z "${PROJECT_ID}" || -z "${BUCKET}" ]]; then
  echo "ERROR: Set FIREBASE_PROJECT_ID and BACKUP_BUCKET before running." >&2
  exit 1
fi

OUTPUT_URI="${BUCKET%/}/sampada-firestore/${STAMP}"

echo "[1/3] Exporting Firestore (${PROJECT_ID} / ${DATABASE_ID}) -> ${OUTPUT_URI}"
gcloud firestore export "${OUTPUT_URI}" \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}" \
  --collection-ids="settings,unilevel_plan_versions,unilevel_agents,unilevel_transactions,unilevel_commissions,unilevel_utrs,agent_compliance,maker_checker_requests,audit_logs"

echo "[2/3] Verifying exported metadata exists in GCS"
gcloud storage ls "${OUTPUT_URI}/*.overall_export_metadata"

echo "[3/3] Checking Point-In-Time Recovery (PITR) status"
gcloud firestore databases describe \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}" \
  --format="value(pointInTimeRecoveryEnablement)"

echo "Backup export verified: ${OUTPUT_URI}"
