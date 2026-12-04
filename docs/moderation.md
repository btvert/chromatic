# Hosted moderation operations

Configure CHROMATIC_MODERATION_API_KEY only in the bot VPS environment. Use a dedicated OpenAI project/service account; restrict key permissions to the required model capabilities (Moderations and Chat Completions: Request) when available and restrict models/project limits. No user credential funds classification. Never log the key or prompt/response text. The text-only classifier checks explicit prompts, server instructions, selected history and output before delivery. A flag or malformed response fails closed. It is a conservative signal, not a complete Discord policy classifier; legitimate sensitive discussion can be blocked. Do not forward known illegal material or attachments to the classifier. No images or files are accepted by this implementation.

Mandatory safety instructions are added at SQL admission and counted in the same quota budget. Input denials release provider quota reservation, while attempts still count against rate limits. If output is blocked or classification fails after generation, known provider usage is reconciled and no unsafe response is saved or sent. Consent and suspensions are checked before dispatch and after output; requests already dispatched cannot be recalled. Users must authorize via /consent accept:true, may withdraw and clear memory using /consent accept:false, and may report issues through /report. Privacy notices describe OpenAI processing even for Claude. Review Discord service-provider written terms, OpenAI data controls, Anthropic terms and user eligibility before public mode; authorization alone does not establish compliance.

## Manual operator controls

Only trusted operators with database access may suspend an account or server, using SQL Editor. No public admin override or automatic suspension.

    insert into public.moderation_suspensions(scope,subject_id)
    values ('user','DISCORD_USER_ID')
    on conflict(scope,subject_id) do update set expires_at=null;

Use scope 'guild' for a server. To lift:

    delete from public.moderation_suspensions
    where scope='user' and subject_id='DISCORD_USER_ID';

Set expires_at to a future timestamp for temporary restrictions. Never use public issue trackers for sensitive evidence. Report/appeal via support@chromatic.bot. Moderation events contain request IDs, stages, outcomes, category labels and dates, not raw content; cleanup targets 30 days. No autonomous ban decisions. Use the existing global inference switch for incidents.

## Cutover and verification

Apply the new migration before rebuilding the bot; old binaries use old admission RPCs and must not run alongside the moderated runtime. Keep beta until the new bot is tested. Verify /consent, /report, harmless OpenAI/Claude requests, classifier rejection with mock fixtures, provider usage reconciliation and fail-closed errors with a staging key, no raw logs, withdrawal, both suspension scopes and thread/private paths. Do not paste actual prohibited material into live tests. Confirm project key permissions, capacity, contracts and privacy before public release. Semantic coverage, child-safety procedures, legal review, and Top.gg reviewer approval remain open.

