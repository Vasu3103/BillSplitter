# Repayments, suggestions and group activity

## Try Step 5

Start both apps and use a group with A/B/C. Record a 900 INR bill paid by A and
shared equally. Balances should be A +600, B -300 and C -300.

1. Log in as B → open the group → **Repayments and suggestions**.
2. Select **Use amount** for B's suggested 300 payment to A, or fill in the
   recipient, amount and date. This only fills the form.
3. After sending money outside the app, select **Record repayment**. B is always
   the sender. The record is pending; balances remain unchanged.
4. Log in as A, open the repayment and select **Confirm receipt**, then confirm
   the prompt. Only A can answer this record.
5. Open **View updated balances**. A is +300, B is zero and C stays -300.
   Confirmed repayment explanations show opposite signed changes for each party.
6. Record another payment and have the recipient reject it. It stays in history
   with a rejected status and contributes nothing to balances.
7. Open **Group activity** or Activity, choose the group and reload. Expense
   entries, repayment records and responses link to their underlying details.

The app records repayments; it does not transfer money. Confirm only after
receiving the actual payment. Partial payments are allowed. Recorded amounts are
not capped to the current debt: actual overpayments create an opposite balance.
Amounts are positive INR with at most two decimals, up to 9,999,999,999.99 per record.

## Rules and calculation

```text
balance = expense amounts paid - allocated shares
          + confirmed repayments sent - confirmed repayments received
```

Pending/rejected records contribute zero. Every group sums exactly to zero.
Money uses BigDecimal/NUMERIC and decimal-string responses. Dashboard keeps
obligations separate across groups/currencies and includes archived groups.

- Active members can read their group's records, suggestions and activity.
  Former/unrelated members receive 404; missing authentication is 401.
- The authenticated sender records a payment to a distinct active group member.
  Clients cannot record a payment as someone else.
- Only the recipient may confirm/reject. Other active members, including the
  sender and owner, receive 403 when attempting an answer.
- Pending → Confirmed or Pending → Rejected are the only transitions. A matching
  response retry returns 200 without another timestamp or balance change.
  Switching answers returns 409. Records cannot be edited or deleted.
- Archived groups reject new repayments. Recipients can finish existing pending
  records after archival; this is the exception to archived read-only behavior.
  Group details, expenses and memberships remain read-only.
- Leaving/removal requires a zero confirmed balance and no pending payment for
  either party. This keeps pending records answerable and preserves history.

Every creation has a UUID `requestId`, unique per sender across groups. First
creation returns 201; a matching retry returns 200 with the record's current
status. Changed details or another group with the same identifier return 409.
Equivalent valid decimal formatting is accepted on retry. The form keeps its
identifier after a lost response, blocks simultaneous saves and generates a new
identifier for changed details. Reloading/reopening starts a new submission.

Expense, repayment, membership and archive writes share the group-row lock.
Confirmation resolves only the group ID before locking, then reads repayment
state. Concurrent confirmations apply one transition. Database unique, foreign
key and check constraints provide additional protection.

Suggestions greedily match debtors to creditors, largest balance first with
account ID as a stable tie-breaker. They propose fewer transfers, with no guarantee
of a minimum. They never record or send a payment automatically. Pending
count/amount appear separately and do not reduce suggestions; the UI disables
suggestion prefilling while pending records exist so users check them first.

Confirmed repayments are paginated separately from expense explanations. Full
member totals cover all pages. Activity orders by recorded/response timestamp,
newest first. Original recorded events remain after responses; response retries
do not produce duplicate events.

## API

All endpoints require a Bearer token.

| Method and path | Result |
| --- | --- |
| POST /api/groups/{id}/settlements | 201 pending record, 200 matching retry |
| GET /api/groups/{id}/settlements?page=0&size=20 | Paginated records with all statuses |
| GET /api/settlements/{id} | Repayment details |
| POST /api/settlements/{id}/confirm | Recipient confirms receipt |
| POST /api/settlements/{id}/reject | Recipient rejects record |
| GET /api/groups/{id}/settlement-suggestions | Transfers, pendingAmount, pendingCount |
| GET /api/groups/{id}/balances/{userId}/repayments?page=0&size=20 | Confirmed repayment contributions |
| GET /api/groups/{id}/activity?page=0&size=20 | Expense, repayment and response events |

Example creation body; replace recipientId with an actual active member:

```json
{
  "requestId": "61e2d7c7-d8b2-4b2b-9b36-0f01cf6e9da6",
  "recipientId": 1,
  "amount": "300.00",
  "currency": "INR",
  "settlementDate": "2026-10-06"
}
```

Responses contain ID, group ID, sender/recipient IDs and names, amount/currency,
payment date, status, createdAt and respondedAt. Pages use `items`, `page`, `size`,
`totalItems`, `totalPages`; page is zero-based, size 1–100, maximum offset 32-bit.
Invalid fields/pagination return 400; conflicting identifiers/answers return 409.

Balance DTOs add `repaymentSent` and `repaymentReceived`. Repayment explanation
entries contain `{ settlement, change }`: sent money is positive, received money
negative. Activity types are EXPENSE_CREATED, SETTLEMENT_RECORDED,
SETTLEMENT_CONFIRMED, SETTLEMENT_REJECTED. Events include record IDs, actor/other
names, description, amount/currency and occurredAt. No email/password fields are returned.

## Migration and checks

Verified on 2026-10-06: 60 Angular tests, production build, 39 backend HTTP tests,
35 PostgreSQL checks and the complete browser walkthrough. All four layout widths
passed without horizontal overflow. At the Step 5 checkpoint, development was at V5 and all
pre-existing users/groups/memberships/invitations/expenses/shares are unchanged.

V5 creates `settlements`; V1–V4 remain unchanged. Back up before applying it.
Package the backend first; `Database.ps1 -Action Migrate` verifies a backup, uses normal
Flyway startup and compares existing users, groups, memberships, invitations,
expenses and shares. Hibernate validates the mappings.

Build the frontend, then run from the backend directory:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestBrowser -BrowserScenario settlements
```

The walkthrough uses real login/APIs and an isolated PostgreSQL schema. It checks
suggestion prefilling, lost-response creation retries, recipient controls,
confirmation/rejection, exact balances, explanation links, pending totals, activity
pagination/reload, outsider denial and 320/375/760/1280px layouts. Its servers/schema
are removed afterward; artifacts are in the ignored frontend `.verification` folder.

Frontend tests/build, backend tests and `Database.ps1 -Action TestMigrations`
cover permissions, state, retry/concurrency, pending departure restrictions,
confirmation after archival, activity history and fresh/legacy/V3/V4 migration
preservation, including pre-existing expense amounts and shares.
