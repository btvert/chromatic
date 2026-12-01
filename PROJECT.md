# chromatic — PROJECT.md

Status: M6 release candidate source implemented in part; database verified; local build, provider beta and launch gates outstanding | 2026-12-01 | Repository: btvert/chromatic (public)

## Mission and working agreement

chromatic is a fully open-source Discord AI bot and administration platform. Anyone may self-host it or invite the official hosted bot for free using their own provider API key (BYOK). All software functionality is free; future revenue comes from supplying inference resources, not withholding features. DPT is a separate future module, disabled at launch, and may also be fully open source. No billing or chromatic-funded inference at initial launch. Target a usable MVP as soon as possible, ideally tonight, but do not bypass security or deployment checks. Visual polish is secondary.

AGPL-3.0-only is owner-approved. Complete license text included during M6. All source, including future billing and inference routing, may be public; production credentials, customer data and operational secrets must remain private. No paid infrastructure or monetization without owner approval.

## Launch functionality

- Invite the official Discord application using minimal permissions; support self-hosting with a separate application token.
- Discord OAuth dashboard: list manageable servers, verify server installation and current Manage Guild/administrator permission server-side on every configuration change.
- Server administrators configure provider API key, model, custom message prefix, allowed channels/roles, role-based request limits, cooldowns, input/output token limits, context length, system instructions and optional conversation memory.
- Members can configure a personal API key privately; personal credentials belong exclusively to that Discord user. Never accept keys in public messages or expose them in responses/logs.
- Slash commands and bot mentions provide alternatives to custom prefixes; prefix mode requires Message Content intent and any necessary Discord approval. Ignore bots/webhooks and avoid mention loops.
- OpenAI, Anthropic Claude and Google Gemini direct APIs are launch scope (M6 expansion); provider registry supports additional adapters and validated provider-specific credential fields. No dependency on consumer AI subscriptions.
- Usage accounting and basic analytics are free. Record token counts, model, latency, funding source and status; do not retain prompt content by default. Bound history, provide deletion controls and document privacy behavior.
- No payment flow, managed inference, DPT, image generation or knowledge base required for MVP. Future software features remain free when users supply required resources.

## Inference routing and permissions

Every invocation passes guild/channel/role authorization, per-user and per-guild limits, input/context/output bounds, concurrency and credential validation before calling a provider. Personal key and server key are distinct funding sources; select explicitly or use a documented administrator-approved default. Never silently fall back to another payer's key. Future subscription entitlement is tied to the requesting Discord user, not the server; a subscriber cannot sponsor an entire server implicitly. Server administrators retain authority to prohibit bot use regardless of funding source.

Use deterministic role policy: deny rules override allows; where multiple permitted roles specify limits, use the most restrictive applicable limit unless an explicitly configured policy says otherwise. Reserve quota atomically before provider calls; reconcile actual usage and release reservations on failure. Use bounded queues, timeouts, limited retries and duplicate-request protection. Fail closed when authorization or quota state is unavailable. Global hosting safety limits apply to every tier, including BYOK.

## Future subscription reference (not launch commitments)

| Feature | BYOK | Basic | Plus | Max |
| --- | --- | --- | --- | --- |
| Monthly price | Free | $4.99 | $9.99 | $19.99 |
| All software features | Yes | Yes | Yes | Yes |
| Hosted bot | Yes | Yes | Yes | Yes |
| chromatic-funded inference | No | Yes | Yes | Yes |
| Priority inference allowance | N/A | Small | Medium | Large |
| Relaxed inference | N/A | No | Yes | Yes |
| Advanced models | Own key | Limited | Included with allowance | Higher allowance |
| Concurrent requests | Configurable* | 1 | 2 | 4 |
| Additional inference credits | N/A | Available | Available | Available |
| Open-source access | Yes | Yes | Yes | Yes |

*All access subject to infrastructure, fair-use, security and abuse-prevention limits. Prices and allowances are illustrative; owner approved the table as a reference, not a commercial commitment. Subscriptions are individual, portable across participating servers where permitted. Never distribute chromatic's upstream provider keys; route authorized requests through the gateway. All software features remain free, with model access and throughput reflecting funded resources only.

