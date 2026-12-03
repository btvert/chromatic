# Contributing

The canonical repository is https://github.com/chromatic-bots/chromatic. Contributions are licensed AGPL-3.0-only.

## Branches and review

- `main`: stable production releases; Vercel production and the VPS track this branch.
- `dev`: integration branch for upcoming development. Fork or branch from dev using `feat/*` or `fix/*`; target dev with pull requests.
- Release through a reviewed dev-to-main pull request with passing CI and release-specific verification. Urgent `hotfix/*` branches may target main with review; merge the fix back to dev. Do not force-push shared branches or commit routine work directly to main.

Use Node 22 and npm ci with the committed lockfile. Run `npm run check:secrets`, `npm run typecheck`, `npm test`, `npm run build` and `npm audit --audit-level=high`; build the Docker image when applicable. Add regression tests for security, tenant/payer isolation and changed behavior. Submit reproducible evidence with each PR and record milestone changes in PROJECT.md.

Keep credentials out of commits, logs and public issues. Use separate development Discord application, isolated Supabase project, encryption keys and callback; never expose production secrets to previews. Do not weaken authorization, enable public inference, activate billing or provision paid services without approval. Follow SECURITY.md for vulnerability disclosure. Platform expansions require independent authorization/data-handling checks; do not assume a Discord behavior is valid on Slack or other platforms.
