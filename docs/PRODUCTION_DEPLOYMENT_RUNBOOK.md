# EDR Groups (Sampada) — Production Deployment Runbook

> **Safety Gate:** Keep `REAL_MONEY_ENABLED=false`, `CASHBACK_LIVE_ENABLED=false`, and `VITE_CASHBACK_LIVE_ENABLED=false` during staging and initial production deployment. Enable live financial operations only after completing **Section 10 (Go-Live Sign-Off Gate)**.

---

## 1. User-Owned GCP & Firebase Project Setup

Never deploy production financial records onto a preview or Starter-Tier project. Create a dedicated **user-owned** GCP/Firebase project on the Blaze (pay-as-you-go) plan.

```bash
# Replace placeholders with your real IDs
export PROJECT_ID="edr-groups-prod"
export REGION="asia-south1"
export DB_ID="edr-prod-db"
export BACKUP_BUCKET="gs://${PROJECT_ID}-firestore-backups"
export RUNTIME_SA="sampada-api-sa@${PROJECT_ID}.iam.gserviceaccount.com"
export BACKUP_SA="sampada-backup-sa@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Authenticate & select project
gcloud auth login
gcloud config set project "${PROJECT_ID}"

# 2. Enable required GCP services
gcloud services enable \
  run.googleapis.com \
  firestore.googleapis.com \
  firebase.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  cloudscheduler.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com

# 3. Create Cloud Firestore database in Mumbai (asia-south1) with 7-day PITR
gcloud firestore databases create \
  --database="${DB_ID}" \
  --location="${REGION}" \
  --type=firestore-native \
  --enable-pitr
```

In Firebase Console (`https://console.firebase.google.com/project/${PROJECT_ID}`):
1. Enable **Authentication → Google** (and restrict authorized domains to your custom domain).
2. Add your production custom domain later in Step 6.

---

## 2. Firebase Admin SDK & Least-Privilege IAM

Use **Application Default Credentials (ADC)** attached to the Cloud Run runtime service account. **Do not create or commit service account JSON keys.** **Do not grant `roles/owner` or `roles/editor`.**

```bash
# Runtime Service Account (Cloud Run backend API)
gcloud iam service-accounts create sampada-api-sa \
  --display-name="Sampada Trusted Backend Runtime SA"

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/datastore.user"

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/firebaseauth.viewer"

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/logging.logWriter"

# Dedicated Backup Service Account (exports only — zero app runtime access)
gcloud iam service-accounts create sampada-backup-sa \
  --display-name="Sampada Firestore Backup SA"

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${BACKUP_SA}" \
  --role="roles/datastore.importExportAdmin"
```

---

## 3. Environment Variables & Secret Manager

Store sensitive API keys strictly in **GCP Secret Manager** — never in git, `.env`, or `VITE_*` variables.

```bash
# Store Gemini API key in Secret Manager (prompted interactively, never echoed in history)
read -s -p "Enter GEMINI_API_KEY: " GEMINI_KEY && echo
printf "%s" "${GEMINI_KEY}" | gcloud secrets create GEMINI_API_KEY --data-file=-
unset GEMINI_KEY

gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/secretmanager.secretAccessor"
```

### Required Non-Secret Cloud Run Environment Variables

| Variable | Staging / Initial Prod Value | Notes |
|---|---|---|
| `REAL_MONEY_ENABLED` | **`false`** | Locked until Section 10 sign-off |
| `CASHBACK_LIVE_ENABLED` | **`false`** | Locked pending specialist legal approval |
| `VITE_CASHBACK_LIVE_ENABLED` | **`false`** | Build-time frontend gate |
| `FIREBASE_ADMIN_ENABLED` | `true` | Uses attached Cloud Run ADC |
| `STAGING_TEST_MODE` | `false` in prod / `true` in staging | Disables `/api/unilevel/staging/seed` in prod |
| `MAKER_CHECKER_REQUIRED` | `true` | Mandatory dual approval (`maker !== checker`) |
| `MAKER_CHECKER_THRESHOLD_PAISE` | `0` | Require checker approval for every payout/refund/plan change |
| `FIREBASE_PROJECT_ID` | `${PROJECT_ID}` | User-owned project ID |
| `FIRESTORE_DATABASE_ID` | `${DB_ID}` | Target Firestore database ID |
| `ADMIN_EMAILS` | `venkatachalapathi1111@gmail.com` | Comma-separated verified emails |
| `CHECKER_EMAILS` | `<second-verified-officer-email>` | Separate person from `ADMIN_EMAILS` |
| `ALLOWED_ORIGINS` | `https://app.edrgroups.example` | Exact origin (no wildcard CORS) |
| `BACKUP_BUCKET` | `${BACKUP_BUCKET}` | Versioned GCS bucket URI |

