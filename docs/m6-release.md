# M6 verification and release gates

## Current status

Release candidate source, not public launch. Existing Supabase project has the M6 migrations. No hosting purchases, DNS changes, global command deployment, or public mode activation were made.

## Local update (Windows / Node 22)

Stop both processes. From the root:
```cmd
git pull origin main
npm install
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
```
Review and commit the generated package-lock.json; CI uses npm ci once it exists. Do not commit secrets. Existing encryption keys must remain unchanged. Sign in again after the session migration; old cookies deliberately no longer authenticate.

```cmd
npm run dev -w @chromatic/dashboard
npm run start -w @chromatic/bot
```
Run in separate terminals. Keep CHROMATIC_MODE=preview (default) and existing test IDs. Add keys in dashboard, choose server default and allowed alternatives, save settings. Direct provider catalog is a conservative candidate allowlist intersected with actual model discovery on credential save/check, not an unrestricted arbitrary-model selector. Check models before selection. Claude workspace ID is optional except when required by the key. No provider fallback.

## Tests before launch

- Test OpenAI existing key, Claude direct key (workspace where required); personal/server scope; invalid key, missing key, disallowed alternative, provider timeout and quota failure. Model listing does not prove inference access; make one authorized prompt per model/provider. Verify actual input/output tokens, including thinking/cache tokens, and that no prompt/key is logged.
- Test two separate guilds and multiple users in beta; deny overrides allow, live role removal, cross-guild/channel/user/payer/provider memory isolation; reset during inference; concurrent global and guild caps. Verify session revocation after logout and account deletion; account deletion retains limited usage IDs for up to 30 days for quota integrity. Test stale cookies and unauthorized dashboard mutations.
- Verify install/invite, dashboard settings/role picker, theme, mobile, keyboard navigation, HTTPS, CSP, OAuth redirects, graceful restart, guild removal, kill switch and recovery. Verify backup restore using preserved encryption keys in isolated staging; no real keys in fixtures. Confirm dependency audit and clean CI before launch.

## Modes

- preview: existing test guild/user only, prefix enabled unless explicitly disabled.
- beta: CHROMATIC_MODE=beta, CHROMATIC_BETA_GUILD_IDS=comma-separated approved IDs. Prefix disabled unless approved intent and CHROMATIC_PREFIX_ENABLED=true.
- public: explicitly set CHROMATIC_MODE=public only after owner signoff. Global commands register on startup. Disable old test-guild commands as part of cutover if duplicate commands appear. No public mode yet.

Emergency stop (SQL editor as database owner): `update public.service_controls set inference_enabled=false where singleton;` Restore with true after review. In-flight calls cannot be recalled. Local process switch CHROMATIC_INFERENCE_DISABLED=true takes effect at restart. For coordinated cutover, stop old bot/dashboard, confirm new versions, then revoke service_role execution on legacy m5_reserve/m5_settings/m5_finish (review migration/test compatibility). Old OpenAI-only admission is temporarily retained and rejects non-OpenAI guild configurations; do not leave legacy runtimes active in beta.

## Deployment (approval required)

Use a persistent Docker host with sufficient RAM and a supported Node 22 runtime. Dashboard can be Vercel if plan terms permit, otherwise a separate HTTPS Node host. Set exact DASHBOARD_URL and Discord redirect /auth/callback. Keep all keys server-only. Set bot health port via compose; health checks are local only. Monitor failures, quota pressure, storage, gateway disconnects, logs and VPS budget. Never put keys into Docker build args, Git, browser env, or preview deployments. Isolate staging from production; preserve CREDENTIAL_KEY_V1 and MEMORY_KEY_V1 securely with backup, DASHBOARD_SESSION_KEY separately. Before rotating encryption keys, develop and test re-encryption and rollback; do not just replace them. Confirm backup availability and restore procedure for chosen Supabase plan. Do not use CLI migration repair/push against production until history is reviewed; local foundation filename now aligns with remote version. No billing or DPT.

Remaining release gates: generate and commit lockfile; passing CI and actual builds/audit; browser/provider and multi-guild live checks; full security review including nonce-based CSP evaluation, encryption rotation, revocation during in-flight requests, load testing and retention/backup verification; approve legal policies, actual host and budget, DNS/OAuth, and public launch. Additional gateways/cloud providers remain disabled.

