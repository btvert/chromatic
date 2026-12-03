# Privacy Notice

Last revised: December 3, 2026

Release-preview draft — operator identity, private contact, jurisdiction, final eligibility rules, assent process and legal review must be confirmed before public launch. This is not the final public-service agreement.

## 1. Identity and authorization

Chromatic is a Discord AI assistant using credentials supplied by users or server administrators. When you sign in, it uses Discord account identity, profile and guild membership/permissions to authenticate and authorize dashboard actions. Sessions use encrypted cookies and expiring server-side session records.

## 2. API credentials

Provider credentials are encrypted at rest and used to submit authorized requests to the selected provider; they are not returned to the browser after storage. Remove stored keys in the dashboard and revoke compromised keys directly with the provider. Deleting a stored key cannot recall an already dispatched request.

## 3. Prompts and third-party processing

Prompts, system instructions and selected context are sent to the chosen AI provider. By default Chromatic does not retain prompt or response content as conversation history. Discord replies are visible to people with channel access. Providers and Discord have separate privacy, retention and data-use rules; disabling Chromatic memory does not disable external processing.

Provider account type can affect data use. For example, unpaid Gemini API access may involve product improvement and human review. Do not submit personal, sensitive or confidential content to unpaid Gemini services. Review the selected provider's rules and account settings before sending data. Do not submit third-party confidential information without authorization.

## 4. Optional conversation memory

Where a server enables memory and a member opts in, up to five recent exchanges per server/channel/member/funding/provider scope are encrypted and expire after 24 hours. Physical cleanup runs while the bot is online; backups may retain data longer. Members can opt out or clear their conversation memory through available dashboard and Discord controls. Server administrators can clear server memory but cannot browse member transcripts through the dashboard. Clearing conversation memory does not erase separately saved system instructions.

## 5. Operational records

Operational metadata includes Discord identifiers, model, provider, token counts, funding, request outcome and latency. It is retained for approximately 30 days, subject to bounded cleanup and backup schedules, to enforce quotas and support usage reporting. Usage records are not provider invoices and may be incomplete when a request fails.

## 6. Account and data deletion

Account deletion removes personal credentials, preferences, stored memory and sessions; recent operational records remain temporarily for quota integrity. Deletion from Chromatic does not delete Discord messages, provider records or copies retained by others. Backup retention and recovery procedures are still subject to operator verification before public launch.

## 7. Contact and policy status

Report privacy or security issues privately through the repository's security reporting feature if enabled; do not include secrets or transcripts in public issues. The operator identity, verified private privacy contact, applicable jurisdiction and actual backup retention must be confirmed before public launch. Read the companion Terms of Service for hosted access, provider charges and acceptable use.

## Related policies and references

- [Discord Terms of Service](https://discord.com/terms)
- [Discord Community Guidelines](https://discord.com/guidelines)
- [OpenAI API agreement](https://openai.com/policies/services-agreement/)
- [Anthropic legal center](https://www.anthropic.com/legal)
- [Gemini API additional terms](https://ai.google.dev/gemini-api/terms)
- [Security reporting instructions](https://github.com/chromatic-bots/chromatic/blob/main/SECURITY.md)

See the companion [Terms of Service](terms.md).
