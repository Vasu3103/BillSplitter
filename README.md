# BillSplitter

An Angular + Spring Boot + PostgreSQL app for shared expenses.

Authentication, groups, four expense split methods, balances and repayments are implemented. Create a group,
invite registered friends, record bills, select the payer/participants and review
exact shares in a paginated history. See group balances, contributing bills and
dashboard totals, record repayments for recipient confirmation, review transfer
suggestions and follow group activity. Steps 1–5 form the core MVP. Step 6 adds
creator/owner edits and voids, revision history, stale-edit detection, exact,
percentage and weighted splits, and activity filters.

## Run locally

Start PostgreSQL and open two PowerShell terminals.

Backend (from `bill-splitter-backend`):

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' spring-boot:run
```

Frontend (from `bill-splitter-frontend`):

```powershell
npm.cmd install
npm.cmd start
```

Open http://localhost:4200. Register or log in, then use the workspace navigation.
See the [backend setup](bill-splitter-backend/README.md) for secrets, fresh database
setup, and legacy adoption; see the [frontend guide](bill-splitter-frontend/README.md)
for routes and UI checks.

## How the foundation works

Angular guards check session expiry before entering each protected page. The
layout fetches the profile once and handles loading and retryable errors. The
existing interceptor attaches a token to protected API calls. Spring verifies
the token and returns account DTOs. Before JPA starts, Flyway applies pending
migrations and Hibernate validates the resulting schema.

The backend keeps the existing authentication packages and places feature code in
`groups`, `expenses` and `settlements`.
Angular adds pages under `features`, infrastructure under `core`, and reusable UI
under `shared`. See [SETTLEMENTS.md](SETTLEMENTS.md), [BALANCES.md](BALANCES.md), [GROUPS.md](GROUPS.md) and [EXPENSES.md](EXPENSES.md) for demos,
permission rules, decimal arithmetic and safe submission retries.

## Verification

Step 6 checks: 67 Angular tests, production build, 47 backend HTTP checks
(8 authentication, 10 groups, 29 financial checks), and 44 PostgreSQL checks.
Checks cover access before/after invitation acceptance, outsider denial, owner
permissions, concurrent acceptance, historical memberships, transfer/archival,
validation, precise shares, retry/concurrency, pagination, departure balances,
confirmed-only repayments, recipient permissions, activity, suggestions, fresh
migrations, legacy preservation, V3/V4/V5 upgrades and migrated login. Step 6 also
checks all split rules, immutable revisions, edit concurrency/retries, void
exclusions, unchanged confirmed repayments and activity filters.

The development database was backed up and migrated to V6. Every existing user,
group, membership, invitation, pre-V6 expense/share field and repayment is
preserved, and normal startup passes.
Step 1 browser checks verified the five workspace routes. Step 2's headless Edge
walkthrough uses real API calls against an isolated PostgreSQL schema and covers
creation, invitations, accept/decline, reload, rename, transfer, leave, and archive.
Owner/member layouts pass at 320, 375, 760, and 1280px. Temporary test records are
removed afterward. Step 3's browser walkthrough covers three-member expenses,
900/3 and 100/3, a lost successful response retried without duplication, reload,
pagination, authorization, archive history and all four layout widths. Backup
archives and local configuration are ignored by Git.
Step 4's browser walkthrough verifies group balances, member explanations,
cross-group dashboard totals, offset bills, explanation pagination and archived
obligations at all four widths. Step 5 verifies sender entry, lost-response retry,
recipient confirmation/rejection, exact balance changes, repayment explanations,
pending warnings, activity pagination/reload, outsider denial and responsive
repayment/confirmation/activity views. Keep backups and local settings private.

Step 6's browser walkthrough covers corrections with a lost-response retry,
stale edits and explicit reload, immutable revision snapshots, void confirmation,
repayment-driven balance reversal, percentage/weighted entry and filtered activity
at all four widths. See [EXPENSE_REVISIONS.md](EXPENSE_REVISIONS.md).

Next: Step 7, private personal expenses and analytics. See [SETTLEMENTS.md](SETTLEMENTS.md), [BALANCES.md](BALANCES.md), [EXPENSES.md](EXPENSES.md), [GROUPS.md](GROUPS.md),
[PROJECT_ROADMAP.md](PROJECT_ROADMAP.md) and [AUTHENTICATION.md](AUTHENTICATION.md).
