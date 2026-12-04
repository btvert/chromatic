# Terms of Service and acceptable use

Last revised: December 3, 2026

Release-preview draft — operator identity, jurisdiction, final eligibility rules, assent process and legal review must be confirmed before public launch. This is not the final public-service agreement.

## 1. Scope of the service

Chromatic is an independent open-source Discord AI assistant. These draft terms describe the official hosted bot, dashboard and related hosted services (the Service). They do not govern independently operated instances. Chromatic is not affiliated with or endorsed by Discord, OpenAI or Anthropic.

The Service connects authorized Discord requests to supported AI APIs using credentials supplied by a member or a server administrator (bring your own key, or BYOK). The hosted release preview is restricted to approved testers. Installing the bot or signing in does not guarantee inference access. Chromatic is not currently charging subscription fees or funding inference.

## 2. Eligibility and account authority

Use the Service only if you meet applicable age, location, legal capacity and other eligibility requirements of Discord, your chosen AI provider and applicable law. You must have permission to act for any organization or Discord server you configure. Do not misrepresent your identity or authority.

Provider eligibility may be narrower than Discord eligibility. Review the selected provider's age, account, regional and usage requirements before using the Service. Availability of a provider does not establish eligibility for every user or deployment.

Age assurance uses k-ID in a live verification environment and separate restricted development testing. Access may be limited during beta. Use synthetic details in the test flow only; live verification uses your own accurate information and k-ID's notices. Do not submit another person's information. Test records never grant live privileges. During beta, live chat and memory permissions are checked for linked accounts, and verified adults may use the private age-restricted Discord command subject to mandatory safety rules. Public release, live eligibility requirements and parental authorization remain subject to final review.

## 3. API credentials and authorization

Supply only credentials that you are authorized to use for this integration and whose account terms permit the intended use. Do not sell, transfer, steal or disclose keys or use another person's account without authorization. Enter credentials only through the authenticated dashboard, never in Discord chat or public issues.

By saving a credential and enabling its permitted use, you authorize Chromatic to submit authorized requests to that provider with the credential, including the applicable prompt, instructions and selected context. You remain responsible for account permissions and for revoking or rotating compromised keys at the provider. Removing a saved key from Chromatic does not revoke it with the provider or recall an already dispatched request.

## 4. Personal and server funding

Personal funding uses the requesting member's authorized provider credential. Server funding uses the credential configured for that server. A server administrator must have authority from the account owner to enable shared server funding and must configure permitted channels, roles, models and limits appropriate to the account.

A request must satisfy applicable server policies and limits regardless of the funding source. Chromatic does not intentionally substitute another payer's credential when a request fails. Review the selected funding source and server defaults before invoking the bot. Account owners should monitor usage and maintain separate provider-side budgets and restrictions where available.

## 5. Provider charges, estimates and failed requests

Provider API usage may incur charges, even while the Chromatic hosted service is free. Charges, taxes, credits, pricing tiers, subscriptions, invoices and refunds associated with your API account are governed by your agreement with the provider. A consumer AI subscription does not necessarily include API access or credits. Chromatic does not collect those provider charges or issue provider refunds.

Usage counters, estimates, quotas and dashboards are operational controls, not invoices or guaranteed monetary spending caps. Providers may count input, output, cached, reasoning or other billable units differently. Estimates can be delayed or incomplete. Provider billing records determine actual charges under the applicable provider agreement.

A request may be accepted and processed upstream even if Discord delivery fails, the Service times out, the response is interrupted or the user no longer receives the result. Failed, partial, cancelled or repeated requests may therefore incur provider charges. Disabling access or deleting a credential cannot undo charges for requests already submitted. Review unexpected charges with your provider and report suspected Chromatic defects privately.

## 6. Third-party services and availability

Discord, AI providers and hosting dependencies operate under separate terms and privacy practices. You must comply with the applicable agreements, usage restrictions and policies for the services you use. Links below are provided for reference; they do not replace your own account agreement.

Models, prices, supported regions, API access, availability, rate limits and safety policies can change independently of Chromatic. The Service may remove or restrict a provider or model for technical, legal, safety or commercial reasons. Do not rely on continuous availability of any particular model.

## 7. Prompts, generated output and responsibility

Submit only content you have permission to share with Discord, Chromatic and the selected provider. Do not expose secrets, private messages, personal data or confidential third-party material without an appropriate basis and authorization. You retain any rights you already hold in your inputs; rights in generated content depend on applicable law and provider terms. Chromatic needs permission to process and transmit inputs and results to perform the requested service, not an ownership transfer.