---

## 4. Database Migration & Production Security Rules

Never overwrite existing production data without a verified backup snapshot first.

```bash
# 1. Dry-run migration (ZERO writes — inspect target & collection list)
npx tsx scripts/migrate-unilevel-to-gcp.ts \
  --dry-run \
  --source="helical-station-9f6vf" \
  --source-db="ai-studio-40301ebd-13c1-43e6-9682-38c3bf34c2dd" \
  --target="${PROJECT_ID}" \
  --target-db="${DB_ID}"

# 2. Apply idempotent migration (saves pre-migration JSON + SHA-256 manifest locally)
npx tsx scripts/migrate-unilevel-to-gcp.ts \
  --apply \
  --source="helical-station-9f6vf" \
  --source-db="ai-studio-40301ebd-13c1-43e6-9682-38c3bf34c2dd" \
  --target="${PROJECT_ID}" \
  --target-db="${DB_ID}" \
  --confirm-target="${PROJECT_ID}"

# 3. Lint and deploy hardened server-write-only production rules & indexes
npx eslint infra/firestore.prod.rules
npx firebase deploy --project="${PROJECT_ID}" --only firestore:indexes
npx firebase deploy --project="${PROJECT_ID}" --only firestore:rules --config <(cat <<'EOF'
{
  "firestore": {
    "database": "edr-prod-db",
    "rules": "infra/firestore.prod.rules",
    "indexes": "firestore.indexes.json"
  }
}
EOF
)
```

> **Note:** Keep preview `firestore.rules` untouched for AI Studio preview. Deploy **`infra/firestore.prod.rules`** only to your user-owned production project, where every financial collection denies direct browser writes.

---

## 5. Automated Backups & Restoration Drill

```bash
# 1. Create versioned, uniform-access GCS bucket (asia-south1)
gcloud storage buckets create "${BACKUP_BUCKET}" \
  --location="${REGION}" \
  --uniform-bucket-level-access
gcloud storage buckets update "${BACKUP_BUCKET}" --versioning

gcloud storage buckets add-iam-policy-binding "${BACKUP_BUCKET}" \
  --member="serviceAccount:${BACKUP_SA}" \
  --role="roles/storage.objectCreator"

# 2. Apply 90-day Nearline / 7-year Archive lifecycle policy for statutory retention
gcloud storage buckets update "${BACKUP_BUCKET}" --lifecycle-file=<(cat <<'EOF'
{
  "rule": [
    { "action": { "type": "SetStorageClass", "storageClass": "NEARLINE" }, "condition": { "age": 30 } },
    { "action": { "type": "SetStorageClass", "storageClass": "ARCHIVE" }, "condition": { "age": 365 } }
  ]
}
EOF
)

# 3. Test export manually
FIREBASE_PROJECT_ID="${PROJECT_ID}" \
FIRESTORE_DATABASE_ID="${DB_ID}" \
BACKUP_BUCKET="${BACKUP_BUCKET}" \
  ./scripts/export-and-verify-backup.sh
```

Schedule `scripts/export-and-verify-backup.sh` daily at `02:00 IST` (`30 20 * * *` UTC) via Cloud Scheduler + Cloud Run Job.

### Quarterly Restoration Drill (Never Overwrite Prod)
```bash
DRILL_DB="restore-drill-$(date +%Y%m%d)"
gcloud firestore databases create --database="${DRILL_DB}" --location="${REGION}" --type=firestore-native
gcloud firestore import "${BACKUP_BUCKET}/sampada-firestore/<STAMP>" --database="${DRILL_DB}"
# Point staging API temporarily to DRILL_DB and verify:
#   GET /api/unilevel/reconciliation -> variancePaise === "0" && reconciled === true
gcloud firestore databases delete --database="${DRILL_DB}" --quiet
```

---

## 6. Cloud Run Deployment, HTTPS & Custom Domain

```bash
# Build frontend with live cashback gate locked OFF
VITE_CASHBACK_LIVE_ENABLED=false npm run build

# Deploy full-stack Express + static build to Cloud Run (HTTPS managed automatically)
gcloud run deploy sampada-api \
  --source=. \
  --region="${REGION}" \
  --service-account="${RUNTIME_SA}" \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=10 \
  --memory=512Mi \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest" \
  --set-env-vars="REAL_MONEY_ENABLED=false,CASHBACK_LIVE_ENABLED=false,FIREBASE_ADMIN_ENABLED=true,STAGING_TEST_MODE=false,MAKER_CHECKER_REQUIRED=true,MAKER_CHECKER_THRESHOLD_PAISE=0,FIREBASE_PROJECT_ID=${PROJECT_ID},FIRESTORE_DATABASE_ID=${DB_ID},ADMIN_EMAILS=venkatachalapathi1111@gmail.com,ALLOWED_ORIGINS=https://app.edrgroups.example"

# Map custom domain (auto-provisions TLS/HTTPS certificate)
gcloud beta run domain-mappings create \
  --service=sampada-api \
  --domain=app.edrgroups.example \
  --region="${REGION}"
```

