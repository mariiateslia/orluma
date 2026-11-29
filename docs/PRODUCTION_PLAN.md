# Free-first open-source launch

## Product direction

Orluma is an MIT-licensed self-hosted workspace for small teams. The project does not charge per seat or operate a permanent hosted SaaS as part of this release. Each team chooses whether to run the app locally or host its own shared instance. Infrastructure, real email delivery and off-site backups can cost money and remain the operator’s responsibility.

The static product landing page and self-hosting guide publish from `site/` through GitHub Actions at `https://mariiateslia.github.io/orluma/`. Primary calls to action lead to the public source repository and setup guide. The personal hosted preview is not presented as a durable service.

## Current product scope

- Projects, tasks, shared documents, budgets, spend requests, approvals and expense records.
- CSV import of completed expenses, reviewed and mapped by the user. No connected bank, automatic sync, Plaid, payouts, cards or money movement.
- PostgreSQL, in-app authentication and email delivery configurable for each installation.
- Docker Compose for local development, PostgreSQL and local Mailpit. No paid accounts are needed for the local workflow.

## Static site

GitHub Pages serves only product information. It has no backend, account system, analytics, beta data or application API. It uses relative asset links so it works from the `/orluma/` project path. `.github/workflows/pages.yml` checks the static files and publishes the `site/` artifact. Application checks remain in `.github/workflows/ci.yml`.

## Current hosted preview and data protection

The existing Orluma beta uses a temporary free Render PostgreSQL database scheduled to expire on **December 23, 2026**. It is a preview, not the supported hosting model, and no paid upgrade is automatic. Before expiration, an owner must download a protected workspace export through the authenticated Orluma Settings page and store it outside the public repository. The export contains workspace records and member names/emails but excludes login credentials and authentication records. It is useful for retaining project, task, document and finance data; it is not a full database backup and cannot restore sign-in accounts or sessions.

The public repository must not contain the beta export, user records, service credentials, authentication secrets or production connection strings. The export should be stored in a private location with access limited to the owner. If a full backup is required, use the existing `pg_dump` backup procedure while the database is still available, and protect both the dump and `AUTH_SECRET` separately. Free preview infrastructure must not be upgraded automatically.

## Next operating steps

1. Complete CSV parser, API, duplicate-protection and role tests.
2. Keep Docker Compose local setup and the self-hosting documentation aligned with tested setup behavior.
3. Protectively export the current hosted beta before December 23. Confirm the private file exists and contains no bank credentials; do not commit it.
4. Merge the source and landing page only after application CI and responsive/accessibility review pass.
5. Enable GitHub Pages using GitHub Actions and confirm the `/orluma/` deployment.
6. Invite self-hosters to report installation problems. Decide separately whether a permanent hosted service is worth the infrastructure, email, support and backup cost.

## Responsibility and limits

MIT grants rights to use, modify and distribute the code. It does not include hosting, support, uptime, independent security review, backups or email delivery. Orluma currently uses a process-local event bus and supports one app replica. Operators are responsible for PostgreSQL access, strong secrets, retention, backup recovery, monitoring and incident handling.
