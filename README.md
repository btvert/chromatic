# dsweet
Open-source Discord AI platform. M1 foundation preview; no live bot or inference yet.

## Local setup
Use Node 22 and npm. Run `npm install`, `npm run typecheck`, `npm test`, `npm run build`. Start the dashboard with `npm run dev -w @dsweet/dashboard`. Copy `.env.example` to `.env` for future server configuration; never commit it. Generate a 32-byte key with `openssl rand -base64 32`. Apply the SQL migration to a dedicated Supabase development project after review. All tables deny direct anonymous/authenticated access; server authorization is required before any service-role operations. Atomic quota enforcement is deferred to M4.

## Hosting
Dashboard root: apps/dashboard (workspace dependencies installed from repository root). Bot Docker scaffold is not a live Discord service. No paid infrastructure or billing is enabled.

License: AGPL-3.0-only (full license text pending inclusion). See PROJECT.md for roadmap.
