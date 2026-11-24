# AI-powered smart expense splitter: project roadmap

## Goal and starting point

Build an Angular + Spring Boot + PostgreSQL application for shared bills,
personal expense records, repayments, spending summaries, and AI-assisted entry.
Build one complete feature through the database, API, and UI at a time so each
milestone produces something you can use and explain.

Authentication is implemented and working: registration, login, profile,
protected dashboard, logout, and expiring JWT sessions. See AUTHENTICATION.md.
Production session hardening remains part of the release milestone.

Initial assumptions: INR, one currency per group, one payer per expense,
registered users, and recorded repayments. Actual payment processing and currency
conversion are later extensions.

## Release checkpoints

- Core MVP: finish steps 1-5. Friends can create a group, split expenses,
  inspect balances, and confirm repayments.
- Expense manager: finish steps 6-8. Add personal records, analytics,
  richer split rules, and recurring reminders.
- AI edition: finish steps 9-11. Add reviewed AI drafts, receipt splitting,
  and questions grounded in recorded data.
- Portfolio release: finish step 12. Deploy, document, and demonstrate the system.

## Step 1 - Establish the application structure and database migrations

Status: complete (2026-10-04).

Implemented: shared protected layout, responsive navigation, Dashboard and Account,
explicit upcoming-feature pages for Groups/Expenses/Activity, reusable loading and
error/empty states, feature folders, dev/test configuration, Flyway adoption, and
setup/API documentation. Existing auth packages remain intact; new Spring domain
code will be organized by feature as it is added.

Verified: 22 Angular tests, production build, 8 backend HTTP auth tests, and 2
PostgreSQL migration tests. The existing database was backed up and adopted at
version 3, with every user field unchanged; subsequent normal startup passed.
Headless Edge checked all five routes at 320, 375, 760, and 1280px with no horizontal
overflow, correct active links, profile retention, logout, and protected direct
entry. Browser layout checks use a synthetic profile; real login after migration
is verified separately against PostgreSQL through Spring security.

Tasks:
- Replace the welcome-only dashboard with a reusable layout: navigation,
  dashboard, groups, expenses, activity, and account.
- Add reusable loading, empty, error, and confirmation components as needed.
- Organize new Spring code by feature: groups, expenses, settlements, analytics,
  and ai. Keep existing auth working; avoid a large preliminary refactor.
- Organize Angular into core infrastructure, shared UI, and feature folders.
- Add Flyway migrations. Plan both fresh-database creation and adoption of the
  existing users table; back up and validate existing data before baselining it.
- Use Hibernate schema validation after migrations are established.
- Add development/test configuration, project-specific READMEs, and API examples.

Learn: Angular routing/layouts, dependency injection, Spring configuration,
schema migrations, and separating development from test configuration.

Done when: a fresh database and the existing development database both start
correctly; existing login still works; navigation behaves correctly on mobile.

## Step 2 - Groups, membership, and invitations

Status: complete (2026-10-06).

Implemented: group creation/list/detail/edit/archive, owner membership, in-app
email invitations and accept/decline, active-member access checks, owner controls,
ownership transfer, leave/removal with historical rows preserved, and responsive
Angular forms with confirmation, loading, retry, and empty states. V2 already
provided the tables; no applied migrations were changed.

Verified: 34 Angular tests, production build, 18 backend HTTP tests, and 12
PostgreSQL checks. The real browser walkthrough covers two accounts forming a
group, denial for a third account, reload persistence, decline, edit, transfer,
leave, and archive. Owner/member views pass at 320, 375, 760, and 1280px. All
browser data used an isolated schema that was removed, and existing public user
records stayed unchanged. See GROUPS.md for the demo, API, and permission rules.

Step 3 adds the outstanding-balance gate for leaving/removal. Archived groups
are read-only, including their memberships, and currently have no restore action.