### Public website smoke test (M6.4 Part 4)

Open `/` in a signed-out private browser and verify public marketing, both theme modes, mobile layout and the single three-feature illustration. Verify the public Discord installation link requests only bot/applications.commands with permissions 274877975552 (adds Send Messages in Threads), not Administrator. Hosted preview restrictions remain active regardless of installation. Open `/dashboard` signed out and confirm no private data is displayed, then sign in; successful OAuth redirects to `/dashboard` and failures return to `/?error=login`. Test personal settings, server picker, section links, settings saves and readback, memory/credential operations, role policy changes, usage periods, legacy `/?guild=...` and `/?days=...` links, logout and account deletion redirect. Public `/terms` and `/privacy` remain available; expanded policy drafts are available; final legal review remains pending. The configured DASHBOARD_URL origin and OAuth `/auth/callback` do not change. No bot rebuild or Supabase migration is required.

### Policy verification (M6.4 Part 5)

- Open /terms and /privacy while signed out and signed in; confirm the draft notice, revision date, table of contents anchors, cross-links, external references, desktop/mobile readability, light/dark themes and keyboard navigation. Check links on the public homepage, dashboard sign-in and authenticated footer.
- The automated policy tests require both repository Markdown documents to exactly match the shared dashboard content and check unique valid anchors, reference URLs and core BYOK/privacy disclosures. No new acceptance logging or enforcement is implemented. Confirm the final operator identity, jurisdiction, actual retention/backup details, age/region eligibility, final text and a legally appropriate notice/assent mechanism before public launch. No legal signoff implied.
- Provider compliance gate: verify current OpenAI and Anthropic API client terms, account eligibility, age/region requirements and content safeguards before public access. Only these two providers are supported. Support/privacy/abuse/security contact is support@chromatic.bot (owner confirmed active).
- Review Discord terms including the published December 15, 2026 update and current developer policies before launch. Review OpenAI and Anthropic account/integration terms as well. Keep preview restrictions, billing and managed inference unchanged. Dashboard-only change: no Supabase migration or VPS rebuild required.

### Organization and domain cutover (2026-12-03)

Canonical repository is https://github.com/chromatic-bots/chromatic; owner reports Vercel reconnected and VPS/local origin updated. Production branch main, development branch dev. Verify the actual Vercel production Git connection, domain TLS, production DASHBOARD_URL=https://chromatic.bot, and Discord OAuth redirect https://chromatic.bot/auth/callback. Test sign-in from the new origin before retiring the old redirect. Use a separate Discord app and isolated database/credentials for development; remove localhost from the production OAuth application once dev is independent. Confirm preview isolation, branch protection and rollback. Repository transfer does not itself complete these launch gates. Future Slack/Teams/Telegram/Twitch development is documented in PROJECT.md; no platform expansion or monetization changes are required for M6 Discord release.

### M6.5 command experience gate

Read docs/commands.md. Apply supabase/migrations/20261204001105_m65_discord_experience.sql to isolated staging, run tests/m6.sql and tests/m65.sql, test legacy dashboard compatibility and migration recovery. Coordinate production database and bot cutover: stop the old runtime first; new bot requires m65 RPCs. Legacy direct-channel admission now respects threads-only restrictions, but old callers cannot access permitted threads or use the new commands. Do not run old and new bots in parallel or roll back without checking policy compatibility. Keep preview/beta, existing encryption keys, and kill switch. Configure CHROMATIC_SUPPORT_URL with an owner-verified Discord invite. Re-grant Send Messages in Threads in existing installations where intended. Check new commands in an unconfigured guild, current role removal, native selectors, no unwanted mentions, missing keys, all three thread policies, different threads, private response memory isolation and reset during inference. Confirm all command defaults and actual channel permissions. Verify /commands and Top.gg guidelines; obtain explicit launch signoff and a secure reviewer BYOK path. Conservative accidental credential detection is not content moderation. Independent semantic moderation and provider eligibility remain release blockers; do not represent provider safeguards alone as full compliance.

### M6.5 production database migration (2026-12-03 ET / 2026-12-04 UTC)

