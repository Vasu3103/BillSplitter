# Step 6: richer splits, expense corrections and audit history

Expense creators and the current group owner can edit or void an expense while
the group is open. Every change records its author, time, reason and a full
snapshot of the bill and shares. Other active members can read this history;
outsiders and former members receive 404. Archived groups retain read access.

## Try the feature

1. Open a group and add an expense. Choose Equal, Exact amounts, Percentage or
   Weighted shares. The preview must reconcile before saving.
2. Open its detail page and choose **Edit expense**. Adjust the bill or split,
   enter a reason, and save. Expand **Revision history** to compare the snapshots.
3. Open an edit in two browser sessions. Save one; saving the other returns a
   conflict. **Reload latest expense** replaces the draft with the saved version.
4. Choose **Void expense**, enter a reason and confirm. The bill stays in expense
   history, marked voided, but no longer contributes to balances. Record a new
   expense to replace it; voided records cannot be edited or restored.
5. Open Activity and filter by actor or payer/recipient, expense category, UTC
   date range and event type. Filters combine, persist in the URL, and apply to
   pagination and reload. Category filters exclude repayment events, which have
   no expense category. Date filters refer to the event time, not the bill date.

Example: Alice pays INR 900 for Alice, Bob and Cara. After Bob's confirmed INR 300
repayment, balances are Alice +300, Bob 0, Cara -300. Correct the bill to INR 300
with exact INR 100 shares: balances become Alice -100, Bob +200, Cara -100. The
confirmed repayment remains unchanged. Voiding that bill leaves Alice -300,
Bob +300 and Cara 0 from the repayment alone.

A former member's contribution cannot change: an edit or void that would reopen
their settled obligation returns 409. Descriptive corrections and other changes
that preserve their contribution remain possible. The edit form retains the
original former payer/participants so those records can be corrected accurately.

## Split arithmetic

All money uses BigDecimal/NUMERIC and decimal-string DTOs; no floating-point money
is accepted. One payer and INR remain the scope. Select 1–100 distinct members.

| Method | Inputs | Allocation |
| --- | --- | --- |
| Equal | Participant IDs; no values | Equal paise, leftover paise by ascending user ID |
| Exact | One nonnegative amount per participant, at most 2 decimal places | Amounts must exactly equal the total; zero is allowed |
| Percentage | One nonnegative percentage per participant, at most 6 decimal places | Percentages must sum exactly to 100 |
| Weighted | One strictly positive weight per participant, at most 6 decimal places | Divide the total in proportion to the weights |

For percentage and weighted splits, floor each rational share in paise, then
give leftover paise to the largest fractional remainders. Ties use ascending user
ID. INR 100 with weights 1:2:3 becomes 16.67, 33.33, 50.00. Percentages
33.333333, 33.333333, 33.333334 become 33.33, 33.33, 33.34. Angular uses BigInt
rational arithmetic for its preview; the server validates and saves the shares.

## Versions, retries and transactions

Expense details now contain `version`, `voided`, `splitMethod` and `canEdit`.
Each share includes its original split input as `value` (null for equal splits).
JPA `@Version` and the submitted `expectedVersion` detect stale changes. A unique
change key ensures share-only or reason-only edits also advance the version.
Group mutations share the group lock, serializing corrections with membership
changes, archive, expenses and repayments. Each bill/share/revision change is one
transaction. Reads of expense details/history use repeatable-read snapshots.

Each edit or void takes a UUID request ID. A matching retry returns that saved
revision without changing money or adding an event. Reusing the key with changed
values/reason/version/action returns 409. The UI retains its key after a lost
response and generates a new key for a changed draft. A stale-version conflict
requires an explicit reload. A late retry can return the historical result of
that request; reload the detail to see subsequent changes.

Creation retries continue to match the original creation payload after edits
or voiding, returning the current detail without duplicating the expense. Original
creation inputs are retained independently of subsequent revisions.