Tasks:
- Create expense_groups, group_members, and group_invitations.
- Create, list, view, rename, and archive groups.
- Make the creator a member with an owner role.
- Invite an existing registered user by email; show invitations inside the app.
- Accept or decline invitations. An invitation alone does not grant membership.
- Show members and enforce membership checks in every group endpoint.
- Prevent duplicate membership and invitations with appropriate constraints.
- Preserve historical memberships used by expenses when someone leaves.
- Allow removal/leave only when the member has no outstanding balance; introduce
  that check when balances exist. Transfer ownership before an owner leaves.

Suggested API:
- POST /api/groups
- GET /api/groups
- GET /api/groups/{id}
- POST /api/groups/{id}/invitations
- GET /api/invitations
- POST /api/invitations/{id}/accept
- POST /api/invitations/{id}/decline

Learn: JPA relationships, DTOs, foreign keys, unique constraints, roles, and
resource authorization.

Done when: two accounts can form a group through an accepted invitation, while
a third account cannot read or modify that group by guessing its ID.

## Step 3 - Record expenses with equal splits

Status: complete (2026-10-06).

Implemented: V4 expenses/splits, active-member expense entry, payer/participant
selection, exact server allocation in paise, matching retry protection, paginated
history, persisted detail views, Angular previews and validation, and a zero-balance
departure/removal gate. Amounts use BigDecimal/NUMERIC and decimal-string DTOs.

Verified: 44 Angular tests, production build, 27 backend HTTP tests, 22 PostgreSQL
checks including V3 upgrade preservation, and a real browser walkthrough. The
browser saved 900/3 and 100/3, retried a lost successful response without a duplicate,
and verified reload, pagination, member/outsider permissions, departure restrictions,
archive history and 320/375/760/1280px layouts. Test schemas were removed.

The development database was backed up and migrated to V4 through normal startup;
Hibernate validation passed and all existing user/group/membership/invitation rows
were unchanged. See EXPENSES.md for demo, API and retry rules. Balance views are Step 4.

Tasks:
- Create expenses and expense_splits.
- Record description, category, total, currency, expense date, payer,
  creator, and selected participants.
- Start with one payer and equal splitting. The payer can also be a participant.
- Use BigDecimal for Java calculations and NUMERIC for database money values.
- Calculate shares on the server; Angular shows a preview.
- Validate positive totals, group membership, distinct participants, and exact
  agreement between the expense total and the sum of shares.
- Save the expense and its shares in a single transaction.
- List expenses with pagination and view an expense's participants and shares.
- Add a request identifier so retrying a submitted expense does not create
  duplicate records; disabling the button alone does not prevent retries.

Rounding rule: convert INR to integer paise for allocation. Divide equally,
then distribute remaining paise in a stable participant order.
Example: INR 100 / 3 produces 33.34, 33.33, and 33.33.

Suggested API:
- POST /api/groups/{id}/expenses
- GET /api/groups/{id}/expenses
- GET /api/expenses/{id}

Learn: reactive forms, validation, decimal arithmetic, transactions, pagination,
and idempotent creation.

Done when: a INR 900 expense for three members saves three INR 300 shares, and
the INR 100 rounding case also reconciles exactly.

## Step 4 - Balances and explanations

Status: complete (2026-10-06).

Implemented: group balances derived from payments minus saved shares, an exact
zero-sum check across active/historical members, paginated expense explanations,
and dashboard owed/receivable/net summaries grouped by currency with separate
group amounts. Archived groups retain their obligations. Access requires active
membership; explanation links open the underlying expense. Queries use a
consistent repeatable-read snapshot. No new migration or stored balance is needed.

Verified: 51 Angular tests, production build, 32 backend HTTP tests and 27
PostgreSQL checks. The real browser walkthrough verifies A/B/C's +600/-300/-300
example, an offset expense, member explanations, separate obligations across
groups, pagination/reload, archival and outsider denial. Dashboard and balance
views pass at 320/375/760/1280px without horizontal overflow. Temporary schemas
were removed and existing users stayed unchanged. See BALANCES.md for the demo.

