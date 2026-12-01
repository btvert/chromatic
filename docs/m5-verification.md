# M5 local verification

Stop the M4 bot before starting M5. The remote migration has disabled the old admission RPC. Pull main, install, and generate a separate memory key:

    node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"

Copy the output privately into MEMORY_KEY_V1 in root .env; do not commit or paste it into Discord. Preserve this key across restarts; losing it makes saved turns unreadable. No dashboard environment change needed.

    npm run typecheck
    npm test
    npm run build
    npm run dev -w @chromatic/dashboard
    npm run start -w @chromatic/bot

Run bot and dashboard in separate terminals. Use the existing test guild/user. SQL migration already applied; do not reapply. Verify:

1. Memory off: ask a fact and then a follow-up after cooldown. No stored conversation context should be used.
2. Enable guild memory in dashboard, opt in via /memory mode:On, ask a unique test fact, then recall it after cooldown. Try slash, mention and prefix.
3. Switch to another allowed channel and switch payer with /ask funding. Previous scope must not be recalled.
4. /reset clears current channel history for both payers. /memory mode:Off clears server history; guild disable and dashboard clear also remove history. These actions do not remove Discord messages or provider copies.
5. Set personal-only, then explicitly choose server funding; expect rejection. Reverse the test. Do not switch API keys automatically.
6. Try a missing key and a denied channel/role; expect safe rejection. Test cooldown and output limits.
7. Check 24h, 7d, 30d usage and payer splits; provider-reported counts vs reserved/unknown are separate. Server remaining quota is server-wide, not a personal cross-guild allowance.
8. Restart bot with the same memory key; enabled context persists until expiration or reset. Check dashboard dark/light and role picker.
9. For SQL regressions, run tests/m5.sql as postgres in the SQL editor on a quiet test project (fixtures rollback). Never use real secrets or transcripts in tests.

Cleanup runs each minute while the bot is online; expired rows are excluded from reads even if bot is offline. Metadata retention is 30 days, subject to bounded physical cleanup and backups. Provider storage is requested off; provider retention policies may differ. Public bot replies remain public. The M4 test-user restriction is unchanged. M6 should resolve the prior advisor warning, verify backups/retention and full security/production readiness.

If personal opt-in reports memory is unavailable, first select the test server under Manage servers, enable **Allow members to opt in to memory** under Context and funding, and click **Save server settings**. Then opt in under Personal account. Guild memory remains disabled by default. The dashboard displays a normal status message rather than throwing an error for a disabled guild.
