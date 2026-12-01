# dsweet
Open-source Discord AI platform. M2 restricted local bot preview; not for public deployment.

## Local setup
Use Node 22 and npm. Run `npm install`, `npm run typecheck`, `npm test`, `npm run build`. Start the dashboard with `npm run dev -w @dsweet/dashboard`. Copy `.env.example` to `.env` for future server configuration; never commit it. Generate a 32-byte key with `openssl rand -base64 32`. Apply the SQL migration to a dedicated Supabase development project after review. All tables deny direct anonymous/authenticated access; server authorization is required before any service-role operations. Atomic quota enforcement is deferred to M4.

## Hosting
Dashboard root: apps/dashboard (workspace dependencies installed from repository root). Bot Docker scaffold is not a live Discord service. No paid infrastructure or billing is enabled.

License: AGPL-3.0-only (full license text pending inclusion). See PROJECT.md for roadmap.

## M2 local test (Node 22)
Enable Message Content intent in Discord, invite the bot with bot and applications.commands scopes, View Channels, Send Messages, Read Message History and Send Messages in Threads. No Administrator permission. Enable Discord Developer Mode and copy your private test server and your own user IDs into DSWEET_TEST_GUILD_ID and DSWEET_TEST_USER_ID in the root .env. Use SUPABASE_SECRET_KEY (sb_secret_) instead of the legacy key. Generate CREDENTIAL_KEY_V1 with node -e "console.log(require('crypto').randomBytes(32).toString('base64'))".
Add DSWEET_TEST_OPENAI_KEY to the ignored .env temporarily, then from the repository root run node scripts/seed-test.mjs and enter a test channel ID and a role ID you hold. Remove DSWEET_TEST_OPENAI_KEY afterward. The script writes encrypted personal credentials and enables the test guild; use a dedicated test database/guild as it updates existing settings. Run npm install, npm run typecheck, npm test, npm run start -w @dsweet/bot. Try /ask, a bot mention, and !ai in the allowed channel. Only the configured test user can invoke inference. Provider charges apply to the supplied key. No production deployment until atomic quotas and usage accounting are implemented. OAuth redirects are M3.

## M3 dashboard preview
For local Next.js development, put dashboard variables in apps/dashboard/.env.local (ignored): DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_BOT_TOKEN, SUPABASE_URL, SUPABASE_SECRET_KEY, CREDENTIAL_KEY_V1 (same as bot), DASHBOARD_URL=http://localhost:3000, and a separate DASHBOARD_SESSION_KEY generated with node -e "console.log(require('crypto').randomBytes(32).toString('base64'))". Add http://localhost:3000/auth/callback to Discord OAuth2 redirects. For hosted HTTPS use the exact hosted origin and corresponding callback, with server-only environment variables. Never use NEXT_PUBLIC_ for secrets. Sessions use encrypted HttpOnly cookies with a maximum one-hour lifetime; sign-out clears the local cookie. Discord permissions and bot installation are checked on server changes. Next.js server actions enforce origin checks. Only the first 200 Discord guilds are listed in this preview. Existing database tables are reused. Test personal key replacement/deletion, cross-user isolation, server permission revocation and settings persistence before public deployment. The bot remains restricted to the test guild/user; role policy management is M4.
