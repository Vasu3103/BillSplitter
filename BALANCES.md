# Balances and explanations

## Try Step 4

Restart the backend and frontend, then open a group with three active members.

1. Record a 900 INR bill paid by A and shared equally by A/B/C.
2. Open **View balances** from the group. A should receive 600.00; B and C each
   owe 300.00. All member balances sum to zero.
3. Select **Explain** beside a member. The explanation shows each contributing
   bill, the amount paid, the allocated share and their difference. Open a bill
   to inspect its saved participants/shares.
4. Record another 900 bill paid by B for A/B/C. A and B should each receive
   300.00; C owes 600.00. Refresh the balances page or Dashboard.
5. Open **Dashboard** to see your owed and receivable totals and links to each
   group's explanation. Reloading or refreshing fetches current records.

For example, if you should receive 600 in one group and owe 500 in another,
Dashboard shows owed 500, receivable 600 and net +100. You still owe 500 in the
second group; obligations are not settled across groups.

## Rules and calculation

For each member:

```text
balance = total amounts paid - total allocated shares
          + confirmed repayments sent - confirmed repayments received
```

Positive means money to receive; negative means money owed; zero means settled
up within recorded expenses and confirmed repayments. Pending/rejected repayments
contribute zero. See [SETTLEMENTS.md](SETTLEMENTS.md) for Step 5.
There is no manually editable stored balance and no new migration in Step 4.
Payments and shares are aggregated independently to avoid multiplying amounts
when joining multiple split rows. Java uses BigDecimal; response amounts are
decimal strings with two places. Rounding follows the saved Step 3 shares.

Group responses include active and historical members, including a payer who
did not participate. The backend checks that all balances sum exactly to zero.
A member who leaves must already have a zero balance; their historical entries
remain visible to current members. Leaving does not grant continued group access.
Accounts with only former memberships have no associated group in Dashboard.

Any active group member can see balances and explanations for any member of the
same group. Invitations alone do not authorize access; unrelated/former members
receive 404, and missing authentication returns 401. Archived groups remain
readable and are included in the account summary because archival does not
forgive a debt. Dashboard shows only the signed-in account's group amounts.

Totals are separated by currency; the current app only supports INR. Owed sums
negative balances as positive amounts, receivable sums positive balances, and
net is receivable minus owed. Group balances never move obligations between
groups or currencies.

Each backend balance operation uses a read-only repeatable-read transaction so
membership, payment and share queries use a consistent database snapshot. The
browser refreshes on route entry or **Refresh**; it does not continuously poll.

## API

All endpoints require a Bearer token.

| Method and path | Result |
| --- | --- |
| GET /api/groups/{id}/balances | Group ID/name/currency/archive, members and zero totalBalance |
| GET /api/groups/{id}/balances/{userId}/entries?page=0&size=20 | Member totals and paginated expense contributions |
| GET /api/dashboard/summary | Currency totals and current account's group balances |

Member fields: `userId`, `name`, `status`, `paid`, `allocated`, `balance`.
Explanation fields: group context, `member`, `items`, `page`, `size`, `totalItems`,
`totalPages`. Each item has an expense summary, `paid`, `allocated` and signed
`change`. It includes bills the member paid or participated in (including zero
shares), ordered by expense date descending, then ID descending. Pages have
zero-based indices, size 1–100 and a 32-bit maximum offset. Invalid pagination
returns 400; a nonexistent group member returns 404. Full member totals include
all pages, while item amounts describe only the displayed page.

Dashboard fields: `currencies` and `groups`. Currency fields: `currency`, `owed`,
`receivable`, `net`. Group fields: `groupId`, `groupName`, `currency`, `archived`,
`paid`, `allocated`, `balance`. An account with no current memberships receives
two empty arrays. No account email or password fields are exposed by these APIs.

## Verification

Verified on 2026-10-06: 51 Angular tests, production build, 32 backend HTTP tests,
27 PostgreSQL checks and the complete browser walkthrough. Dashboard and balance
views pass all four widths without horizontal overflow. Temporary test data was
removed and existing public user records are unchanged. Step 4 used V4; Step 5
adds V5 and confirmed repayment contributions in [SETTLEMENTS.md](SETTLEMENTS.md).

Run the existing frontend tests/build and backend tests. From the backend folder:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestMigrations
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestBrowser -BrowserScenario balances
```

Build the frontend before the browser command. The PostgreSQL suites test the
900 example and offsets, exact rounding, payer exclusion, explanations and
pagination, cross-group summary separation, archival and access/history rules.
Browser verification uses actual login, real APIs and an isolated PostgreSQL
schema. It checks balances, expense links, dashboard summaries, offset bills,
explanation pagination/reload, archived balances, outsider denial and layouts
at 320/375/760/1280px. The schema and temporary servers are removed afterward.
Artifacts live in the frontend's ignored `.verification` folder.
