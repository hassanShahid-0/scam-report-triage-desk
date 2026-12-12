# Deployment guide

Free tiers change often - check each provider's current terms before relying on them. The plan below uses
**Neon** (PostgreSQL), **Render** (NestJS API) and **Vercel** (React static site). Docker Compose is the fallback.

## 1. Database - Neon (or Render PostgreSQL / Supabase)
1. Create a project and database. Copy the connection string, e.g.
   `postgres://user:password@ep-xxx.region.aws.neon.tech/srtd?sslmode=require`.
2. Nothing else to do: migrations create the schema (`pg_trgm` and `pgcrypto` are trusted extensions on PostgreSQL 13+).

## 2. Backend - Render Web Service
| Setting | Value |
|---|---|
| Root directory | `backend` |
| Runtime | Node 22 |
| Build command | `npm ci --include=dev && npm run build` |
| Pre-deploy command (release) | `npm run migration:run:prod && npm run seed:prod` |
| Start command | `npm run start:prod` |
| Health check path | `/api/health` |

Environment variables (Render → Environment):

```
NODE_ENV=production
DATABASE_URL=<Neon connection string>
DB_SSL=true
JWT_SECRET=<long random string - generate a new one, never reuse the local one>
JWT_EXPIRES_IN=60m
BCRYPT_ROUNDS=10
CORS_ORIGIN=https://<your-frontend>.vercel.app
DEFAULT_COUNTRY_CODE=92
UPLOAD_DIR=uploads
MAX_UPLOAD_MB=5
MATCH_USE_TRGM=true
SEED_DEMO_PASSWORD=Demo@1234
```

`--include=dev` is needed because `NODE_ENV=production` would otherwise skip the Nest CLI and TypeScript, which the
build step uses.

> **Evidence files:** free web services usually have a temporary disk, so uploaded files disappear on redeploy. For the
> demo this is acceptable (the database row, name and size remain). For permanent storage, mount a persistent disk on
> Render or move files to object storage (Cloudinary / an S3-compatible bucket).

The seed command is safe on every deploy: it skips seeding when users already exist.

## 3. Frontend - Vercel (or Netlify / Render static site)
| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_URL=https://<your-backend>.onrender.com/api` |

Single-page-app routing: add `frontend/vercel.json` with a rewrite of every path to `/index.html` (already included).
For Netlify, the included `frontend/public/_redirects` does the same.

## 4. After deploying
1. Open `https://<backend>/api/health` - expect `{"status":"ok","database":"up"}`.
2. Open the frontend and log in with `officer1@srtd.test / Demo@1234`.
3. Run Newman against production:
   `npx newman run postman/SRTD.postman_collection.json -e postman/ci.postman_environment.json --env-var baseUrl=https://<backend>/api`
4. Put the URLs in `LINKS.txt` and the README badge.
5. Free services sleep when idle: open the API a few minutes before the viva to warm it up.

## 5. Fallback: Docker Compose (needs instructor approval)
```bash
docker compose up --build
```
- Web app: <http://localhost:8080> (nginx serves the build and proxies `/api` to the backend container)
- API: <http://localhost:3000/api>, docs at `/api/docs`
- PostgreSQL: `localhost:5433` (user `srtd`)
- The backend container runs migrations and the seed automatically.
- Reset everything: `docker compose down -v`.