Tasks:
- Calculate balances from expense payments and allocated shares.
- Show group balances and each user's total owed/receivable across groups.
- Explain a balance using the expenses and repayments that contributed to it.
- Handle participants who did not pay and payers who did not participate.
- Return typed summary DTOs; do not keep a second manually editable balance.
- Keep different groups and currencies separate.

For a member, positive means they should receive money:

balance = expense amounts paid - allocated expense shares
          + confirmed repayments sent - confirmed repayments received

Before settlements exist, the repayment terms are zero.
The sum of all member balances in a group must always be zero.

Suggested API:
- GET /api/groups/{id}/balances
- GET /api/dashboard/summary

Learn: SQL aggregation, projections, business invariants, and derived data.

Done when: if A pays INR 900 for A/B/C, A has +600 and B/C each have -300;
additional expenses correctly offset these balances.

## Step 5 - Repayments, settlement suggestions, and core history

Status: complete (2026-10-06).

Implemented: V5 settlements, sender-authenticated repayment recording, recipient
confirm/reject with safe retries and group locking, confirmed-only balance and
dashboard adjustments, paginated repayment explanations, pending amount warnings,
greedy transfer suggestions, and paginated group activity with expense/repayment
links. Pending repayments block either party's departure. Archived groups block
new records while allowing recipients to finish previously pending repayments.

Verified: 60 Angular tests, production build, 39 backend HTTP tests and 35
PostgreSQL checks, including V4 expense/share preservation. The browser walkthrough
checks lost-response creation retries, confirmation/rejection, +300/0/-300 balances,
explanations, pending warnings, history pagination/reload, outsider denial and
320/375/760/1280px layouts. Temporary data was removed. The development database was
backed up and migrated to V5; every pre-existing user, group, membership, invitation,
expense and share row remained unchanged. See SETTLEMENTS.md for the core MVP demo.

Tasks:
- Create settlements with sender, recipient, amount, currency, group,
  status, date, and creation/confirmation timestamps.
- A sender records a repayment; the recipient confirms or rejects it.
- Only confirmed repayments change balances. Show pending amounts separately.
- Prevent unrelated users from recording or confirming a repayment.
- Prevent duplicate confirmation and duplicate creation on retry.
- Add a greedy algorithm that proposes transfers between debtors and creditors.
  Describe the result as fewer transfers; do not claim a guaranteed minimum.
- Show group activity with expense and settlement details.

Suggested API:
- POST /api/groups/{id}/settlements
- POST /api/settlements/{id}/confirm
- POST /api/settlements/{id}/reject
- GET /api/groups/{id}/settlements
- GET /api/groups/{id}/settlement-suggestions

Learn: state transitions, concurrency, optimistic locking, and algorithms.

Done when: B's confirmed INR 300 repayment to A changes A to +300, B to zero,
and leaves C at -300. Pending/rejected repayments do not change balances.

Core MVP demonstration: register two users, accept a group invitation, enter
an expense, inspect balances, record and confirm a repayment, then reload.

## Step 6 - Editing, audit history, and richer splits

Status: complete (2026-10-06).

Implemented: exact-amount/percentage/weighted allocation with exact server and
BigInt preview arithmetic; creator/owner expense edits and voids; immutable
bill/share snapshots with actor, reason and time; expected-version/JPA locking;
idempotent changes; confirmed repayments preserved; voids excluded from every
ledger; former-member balance protection; and member/category/UTC-date/event
activity filters with URL-preserved pagination. V6 retains all existing records
and provides revision 0 for pre-V6 expenses before their first correction.

Verified: 67 Angular tests, production build, 47 backend HTTP tests, 44 PostgreSQL
checks including V5 upgrade/legacy editing, and a real headless Edge walkthrough.
The browser checks exact editing with a lost-response retry, immutable history,
repayment-driven balance reversal, concurrent conflict/reload, voiding/reload,
percentage/weighted entry, filtered activity and authorization. All new views pass
at 320/375/760/1280px with no horizontal overflow. Temporary schemas were removed.
Development V6 was applied after a verified backup and normal Hibernate startup;
all pre-existing financial/account fields and repayments were preserved.
See EXPENSE_REVISIONS.md for the demo, split rules, API and concurrency behavior.