Midjourney-inspired priority/relaxed approach: priority uses measured allowances; relaxed uses lower-priority, lower-cost capacity and may queue or throttle. Delaying a third-party API call alone does not reduce its token cost. Do not promise unlimited inference until economics and capacity are validated. Consider self-hosted or rented GPU capacity later, not at launch. Model-specific budgets, hard aggregate spending ceilings, atomic reservations, concurrency limits, emergency shutoff, transparent fair-use terms and cost monitoring are mandatory before paid launch. Analyze privacy-conscious BYOK usage, provider prices, payment fees, free hosting overhead and heavy-user scenarios before selecting prices. No automatic charges or paid fallback.

## Proposed technical architecture

TypeScript monorepo using Node.js, discord.js, Next.js dashboard, Supabase PostgreSQL, Discord OAuth, provider SDKs, Docker for bot hosting on a small Linux VPS. Dashboard hosting may use Vercel only under applicable plan terms; verify commercial eligibility. Stripe deferred. Target low recurring hosting expense (illustrative $4–6/month for bot VPS; other free tiers subject to eligibility and quotas). No services provisioned yet.

    apps/bot
    apps/dashboard
    packages/database
    packages/providers
    packages/permissions
    packages/rate-limits
    packages/encryption
    packages/dpt
    supabase/migrations
    docs/
    tests/
    PROJECT.md
    README.md
    LICENSE
    .env.example
    compose.yaml

Separate Discord event handling, policy engine, credential vault, inference router, provider adapters, usage accounting and future DPT. Keep provider and billing interfaces independent of Discord transport. DPT must be optional and disabled by default; no payment credentials or funded routes in launch runtime. Pin dependencies and commit lockfiles. Document local and production setup.

## Security and privacy

Encrypt provider keys at rest with authenticated encryption (AES-256-GCM proposed), unique nonces and versioned server-held encryption keys; support rotation and deletion. Never expose plaintext credentials to dashboard clients, database public APIs, logs or Git. Use least-privilege database roles, RLS/tenant isolation where appropriate, server-only service credentials, parameterized queries and server-side authorization. Verify Discord OAuth state, secure sessions, CSRF protections and guild ownership/permissions; revoke access when roles change. Validate inputs, avoid arbitrary provider URLs/SSRF, cap request sizes and response chunks, suppress unintended Discord mentions, redact logs, and implement provider error handling. No cross-guild or cross-user conversation leakage. Document provider data sharing, privacy policy, abuse reporting, retention and deletion. Add automated secret scanning, dependency audits and authorization/rate-limit tests. Public source does not imply public production data.

## Roadmap

M5 accepted by owner; M6 release candidate under verification. Public launch not approved. M1–M6 are launch scope; M7–M8 post-launch.

### M1 — Foundation
- [ ] Establish workspace, pinned dependencies, TypeScript configuration, environment validation, CI, README and owner-approved open-source license.
- [ ] Design database migrations for guild settings, encrypted credentials, role policies, user settings, usage and quota reservations; prepare local setup.
- Acceptance: clean install/build/test; no secrets committed; reproducible local setup.

### M2 — Discord bot and provider integration
- [ ] Create Discord application setup guide, invitation, slash commands, mention handling and prefix event support.
- [ ] Implement provider adapter, inference routing and basic safe response formatting.
- Acceptance: local bot responds using a test BYOK credential; unauthorized or missing credentials fail safely.

### M3 — Dashboard and identity
- [x] Discord OAuth, secure sessions, server selection and live permission checks.
- [x] Guild and personal key management, encrypted storage, model/settings configuration.
- Acceptance: authorized admins configure only their own guilds; members manage only their own keys; secrets never returned to browser.

### M4 — Permissions and rate limits
- [x] M4.1: Review schema; implement atomic quota reservation and reconciliation functions with restricted execution.
- [x] M4.2: Deterministic role/channel authorization; deny overrides allow and most restrictive applicable limit wins.
- [x] M4.3: Per-user, role and guild limits.
- [x] M4.4: Cooldowns, concurrency leases and duplicate-request protection.
- [x] M4.5: Input/output token bounds and global safety ceilings.
- [x] M4.6: Dashboard policy configuration with live administrator checks.
- [x] M4.7: Integrate all invocation paths; reconcile actual usage and failures without payer fallback.
- [x] M4.8: Test concurrent reservations, revoked permissions, denied channels, overlapping roles and failure recovery.
- Acceptance: overlapping roles, concurrent requests, denied channels and revoked permissions tested; no unauthorized inference.

