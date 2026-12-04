# Hosted moderation operations

Configure CHROMATIC_MODERATION_API_KEY only in the bot VPS environment. Use a dedicated OpenAI project/service account; restrict key permissions to POST /v1/moderations when available and restrict models/project limits. No user credential funds classification. Never log the key or prompt/response text. The text-only classifier checks explicit prompts, server instructions, selected history and output before delivery. A flag or malformed response fails closed. It is a conservative signal, not a complete Discord policy classifier; legitimate sensitive discussion can be blocked. Do not forward known illegal material or attachments to the classifier. No images or files are accepted by this implementation.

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