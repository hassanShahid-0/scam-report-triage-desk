# Scam-Report Triage Desk (SRTD)

![CI](https://github.com/hassanShahid-0/scam-report-triage-desk/actions/workflows/ci.yml/badge.svg)

CS-301L Full Stack Web Development semester project. A web application where **scam victims (Reporters)** file
structured scam reports and follow their progress, and **Case Officers** triage those reports. The system extracts
identifiers (phone numbers, bank accounts, wallets, URLs, emails, social handles), **automatically flags reports that
overlap with earlier ones**, lets officers group related reports into **cases**, record follow-up **actions**, and
writes every change to a server-side **audit log**.

> **Academic simulation.** Actions such as "account freeze requested" are recorded only; no real bank, police or
> telecom system is contacted. All seed and demo data is synthetic (555 phone numbers, `SYNT` IBANs, `.example` domains).

---

## Contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Architecture](#architecture)
4. [Project structure](#project-structure)
5. [Quick start (Windows)](#quick-start-windows)
6. [Manual setup (any OS)](#manual-setup-any-os)
7. [Demo accounts](#demo-accounts)
8. [Running the tests](#running-the-tests)
9. [API overview](#api-overview)
10. [Security and audit trail](#security-and-audit-trail)
11. [Deployment](#deployment)
12. [Requirement checklist](#requirement-checklist)
13. [Team and contributions](#team-and-contributions)
14. [Credits and attributions](#credits-and-attributions)

---

## Features

**Reporters**
- Register, log in, log out (logout revokes every earlier token).
- File a report: title, scam type, description, incident date, contact method, amount lost, any number of
  indicators (phone, IBAN, wallet, URL, email, handle) and evidence files (PNG/JPG/PDF, max 5 MB).
- Unique reference numbers such as `SRD-2026-000123`.
- Edit or withdraw a report while it is still `SUBMITTED`.
- Follow progress on a timeline: status changes, case status and public officer actions.
- Personal dashboard with counts and latest updates.

**Case officers**
- Triage dashboard: pipeline counts by status, newly flagged reports, open cases by severity, repeated scammer
  details (indicators in 3+ reports), weekly trend by scam type, reported loss by scam type, latest activity.
- Report list with search (title, reference **or indicator value in any format**), filters (status, scam type,
  date range, flagged), sorting and pagination.
- **Match panel** on every report: live score, shared indicators highlighted, one-click "Link to suggested case"
  and "Create a case from these".
- Move reports through their lifecycle (`UNDER_REVIEW`, `REJECTED`, `CLOSED`) with a reason shown to the reporter
  and private officer notes.
- Cases: create, edit, link/unlink reports, lifecycle `OPEN → INVESTIGATING → ESCALATED → RESOLVED → CLOSED`
  (invalid transitions return 409), delete only when no actions exist.
- Actions: account freeze requested, escalated to police/bank, takedown requested, victim contacted, advisory issued;
  pending/done; visible to reporters or internal.
- Scam type management (in-use types cannot be deleted - 409).
- Activity log with filters (actor, record type, action, date range, text).

**Pattern detection (standout feature)**
- `IndicatorNormalizer`: `0300-123 4567`, `+92 300 1234567` and `0092 300 1234567` all become `923001234567`;
  URLs lose scheme, `www.`, query and trailing slash; handles lose `@` and platform prefixes.
- Scoring: same phone/account/wallet +50, URL +40, email +30, handle +20, same scam type +10, incidents within
  14 days +5, description similarity > 0.4 via PostgreSQL `pg_trgm` +10, capped at 100. HIGH ≥ 50, MEDIUM 20-49.
- All weights live in one constant: `backend/src/indicators/matching.config.ts`.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19 (functional components + hooks, JavaScript ES6+/JSX), Vite 7, React Router 7, Axios, Bootstrap 5.3 (SCSS), Bootstrap Icons, Chart.js 4 |
| Backend | Node.js 22, NestJS 11 (TypeScript), class-validator DTOs, @nestjs/jwt, @nestjs/throttler, helmet, Multer, Swagger |
| Database | PostgreSQL 16, TypeORM 0.3 (entities, relations, repositories, migrations), `pg_trgm` |
| Testing | Jest (unit), Supertest (e2e), Postman + Newman (46 requests, 91 assertions) |
| DevOps | Git/GitHub, GitHub Actions CI, Docker + Docker Compose |

Next.js is not used (needs instructor approval) and the frontend is plain JavaScript because the course teaches ES6.
NestJS is TypeScript-first, so the backend is TypeScript.

---

## Architecture

![Architecture](docs/diagrams/architecture.png)

Request lifecycle (Weeks 8-9): `RequestLoggingMiddleware → ThrottlerGuard → JwtAuthGuard → RolesGuard →
ValidationPipe → Controller → Service (transaction) → Repository → TransformInterceptor`, with
`AllExceptionsFilter` producing one error shape. Diagram: [`docs/diagrams/lifecycle.png`](docs/diagrams/lifecycle.png).

Database: 8 entities + 1 join table. ER diagram: [`database/er-diagram.png`](database/er-diagram.png).

---

## Project structure

```
FS project/
├── backend/                 NestJS API (TypeScript)
│   ├── src/
│   │   ├── main.ts, app.module.ts, app.setup.ts
│   │   ├── config/          env validation (Joi), TypeORM config, entity list
│   │   ├── common/          guards, decorators, filters, interceptors, middleware, enums, lifecycle rules
│   │   ├── auth/ users/ reports/ indicators/ cases/ actions/ scam-types/ audit/ dashboard/ health/
│   │   └── database/        migrations/ and seeds/
│   ├── test/                e2e test (Supertest)
│   ├── .env.example
│   └── Dockerfile
├── frontend/                React SPA (JavaScript, Vite)
│   ├── src/
│   │   ├── api/             Axios instance + endpoint functions
│   │   ├── context/         AuthContext, NotificationContext
│   │   ├── hooks/           useApi, useDebounce, usePagination, useAuth, useNotify
│   │   ├── components/      reusable UI (DataTable, FormField, MatchPanel, ...)
│   │   ├── pages/           12 screens + 404
│   │   └── styles/app.scss  Bootstrap theme
│   └── Dockerfile, nginx.conf
├── database/                schema.sql, ER diagram, database notes
├── postman/                 collection, environments, Newman results
├── docs/                    project report, agile plan, viva guide, deployment guide, screenshots, diagrams
├── .github/workflows/ci.yml GitHub Actions
├── docker-compose.yml       one-command local demo
├── SRTD.code-workspace     VS Code workspace with run tasks
├── package.json             root helper scripts (setup, dev = API + web together)
├── setup.bat, start-dev.bat Windows helpers
└── LINKS.txt                GitHub and live demo URLs
```

---

## Quick start (Windows)

### Prerequisites
- **Node.js 20 or 22 LTS** - <https://nodejs.org> (check with `node -v`)
- **PostgreSQL 16** (15+ works) - <https://www.postgresql.org/download/windows/>. Remember the password you set for
  the `postgres` user during installation. pgAdmin is installed with it.
- Git (optional, for GitHub) - <https://git-scm.com>

### 1. Create the database
Open **pgAdmin** (or *SQL Shell (psql)*) and run:

```sql
CREATE USER srtd WITH PASSWORD 'srtd_dev_pw';
CREATE DATABASE srtd OWNER srtd;
```

(You can also skip the new user and use `postgres` with your own password - just put those values in `backend/.env`.)

### 2. Run the setup script
Double-click **`setup.bat`** in the project folder (or run it from a terminal). It:
1. creates `backend/.env` and `frontend/.env` from the examples (if they don't exist yet),
2. installs backend and frontend packages,
3. runs the database migrations,
4. loads the synthetic demo data.

If your database user or password differ from `srtd` / `srtd_dev_pw`, open `backend/.env`, change
`DB_USER` / `DB_PASSWORD` / `DB_NAME`, and run `setup.bat` again.

### 3. Start the app
Double-click **`start-dev.bat`**. Two terminal windows open:
- API: <http://localhost:3000/api> (Swagger docs at <http://localhost:3000/api/docs>)
- Web app: <http://localhost:5173>

Log in with one of the [demo accounts](#demo-accounts).

---

## Run it from VS Code

1. Create the database user once, or let task 1 do it (below).
2. Double-click **`SRTD.code-workspace`** to open the project in VS Code, and trust the folder if asked.
3. **Terminal → Run Task…** and run, in order:
   - **1. Create database (asks for postgres password)**: type your `postgres` password in the terminal when asked.
   - **2. Install, migrate and seed**: creates `.env` files, installs packages, builds the schema, loads demo data.
   - **3. Start SRTD (API + web app)**: runs the API (port 3000) and the web app (port 5173) side by side.
4. Open <http://localhost:5173>.

The same commands work from any terminal in the project folder: `npm run db:create`, `npm run setup`, `npm run dev`.

---

## Manual setup (any OS)

```bash
# 1. Database (psql as a superuser)
CREATE USER srtd WITH PASSWORD 'srtd_dev_pw';
CREATE DATABASE srtd OWNER srtd;

# 2. Backend
cd backend
cp .env.example .env          # Windows: copy .env.example .env  - then edit DB_* and JWT_SECRET
npm install
npm run migration:run         # creates all tables, constraints, indexes, sequences, audit trigger
npm run seed                  # synthetic demo data (npm run seed:reset wipes and reseeds)
npm run start:dev             # http://localhost:3000/api

# 3. Frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :3000)
```

Production build: `cd backend && npm run build && npm run start:prod`, and `cd frontend && npm run build`
(static files in `frontend/dist`).

### Environment variables

`backend/.env` (see `backend/.env.example`; the app refuses to start if a required value is missing):

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 3000) |
| `DATABASE_URL` *or* `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection (`DB_SSL=true` for managed hosts) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Token signing secret and lifetime (60m) |
| `BCRYPT_ROUNDS` | Password hashing cost (10+) |
| `CORS_ORIGIN` | Allowed frontend origin(s), comma-separated |
| `DEFAULT_COUNTRY_CODE` | Used to normalise local phone numbers (92 = Pakistan) |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Evidence storage folder and size limit (5) |
| `MATCH_USE_TRGM` | Enable description similarity with `pg_trgm` |
| `SEED_DEMO_PASSWORD` | Password given to the synthetic demo accounts |

`frontend/.env`: `VITE_API_URL` (default `/api`) and `VITE_PROXY_TARGET` (dev proxy target).

### Docker (one command)

```bash
docker compose up --build
```
Frontend <http://localhost:8080>, API <http://localhost:3000/api>. The backend container runs migrations and seeds an
empty database automatically. Postgres is exposed on port 5433 to avoid clashing with a local install.

---

## Demo accounts

All synthetic. Password for every account: **`Demo@1234`**

| Role | Email | Name |
|---|---|---|
| Case officer | `officer1@srtd.test` | Imran Qureshi |
| Case officer | `officer2@srtd.test` | Nadia Hussain |
| Reporter | `reporter1@srtd.test` | Ayesha Khan |
| Reporter | `reporter2@srtd.test` … `reporter5@srtd.test` | Bilal Ahmed, Sana Malik, Usman Tariq, Hira Shah |

Officers can only be created by the seed script - there is deliberately no API endpoint that creates officers.

**Good things to show:** log in as `reporter1`, file a report with phone `0333-555 0404` - it is flagged at score 100
because it matches the seeded voice-clone cluster. Then log in as `officer1`, open it and use the Match panel.

---

## Running the tests

```bash
cd backend
npm run lint                 # ESLint (typescript-eslint)
npm test                     # 43 Jest unit tests: normaliser, scoring, RolesGuard, audit redaction, auth, lifecycles
npm run test:e2e             # 8 Supertest e2e tests against a real database (audit rules, 401/403, logout)

cd ../frontend
npm run lint && npm run build
```

**Postman / Newman** (API must be running with seeded data):

```bash
npx newman run postman/SRTD.postman_collection.json -e postman/SRTD.local.postman_environment.json
```
Or import `postman/SRTD.postman_collection.json` and `postman/SRTD.local.postman_environment.json` into Postman and run
the collection in order. It contains the 16 planned test cases (T01-T16) plus setup and extra checks: 46 requests,
91 assertions. Latest run: [`postman/results/newman-run.txt`](postman/results/newman-run.txt).

| # | Test | Expected |
|---|---|---|
| T01 | Register reporter with valid data | 201 |
| T02 | Register with invalid email and short password | 400 with field messages |
| T03 | Login as reporter | 200, token stored |
| T04 | Login with wrong password | 401 |
| T05 | Report CRUD: create with a seeded phone, read, edit, withdraw | 201 (flagged, score ≥ 50), 200, 200, 204 |
| T06 | Report with future date and negative amount | 400 |
| T07 | `GET /reports` without a token | 401 |
| T08 | Tampered token and expired token | 401 |
| T09 | Reporter requests another reporter's report | 403 |
| T10 | Reporter requests `GET /audit-logs` | 403 |
| T11 | Reporter `POST /cases`, then audit count | 403, count unchanged |
| T12 | Officer `GET /reports/:id/matches` | 200 with shared indicators |
| T13 | Officer case CRUD: create, read, update status, delete | 201, 200, 200, 204 |
| T14 | End-to-end: link report, add action, escalate, reporter reads timeline | 200, 201, LINKED, action visible |
| T15 | Officer `GET /audit-logs` | 200, contains T13/T14 entries, no secrets |
| T16 | Logout, then reuse the old token | 204, then 401 |

To make T08's expired-token check report "Token has expired" locally, set `ciJwtSecret` in the local environment to
your `JWT_SECRET` (otherwise it still passes with "Invalid token").

---

## API overview

Base path `/api`. Authentication: `Authorization: Bearer <token>`. List endpoints accept `page`, `limit` (max 50),
`search`, `sort` (e.g. `-createdAt`) and return `{ data, meta: { page, limit, total, totalPages } }`.
Every error returns `{ statusCode, error, message, path, timestamp }`. Interactive docs: `/api/docs`.

| Module | Method and path | Who | Codes |
|---|---|---|---|
| Auth | `POST /auth/register` | Public | 201, 400, 409 |
| Auth | `POST /auth/login` | Public | 200, 400, 401 |
| Auth | `POST /auth/logout` | Logged in | 204, 401 |
| Auth | `GET /auth/me` | Logged in | 200, 401 |
| Reports | `POST /reports` | Reporter | 201, 400, 401, 403 |
| Reports | `GET /reports` | Any (reporter sees own) | 200 |
| Reports | `GET /reports/:id` | Owner or officer | 200, 403, 404 |
| Reports | `PATCH /reports/:id` | Owner while SUBMITTED | 200, 400, 403, 409 |
| Reports | `PATCH /reports/:id/status` | Officer | 200, 400, 403, 409 |
| Reports | `DELETE /reports/:id` | Owner while SUBMITTED, or officer | 204, 403, 404, 409 |
| Reports | `POST /reports/:id/evidence` | Owner or officer | 201, 400, 403 |
| Reports | `GET /reports/:id/matches` | Officer | 200, 403 |
| Cases | `POST /cases` | Officer | 201, 400, 403 |
| Cases | `GET /cases` | Officer | 200 |
| Cases | `GET /cases/:id` | Officer | 200, 404 |
| Cases | `PATCH /cases/:id` | Officer | 200, 400, 409 |
| Cases | `DELETE /cases/:id` | Officer | 204, 409 |
| Cases | `POST /cases/:id/reports` | Officer | 200, 404, 409 |
| Cases | `DELETE /cases/:id/reports/:reportId` | Officer | 204, 404 |
| Cases | `POST /cases/:id/actions` | Officer | 201, 400, 404 |
| Actions | `PATCH /actions/:id` | Officer | 200, 400, 404 |
| Scam types | `GET /scam-types` | Logged in | 200 |
| Scam types | `POST /scam-types` | Officer | 201, 400, 409 |
| Scam types | `PATCH /scam-types/:id` | Officer | 200, 400, 404 |
| Scam types | `DELETE /scam-types/:id` | Officer | 204, 409 |
| Audit | `GET /audit-logs` | Officer | 200, 403 |
| Dashboard | `GET /dashboard/summary` | Any (scoped by role) | 200 |
| Dashboard | `GET /dashboard/hotspots` | Officer | 200 |

**Extras (beyond the 28 planned endpoints):** `GET /health` (public, used by CI), `PATCH /auth/me` (update name),
`POST /auth/change-password` (revokes other sessions), `GET /reports/:id/evidence/:evidenceId` (protected download),
`GET /users/officers` (assignment dropdown).

---

## Security and audit trail

| Requirement | Implementation |
|---|---|
| Hashed passwords | bcrypt (cost 10) via `bcryptjs`; hash column is `select: false` and never returned |
| Login / logout | JWT (60 min) with a `tv` claim; logout increments `users.tokenVersion`, so `JwtAuthGuard` rejects every older token |
| Protected APIs | Global `JwtAuthGuard`; only login, register and health are `@Public()` |
| Two roles | `RolesGuard` + `@Roles(Role.OFFICER)`; ownership checks inside services |
| Rejection at the API | Postman tests call forbidden endpoints directly (T07-T11) |
| Secrets | `@nestjs/config` + Joi schema; app will not start without `JWT_SECRET`/DB settings; `.env` is git-ignored |
| Input safety | DTO whitelist + `forbidNonWhitelisted` (no mass assignment of `role`/`status`), parameterised queries, sort allow-lists, upload type + magic-byte + size checks, random stored file names |
| Hardening | helmet, CORS limited to the frontend origin, rate limiting on login/register/report creation, generic login error (no user enumeration) |
| Data minimisation | Phone/account numbers masked in lists; officer-only fields never sent to reporters |

**Audit trail:** `AuditService.record()` runs inside the same database transaction as the change, so failed or
unauthorized requests never create a success entry. `changes` holds an allow-listed `{ field: { old, new } }` diff with
secret-looking keys removed; indicator values are stored masked. A database trigger makes `audit_logs` append-only.
Required tests: authorized change (T13/T15 and e2e), unauthorized change (T11 and e2e), audit review (T10/T15, `/audit-log` screen).

Token storage trade-off: the JWT is kept in `localStorage` so a refresh keeps the session. That is exposed to XSS, so
tokens are short-lived and React escapes all output. An httpOnly cookie would avoid XSS theft but needs CSRF protection
and stricter CORS.

---

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): backend on Render (or Railway), PostgreSQL on Neon (or Render
Postgres), frontend on Vercel/Netlify/Render static site. Docker Compose is the local fallback.

Live demo: see [`LINKS.txt`](LINKS.txt).

---

## Requirement checklist

| Course requirement | Where |
|---|---|
| ≥ 5 routes, responsive, navigation, search/filter, loading and error states | 12 routes + 404 (`frontend/src/App.jsx`); tables become cards below 768 px; every data screen has spinner, empty and error/retry states |
| Reusable components, props, state, controlled forms, custom hook, Context | `frontend/src/components`, `hooks/` (4 custom hooks), `context/` (Auth + Notification) |
| ≥ 8 endpoints across 3 modules | 28 planned + 5 extra endpoints across 8 modules |
| ≥ 4 related entities, PK/FK, relations, constraints, sample records | 8 entities + join table, migrations, seed (`database/`) |
| Login/logout, hashed passwords, protected APIs, two roles | Auth module, guards, bcrypt, tokenVersion |
| Frontend + backend validation, DTOs, ValidationPipe, meaningful errors | `utils/validation.js` + server messages mapped onto fields; class-validator DTOs; global filter |
| Postman collection with ≥ 10 tests | 16 planned tests, 91 assertions (`postman/`) |
| Git, CI, deployment | `.github/workflows/ci.yml`, Dockerfiles, `docker-compose.yml`, `docs/DEPLOYMENT.md` |
| CRUD for ≥ 2 core entities | Reports, Cases, Scam types, Actions |
| One real multi-entity workflow | Report → indicators → match → case → action → timeline → audit |
| Audit trail with the three required tests, no secrets | `backend/src/audit`, `test/audit.e2e-spec.ts`, T10/T11/T15 |
| Agile board, report, README, viva | `docs/AGILE_PLAN.md`, `docs/Project_Report.pdf`, this file, `docs/VIVA_GUIDE.md` |

---

## Team and contributions

> Fill in before submission.

| Member | Roll number | Owns (vertical slice) | Also responsible for |
|---|---|---|---|
| A - Platform and security | `____` | Auth, users, roles, guards, audit module + screen, profile and login screens | CI workflow, deployment, `.env.example`, security tests |
| B - Reports and detection | `____` | Reports, evidence, indicators, normaliser, matching and scoring, report screens, Match panel | Seed data clusters, unit tests for matching |
| C - Cases and insights | `____` | Cases, actions, scam types, dashboard and hotspots, case screens | Postman collection, README, report assembly |

---

## Credits and attributions

Built with open-source software: [NestJS](https://nestjs.com), [TypeORM](https://typeorm.io),
[PostgreSQL](https://www.postgresql.org), [React](https://react.dev), [Vite](https://vite.dev),
[React Router](https://reactrouter.com), [Axios](https://axios-http.com), [Bootstrap](https://getbootstrap.com) and
[Bootstrap Icons](https://icons.getbootstrap.com), [Chart.js](https://www.chartjs.org) with
[react-chartjs-2](https://react-chartjs-2.js.org), [class-validator](https://github.com/typestack/class-validator),
[bcryptjs](https://github.com/dcodeIO/bcrypt.js), [helmet](https://helmetjs.github.io), [Joi](https://joi.dev),
[Jest](https://jestjs.io), [Supertest](https://github.com/ladjs/supertest), [Postman/Newman](https://www.postman.com),
[Public Sans](https://public-sans.digital.gov) typeface (SIL Open Font License) via Fontsource, and
[Mermaid](https://mermaid.js.org) for diagrams. Project plan and requirements: CS-301L course documents.
Development was assisted by an AI coding assistant (Claude); the team reviewed, tested and is able to explain all code.
