# Viva guide: live demo script and expected questions

## Live demonstration (10-12 minutes)

Before the viva: start the app (or warm up the hosted API), run `npm run seed:reset` for clean data, open Postman
with the collection loaded, and open the GitHub Actions page.

| Step | What to do | Requirement shown |
|---|---|---|
| 1 | Show the app in a phone-width window (DevTools 360 px) and a desktop window | Responsive UI, deployment |
| 2 | Log in as `reporter1@srtd.test`. Submit the report form empty to show validation. Then file a valid report with phone `0333-555 0404` and IBAN `PK00 SYNT 0000 0000 0000 0404`. Open it, edit the title. File a throw-away report and withdraw it | Login, controlled form, frontend + backend validation, full CRUD, database update |
| 3 | In "My reports" search `03335550404` or the reference number; filter by status | Search/filter, async data |
| 4 | Log out, log in as `officer1@srtd.test`. Dashboard → "Review flagged reports" → open the new report → Match panel (score 100, shared tags highlighted) | Two roles, pattern detection |
| 5 | "Create a case from these" (or "Link to …"), record **Account freeze requested** (visible to reporters), Start investigating → Escalate | Multi-entity workflow |
| 6 | Open **Activity log**: every step with actor, action, record and time; expand "Changed fields" | Audit trail |
| 7 | Postman: run the collection. Point at T07 (401), T11 (reporter POST /cases → 403, audit count unchanged), T16 (logout revokes token) | Protected endpoints, unauthorized test |
| 8 | pgAdmin / psql: `SELECT "referenceNo", status, "caseId" FROM reports ORDER BY "createdAt" DESC LIMIT 5;` and the `report_indicators` rows | Database update and relations |
| 9 | GitHub: green Actions run, commit graph per member, project board | CI, team evidence |

Useful SQL during the demo:
```sql
SELECT type, "normalizedValue", "maskedValue" FROM indicators ORDER BY type;
SELECT r."referenceNo", i.type, i."maskedValue"
  FROM reports r JOIN report_indicators ri ON ri."reportId" = r.id JOIN indicators i ON i.id = ri."indicatorId"
 WHERE i."normalizedValue" = '923335550404';
SELECT action, "entityType", summary, "createdAt" FROM audit_logs ORDER BY "createdAt" DESC LIMIT 10;
DELETE FROM audit_logs;  -- fails: the append-only trigger rejects it
```

## Questions from the project plan, with answers

**How does JwtAuthGuard know a token was revoked?**
Every JWT carries a `tv` (token version) claim copied from `users.tokenVersion` when it was issued. Logout (and password
change) increments `tokenVersion`. On every request the guard verifies the signature and expiry, loads the user and
compares `payload.tv` with the current `tokenVersion`; a mismatch returns 401 "Token has been revoked".
Code: `backend/src/common/guards/jwt-auth.guard.ts`, `AuthService.validatePayload()`.

**Why is the audit call inside the transaction?**
So the audit entry and the change commit or roll back together. If the insert succeeds but a later step fails, the
whole transaction rolls back and no misleading "success" entry remains; if writing the audit entry fails, the change is
not saved either. Requests rejected by a guard or the ValidationPipe never reach the service, so they write nothing.
Code: `dataSource.transaction(async (manager) => { ...; await this.audit.record(manager, ...) })`.

**What stops a reporter sending `role: OFFICER` (or `status: CLOSED`) in a request?**
The global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`: DTOs only declare allowed fields, so any
extra property returns 400 "property role should not exist". Registration always sets `role = REPORTER` in the service,
and officer-only routes are protected by `RolesGuard`. Postman T05e and the e2e test prove it.

**How is a phone number normalised?**
`IndicatorNormalizer.normalizePhone()`: remove spaces, dashes, brackets and dots; drop a leading `+` or `00`; replace a
leading `0` with `DEFAULT_COUNTRY_CODE` (92); keep digits only. `0300-123 4567` → `923001234567`, and
`+92 300 1234567` → `923001234567`. Mobile-wallet numbers use the same rule so a wallet and a phone can match.
Unit tests: `backend/src/indicators/indicator-normalizer.spec.ts`.

**What happens if two officers link the same report at once?**
Linking runs in a transaction that loads the report with `SELECT ... FOR UPDATE` (TypeORM `pessimistic_write` lock).
The second transaction waits until the first commits, then sees `caseId` already set and returns 409 "Report is already
linked". Code: `CasesService.linkInTransaction()`.

**Why are migrations used instead of `synchronize`?**
`synchronize` changes the schema automatically from the entities and can silently drop columns or data. Migrations are
versioned, reviewable SQL that runs the same way on every machine, in CI on a clean database and in production, and can
be reverted. We also needed things entities cannot express: sequences, the `pg_trgm` extension and the audit trigger.

## Other questions worth preparing

- **Why PostgreSQL rather than MongoDB?** The data is relational (reports ↔ indicators many-to-many, cases → reports →
  evidence), needs foreign keys, unique/check constraints and transactions; the audit entry must commit with the change.
- **Request lifecycle?** Middleware → ThrottlerGuard → JwtAuthGuard → RolesGuard → ValidationPipe → controller →
  service → repository → TransformInterceptor; errors go to AllExceptionsFilter (`docs/diagrams/lifecycle.png`).
- **Dependency injection?** Services receive repositories with `@InjectRepository(...)`; `AuditService`,
  `IndicatorsService` and `MatchingService` are injected into `ReportsService` and `CasesService` by Nest's container.
- **How is the match score calculated?** Candidates share at least one indicator (withdrawn, rejected and the same
  reporter's reports excluded). Points: phone/account/wallet 50, URL 40, email 30, handle 20, + same scam type 10,
  + incidents within 14 days 5, + description similarity above 0.4 (pg_trgm) 10, max 100. Stored score is a snapshot;
  `/matches` recomputes live. Weights: `matching.config.ts`.
- **How are reference numbers unique?** PostgreSQL sequences (`report_ref_seq`, `case_ref_seq`) + unique indexes.
- **How is privacy protected?** Masked indicators in lists, officer-only fields stripped for reporters by explicit
  response mappers, reporters only see their own reports (403 otherwise), internal actions hidden from reporters.
- **How are uploads secured?** Only PNG/JPG/PDF; MIME type, extension and magic bytes are checked; 5 MB limit; stored
  under a random UUID name; downloaded only through an authorized endpoint.
- **Where is the custom hook / Context?** `useApi`, `useDebounce`, `usePagination`, `useAuth` in `frontend/src/hooks`;
  `AuthContext` and `NotificationContext` in `frontend/src/context`.
- **localStorage vs cookie for the token?** localStorage keeps the session on refresh but is readable by XSS; we keep
  tokens short-lived and React escapes output. httpOnly cookies avoid that but need CSRF protection.
