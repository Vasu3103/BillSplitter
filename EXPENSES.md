# Expenses with equal splits

## Try Step 3

Start both apps using [README.md](README.md). Create a group and have two registered
friends accept their invitations, so the group has three active members.

1. Open the group and select **Add expense**.
2. Enter a description, category, date and total of **900**. Choose the payer and
   all three participants. The preview shows **300.00** each.
3. Save. The detail page shows the payer, creator, date, participants and shares.
4. Add another expense for **100**, with the same three participants. The shares
   are **33.34**, **33.33**, **33.33**, in ascending account ID order.
5. Open **Expenses**, choose the group and reload. Records remain in the database;
   the list shows ten per page, newest expense date first, then highest ID.
6. Log in as another member to view the expense. An unrelated account cannot read
   or create expenses by guessing a group or expense ID.

The payer can be excluded from the participants. Any active member may record a
bill paid by another active member. Archived groups retain readable history and
reject new expenses. Step 6 now supports richer splits and creator/owner edits
and voids with revision history; see [EXPENSE_REVISIONS.md](EXPENSE_REVISIONS.md).

## Money, membership and retries

Amounts are INR, positive, with at most two decimal places and a maximum of
9,999,999,999.99. Java uses `BigDecimal`; database columns use `NUMERIC(12,2)`.
The server converts the total to integer paise, divides by the participant count,
and gives remaining paise to participants in ascending account ID order. Shares
must add up exactly to the total. A 0.01 expense shared three ways allocates
0.01, 0.00 and 0.00; a zero share is allowed, while a zero total is rejected.

Choose 1–100 distinct active participants. Payer and creator must also be active
members. Invitation status alone does not grant access. Expense writes lock the
group row before checking membership/archive state, sharing the lock used by
membership changes. Expense and share inserts occur in one transaction. Foreign
keys preserve the relationships to historical memberships.

Every submission includes a UUID `requestId`, unique per creator. A matching
retry returns the original expense with HTTP 200; first creation returns 201.
Reusing the identifier with another group or changed fields returns 409. Participant
order, whitespace around the description and equivalent decimal formatting do
not make a new expense. The Angular form keeps the identifier after a failed
response and disables saving while a request is pending. Changing fields generates
a new identifier. This retry protection lasts for the current form visit;
reloading or reopening the form starts a new submission.

Active membership is checked even on retries and reads. A matching retry remains
available after archival because it does not insert new data. Amounts in responses
are decimal strings to preserve precision. The frontend previews the same rule;
the server independently calculates all saved shares.

Leaving/removal now requires a zero group balance: amounts paid minus allocated
shares. Balances are derived from records, never stored as an editable number.
Ownership must still be transferred before an owner leaves. Balance views and
expense explanations are available in [BALANCES.md](BALANCES.md). Confirmed
repayments are available in [SETTLEMENTS.md](SETTLEMENTS.md); offsetting expenses can also
bring a member to zero. Archiving does not clear obligations.

## API

All endpoints require a Bearer token. Non-members receive 404, invalid fields
receive 400, and archived/conflicting submissions receive 409.

| Method and path | Response |
| --- | --- |
| POST /api/groups/{id}/expenses | 201 on creation, 200 on matching retry; `{ expense, shares }` |
| GET /api/groups/{id}/expenses?page=0&size=20 | `{ items, page, size, totalItems, totalPages }` |
| GET /api/expenses/{id} | `{ expense, shares }` for active group members |

Pages are zero-based. Page must be nonnegative, size 1–100, and the offset must
fit a signed 32-bit integer. An out-of-range page returns an empty item list.
Categories: FOOD, GROCERIES, TRAVEL, RENT, UTILITIES, ENTERTAINMENT, OTHER.

Example creation body (replace IDs with your group's actual active member IDs):

```json
{
  "requestId": "61e2d7c7-d8b2-4b2b-9b36-0f01cf6e9da6",
  "description": "Dinner",
  "category": "FOOD",
  "total": "900.00",
  "currency": "INR",
  "expenseDate": "2026-10-06",
  "payerId": 1,
  "participantIds": [1, 2, 3]
}
```

Use the same UUID and fields when retrying this submission; use a fresh UUID for
a different bill. Response summary fields include group/name, description,
category, total, currency, date, payer ID/name, creator ID/name and creation time.
Each share contains user ID/name and decimal amount. No JPA entities or password
fields are returned.

## Migration and verification

Verified on 2026-10-06: 44 Angular tests, production build, 27 backend HTTP tests,
22 PostgreSQL checks, and the real browser walkthrough. Expense form/list/detail
layouts passed at all four widths without horizontal overflow. The development
database is at V4 and every existing user/group/membership/invitation row is unchanged.

V4 creates `expenses` and `expense_splits`; V1–V3 are unchanged. Normal Flyway
startup applies V4 and Hibernate validates the mappings. To back up and apply
pending migrations to the configured development database, package first and run
from the backend directory:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd --no-transfer-progress -DskipTests package
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action Migrate
```

The helper verifies a custom-format backup, starts a temporary hidden server on
loopback port 18083, validates startup and compares every existing user, group,
membership and invitation row. It stops only the temporary server. Logs and
backups are ignored. Ordinary backend startup also applies pending migrations.

Run frontend tests/build, backend tests, and `Database.ps1 -Action TestMigrations`.
PostgreSQL checks use disposable schemas for fresh/legacy/V3 upgrade tests and
the same group/expense HTTP contracts, including concurrent retries and departure
rules. For a real browser walkthrough, build the frontend and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestBrowser -BrowserScenario expenses
```

This uses three synthetic members and real PostgreSQL/API responses, checks both
split examples, deliberately drops a successful save response and retries without
a duplicate, checks pagination/reload/privacy/archive behavior, and captures
320/375/760/1280px layouts. It stops its servers, removes its temporary schema and
compares existing public user records. Artifacts are under the ignored frontend
`.verification` directory. Requirements: Node 24+, Edge, PostgreSQL tools and port
18082 available. `EDGE_PATH` selects another Edge installation.