### M5 — Context and usage
- [x] M5.1: Define conversation scope, opt-in and retention policy; add service-only RLS-protected context storage and migration, including reset/version tracking.
- [x] M5.2: Implement bounded history selection and integrate it with atomic quota admission, all invocation paths and provider message arrays.
- [x] M5.3: Implement member opt-in/out, conversation reset, guild-wide disable/clear, and expiry/cleanup; ensure in-flight responses cannot resurrect deleted history.
- [x] M5.4: Make funding selection transparent; enforce allowed funding sources, preserve explicit selection and never silently fall back to another payer.
- [x] M5.5: Normalize provider/authorization errors, enforce request deadlines and safe bounded retry rules; reconcile actual usage and unknown outcomes idempotently.
- [x] M5.6: Add personal and server usage summaries with scoped access and bounded queries; expose memory, context and system instruction settings in dashboard.
- [x] M5.7: Verify isolation, retention, reset races, quota admission with history, failure recovery, usage visibility and all three invocation paths; add repeatable SQL/unit tests and owner smoke-test guide.
- Acceptance: no cross-tenant context leakage; no stored prompt content by default; usage recorded without plaintext secrets; limits hold under concurrent load; privacy controls verified; all functionality remains free BYOK.

#### M5 proposed design (for owner review)
- Memory is off by default. Guild administrators may enable availability, but each member must explicitly opt in for that guild before any prompt/response is saved. No automatic ingestion of channel messages, other users' messages, attachments, DMs or unrelated history. A conversation is scoped by guild, channel, user and funding source; changing payer never imports the previous payer's history. Slash, mention and prefix use the same scope. Only completed user/assistant exchanges are retained; public Discord replies are not private merely because stored memory is scoped. Provider still receives request content for inference.
- Proposed retention: at most five completed exchanges per scope, each expires 24 hours after creation; no sliding lifetime extension. Prune to fit the existing context/input/output ceilings (8192 global context, 4096 prompt bytes, 1024 output tokens) using conservative per-message byte/framing bounds. Keep current prompt and administrator system instructions; drop oldest complete turns first. If current request alone exceeds budget, reject. Store encrypted turn content with a separate versioned server-only memory key and scope-bound authenticated encryption; no plaintext transcripts in logs or analytics. Do not reuse provider API keys for encryption. Memory-disabled requests do not store prompts/responses.
- Admission: use a new versioned service-only RPC integrated with M4's advisory lock and ledger, resolve funding and live guild/role/channel policy first, select eligible encrypted turns and reserve their conservative full input + output budget in the same transaction. Return only the authorized context snapshot and generation/version. Recompute bounds after decrypting and before provider dispatch; fail closed on mismatch. Use same lock for memory mutations and quota settlement; enforce deadline, ownership, opt-in and version checks when storing a response. Keep M4 caps, duplicate IDs and failure charging; no old runtime may bypass M5 policies after cutover. No external inference or network calls inside database transactions.
- Privacy controls: /memory on|off and /reset (current channel, both funding scopes) with private acknowledgments, and dashboard member controls to clear all of their memory in a guild or across guilds. Opt-out deletes affected history; disabling guild memory invalidates and deletes its history. Guild administrators may clear all guild memory but cannot view member transcripts. Reset/disable/opt-out and in-flight completion use a generation or equivalent tombstone to prevent stale writes; deletion cannot undo an already dispatched provider call or remove Discord messages/provider copies. Add bounded cleanup on a periodic bot task or existing database scheduling only if available without new paid resources; reads always filter expiry even when cleanup is delayed. Document backups separately.
- Funding: keep /ask funding option, and personal preference plus guild default. Add a guild allowed-funding control (personal only, guild only, both; existing guilds preserve both). Precedence explicit request > saved personal preference > guild default, subject to guild policy; reject disallowed or unavailable sources and explain how to select a valid one rather than switching keys. Show selected payer on responses without revealing credentials. No billing, managed inference, subscription gating or DPT.
- Usage: reuse M4 quota_reservations and usage_events (avoid duplicate accounting). Distinguish actual provider token counts from reserved/estimated or unknown charges, and pre-dispatch denial/release from provider failure. Add bounded error codes, usage-known status and delivery status if needed. No prompt, response, API key, raw provider body or sensitive headers in usage metadata. Personal dashboard shows only requesting member's own requests across guilds, grouped by payer; guild dashboard shows aggregate usage for that guild with live administrator authorization, payer split and no transcript content. Show request totals, success/failure, actual input/output tokens, unknown outcomes, average latency and rolling 24-hour quota consumption; period options 24h/7d/30d. Do not show inferred dollar costs as actual charges. Proposed operational metadata retention 30 days; preserve live quota windows, active reservations and duplicate protection (reject stale Discord events before pruning or retain a minimal dedup tombstone). Cleanup must be bounded, indexed and tested; no deletion of active reservations.
- Provider errors: normalize invalid key, exhausted provider balance, upstream throttling, timeout, unavailable model, permission/limit denial and unknown failure into safe actionable messages. Keep provider deadline 30 seconds and existing 90-second lease; no automatic provider retry after dispatch for MVP (uncertain billing/duplicate inference), only bounded retries of safe/idempotent operations within deadline; reconciliation idempotent. Do not reissue inference if Discord delivery fails. Keep test-guild/user restriction until M6.
- Dashboard: retain current theme and searchable role picker. Add memory availability toggle, context limit, system instructions (bounded), funding mode, personal memory preferences/reset, and compact personal/guild usage sections. Server changes use existing live Manage Guild/Administrator checks and personal changes derive identity from session; never trust submitted user IDs. No new paid services.
- Implementation order: schema/RPC + SQL regression tests, bot/provider integration + unit tests, dashboard + privacy controls, cleanup + verification. Apply additive migrations to chromatic, coordinate bot restart and dashboard deployment so old and new RPCs cannot bypass policy; document rollback and preserve existing credentials/settings. Check actual migration history before any CLI push.
- Acceptance tests: stateless by default; opt-in follow-up works; isolate guild/channel/user/payer; disabled/expired memory ignored; reset and opt-out during in-flight request cannot resurrect content; oldest turns pruned; all retained history counted by quota; deny/role revoke blocks inference; explicit disallowed/missing key fails without fallback; upstream timeout and unknown outcomes reconcile conservatively; duplicate and parallel requests cannot double charge; personal vs guild analytics inaccessible to unauthorized users; no plaintext transcript/key in DB/logs; cleanup preserves live quota and dedup windows; slash/mention/prefix and dashboard survive restart.

