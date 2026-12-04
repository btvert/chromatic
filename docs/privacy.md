# Privacy Notice

Last revised: December 3, 2026

Release-preview draft — operator identity, jurisdiction, final eligibility rules, assent process and legal review must be confirmed before public launch. This is not the final public-service agreement.

## 1. Identity and authorization

Chromatic is a Discord AI assistant using credentials supplied by users or server administrators. When you sign in, it uses Discord account identity, profile and guild membership/permissions to authenticate and authorize dashboard actions. Sessions use encrypted cookies and expiring server-side session records.

Signed-in eligible accounts may use live k-ID age assurance; development testing is separate. Chromatic exchanges a one-time claim on its server and stores account-associated session or challenge references, coarse permission and adult-proof booleans, and last checked timestamp. We do not store the supplied date of birth, identity documents, facial images or guardian email. k-ID processes its own inputs under its policies. Test records are removed from Chromatic upon account deletion; this does not erase external test provider records. Live verification requires operator enablement; access may be restricted during beta. The bot rechecks linked live session permissions before inference and delivery; no identity details are sent to Discord.

## 2. API credentials

Provider credentials are encrypted at rest and used to submit authorized requests to the selected provider; they are not returned to the browser after storage. Remove stored keys in the dashboard and revoke compromised keys directly with the provider. Deleting a stored key cannot recall an already dispatched request.

## 3. Prompts and third-party processing

Prompts, system instructions and selected context are sent to the chosen AI provider. By default Chromatic does not retain prompt or response content as conversation history. Discord replies are visible to people with channel access. Providers and Discord have separate privacy, retention and data-use rules; disabling Chromatic memory does not disable external processing.

Provider account type can affect data use. Review the selected provider's privacy rules, retention and account settings before sending data. Do not submit confidential or third-party personal information without appropriate authorization.

Mandatory text safety classification sends explicitly invoked AI prompts, server instructions, selected conversation context and generated responses to OpenAI even when Anthropic is the selected inference provider. The operator's separate moderation credential is used; Discord user IDs, server IDs and BYOK credentials are not included in moderation requests. Do not include personal or confidential information in prompts. Review /consent before using inference; withdrawing authorization blocks future inference and clears saved conversation history, but does not recall external processing or charges.

Chromatic records blocked or unavailable safety checks using request identifiers, stage, action, category labels and timestamps, not raw prompts, responses or classifier scores. These records are subject to a 30-day cleanup window. Consent records are retained until withdrawn or account deletion. Operator suspension records retain the affected account or server identifier until lifted or expired, to prevent abuse; contact support@chromatic.bot for review.

## 4. Optional conversation memory

Where a server enables memory and a member opts in, up to five recent exchanges per server/channel/member/funding/provider scope are encrypted and expire after 24 hours. Physical cleanup runs while the bot is online; backups may retain data longer. Members can opt out or clear their conversation memory through available dashboard and Discord controls. Server administrators can clear server memory but cannot browse member transcripts through the dashboard. Clearing conversation memory does not erase separately saved system instructions.

## 5. Operational records

Operational metadata includes Discord identifiers, model, provider, token counts, funding, request outcome and latency. It is retained for approximately 30 days, subject to bounded cleanup and backup schedules, to enforce quotas and support usage reporting. Usage records are not provider invoices and may be incomplete when a request fails.

## 6. Account and data deletion

Account deletion removes personal credentials, preferences, stored memory and sessions; recent operational records remain temporarily for quota integrity. Live age assurance uses k-ID, including its web bot check, and Chromatic stores only a session or challenge reference, coarse adult-proof and permission flags, and check time. k-ID handles verification details under its own notices. Removing live verification or deleting the Chromatic account requests deletion of the linked live k-ID session; unresolved challenges or provider failures may require support to complete deletion. Test and live records are separate; test session detachment does not delete the external test session. Live permissions are enforced in beta; adults may use the age-restricted private command when eligible. Deletion from Chromatic does not delete Discord messages, provider records or copies retained by others. Backup retention and recovery procedures are still subject to operator verification before public launch.

## 7. Contact and policy status

Contact support@chromatic.bot privately for privacy requests, security concerns or abuse reports. Do not send credentials or publish private transcripts. The operator identity, applicable jurisdiction and actual backup retention must be confirmed before public launch. Read the companion Terms of Service for hosted access, provider charges and acceptable use.

## Related policies and references

- [Discord Terms of Service](https://discord.com/terms)
- [Discord Community Guidelines](https://discord.com/guidelines)
- [OpenAI API agreement](https://openai.com/policies/services-agreement/)
- [Anthropic legal center](https://www.anthropic.com/legal)
- [Security reporting instructions](https://github.com/chromatic-bots/chromatic/blob/main/SECURITY.md)

See the companion [Terms of Service](terms.md).