AI output may be incorrect, incomplete, biased, harmful or similar to another person's content. Check facts, citations, code and rights before use or publication. Do not treat generated output as a substitute for qualified professional advice or use the Service as the sole basis for safety-critical or consequential decisions. You are responsible for how you use and distribute output.

## 8. Privacy, memory and administrative controls

Read the companion Privacy Notice for the data processed, optional encrypted conversation memory, retention, deletion and external sharing. Prompts and selected context leave Chromatic for the selected provider. Discord replies are visible according to channel permissions. Turning off Chromatic memory does not prevent Discord or a provider from retaining data under its own policies.

Server administrators must inform members about the bot's operation and applicable server policies, respect member privacy, restrict access appropriately and obtain necessary permissions. Conversation-memory clearing and persistent system instructions are separate controls. Members may manage personal credentials and memory independently of administrator settings.

## 9. Acceptable use

Do not use the Service to violate law, third-party rights or applicable provider or Discord rules. Prohibited conduct includes credential theft, unauthorized access, fraud, phishing, malware distribution, harassment, exploitation, illegal sexual content, threats, spam, impersonation and privacy violations.

Do not bypass quotas, role/channel restrictions, safety measures or access controls; disrupt the Service; automate abusive traffic; or attempt to access another user's or server's data. Responsible vulnerability research should follow the repository security policy and must not expose real user data or disrupt production. Open-source inspection and lawful independent use remain permitted under the software license.

Mandatory hosted safety checks use OpenAI to classify AI prompts, server instructions, selected conversation context and generated text, including requests funded through Anthropic. Users must explicitly authorize this processing before inference and may withdraw authorization with /consent accept:false. Server managers cannot disable the checks. Automated checks can make mistakes; contact support@chromatic.bot to report errors or appeal restrictions. Inference is unavailable if safety checks fail. A response withheld after inference may still incur provider charges.

## 10. Service changes and enforcement

The hosted preview is provided on an as-available basis. Maintenance, outages, rate limits, provider errors, capacity limits and emergency controls may interrupt access. Chromatic may limit, suspend or terminate hosted access when reasonably necessary to protect users, comply with law or provider requirements, address abuse or secure infrastructure.

Where practicable and legally required, notice and a way to raise a concern will be provided. You may stop using the Service, remove the bot if authorized, delete saved credentials and use the available personal account and memory deletion controls. Some operational records and backups may remain temporarily as described in the Privacy Notice; external copies and prior provider charges are unaffected.

## 11. Disclaimers and limitations

To the extent permitted by applicable law, the hosted Service is provided without implied warranties of merchantability, fitness for a particular purpose or non-infringement. Chromatic does not guarantee uninterrupted service, error-free processing, exact usage estimates or accurate AI output.

To the extent permitted by law, Chromatic will not be responsible for indirect or consequential losses arising from use or unavailability of the Service, including lost profits or lost data. This does not exclude liability or remedies that cannot lawfully be excluded, including mandatory consumer protections. Nothing in these draft terms removes rights or remedies available under applicable law or determines responsibility for a specific incident in advance.

## 12. Open-source software and self-hosting

The software is licensed under AGPL-3.0-only. These hosted-service terms concern access to the official hosted instance and do not restrict rights granted by the license, including lawful copying, modification, redistribution and self-hosting under its conditions. The license text governs the software and is available in the public repository.

Independent operators are responsible for their own infrastructure, credentials, provider agreements, privacy notices and compliance. The official hosted service does not guarantee support, availability or security for third-party deployments.

## 13. Policy changes, contact and review

This document is a release-preview draft, last revised on the date shown above. Material changes will need appropriate notice and any consent required by law before the final hosted agreement takes effect. No future paid service or subscription is authorized by these draft terms.

Contact support@chromatic.bot privately for support, privacy requests, abuse reports or security incidents. Do not send API keys or publish private prompts, transcripts or personal details. Non-sensitive feedback may be submitted to the public repository. Operator identity and jurisdiction still require confirmation before public access. No mandatory arbitration, exclusive venue or fixed liability cap is specified at this draft stage.

## Related policies and references

- [Discord Terms of Service](https://discord.com/terms)
- [Discord Community Guidelines](https://discord.com/guidelines)
- [OpenAI API agreement](https://openai.com/policies/services-agreement/)
- [Anthropic legal center](https://www.anthropic.com/legal)
- [Chromatic source and license](https://github.com/chromatic-bots/chromatic/blob/main/LICENSE)
- [Security reporting instructions](https://github.com/chromatic-bots/chromatic/blob/main/SECURITY.md)

See the companion [Privacy Notice](privacy.md).