### M6 — Security, deployment and public launch
- [ ] M6.1: Release baseline and reproducible builds — repair CI checkout, commit npm lockfile, use npm ci, validate dashboard refresh and Docker build, reconcile foundation migration filename against actual history, include complete AGPL-3.0-only license and dependency notices, refresh README. No production release with failed/skipped mandatory CI.
- [ ] M6.2: Security and privacy hardening — audit every server action, database grant/RLS/RPC, tenant and payer boundary, OAuth state/session revocation, pagination, role/channel revocation, secret redaction, CSP/security headers and dependency/secret scanning. Resolve prior rls_auto_enable advisor warnings appropriately; test encrypted credential/memory key rotation and restore procedures. Add account-data deletion and guild-uninstall cleanup policy; preserve active quota/dedup windows and document provider/backup retention.
- [ ] M6.3: Multi-server bot runtime — replace hardcoded test guild/user with explicit preview/allowlisted beta/public modes; derive guild/user/channel from each verified Discord event; retain fail-closed M5 admission, isolated memory, payer routing and global ceilings. Register commands appropriately, use slash/mentions as core entry points, enable custom prefix only where Message Content intent is available and approved. Add bounded ingress, event filtering, rate-limit handling, graceful shutdown and an operator kill switch. New servers disabled until configured and authorized.
- [ ] M6.4: Onboarding and dashboard release UX — official minimal-permission Discord invite, installed/uninstalled server status, setup steps (key, model, channels, roles, funding, enable), helpful permission/provider errors, explicit destructive-action confirmations and save feedback. Preserve approved separate personal/server workspaces, dark/cream themes, searchable selectors and role picker. Test desktop/mobile, keyboard accessibility, OAuth callback, session expiry and tenant switching; no fake controls or paid feature placeholders.
- [ ] M6.5: Documentation and operating policies — full AGPL text, corresponding source links, self-hosting Docker guide, production environment/secret inventory, privacy notice, terms, acceptable use, support/abuse and vulnerability reporting paths. Draft owner-reviewed policies describing Discord identity, optional memory (five exchanges/24h), metadata (30 days), deletion, provider data sharing, backups and BYOK charges. No unsupported privacy/security promises.
- [ ] M6.6: Staging and deployment preparation — verify actual Vercel/Supabase settings and plan eligibility, choose approved Linux VPS or equivalent persistent bot host, configure non-root Docker image, health/readiness checks, restart policy, bounded resource/log use, HTTPS origin and OAuth callbacks. Use isolated staging Discord application/database where feasible; no production credentials in previews. Establish database backup/restore, stable encryption-key custody, cost alerts and documented rollback. Do not provision paid services, change DNS, or activate public mode without owner approval. Vercel Hobby is limited to personal/non-commercial use; if not eligible, propose approved paid plan or self-host dashboard on VPS.
- [ ] M6.7: Controlled multi-guild beta and release verification — invite to at least two separate test guilds with multiple consenting users; exercise each enabled provider with an authorized test key; test cross-tenant and payer isolation, permissions revoked during requests, duplicate/concurrent requests, quota ceilings, memory opt-in/reset/expiry, missing keys, provider failures, restart and deployment recovery, Discord disconnect/rate limits and privacy deletion. Exercise backup restore and emergency shutoff. Record evidence from actual build/CI and runtime, not just SQL. Retain restricted mode until acceptance.
- [ ] M6.8: Public BYOK launch — owner signs off on security findings, hosting and policies, verifies actual Discord application/intent eligibility, approves public invite and release. Publish versioned release, source and self-host docs; enable public mode only after all launch gates pass. Monitor errors, quota pressure, storage/cleanup and host costs; preserve rollback and kill switch. Billing, DPT and chromatic-funded inference remain disabled/deferred; additional unverified providers remain deferred.
- Acceptance: reproducible passing CI and release build; no unresolved critical/high launch-blocking security findings; verified multi-guild isolation and least-privilege invite; tested privacy controls, backups and rollback; owner-approved hosting/policies/public launch; DPT and billing disabled.