Tasks:
- Support exact-amount, percentage, and weighted-share splits.
- Validate exact totals, 100% percentages, and positive weights.
- Define who can edit/void an expense: creator and group owner initially.
- Store revisions and who changed what instead of deleting financial history.
- Use optimistic locking to reject conflicting edits.
- Recalculate balances after an edit; preserve confirmed settlements.
  An edit may create a new amount owed in the opposite direction.
- Prefer voiding and replacement over deleting recorded repayments.
- Add activity filters by member, category, date, and event type.

Learn: strategy-based calculation, reusable form controls, audit records,
locking, and maintaining consistency as records change.

Done when: all split methods reconcile exactly, concurrent edits are detected,
and an edited expense retains its previous revision and repayment history.

## Step 7 - Personal expense management and analytics

Tasks:
- Add private personal expenses and categories with owner-only access.
- Treat group expense shares as personal spending, rather than counting the
  full bill paid by the user.
- Show cash paid and personal spending separately.
- Exclude repayments from spending totals; they settle existing obligations.
- Add monthly/category summaries, date filters, charts, and category budgets.
- Add CSV export using the same filters as the visible records.
- Keep private personal expenses inaccessible to group members.

Start with a separate personal_expenses table. Share category concepts and DTO
conventions where useful, while keeping group membership rules explicit.

Learn: analytical queries, date/time handling, charts, privacy, and exporting.

Done when: a INR 900 shared bill with a INR 300 share counts as INR 300 personal
spending; paying back that share does not count it a second time.

## Step 8 - Recurring templates and notifications

Tasks:
- Create recurring templates for rent, subscriptions, or recurring shared bills.
- Generate reviewable drafts or reminders, rather than silently recording a bill.
- Add in-app notifications for invitations, repayments, and recurring reminders.
- Deduplicate each recurrence period and notification.
- Handle time zones and month-end schedules deliberately.
- Add optional email notifications after in-app behavior is reliable.

Learn: scheduled jobs, date rules, idempotency, notification preferences,
and asynchronous work.

Done when: a recurring template produces one reminder/draft per period even if
the scheduler runs twice; users can disable it.

## Step 9 - AI-assisted expense drafts

Tasks:
- Define a provider-independent AiExpenseService in Spring; keep API keys server-side.
- Start with typed text: "I paid 1200 for dinner with Rahul and Priya,
  split equally."
- Request structured fields: description, amount, currency, date, category,
  payer, participants, and split method.
- Match names against authorized group members; ask for a choice when ambiguous.
- Show a draft in the normal expense form and require user review before saving.
- Reuse the ordinary expense API and calculation service after confirmation.
- Add timeouts, request limits, and a manual-entry fallback.
- Send only data needed for the request and avoid logging sensitive prompts.
- Build an evaluation set including missing amounts, ambiguous names,
  non-members, invalid totals, and instructions embedded in user input.

Suggested API:
- POST /api/ai/expense-drafts

Learn: structured model outputs, provider adapters, validation, model evaluation,
cost control, and useful failure handling.

Done when: valid input fills an editable form; ambiguous/incomplete input asks
for clarification; model output cannot bypass membership or arithmetic checks.

## Step 10 - Receipt upload and item-level splitting

Tasks:
- Validate upload type and size; store receipts privately with access checks.
- Extract merchant, date, items, taxes, discounts, and total using OCR/vision.
- Show extraction uncertainty and allow correction.
- Let users assign each item to one or several members.
- Define how shared items, taxes, discounts, and tips are allocated.
- Reconcile the line items and adjustments with the total before saving.
- Process longer extraction jobs asynchronously and show progress/retry states.
- Save the approved result through the ordinary expense workflow.

