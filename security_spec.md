# EDR Groups Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Privilege Escalation**: A non-admin user cannot register with `role == 'admin'`, nor mutate `role`, `status`, `commissionTier`, or `commissionRate` after signup.
2. **PII Isolation**: `/users/{uid}` contains phone, email, and bank details; only `isOwner(uid)` or `isAdmin()` can read `/users/{uid}`, and only `isAdmin()` can `list /users`.
3. **Code Lookup Privacy**: `/codes/{code}` exposes only `{ code, type, ownerUid, displayName, commissionTier, createdAt }` via single-doc `get`; `list` is restricted to `isAdmin()`.
4. **Master Gate on Subcollections**: `/purchases/{purchaseId}/payouts/{payoutId}` verifies access against the parent `/purchases/{purchaseId}` document.
5. **Immutable Financial Ledger**: Customers can only create `pending` purchases with `amount` in `[100000, 100000000]`, `totalPaidOut == 0`, `monthsPaid == 0`, and `customerUid == request.auth.uid`. Only `isAdmin()` can approve purchases, generate payouts, mark payouts paid, issue commissions, or record referral bonuses.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.
7. **Strict Key Allowlists**: Every `create` verifies `hasAll` + `hasOnly` to block shadow fields. Every `update` wraps `isValid[Entity](incoming())` and enforces `affectedKeys().hasOnly(...)`.
8. **Query Enforcement**: Every `allow list` checks `resource.data` against `request.auth.uid` (or `isAdmin()`).

## 2. Dirty Dozen Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Role Self-Escalation**: Customer sends `setDoc('/users/u1', { ..., role: 'admin' })`.
2. **Commission Rate Tampering**: Agent updates `/users/a1` with `{ commissionRate: 50, commissionTier: 'platinum' }`.
3. **Shadow Field Injection**: Customer creates `/purchases/p1` with extra field `isVerified: true`.
4. **Spoofed Email Admin Bypass**: Unverified token `{ email: 'venkatachalapathi1111@gmail.com', email_verified: false }` reads `/users`.
5. **PII Scraping**: Customer `u2` calls `getDoc('/users/u1')` or `getDocs('/users')`.
6. **Cross-User Purchase Read**: Customer `u2` lists `/purchases` without `where('customerUid', '==', 'u2')`.
7. **Fake Paid Payout**: Customer `u1` creates `/purchases/p1/payouts/m2` with `status: 'paid'`.
8. **Out-of-Range Investment**: Customer creates `/purchases/p2` with `amount: 500` or `amount: 9999999999`.
9. **Spoofed Commission Creation**: Agent creates `/commissions/c1` directly for ₹50,00,000.
10. **Spoofed Referral Bonus**: Customer creates `/referrals/r1` directly with `status: 'paid'`.
11. **Backdated Timestamp**: User creates `/inquiries/i1` with `createdAt: '2020-01-01T00:00:00Z'`.
12. **ID Poisoning**: Attacker creates `/plots/<200-char-junk-id>` or injects `script` characters into document IDs.

## 3. Verification
All rules are validated with `@firebase/eslint-plugin-security-rules` and tested via the Phase 5 Red Team checklist before finalizing `firestore.rules`.