#### M6.P — Multi-provider BYOK (owner-requested launch expansion)
- [ ] M6.P.1: Introduce a typed provider registry, credential field schema and native text-generation adapters for OpenAI, Anthropic Claude and Google Gemini. Keep API versions, endpoint hosts and request/response normalization server-controlled. Direct Claude supports developer API key and optional workspace ID (required for organization-scoped keys); Gemini Developer API supports AI Studio authorization keys and valid restricted standard keys. Account billing/quotas remain with provider.
- [ ] M6.P.2: Replace OpenAI-only database check and hardcoded model validation with explicit provider/model pairs, provider-aware encrypted credentials, and atomic provider selection in quota admission. Preserve existing OpenAI credentials and their encryption AAD without requiring re-entry; new credentials bind owner, provider and credential version. Store multiple provider credentials per user/guild, with independently authorized create/replace/delete and no plaintext return. Include provider in conversation isolation and usage attribution; do not send prior conversation content to a different provider implicitly. Prevent old RPC/runtime bypass after coordinated cutover.
- [ ] M6.P.3: Add provider/model selectors and provider-specific credential forms in both workspaces. Discover models via the chosen credential's official model-list API, cache with bounded lifetime and filter to tested text-chat capabilities; validate availability and applicable token limits. Server-selected default plus explicitly administrator-permitted alternatives; optional per-request selection when allowed, always authorized and reserved before dispatch. Personal-funded requests must use that member's key for the selected provider; server-funded requests must use that server's key. No silent fallback to another provider, payer or credential. Keep quotas, consent, dashboard separation and free software features.
- [ ] M6.P.4: Normalize usage (including reasoning/cache tokens where applicable), error handling, timeout, output/context limits and safe retry behavior for each provider. Verify conservative quota reservation against provider-specific overhead and counted tokens; no unbounded reasoning or tool execution. Add provider and model dimensions to usage, without secrets or raw provider bodies. Test cross-provider scope, mismatched/missing keys, model availability, workspace requirements, failed requests, actual/unknown usage and migration of existing OpenAI configuration.
- [ ] M6.P.5: Extend registry for additional trusted APIs. Evaluate OpenRouter as a first additional gateway; consider Google Cloud Vertex AI (API key or scoped cloud identity, project/location depending on mode), AWS Bedrock (regional endpoint, appropriate bearer token or signed temporary IAM credentials) and Azure OpenAI (deployment/resource configuration and supported authentication). Provider-specific nonsecret fields and encrypted secret bundles must be supported architecturally. Ship additional adapters only after their authentication, least privilege, billing, token accounting and live tests pass; do not claim universal API-key compatibility. Avoid collecting broad long-lived cloud credentials for public hosted MVP. Never allow arbitrary user-controlled upstream URLs/headers in public hosting (SSRF/credential exfiltration); self-hosted custom endpoints may be a later operator-controlled feature.
- Acceptance: direct OpenAI, Claude and Gemini pass real BYOK smoke tests before public launch; existing OpenAI users continue working; provider-specific credential fields and catalog discovery work; no cross-provider/payer leakage; all three retain equivalent M4/M5 safety and privacy controls. Any additional cloud/gateway adapters remain disabled until verified.
- Provider references for implementation: https://platform.claude.com/docs/en/api/overview ; https://platform.claude.com/docs/en/api/models/list ; https://ai.google.dev/gemini-api/docs/api-key ; https://ai.google.dev/api/models ; https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html . Recheck current official API versions and capabilities when implementing.

