# Chromatic Discord command reference (M6.5)

Chromatic is an AI access service, not a source of free provider credits. API keys belong in the authenticated dashboard, never a Discord message, command, or modal. Provider requests may incur charges. Hosted preview and beta restrictions still apply. All commands are server-only.

## Getting started

1. Invite from https://chromatic.bot using the bot and applications.commands scopes. Chromatic does not require Administrator or Manage Server for the bot itself.
2. A server manager runs /setup for a resumable interactive setup wizard. Choose funding, credentials, default model, channels, roles, memory, threads, limits and explicit enablement in the menu, or use /config directly. For server-funded requests, add and verify a provider key on the website first. Use /config enable when ready.
3. Members using personal funding configure their own provider keys on the website. Use /models to see which allowed models have compatible configured credentials.
4. Run /ask with an explicit funding source if needed. Use /diagnose if setup fails. The server's restrictions always apply; funding is never silently switched.

## General

| Command | Description |
| --- | --- |
| /help | Interactive, categorized guide with dashboard, support, invite, source and privacy links. |
| /setup | Server manager's interactive setup wizard with native channel/role selectors, saved steps, credential links and readiness checks. |
| /ping | Discord gateway heartbeat latency. |
| /status | Server configuration and release mode. |
| /about | Product, license, and links. |
| /invite | Installation link. |
| /support | Official support invite when configured; otherwise public GitHub issues. Private contact: support@chromatic.bot. Never share secrets or private prompts. |
| /dashboard | Secure website link. |
| /privacy | Data handling, privacy and terms links. |

## Safety and authorization

Run `/consent` to review the disclosure, `/consent accept:true` to authorize OpenAI safety classification and selected-provider inference, or `/consent accept:false` to withdraw and clear saved conversation history. All AI entry points require authorization. Input, server instructions, context and generated text are screened, including Claude requests and private responses. `/report` explains how to privately report abuse or appeal at support@chromatic.bot. Safety outages block inference/delivery; withheld outputs may incur provider charges.

## AI and personal account

| Command | Description |
| --- | --- |
| /ask prompt [funding] [model] [private] | Ask the selected AI. Funding/model autocomplete follows server policy. Private:true makes the response ephemeral and skips reading and writing saved conversation memory; prompts still go to the chosen provider. |
| /models | Models compatible with configured provider metadata, filtered by permitted funding, channel and role. Not a live provider test. |
| /memory mode:on | Opt in if the server allows memory. |
| /memory mode:off | Opt out and delete your saved server history. |
| /memory mode:status | Show server permission and your own opt-in. |
| /memory mode:clear | Clear your server history without changing opt-in. |
| /reset | Clear your history in this channel or actual thread, without deleting Discord messages. |
| /profile | Your funding preference and configured provider names. |
| /keys | Configured provider names and secure credential-management link. |
| /preferences funding | Personal, server, or server default; applies across servers, subject to each server's policy. |
| /usage [scope] [days] | Own aggregate usage by default, or server totals for a current server manager. 1, 7 or 30 days. Estimates and unknown records are not provider invoices. |

Mentions and custom prefix prompts also work where configured and supported by Discord intents. Use slash commands as the primary interface. Memory is opt-in, up to five exchanges per conversation/user/payer/provider scope, expiring after 24 hours. Private replies are not end-to-end private from Discord or the selected provider; no saved conversation context is used.

## Server management

Manage Server or Administrator is required at execution; Discord command defaults also hide admin commands where supported. All configuration commands use server-scoped settings and the same quota and authorization database as the dashboard.

| Command | Description |
| --- | --- |
| /config view | Read current configuration summary. |
| /config enable, /config disable | Toggle inference. Enabling checks model, channels, roles and default funding; server default requires a configured server key. |
| /config channel action:add/remove/list [channel] | Manage allowed text/announcement parent channels. Removing the last allowed channel disables inference. |
| /config role action:allow/deny/remove/list [role] [rpm] | Manage role policies and optional request limits; deny overrides allow. |
| /config model action:default/add/remove/list [model] | Default model and allowed alternatives. |
| /config funding allowed default | Set both payer restrictions and default together. |
| /config prefix value | Change prefix; actual prefix availability depends on runtime/intents. |
| /config memory enabled | Allow members to opt in; disabling deletes saved server history. |
| /config instructions [value] [confirm] | Replace or clear persistent server instructions with confirmation. |
| /config limits limit value | Update one bounded usage or context limit. |
| /config threads mode | Channel only, channel and threads, or threads only. Applies to selected parents, not every channel. |
| /config clear-memory confirm:true | Delete saved server conversation history without changing instructions or opt-in. |
| /diagnose | Check setup, channel, role, funding and bot permissions; does not call AI. |
| /usage scope:server [days] | Aggregate server usage, restricted to current server managers. |

For threads, grant View Channel, Read Message History, and Send Messages in Threads where needed. The bot does not create threads, join private threads automatically, bypass channel membership, or require Manage Threads. Parent policy authorization is separate from actual thread memory scope. Discord membership/permission changes may prevent delivery. Re-invite or grant Send Messages in Threads on existing installations. No broader permissions are requested.

## Review and limitations

This reference describes source in M6.5, not proof that the VPS has deployed it. Apply the additive M6.5 migration in isolated staging, run SQL smoke tests, stop old bot processes, then deploy the new runtime. Before public listing, verify every command in live Discord, test a separate server and multiple members, configure the official support link, complete the provider/content-safety/legal gates, and arrange an authorized BYOK reviewer test path with Top.gg. No public credentials or unrestricted test credits. See [Top.gg guidelines](https://support.top.gg/hc/en-us/articles/23146912808988-Discord-Bot-Guidelines).

Advanced analytics, credential editing, private account deletion and future billing remain website operations. The setup wizard is resumable from persisted settings, not a separate draft transaction. Each selection saves immediately; enablement requires explicit confirmation. A conservative credential-pattern guard blocks likely API keys in prompts and outputs, but independent semantic content moderation and provider eligibility controls remain open. No billing or paid inference enabled.

## M6.7 test foundation

See [age assurance operations](age-assurance.md). /verify opens a restricted Kai test age gate; test results cannot unlock adult privileges. /config visibility mode:public|private|private-only and the dashboard control delivery. Default youth instructions are enforced in admission; full teen semantic classification, live permission and parental consent enforcement, automatic adult private routing activation, and legal review remain outstanding. Public runtime is blocked pending these gates. Production migration and live tests pending.

### M6.11.1
/verify opens production age assurance; /verify/live redirects there. /ask-adult stays age-restricted and ephemeral. /config limits limit:response_char_limit value:4000 configures the total response character budget (2,000–10,000, default 2,000), including the footer. The provider output token limit is separate. Long answers may be shortened and messages are split at natural boundaries where practical; code blocks crossing message boundaries may not render as a single block.
