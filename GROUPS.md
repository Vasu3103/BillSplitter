# Groups, membership, and invitations

## Try the feature

Start the backend and frontend as described in [README.md](README.md). Register two
accounts using different email addresses. Separate browser profiles or a private
window are useful: ordinary tabs share the same login session.

1. Log in as the first account and open **Groups**.
2. Create a group with a name and optional description. You become its owner and
   first member. Currency is INR.
3. Enter the second account's registered email and send an invitation.
4. Log in as the second account and open Groups. Accept the incoming invitation.
5. Open the group and verify that both members appear. Reload to check persistence.
6. Use a third account to verify that it cannot open this group's detail URL.

An invited account can see its invitation, not the group details or members,
until it accepts. Declining an invitation does not grant access. The owner can
invite a declined or former member again.

## Permission and lifecycle rules

| Action | Allowed account |
| --- | --- |
| Create a group | Any logged-in account |
| List/view groups and members | Active members only |
| Edit name/description, invite, archive, remove members, transfer ownership | Group owner only |
| Accept/decline an invitation | Its invitee only |
| Leave | Active non-owner members |

An owner transfers ownership to another active member before leaving. Ownership
transfer makes the previous owner a regular member. Removal and leaving change
membership status; they never delete the membership row. Rejoining reuses that
row and preserves the first join date.

Archive is currently a read-only state with no restore action. Active members can
still view the group, and the list's **Include archived** option reveals it.
Archiving cancels pending invitations and prevents further group/membership changes.
Step 5 allows recipients to answer existing pending repayments after archival;
new repayments are blocked. See [SETTLEMENTS.md](SETTLEMENTS.md).

Since Step 3, leaving/removal requires a zero balance in this group (amounts paid
minus allocated shares, plus confirmed repayments sent, minus received). A nonzero
balance or pending repayment for either party returns 409 and preserves membership.
Expense creation uses the same group lock as membership changes. See
[EXPENSES.md](EXPENSES.md) for expense and rounding rules.

## API contract

All endpoints require a Bearer token. Non-members receive 404 for group resources;
active members attempting owner-only actions receive 403. Invalid request fields
return 400, and duplicate/conflicting invitation states return 409.

| Method and path | Result |
| --- | --- |
| POST /api/groups | 201 group detail; body: `name`, optional `description` |
| GET /api/groups | Active memberships, including archived groups |
| GET /api/groups/{id} | Group summary, member roster, owner-only pending invitations |
| PUT /api/groups/{id} | Updated detail; body: `name`, optional `description` |
| POST /api/groups/{id}/archive | Archived detail |
| POST /api/groups/{id}/invitations | 201 invitation; body: `email` |
| GET /api/invitations | Current account's pending invitations |
| POST /api/invitations/{id}/accept | Accepted invitation; grants/reactivates membership |
| POST /api/invitations/{id}/decline | Declined invitation; grants no membership |
| POST /api/groups/{id}/leave | 204; marks membership LEFT |
| DELETE /api/groups/{id}/members/{userId} | 204; marks membership REMOVED |
| PUT /api/groups/{id}/owner | Updated detail; body: active member `userId` |

Group detail has `{ group, members, pendingInvitations }`. `group.role` is the
current account's role, and `memberCount` counts active memberships. Members carry
`userId`, `name`, `email`, `role`, `status`, and `joinedAt`; the UI separates past
members from the active roster. Entity objects and password fields are never
returned. Invitation lists expose only the context needed to answer the invitation.

Repeating the same accept/decline response is safe. Answering in the opposite way
after a response returns 409. Replaying an old acceptance after leaving does not
restore membership; a new invitation must be sent and accepted. Pending duplicates
are rejected; reinviting a declined/former member reuses the group/invitee record.

## Request flow and data consistency

The Angular reactive form validates input, then `GroupsApi` calls the API through
the existing authentication interceptor. Spring validates the request DTO and
gets the authenticated account from its security principal. `GroupService`
checks membership and ownership, then uses JPA repositories to save related
groups, users, memberships, and invitations in one transaction.

Mutations lock the group row before reading state that may change. Acceptance,
invitation creation, removal, transfer, and archive therefore serialize for a
given group. Database unique constraints on group/user and group/invitee provide
additional protection. DTOs are built inside the transaction while related
entities can be loaded safely; the frontend gets typed JSON without JPA entities.

No new migration is needed for Step 2: V2 prepared the three tables during Step 1.
Existing migrations are unchanged, and Hibernate validates all new entity mappings.

## Verification

Verified on 2026-10-06: 34 Angular tests, production build, 18 H2 HTTP tests, 12
PostgreSQL checks, and the real browser walkthrough. Owner/member layouts passed
at 320, 375, 760, and 1280px with no horizontal overflow. Existing users stayed
unchanged and the browser schema was removed.

Run the usual frontend tests/build and backend tests. `Database.ps1 -Action
TestMigrations` now includes PostgreSQL group HTTP checks as well as migration
checks, using generated temporary schemas without modifying public records.

For the real browser walkthrough on Windows, build the frontend first, then run
from the backend directory:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestBrowser
```

This packages the backend, creates an isolated `browser_groups_*` schema, and
runs hidden headless Edge with synthetic accounts. The test serves the built
frontend and transparently relays its API requests to a temporary real backend;
group and authentication responses are not mocked. Temporary servers stop and
the schema is removed afterward. It also compares the original public user
fingerprint. Artifacts are saved in the frontend's ignored `.verification` folder.
The test needs Node 24+, Edge, PostgreSQL tools, and available port 18082. Set
`EDGE_PATH` for another Edge installation.
