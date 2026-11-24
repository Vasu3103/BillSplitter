# BillSplitter frontend

Angular standalone components, reactive forms, signals, and Vitest.

## Run and verify

From this directory:

```powershell
npm.cmd install
npm.cmd start
```

Open http://localhost:4200. The backend must run on port 8080. Its API address
is centralized in `src/app/core/api.ts`; development CORS permits localhost:4200.

```powershell
npm.cmd test -- --watch=false
npm.cmd run build
```

Production output: `dist/bill-splitter-frontend/browser`. A deployed static host
must serve `index.html` for application routes such as `/groups`.

## Structure and routes

- `core`: API contracts, guards, form errors, and the application layout.
- `shared`: reusable loading, error/retry, and empty state UI.
- `features`: dashboard, groups, expenses, activity, and account pages.
- Existing `login`, `register`, `services`, and `interceptors` keep authentication
  intact; move them when a future feature needs a broader refactor.

Login and registration are guest routes. Workspace routes use a protected parent
layout and child guard, so session expiry is checked between pages. The layout
loads the profile once per workspace visit and handles loading, error, retry,
and logout. Existing authentication code returns expired/rejected sessions to login.

Dashboard links to groups, expenses and upcoming features. Account displays the actual
profile. Groups supports creation, invitations, details, owner controls, membership
changes, and archival. Confirmation panels precede archive, removal, departure,
and ownership transfer. Expenses supports a group selector, paginated history,
`/groups/:id/expenses/new` entry and `/expenses/:id` details with persisted shares.
Dashboard shows owed/receivable totals and group balance links; `/groups/:id/balances`
shows member balances with separate expense and confirmed repayment explanations.
`/groups/:id/repayments` supports entry/history/suggestions; `/settlements/:id`
supports recipient confirmation/rejection. Activity shows the selected group's
recorded expenses, repayments and responses. See [SETTLEMENTS.md](../SETTLEMENTS.md),
[BALANCES.md](../BALANCES.md), [GROUPS.md](../GROUPS.md) and
[EXPENSES.md](../EXPENSES.md) for demos and permission rules.

Expense entry supports equal, exact, percentage and weighted splits. Creators and
group owners can use `/expenses/:expenseId/edit`, view immutable revision snapshots
on the detail page, and void with a reason and confirmation. Conflicting edits
require an explicit reload. Activity filters by actor/payer/recipient, category,
UTC date and event type, retaining filters in the URL. See
[EXPENSE_REVISIONS.md](../EXPENSE_REVISIONS.md).

## UI acceptance checks

Log in and navigate every page; the active link should follow the route. Reload
`/account` and verify the profile. Log out, then open `/groups` directly; it should
redirect to login. Disconnect the backend and reload while the session is valid;
the layout should show an error and offer retry. Restore the backend and retry.
At narrow widths navigation wraps and cards stack; check 320px, 375px, and desktop.
Keyboard users can use the skip link and visible focus outlines.

The 67 automated tests cover authentication, all split money previews, form validation,
retry identifiers, expense lists/details, balance/summary displays, explanations,
pagination, denied access, direct-route protection, session checks during child
navigation, active links, profile retention, repayment entry/retry, recipient
confirmation/rejection, activity links, loading, retry,
and logout. Headless Edge also checked all five pages at 320, 375, 760, and 1280px:
correct active links, no horizontal overflow, profile retention, logout, and
protected direct entry. Step 1 layout checks used a synthetic profile. The Step 2
walkthrough in `scripts/verify-groups.cjs` uses the real API and an isolated
PostgreSQL schema through the backend's `Database.ps1 -Action TestBrowser` helper.
Add `-BrowserScenario expenses` for the Step 3 expense walkthrough, including a
lost-response retry, both split examples, pagination and responsive expense views.
Use `-BrowserScenario balances` for Step 4's dashboard and balance explanation checks.
Use `-BrowserScenario settlements` for the complete Step 5 repayment/activity flow.
Use `-BrowserScenario revisions` for Step 6's edit/retry/conflict/history/void,
percentage/weighted creation and filtered activity checks at all four widths.