Add the exact DNS `A` / `AAAA` / `CNAME` records returned by the command above, then add `app.edrgroups.example` to Firebase Auth → **Authorized domains**.

---

## 7. Error Monitoring & Uptime Alerts

Configure in **Cloud Monitoring (`https://console.cloud.google.com/monitoring`)**:
1. **Uptime Check:** `GET https://app.edrgroups.example/api/unilevel/status` every 5 minutes (assert HTTP `200` and `"realMoneyEnabled":false` until live launch).
2. **Error Rate Alert:** Cloud Run `5xx` count > `1%` over 5 minutes → notify email/PagerDuty.
3. **Log-Based Security Metrics:**
   - Alert on any `code: "MAKER_CHECKER_VIOLATION"` or `code: "DUPLICATE_UTR"` spike.
   - Alert on `401` / `403` rate > `50/min` per IP.
   - Daily reconciliation cron alert if `variancePaise != "0"`.
4. **Backup Job Alert:** Non-zero exit from daily Firestore export job.

---

## 8. CI/CD & Fast Rollback Procedures

CI pipeline `.github/workflows/production-hardening-ci.yml` runs on every push/PR:
1. TypeScript typecheck (`npm run lint`)
2. ESLint security rules check (`DRAFT_firestore.rules`, `firestore.rules`, `infra/firestore.prod.rules`)
3. Full automated suite (`unilevelPlan.test.ts`, `unilevelBackend.test.ts`, `unilevelE2E.test.ts`, **`uatBusinessSimulation.test.ts`**)
4. Live Firebase Emulator security rules test (`tests/security/firestore.rules.test.ts`)
5. Production build (`npm run build`)
6. Playwright responsive matrix (`1440×900`, `768×1024`, `390×844`) + screenshot artifact upload (`playwright-staging-evidence`)

### Instant Rollback (Zero Downtime)
```bash
# 1. Freeze financial operations immediately
gcloud run services update sampada-api --region="${REGION}" \
  --update-env-vars="REAL_MONEY_ENABLED=false,CASHBACK_LIVE_ENABLED=false"

# 2. List revisions and shift 100% traffic to the last known good revision
gcloud run revisions list --service=sampada-api --region="${REGION}"
gcloud run services update-traffic sampada-api --region="${REGION}" \
  --to-revisions="<PREV_HEALTHY_REVISION>=100"
```

---

## 9. Estimated Monthly Infrastructure Costs (Estimates Only)

Assuming `asia-south1` (Mumbai), USD/INR ≈ ₹85:

| Tier | Profile | Cloud Run | Firestore + PITR | Backups & Logs | Est. Monthly Total |
|---|---|---|---|---|---|
| **Staging / Launch** | < 1,000 agents, < 5k tx/mo | $0 – $10 (scale-to-zero) | $5 – $15 | $5 – $10 | **~$15 – $35** (`₹1,300 – ₹3,000`) |
| **Growth** | ~10,000 agents, ~50k tx/mo | $25 – $60 (1 warm instance) | $30 – $75 | $10 – $25 | **~$65 – $160** (`₹5,500 – ₹13,600`) |
| **Scale** | ~50,000 agents, ~250k tx/mo | $80 – $160 | $110 – $240 | $30 – $80 | **~$220 – $480** (`₹18,700 – ₹40,800`) |

*Actual GCP billing varies with read/write patterns, index count, egress, and backup retention.*

---

## 10. Real-Money Go-Live Sign-Off Gate (All Required Before Flipping Flags)

- [ ] User-owned GCP project live with `FIREBASE_ADMIN_ENABLED=true` & `infra/firestore.prod.rules` deployed
- [ ] Move `sourcePurchaseId` duplicate check inside Firestore transaction (eliminates cross-instance race on Firestore Admin SDK)
- [ ] CI workflow green including **live Firebase Emulator security rules** (Java 17)
- [ ] CI workflow green including **Playwright responsive matrix** + reviewed screenshots
- [ ] Separate verified Checker email configured (`CHECKER_EMAILS`) distinct from `ADMIN_EMAILS`
- [ ] Quarterly PITR + export restoration drill signed off with `variancePaise === "0"`
- [ ] Written **Chartered Accountant (CA)** sign-off on TDS section/rate (`tdsCaApproved=true` before live TDS deduction)
- [ ] Written **specialist legal counsel** sign-off before setting `CASHBACK_LIVE_ENABLED=true`
