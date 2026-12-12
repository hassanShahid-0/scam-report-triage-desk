# Database

PostgreSQL 16 managed by **TypeORM migrations** (`synchronize` is always `false`).

| File | What it is |
|------|------------|
| `schema.sql` | `pg_dump --schema-only` of the migrated database (for reference and the submission ZIP) |
| `er-diagram.png` / `.svg` | Entity-relationship diagram (rendered from `er-diagram.mmd`) |
| `er-diagram.mmd` | Mermaid source of the ER diagram (renders on GitHub) |
| `../backend/src/database/migrations/` | The migrations that actually build the schema |
| `../backend/src/database/seeds/` | Seed script + synthetic seed data |
| `../backend/.env.example` | Database and app settings (placeholders only) |

## Model: 8 entities + 1 join table

`users`, `scam_types`, `reports`, `indicators`, `evidence`, `cases`, `actions`, `audit_logs`, plus the join table
`report_indicators` (composite primary key `reportId, indicatorId`).

Constraints worth pointing out in the viva:

- **Unique:** `users.email`, `scam_types.name`, `reports.referenceNo`, `cases.caseNumber`, `(indicators.type, indicators.normalizedValue)`.
- **Check:** `reports.amountLost >= 0`, `reports.matchScore BETWEEN 0 AND 100`.
- **Foreign keys:** `reports.scamTypeId` RESTRICT, `evidence.reportId` CASCADE, `audit_logs.actorId` SET NULL, `reports.caseId` / `suggestedCaseId` SET NULL.
- **Indexes:** `reports(status)`, `reports(reporterId)`, `reports(scamTypeId)`, `reports(createdAt)`, `reports(caseId)`, `indicators(normalizedValue)`, `audit_logs(createdAt)`, `audit_logs(entityType, entityId)`.
- **Sequences:** `report_ref_seq` and `case_ref_seq` generate `SRD-2026-000123` and `CASE-2026-0042` safely under concurrency.
- **Append-only audit log:** a trigger (`trg_audit_logs_append_only`) rejects every `UPDATE`/`DELETE` on `audit_logs`.
- **Soft delete:** withdrawn reports keep their row with `deletedAt` set and disappear from lists, counts and matching.

## Commands (run inside `backend/`)

```bash
npm run migration:run      # apply migrations
npm run migration:show     # list applied / pending migrations
npm run migration:revert   # undo the last migration
npm run seed               # load synthetic demo data (skips if users already exist)
npm run seed:reset         # wipe all data and reseed
```

## Seed data (synthetic only)

2 officers, 5 reporters, 8 scam types, 32 reports, 22 indicators, 5 cases, 8 actions and about 100 audit entries.
The reports form six clusters that share phone numbers, IBANs, wallets, URLs, emails or handles, written in different
formats on purpose (for example `0311-5550101`, `+92 311 5550101`, `0311 555 0101`) so normalisation and matching are
visible straight away. Phone numbers use the 555 block, IBANs contain `SYNT` and every domain ends in `.example`.
