# PRO-VISION AI — Sports Analysis Platform

Multi-sport AI performance analysis system. Users upload videos of badminton, tennis, volleyball, or basketball matches; the system runs a simulated ML pipeline and generates detailed performance reports, pose data, angle analysis, and tactical insights.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/sports-analysis run dev` — run the React frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + TailwindCSS + shadcn/ui + Recharts
- API: Express 5 + multer (file uploads)
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth)
- `lib/db/src/schema/analyses.ts` — DB schema for analyses table
- `artifacts/sports-analysis/src/` — React frontend
- `artifacts/api-server/src/routes/` — Express API routes
- `artifacts/api-server/src/lib/pipeline.ts` — Pipeline simulation engine
- `pipeline/` — Standalone Python ML pipeline modules (model_integration.py, video_processing.py, feature_extraction.py, temporal_analysis.py, pipeline_runner.py)

## Architecture decisions

- The backend simulates the ML pipeline asynchronously using realistic delays and generated metrics; the Python pipeline files (`pipeline/`) are production-ready standalone code for deployment with actual compute.
- Video uploads use multer (multipart/form-data) separate from the OpenAPI Zod validation — the binary field is excluded from the spec to avoid TypeScript issues.
- Pipeline runs in the background as a fire-and-forget async function; frontend polls `/api/analyses/:id/status` every 2s while processing.
- Report JSON and frame data stored as serialized JSON columns in PostgreSQL for simplicity; could migrate to separate tables at scale.
- All API routes are prefixed at `/api` via the shared reverse proxy.

## Product

- Dashboard with total/completed/processing counts, per-sport breakdown, recent analyses
- Video upload with drag-and-drop, sport selection, auto-start pipeline
- Analyses list with status badges, scores, delete
- Analysis detail with: pipeline progress bar, performance metrics (bar chart vs benchmark), angle data (radar chart), rally-by-rally breakdown, tactical insights, key frames with pose data

## Gotchas

- After any OpenAPI spec change, run `pnpm --filter @workspace/api-spec run codegen` before typechecking
- The design subagent sometimes imports from deep paths (`@workspace/api-client-react/src/generated/api.schemas`); always import from the barrel (`@workspace/api-client-react`) instead
- Run `pnpm run typecheck:libs` after any `lib/*` change before checking artifact typecheck

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._
