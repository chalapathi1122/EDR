# Sampada — Trusted Backend Architecture, Infrastructure, API & Compliance Remediation

## 1. Architecture Overview
```
Browser (React SPA)
  │  Authorization: Bearer <Firebase ID Token>
  ▼
Express TypeScript Trusted Backend (/api/unilevel/*)
  ├── Origin CORS Guard & Rate Limiter (120 req/min/IP)
  ├── Firebase ID Token Verifier (Admin SDK verifyIdToken w/ revocation when enabled)
  ├── Production Safety Lock (REAL_MONEY_ENABLED=false by default)
  ├── RBAC + Segregation of Duties (Maker != Checker)
  ├── Exact BigInt Engine (src/lib/unilevelPlan.ts: integer paise & bps, half-up rounding)
  ├── UnilevelStore Adapter
  │     ├── InMemoryUnilevelStore (serialized mutex; staging, CI & 50k scale tests)
  │     └── FirestoreAdminUnilevelStore (ADC-only; lazy init when FIREBASE_ADMIN_ENABLED=true)
  ▼
User-Owned Firestore (infra/firestore.prod.rules — server-write-only)
```

## 2. Trusted Backend API Reference (`/api/unilevel/*`)

| Method & Path | Role | Purpose |
|---|---|---|
| `GET /status` | Public | Non-sensitive safety lock & backend mode flags |
| `GET /plan` | Auth | Active Unilevel plan config |
| `GET /plan/versions` | Admin/Checker | Cursor-paginated immutable rate version history |
| `POST /plan` | Admin | Update rates (creates Maker-Checker request if required) |
| `POST /agents` | Admin | Register/sync agent node in sponsor index |
| `POST /agents/:uid/sponsor` | Admin | Assign permanent sponsor (blocks reassignment, self, cycles) |
| `GET /genealogy/:uid` | Self/Admin/Checker | O(N) network totals + cursor-paginated direct downline |
| `POST /transactions` | Admin | Register verified revenue + atomic 5-level allocation (locked unless staging or `REAL_MONEY_ENABLED=true`) |
| `GET /transactions` | Scoped | Cursor-paginated transactions (agent sees own only) |
| `POST /transactions/:id/refund` | Admin | Partial/full refund or cancellation + proportional reversals & `recovery_due` |
| `GET /commissions` | Scoped | Cursor-paginated commission ledger |
| `POST /commissions/:id/approve` | Admin | Approve pending non-reserve commission |
| `POST /commissions/:id/reject` | Admin | Reject pending/approved non-reserve commission with reason |
| `POST /commissions/:id/pay` | Admin | Record payout with atomic UTR lock, TDS & KYC gate (Maker-Checker) |
| `POST /commissions/:id/recovery-settle` | Admin | Settle `recovery_due` reversal balance (Maker-Checker) |
| `POST /compliance/submit` | Self | Submit masked PAN + bank last-4 + IFSC |
| `POST /compliance/:uid/review` | Admin/Checker | Verify/reject KYC & bank verification + optional TDS override |
| `GET /approvals` | Admin/Checker | Cursor-paginated Maker-Checker pending/decided queue |
| `POST /approvals/:id/decide` | Admin/Checker | Approve/reject sensitive request (enforces `checker.uid !== maker.uid`) |
| `GET /reconciliation` | Admin/Checker | Exact BigInt reconciliation summary (Rewards Reserve isolated, `variancePaise`) |
| `GET /exports/commissions.csv` | Scoped | Streaming chunked CSV export (no 300-row cap, formula-injection guarded) |
| `GET /exports/agents.csv` | Admin/Checker | Streaming chunked agent CSV export |
| `GET /audit-logs` | Admin/Checker | Cursor-paginated immutable audit trail |

## 3. User-Owned Firebase / GCP Migration Requirements