#### Proposed launch sequence and approval gates
1. Implement M6.1–M6.5 and M6.P in source and additive migrations; preserve the existing working test configuration and avoid exposing secrets. Run automated checks and record unresolved blockers. Owner reviews policies and operational choices.
2. Select hosting/domain and budget with owner. Prepare staging and deploy only approved resources. Keep test/allowlist mode and validate actual production-like environment. No paid service assumed.
3. Run controlled multi-guild beta, collect actual results and fix regressions. Confirm Discord privileged intent eligibility and current hosting terms before opening invites.
4. Obtain explicit launch approval, tag release, publish public invite, enable public mode. Keep the ability to return to allowlist mode without weakening database admission or deleting user data.

#### Baseline inspection (2026-12-01)
Owner responded positively to dashboard refresh after previously verifying M5. Latest dashboard commit f219b0c is present. CI run 46732628919 failed at checkout; typecheck, tests, build and audit were skipped. LICENSE and package-lock.json absent from current tree; README describes obsolete M2 restrictions. Bot still requires CHROMATIC_TEST_GUILD_ID and CHROMATIC_TEST_USER_ID and registers commands to one test guild. Docker and compose are minimal scaffolds. Existing foundation migration filename differs from remote history; previous database advisor warnings remain to investigate. These are M6 work items, not verified fixes.

### M7 — Community improvements
- [ ] Additional providers, improved UX, optional media and knowledge integrations based on demand; all software features free.
- [ ] Review operational costs and anonymized usage patterns.

### M8 — DPT and managed inference (deferred)
- [ ] Validate economics, provider terms, subscription tiers and fair-use policy; obtain owner approval.
- [ ] Implement optional DPT module, individual entitlements, gateway, priority/relaxed routing, billing and credits, idempotent webhooks, refunds and reconciliation.
- [ ] Test hard spending limits, entitlement revocation, abuse, queue fairness and emergency shutoff before enabling paid inference.
- Acceptance: no shared upstream keys, no unbounded liability, all source remains public, and BYOK continues independently.

## Decisions and open questions

Confirmed: fully open-source product; free hosted BYOK and software features; individual future subscriptions; reference pricing table above; DPT deferred and separate; launch speed over polish, not security. Proposed pending confirmation: AGPL-3.0, stack, role conflict policy, hosting provider, initial default model and exact retention periods. Provider/Discord terms, actual costs and runtime compatibility require verification. No implementation or deployment has occurred in this planning commit.

Update this file with each milestone, actual test evidence, decisions, blockers and next steps. Never claim tests or deployment passed without evidence.


## M1 implementation record
Workspace, dashboard preview, bot scaffold, encryption and configuration tests, Docker scaffold, CI and database migration added. Lockfile, full license text, clean build/test evidence and remote migration verification remain pending. No live inference or billing enabled.

## M2 implementation record
Discord guild-scoped slash command, mention/prefix handling, OpenAI adapter, secret-key REST access, encrypted credential retrieval, explicit payer routing, role/channel checks, local single-user test restriction, timeout and chunking implemented. Existing M1 schema applied remotely and verified earlier; no additional migration required. Local seed script and tests added. Build, live Discord and provider verification pending; atomic quotas and usage accounting remain M4/M5. Not production ready.

## M3 implementation record
Owner confirmed M2 live inference and rejection checks after resolving OpenAI balance. M3 adds Discord OAuth state verification, encrypted short-lived HttpOnly session cookies, live Discord Manage Guild/Administrator and bot installation checks, personal and guild credential management, model/prefix/channel/funding settings. Existing schema reused; no migration required. Owner reported all eleven M3 verification groups passed on 2026-12-01; independent test logs were not collected. Bot remains restricted to test guild/user; role policies and atomic quotas remain M4. Session logout clears the local cookie; server-side revocation and broader guild pagination remain hardening work.