Applied the exact previously verified M6.5 SQL to the existing chromatic Supabase project at owner request. Supabase recorded migration version 20261204001105; the repository filename now matches that version, with SQL unchanged. Prior six versions present, no active reservations at preflight. Post-apply read-only verification confirmed the three new service RPCs, default channel-only access for all existing guilds, correct parent/thread predicates and service-role-only execution (no anon/authenticated access) for the new and replaced RPCs. All functions remain SECURITY INVOKER. Security advisor reported only informational RLS-without-policy findings consistent with service-only access. Isolated PostgreSQL migration tests, Node checks, production web build, dependency audit and Docker build passed in CI run 47232679826. No test fixtures written to production. Existing service switch unchanged; VPS runtime, live Discord tests, and public release remain pending. Do not reapply this migration manually.

### M6.6 provider scope and support contact

Owner verified beta inference is correctly denied outside the allowlist even when stale guild commands remain visible. Launch provider scope is OpenAI and Anthropic Claude only. The retired adapter, model choices and credential creation are removed; a new migration restricts database admission and configuration. Keep historical migration files immutable and retain any historical usage records. The official private contact is support@chromatic.bot. Independent moderation, remaining provider compliance, legal operator details, command cleanup and reviewer access remain release gates. Public mode unchanged.

Production migration 20261204012749_m66_supported_providers applied; recorded version matched to Git filename. Read-only verification confirms both active provider models remain valid, retired model is rejected, all three new constraints validated, anonymous/authenticated model RPC access denied, no retired keys or defaults present. Isolated SQL CI passed (run 47243495689). No public mode or VPS restart performed. On self-hosted upgrades, the migration removes retired encrypted credentials and disables affected default-model servers until reconfigured; historical usage is retained. Production preflight found zero affected rows.

### M6.6 mandatory hosted moderation

Owner supplied a dedicated VPS-only moderation key and approved provider-independent checks. Added a shared text classification module, mandatory safety instructions in quota admission, input/context and output checks, fail-closed handling, metadata-only events with 30-day cleanup, explicit /consent authorization/withdrawal, manual service-only user/guild suspensions, /report and policy disclosures. No automatic bans or administrator bypass. See docs/moderation.md. Existing legacy runtime must be replaced before public activation. Classifier coverage is not equivalent to platform compliance; live tests, contractual/age eligibility, legal review and Top.gg reviewer access remain gates. No public mode enabled.

Production migration 20261204015504_m66_moderation applied and verified. No active reservations at preflight; new tables initially empty; all three tables have RLS, all four new RPCs are security invoker and service-role-only, and a new user without authorization is denied. Exact SQL passed isolated PostgreSQL CI along with application checks in run 47247319671. Repository filename aligned to recorded database version. No production key read, external classification test, VPS restart, real user data modification or public launch performed. Old runtime must be replaced before new controls take effect. Keep beta; do not launch until live verification and remaining release gates are satisfied.

## M6.7 test foundation

See [age assurance operations](age-assurance.md). /verify opens a restricted Kai test age gate; test results cannot unlock adult privileges. /config visibility mode:public|private|private-only and the dashboard control delivery. Default youth instructions are enforced in admission; full teen semantic classification, live permission and parental consent enforcement, automatic adult private routing activation, and legal review remain outstanding. Public runtime is blocked pending these gates. Production migration applied; live tests pending.

Production migration 20261204030039_m67_foundation applied; exact migration passed isolated PostgreSQL tests and application CI (run 47255750513). Production preflight found zero active reservations; postflight verified test table initially empty, RLS and service-role-only access, new reservation RPC and unchanged public defaults. The filename matches the applied migration history. Test age-assurance SDK dependency pinned to 1.0.0 using actual npm CI install metadata. New code remains beta only. No real verification result, live key, secret retrieval, VPS restart or public activation performed. Set KID_TEST_USER_IDS on the dashboard before testing. Full teen classification, live age/parental eligibility and adult private profile activation are still release gates.


### M6.11.2 dashboard visual polish
Dashboard-only: verify personal and server overview, sidebar and Ctrl+K, old hash links, browser back/forward, server switching, usage periods, both themes, mobile layout and square logo. Edit fields in different server sections, confirm conditional save, discard and persistence; verify invalid values in hidden sections are surfaced, enabled/channel and funding conflicts are rejected, and provider credentials, role policies, visibility, memory and deletion remain independent. Verify /verify and legal pages remain functional. No database migration or bot rebuild; beta remains restricted. Do not mark browser acceptance until tested.