Revision 0 captures the original bill. Later revisions capture the complete
resulting bill/shares, including category, payer, participants, split values,
date, description, amount and void state. No expense or repayment deletion endpoint
exists. Confirmed repayments are immutable; Step 6 adds expense corrections only.
Balances, dashboards, explanations, suggestions and departure checks exclude
voided expense amounts/shares and retain confirmed repayments.

## API

All endpoints require a bearer token.

| Method / path | Purpose |
| --- | --- |
| POST `/api/groups/{id}/expenses` | Create; optional `splitMethod` defaults to EQUAL |
| PUT `/api/expenses/{id}` | Edit `{ expense, expectedVersion, reason }` |
| POST `/api/expenses/{id}/void` | Void `{ requestId, expectedVersion, reason }` |
| GET `/api/expenses/{id}/revisions?page=0&size=10` | Newest revision first, complete snapshots |
| GET `/api/groups/{id}/activity` | Optional `memberId`, `category`, `from`, `to`, `type`, `page`, `size` |

Example edit body (replace IDs and UUID with actual values):

```json
{
  "expectedVersion": 0,
  "reason": "Correct the receipt total",
  "expense": {
    "requestId": "fdc7cb0c-c41b-4397-96a1-a05eb71f39af",
    "description": "Dinner",
    "category": "FOOD",
    "total": "300.00",
    "currency": "INR",
    "expenseDate": "2026-10-06",
    "payerId": 1,
    "participantIds": [1, 2, 3],
    "splitMethod": "EXACT",
    "splitValues": [
      { "userId": 1, "value": "100.00" },
      { "userId": 2, "value": "100.00" },
      { "userId": 3, "value": "100.00" }
    ]
  }
}
```

All listed pagination uses nonnegative pages and sizes 1–100. Invalid split,
date, category or filter requests return 400; unauthorized editors return 403;
unauthorized resources return 404; stale/archived/voided/conflicting changes
return 409. Activity includes EXPENSE_CREATED, EXPENSE_EDITED, EXPENSE_VOIDED and
the three existing repayment event types. Original activity fields retain the
original snapshot even after an edit.

## Migration and verification

V6 adds expense version/void/split metadata, saved split inputs and immutable
`expense_revisions`. V1–V5 remain unchanged. Existing expenses default to active,
equal, version 0. Their original history is available immediately; the first
correction stores that legacy original snapshot before changing it. No money or
existing repayment state is rewritten by migration.

From the backend directory, with JAVA_HOME configured:

```powershell
.\mvnw.cmd --no-transfer-progress test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestMigrations
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestBrowser -BrowserScenario revisions
```

Build Angular before the browser walkthrough with `npm.cmd run build`. Run its
tests with `npm.cmd test -- --watch=false`. The browser helper packages the
backend and uses only a generated disposable PostgreSQL schema, removed afterward.
To migrate an existing development database, package the backend and use
`Database.ps1 -Action Migrate`; it creates and verifies a backup, runs normal
Flyway/Hibernate startup, compares all pre-V6 fields plus complete repayment
rows, and stops its temporary loopback server.

Verified: 67 Angular tests, production build, 47 backend HTTP tests and 44
PostgreSQL checks (29 financial HTTP, 10 group HTTP, 5 migration checks). Coverage
includes maximum/tiny totals, all split methods, invalid input rollback,
concurrent edits, retry identity, creator/owner permissions, archive, former
member protection, void exclusions, unchanged confirmed repayments, historical
snapshots, immutable activity fields and filters, plus V5 upgrade/legacy editing.
The real browser walkthrough verifies edit/retry/conflict/reload/void/history,
percentage and weighted creation, filtered activity and permissions at
320/375/760/1280px without horizontal overflow.

Development is now at V6 after verified backup
`.backups/before-flyway-20261006-234742.dump` and normal Flyway/Hibernate startup.
Existing users, groups, memberships, invitations, all pre-V6 bill/share fields
and complete repayment rows were unchanged. Backups and browser artifacts stay
in ignored local directories.