## Dashboard branding
Owner-approved multicolor square logo; neutral Vercel-inspired interface. Default dark background #101010, panels #171717, borders #292929; optional cream light background #F8F6F0, panels #F0EEE8, borders #DDDAD2. Header theme switch persists locally. Reserve color for the logo and meaningful status. Branding changes require a fresh build and browser smoke test.

## M4 implementation record
Atomic service-role-only admission and reconciliation RPCs; a single short advisory transaction lock serializes admission and finish across bot processes. All slash, mention and prefix paths share the quota path. Live Discord membership lookup supplies role IDs; empty allow sets deny, deny wins, overlapping role limits take the minimum and each matching role also has an aggregate limit. Dashboard adds live-verified role editing and guild limits. Test guild/user restriction remains in force.

Provisional preview defaults: 6 member requests/min, 30 guild requests/min, 2 guild concurrent requests, 50k member and 250k guild tokens per rolling 24 hours. Global ceilings: 240 requests/min, 16 concurrent, 2M reserved/charged tokens per rolling 24 hours, 1 active request per user globally. Input budget uses UTF-8 byte count including system instructions plus 128 tokens conservative framing allowance; output cap 1024, context cap 8192. Cooldown 2–300 seconds (default 10). Duplicate request IDs retained in ledger; failed attempts count toward request/cooldown windows. 90-second leases recover concurrency after crashes; unknown provider outcomes remain conservatively charged, pre-dispatch failures release token budget, successful requests record actual provider tokens. No retries or payer fallback. Usage ledger contains metadata only. No new paid services. Limits provisional pending owner review; full retention/cleanup policy deferred to M5/M6.
 
Verification (2026-12-01): migration applied to chromatic, remote migration version 20261201184811; rollback-only SQL assertions passed for role/channel denial, overlap, duplicate protection, cooldown, limits, usage reconciliation, revocation, pre-dispatch release, uncertain provider failure and expired lease recovery. RPC grants verified service_role-only. Two concurrent SQL tool requests with a one-slot guild admitted exactly one request; synthetic fixture removed and absence verified. No performance advisor warnings; security advisor INFO for six intentionally service-only RLS tables and pre-existing rls_auto_enable EXECUTE warnings (review in M6; no new M4 RPC warnings). GitHub CI run 46718960704 failed during checkout: remote ref not found; typecheck/build/test did not run. Local clone unavailable due to network/DNS in execution environment. Full runtime verification still required: local typecheck/build/test, dashboard/Discord smoke test, Discord permission revocation and broader multi-process load tests. Do not remove test restrictions or mark M4 accepted until verified. M4 migration filename matches remote history; foundation filename still differs from its existing remote version and should be reconciled before CLI db push.

## M4 owner acceptance and M5 planning
Owner reported M4 tests passed on 2026-12-01, after the searchable add-role policy picker was committed. Independent runtime logs were not provided; the earlier CI checkout failure is retained as historical evidence. M4 accepted on owner report. M5 plan above is proposed, including retention, consent and funding controls; no M5 code or database changes made in this planning commit.

## M5 implementation record
Owner approved M5 plan. Migration 20261201192832 applied; old m4_reserve service access revoked to prevent bypass. New bot-only MEMORY_KEY_V1 is mandatory, 32-byte random base64 distinct from credential key. Restart bot and dashboard together; old bot cannot admit requests. M5 uses shared quota lock, encrypted five-turn history, guild/user epoch invalidation, opt-in commands and dashboard, usage aggregates and cleanup every minute while bot online. No provider retries; reconciliation retries identical payload. Rollback-only SQL smoke tests passed for default-off, opt-in, history quota budget, reset and disable races, four-scope isolation, funding rejection, usage and restricted RPC grants. Full build and owner smoke testing pending; do not mark M5 accepted. No new paid infrastructure.

M5 verification guide: docs/m5-verification.md. Personal cross-guild usage shows consumption rather than a misleading universal remaining quota; server usage shows remaining configured guild budget. Cleanup runs only while bot online (expired history never read). Security advisor: eight service-only RLS tables INFO; existing rls_auto_enable warnings remain; two newly created unused-index INFO notices are expected at preview scale. No new M5 RPC exposure warning. Live bot/dashboard and full CI remain unverified.