### Required Services
- Firebase Authentication (Google provider + verified email)
- Cloud Firestore (Native Mode, `asia-south1`, 7-day PITR enabled)
- Cloud Run (hosts Express TypeScript backend via ADC / attached runtime SA)
- Cloud Storage (versioned GCS bucket for scheduled Firestore exports)
- Secret Manager (runtime secrets such as `GEMINI_API_KEY` — zero committed keys)
- Cloud Scheduler & Cloud Logging / Monitoring

### Least-Privilege IAM Roles (Runtime Service Account)
- `roles/datastore.user` (Firestore read/write via Admin SDK)
- `roles/firebaseauth.viewer` (token revocation checks via Admin SDK)
- `roles/logging.logWriter` (structured logs)
- Separate backup SA: `roles/datastore.importExportAdmin` + `roles/storage.objectCreator` on backup bucket only.
- **Never** assign `roles/owner` or `roles/editor` to runtime service accounts, and **never** commit service account JSON keys.

### Estimated Monthly Infrastructure Cost (Early–Growth Stage, USD)
- Low traffic (<1,000 agents, <5k tx/mo): ~$15–$35/mo (Cloud Run scale-to-zero, Firestore free/low tier, GCS exports, PITR).
- Growth (10,000 agents, ~50k tx/mo): ~$65–$160/mo (Firestore reads/writes + indexes, 1 always-warm Cloud Run instance, daily exports, monitoring).
- Scale (50,000 agents, ~250k tx/mo): ~$220–$480/mo (Firestore throughput, Cloud Run autoscaling, dedicated backup retention).
*(Estimates only — actual GCP billing depends on region, query volume, and retention policy.)*

## 4. Legacy Compliance Remediation Inventory (READ-ONLY — Not Auto-Altered)
Per instructions, existing customer agreements, legacy cashback logic, and historical records were **NOT altered or deleted**. Below is the exact inventory requiring legal/CA/product sign-off:

| Area | File(s) | Finding | Count |
|---|---|---|---|
| **AI Assistant Prompt** | `server.ts:100` | Mentions "Limited-time cashback / full-return program: 1-month cooling + 24 monthly payouts returning 100%" and line `101` mentions 2% L1 referral | 1–2 lines |
| **Cashback / Return Helpers** | `src/lib/finance.ts` | `getCashbackBreakdown`, `buildReturnSchedule`, `coolingMonths`/`payoutMonths`, `totalReturnPercent`, legacy `silver`/`gold`/`platinum` tier rates, `referralL1Rate`/`referralL2Rate` | 28 hits |
| **Admin Portal (Legacy Tab)** | `src/components/AdminDashboard.tsx` | Legacy purchase approval/payout schedule & Silver/Gold/Platinum config controls (separate from Unilevel tab) | 44 hits |
| **Firestore Legacy Client Calls** | `src/lib/firestoreService.ts` | Legacy `/purchases`, `/commissions`, `/referrals` helpers retained for historical preservation | 69 hits |
| **Return Calculator & Brochure** | `src/components/ReturnCalculator.tsx`, `src/lib/marketingPdf.ts`, `src/components/CustomerDashboard.tsx`, `src/components/LandingPage.tsx`, `src/components/PurchaseModal.tsx`, `src/components/PayoutScheduleModal.tsx`, `src/components/ProjectDetailsModal.tsx`, `src/components/MarketingBrochureModal.tsx`, `src/components/EdrStoryVideo.tsx`, `src/components/EdrChatWidget.tsx` | Legacy 1+24 month 100% cashback and L1/L2 referral wording | 91 hits |
| **Binary MLM Logic** | `src/lib/unilevelPlan.ts:16,85` | **0 active binary code references.** Only 2 compliance statements confirming no Binary/spillover/legs exist. | 2 doc comments |

**Action Required Before Real-Money Launch:**
1. Obtain written legal/RERA/SEBI/corporate-counsel opinion on all legacy 1+24 cashback marketing copy and TDS applicability (Section 194H / 194O / GST as advised by CA).
2. Remove or archive legacy cashback copy from public pages & `server.ts` `SYSTEM_INSTRUCTION` once management approves.
3. Preserve legacy `/purchases`, `/commissions`, `/referrals` Firestore records strictly read-only.