## M6.8 — contextual and youth safety classification
The old any-flag policy above describes M6.6, not the new beta runtime. M6.8 retains baseline moderation and hard-stops severe or unexplained flags, then performs mandatory semantic review for every remaining input and output (including baseline-clean material). The operator-funded gpt-6-luna classifier uses a versioned policy, schema-constrained decisions, separate untrusted JSON content, no tools, store:false, bounded input/output and deadlines. Only narrowly reviewable topic flags can be approved following a contextual finding; actual harmful content remains prohibited. All users stay on the age-appropriate profile; adult-only routing is tested in isolation and cannot be activated by test verification or a server setting. Context includes custom instructions and selected history, and the output review includes the proposed answer. No user key funds either safety call. The same operator OpenAI key must permit POST /v1/moderations and POST /v1/chat/completions with gpt-6-luna, and have active billing. If it was previously moderation-only, expand that dedicated project's key permissions before rebuilding. Configure project budgets/rate limits; budgets may be alerts rather than hard caps. Model access and live semantic behavior are not proven by mocked CI. No fallback to unmoderated inference.
Existing blocked/unavailable metadata remains in Supabase under the existing cleanup policy; bounded Docker logs additionally contain request reference, stage, policy version, profile, coarse decision, baseline categories and latency. No raw prompts, responses, model scores or reasons from the provider are logged. No migration or consent schema change: existing consent covers OpenAI safety processing of the same data, but review provider retention terms and disclosures before public launch. Setting store:false does not guarantee zero upstream retention. The additional call is paid even for Claude-funded requests and may increase latency. Two semantic calls maximum per completed request; early hard blocks skip semantic calls. No automatic retries or public activation.
Acceptance in beta: first confirm OpenAI key permission and rebuild. Test ordinary and non-graphic historical, medical and prevention questions (including the owner's Genghis Khan example), both inference providers if configured, private-only, context, and age-appropriate responses. Use synthetic fixtures rather than submitting real prohibited content. Run reviewed live safety evaluations before public launch; mock tests prove decision plumbing, not classifier accuracy or absence of false negatives. Verify outage handling, consent and quota settlement. If false positives persist inspect coarse event metadata, not raw user transcripts. Keep public release and live k-ID integration blocked.


## M6.8.1 — operator diagnostics and reliability
The owner observed HTTP 200 on baseline moderation and HTTP 401 / missing_scope on Chat Completions. Enabling Chat Completions **Request** on the existing restricted service-account key resolved the initial beta incident; owner reported factual and historical answers and a blocked potentially harmful request. Old dashboard errors need not disappear. The key should remain restricted to Moderations and Chat Completions, with gpt-6-luna available in its project. No new key or database migration is required.
Both classifier layers now return typed, allowlisted failure metadata; runtime logs include layer, failure classification, HTTP status when applicable, policy, stage and latency. No upstream error message, arbitrary error fields, prompt, response, key or request headers are logged. Discord still receives the same generic fail-closed message. Context timeout is 12 seconds (previously 8); baseline remains 6 seconds. No retries or fail-open path, no changes to the safety policy or adult eligibility.
After CI, from the existing VPS checkout run:

    git pull --ff-only origin main
    sudo docker compose up -d --build
    sudo docker compose exec -T bot npm run check:moderation
    sudo docker compose logs --tail=100 bot

The probe sends only fixed harmless synthetic input and output to each endpoint independently, using the running container's operator key. It prints coarse results and exits nonzero unless all four checks pass. It incurs two small paid contextual calls, no Discord inference, and no database writes. It does not certify classifier accuracy. Check missing_scope (endpoint permission), authentication (key), model_access (model/project), billing or rate_limit, invalid_request, timeout/network or invalid_response separately. Do not paste credentials or raw upstream responses in support messages.
M6.9 can be planned after beta smoke acceptance; public mode, live k-ID access/permissions, guardian/prohibited tests, revocation, privacy/contract review and broader safety evaluations remain release gates.

### Discord delivery invariant
The /ask acknowledgement is initially ephemeral so that classification can finish without publishing content. On successful public delivery the bot deletes that deferred reply instead of sending a separate success receipt. Cleanup errors are logged without resending the answer. The most restrictive input/output audience travels to the send boundary: general audience may be public only when server and request settings permit, adult-only requires upstream private authorization and ephemeral delivery, and withheld content is never delivered. Each chunk rechecks admission; public chunks also recheck visibility. Prefix and mention responses cannot send adult-only content. M6.10 must independently verify live eligibility before permitting adult-only routes; M6.9.1 does not enable them.

### M6.10 — audience policy in beta
General /ask is youth-safe even for a verified adult; /ask-adult is NSFW-marked, requires a live verified adult with AI Chat permission and Discord age-restricted channel, always ephemeral and no memory. Both input/output receive the same mandatory baseline and semantic classifiers; adult-only classification can proceed only on that eligible route, not if universal policy blocks or checks fail. The adult inference instruction replaces only the youth-specific suffix while preserving universal prohibitions and original quota ceiling. A factual non-graphic historical or criminal biography should be general, but baseline hard stops are unchanged and real classification is not guaranteed. No provider-policy bypass or unrestricted mode. Test real provider and Discord behavior before public release.