## M5 owner acceptance and dashboard refresh
Owner reported M5 works and has been verified on 2026-12-01; independent browser/CI logs for acceptance were not supplied. Owner approved MEE6-inspired layout mockup with official four-quadrant chromatic logo. The dashboard now uses separate personal and manageable-server workspaces, authenticated Discord avatars and server icons with fallbacks, searchable server dropdowns, navigation/search for real settings, responsive horizontal cards, and purple accents per mockup while retaining cream light mode. Personal and server settings/data are fetched only for their own workspace. Existing M4/M5 server actions, consent, quotas, credentials and authorization are retained. General/context/limits save together via one form; role, key and deletion actions remain independent. No placeholder notifications, modules, premium features or new infrastructure. No stored secret is exposed for viewing or copying. Owner-provided logo cropped to the square mark for display; matching existing SVG favicon retained. Dashboard refresh requires local build and browser smoke testing; M6 not started.

## M6 planning record
Detailed M6 plan prepared following owner feedback on the dashboard. Planning only: no code, schema, deployments, hosting purchases or public access changes made. Dashboard owner feedback is positive; full independent CI/browser evidence remains outstanding. Hosting choice, domain, launch policy text and public release require owner approval.

## M6 approval and provider expansion (2026-12-01)
Owner approved the M6 plan and requested support for Gemini, Claude and other provider credentials, including additional fields when required. Repository inspection confirms current inference, credential validation, database provider constraint and admission model allowlist are OpenAI-only. M6.P added before public launch. This commit updates planning only; no adapter, schema, credentials, deployment or public-mode changes have been made. Direct OpenAI/Claude/Gemini are required; other integrations are evaluated and enabled only after verification.

## M6 implementation and verification record (2026-12-01)
Source commits include 888a28a (provider schema), 5b18853 (native adapters and modes), 0073639 (provider dashboard), 0c348a3 (SQL tests), 4d5d5bf (sessions), 9f0c238 (service switch and Gemini refresh), 8d37301 (release docs/security headers/CI). Current implementation: direct OpenAI, Claude, Gemini; fixed audited-candidate model catalog intersected with live provider discovery on explicit save/check, optional Claude workspace field, provider-scoped encrypted credentials/history, provider/model usage and administrator-approved alternatives. Existing OpenAI credentials/memory remain backwards-compatible; old M5 admission temporarily restricted to OpenAI until coordinated cutover. Additional adapters and dynamic unrestricted catalog/cache are not implemented. Gemini candidates refreshed to 3.5 Flash-Lite and 3.8 Flash using current official model/thinking docs; live model/key tests still mandatory. No arbitrary endpoints.

Applied remote migrations 20261201222119_m6_direct_providers, 20261201222455_m6_dashboard_sessions, 20261201222616_m6_service_gate_catalog. Foundation filename aligned to remote history. Rollback-only M6 SQL tests passed after catalog refresh (provider isolation, allowlist, attribution, account deletion preventing stale memory writes, legacy guard, uninstall and ACL). Separate session revocation and kill-switch SQL checks passed; switch restored true. Latest Supabase security advisor reports only 10 intentionally service-only RLS INFO findings; prior rls_auto_enable warnings resolved. No independent live provider credentials used. No existing user credentials changed.

M6.1 partial: license, README, pinned Next 16.4.5 per November security release, CI requires npm ci; lockfile not generated because sandbox cannot resolve GitHub/npm, checkout failure remains unresolved. Owner must run npm install and commit generated lockfile; run audit and build. M6.2 partial: server-side hashed session revocation, account deletion with ledger retention, uninstall handler, baseline CSP/security headers, emergency service gate, secret scan and regression tests; full audit, nonce CSP, rotation/restore, in-flight revocation and historical secret scan pending. M6.3 implemented in source (preview/beta/public, no public activation, bounded ingress and graceful shutdown), multi-guild live test pending. M6.4 implemented in source (invite, setup status, provider forms, confirmations/save feedback), accessibility/browser tests pending. M6.5 draft docs/license/privacy/terms routes added; operator contact/legal review and notices pending. M6.6 source Docker/readiness/restart/logging and deployment guide added; lockfile, Docker verification, hosting selection, backups/restore, DNS/HTTPS/OAuth and deployment remain pending. M6.7–M6.8 not completed; no live beta or release. M6.P direct adapters and provider policy/storage are implemented in source; discovery is intentionally conservative, actual keys and billing/usage bounds require live validation. No paid infrastructure, public invite rollout, billing or DPT changes. See docs/m6-release.md. Do not mark M6 accepted or public-ready until all release gates pass.
