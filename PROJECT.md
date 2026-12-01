# chromatic — PROJECT.md

Status: M3 owner-verified; M4 implemented and database-verified; runtime verification pending | 2026-12-01 | Repository: btvert/chromatic (public)

## Mission and working agreement

chromatic is a fully open-source Discord AI bot and administration platform. Anyone may self-host it or invite the official hosted bot for free using their own provider API key (BYOK). All software functionality is free; future revenue comes from supplying inference resources, not withholding features. DPT is a separate future module, disabled at launch, and may also be fully open source. No billing or chromatic-funded inference at initial launch. Target a usable MVP as soon as possible, ideally tonight, but do not bypass security or deployment checks. Visual polish is secondary.

AGPL-3.0 is owner-approved. Full license text inclusion is pending. All source, including future billing and inference routing, may be public; production credentials, customer data and operational secrets must remain private. No paid infrastructure or monetization without owner approval.

## Launch functionality

- Invite the official Discord application using minimal permissions; support self-hosting with a separate application token.
- Discord OAuth dashboard: list manageable servers, verify server installation and current Manage Guild/administrator permission server-side on every configuration change.
- Server administrators configure provider API key, model, custom message prefix, allowed channels/roles, role-based request limits, cooldowns, input/output token limits, context length, system instructions and optional conversation memory.
- Members can configure a personal API key privately; personal credentials belong exclusively to that Discord user. Never accept keys in public messages or expose them in responses/logs.
- Slash commands and bot mentions provide alternatives to custom prefixes; prefix mode requires Message Content intent and any necessary Discord approval. Ignore bots/webhooks and avoid mention loops.
- OpenAI provider first; adapter interface for future providers. No dependency on ChatGPT consumer subscriptions.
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

M3 accepted by owner; M4 implemented, pending runtime verification and owner acceptance. M1–M6 are launch scope; M7–M8 post-launch.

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
- [ ] M4.8: Test concurrent reservations, revoked permissions, denied channels, overlapping roles and failure recovery.
- Acceptance: overlapping roles, concurrent requests, denied channels and revoked permissions tested; no unauthorized inference.

### M5 — Context and usage
- [ ] Bounded isolated conversation context, reset/delete controls, usage accounting and basic analytics.
- [ ] Explicit funding-source selection, provider errors, timeouts and safe retries.
- Acceptance: no cross-tenant context leakage; usage recorded without plaintext secrets; limits hold under concurrent load.

### M6 — Security, deployment and public launch
- [ ] Security review, tests, dependency audit, privacy/terms and self-hosting documentation.
- [ ] Deploy bot/dashboard with approved hosting, database migrations, HTTPS, monitoring, backups and rollback; configure Discord intents and OAuth redirects.
- [ ] Test invite, configuration, prompting, permissions, rate limits, deletion and restart persistence end to end.
- Acceptance: owner approves public BYOK launch; no critical unresolved security issues; DPT and billing disabled.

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