Suggested data: receipts, receipt_items, and receipt_item_participants.

Learn: multipart uploads, private file storage, background jobs, OCR/vision,
and advanced form interactions.

Done when: a mixed restaurant bill can allocate individual and shared items,
and the saved shares match the corrected receipt total exactly.

## Step 11 - Questions and grounded spending insights

Tasks:
- Support a small set of questions first: monthly spending, category totals,
  group balances, and changes between two periods.
- Map questions to approved backend operations with typed parameters.
- Query authorized records, calculate totals in Java/SQL, and pass those
  results to the model for explanation.
- Show date ranges and supporting records with the answer.
- Return "not enough data" when records do not support the requested claim.
- Add unusual-spending suggestions only when a useful history exists.
- Test ambiguous periods, missing data, and cross-account access attempts.

Do not execute arbitrary model-generated SQL or let AI make payments,
confirm settlements, or change records without the normal reviewed workflow.

Learn: constrained tool calling, grounded answers, analytics interpretation,
and authorization across AI features.

Done when: "What was my food spending last month?" agrees with the dashboard
and cannot reveal another user's private data.

## Step 12 - Harden, deploy, and present

Tasks:
- Add password recovery, email verification, login rate limiting, and a
  session revocation design. Evaluate HttpOnly cookies/rotating refresh tokens
  with the corresponding CSRF controls before changing authentication.
- Add PostgreSQL integration tests for constraints, migrations, and key queries.
- Add browser tests for registration through confirmed settlement and AI review.
- Add CI for backend tests, frontend tests/build, and migration checks.
- Configure environment-specific API URLs, CORS, secrets, HTTPS, and logging.
- Package services and run production migrations against a backed-up database.
- Configure backups, health checks, and basic error/latency monitoring.
- Deploy Angular, Spring Boot, PostgreSQL, and receipt storage.
- Write a README with setup, architecture, screenshots, API examples,
  design decisions, test evidence, and known limitations.
- Prepare a demo using synthetic data and a short explanation of each layer.

Learn: CI/CD, containerization, deployment, monitoring, and communicating design.

Done when: a fresh deployment supports the complete demo, data survives restarts,
backups can be restored, and secrets never appear in the frontend bundle.

## Core schema overview

| Table | Main relationship or purpose |
| --- | --- |
| users | Existing accounts |
| expense_groups | Group identity, owner, currency, archive state |
| group_members | Unique group/user membership with role and status |
| group_invitations | Invitee, inviter, group, acceptance state |
| expenses | Group, payer, creator, amount, currency, date, category, version |
| expense_splits | Unique expense/user allocation |
| settlements | Group, sender, recipient, amount, confirmation state |
| expense_revisions | Previous values and edit/void audit history |
| personal_expenses | Private owner, amount, category, date |
| budgets | Owner, category, period, limit |
| recurring_templates | Schedule and proposed expense details |
| notifications | Recipient, event, read state |
| receipts / receipt_items | Private receipt and extracted item details |

Add tables when their milestone starts. Use foreign keys, indexes for actual
query patterns, unique constraints, positive-amount checks, and timestamps.
Cross-row share totals also require transactional application validation.

## Working method for every feature

1. Write one user story and a concrete example.
2. Define permission rules, money/date rules, and acceptance criteria.
3. Design the migration and request/response DTOs.
4. Implement and test backend rules with focused edge cases.
5. Build Angular forms and views against the real endpoint.
6. Verify loading, empty, error, and unauthorized states.
7. Run appropriate tests and build; manually demonstrate the complete flow.
8. Commit the feature and explain how a request reaches PostgreSQL and returns.

Keep one Spring Boot application. Add abstractions when a second use case needs
them. Keep microservices, bank integrations, currency conversion, and payment
processing outside the initial release.

## Immediate next task

Begin step 7: add private personal expenses, personal-share spending summaries,
monthly/category analytics, budgets and filtered CSV export.
