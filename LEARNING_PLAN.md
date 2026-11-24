# BillSplitter learning plan

A 6-week plan to really understand the technologies in this project, using **your own code** as the textbook.
Plan for **60–90 minutes a day, 5 days a week**. Saturday is for review, Sunday is a rest day.

Every day follows the same pattern:

1. **Learn**: one concept (read the linked docs section, ~20 min)
2. **Read**: the file in this project where it's used (~15 min)
3. **Task**: a small hands-on change (~30 min)
4. **Check**: answer the question without looking. If you can't, re-read.

> Rule: after every task, **undo it** with `git restore .` (or keep it if it's a genuine improvement).
> Never practice on `main`: always use a `practice` branch.

---

## Your tech stack at a glance

| Layer | Technology | Where in your project |
|---|---|---|
| Frontend language | TypeScript 6 | `bill-splitter-frontend/src/app/**/*.ts` |
| Frontend framework | Angular 22 (standalone components, **signals**, `@if`/`@for`) | [groups-page.ts](bill-splitter-frontend/src/app/features/groups/groups-page.ts) |
| Forms | Angular Reactive Forms | [expense-form-page.ts](bill-splitter-frontend/src/app/features/expenses/expense-form-page.ts) |
| Async | RxJS (`forkJoin`, `finalize`, `catchError`, `takeUntilDestroyed`) | [groups-page.ts](bill-splitter-frontend/src/app/features/groups/groups-page.ts) |
| Routing | Angular Router (lazy `loadComponent`, functional guards) | [app.routes.ts](bill-splitter-frontend/src/app/app.routes.ts) |
| HTTP | `HttpClient` + functional interceptor | [auth-interceptor.ts](bill-splitter-frontend/src/app/interceptors/auth-interceptor.ts) |
| Frontend tests | Vitest + Angular `TestBed` | [login.spec.ts](bill-splitter-frontend/src/app/login/login.spec.ts) |
| Backend language | Java 18 (records, `var`, streams, lambdas) | everywhere in `bill-splitter-backend/src/main/java` |
| Backend framework | Spring Boot 4 (Web MVC, dependency injection) | [ExpenseController.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseController.java) |
| Security | Spring Security + JWT (jjwt) + BCrypt | [SecurityConfig.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/security/SecurityConfig.java) |
| Persistence | Spring Data JPA / Hibernate | [ExpenseRepository.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseRepository.java) |
| Database | PostgreSQL (+ H2 for tests) | `application.properties` |
| Migrations | Flyway | [db/migration](bill-splitter-backend/src/main/resources/db/migration/) |
| Validation | Jakarta Bean Validation (`@NotNull`, `@Size`, …) | [ExpenseDtos.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseDtos.java) |
| Backend tests | JUnit 5 + AssertJ + real HTTP calls | [ExpensesHttpTests.java](bill-splitter-backend/src/test/java/com/example/bill_splitter_backend/expenses/ExpensesHttpTests.java) |
| Build tools | Maven wrapper (`mvnw`), npm + Angular CLI | `pom.xml`, `package.json` |

### How one request flows through the whole app

```
Angular component (groups-page.ts)
  → API service (groups-api.ts) → HttpClient
  → authInterceptor adds "Authorization: Bearer <JWT>"
  ──── HTTP ────►
  Spring Security filter chain → JwtAuthenticationFilter verifies token, loads User
  → @RestController (GroupController) → @Service (GroupService, @Transactional)
  → JpaRepository → Hibernate → SQL → PostgreSQL (tables created by Flyway)
  ◄──── JSON DTO (Java record) ────
  → RxJS subscribe → signal.set(...) → template re-renders with @if / @for
```

If you can explain this diagram in your own words by the end of the plan, with details at every arrow, you've learned the stack.

---

## Week 1: Java and Spring Boot fundamentals

### Day 1: Setup and project map
- **Learn:** What Git is: `init`, `add`, `commit`, `branch`, `restore`. ([Git book, ch. 2](https://git-scm.com/book/en/v2/Git-Basics-Getting-a-Git-Repository))
- **Read:** [README.md](README.md) and [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md).
- **Task:**
  1. This folder isn't a Git repo yet. Run `git init`, commit everything, then `git checkout -b practice`.
     Before committing: the backend/frontend `.gitignore` files already exclude secrets (`application-local.properties`), DB dumps (`.backups/`) and `.m2/`.
     But the root has an empty **folder** named `gitignore` instead of a `.gitignore` **file**. Delete the folder and create a root `.gitignore` containing `*.zip`,
     so `bill-splitter-backend.zip` isn't committed. Run `git status` and read the list before your first commit.
  2. Start the backend and frontend using the README commands. Register two users.
  3. On paper, draw the folder structure of `bill-splitter-backend/src/main/java` and write one sentence per folder.
- **Check:** Why are `groups`, `expenses` and `settlements` separate packages instead of `controller`/`service`/`repository` folders?

### Day 2: Modern Java you'll see everywhere
- **Learn:** `record`, `var`, lambdas, `Optional`, Streams (`map`, `filter`, `collect`, `reduce`). ([dev.java tutorials](https://dev.java/learn/))
- **Read:** [ExpenseDtos.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseDtos.java), then the `dashboard` method in [BalanceService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/BalanceService.java).
- **Task:** Create a tiny standalone file `Practice.java` (outside `src`). Define `record Person(String name, int paid)`. Make a list of 4 people and, using streams only, print: total paid, the names of people who paid > 100, and a `Map<Boolean, List<Person>>` from `Collectors.partitioningBy`. Run it with `java Practice.java`.
- **Check:** What does `Optional.orElseThrow(...)` do in `GroupAccess.requireMember`?

### Day 3: Spring Boot and dependency injection
- **Learn:** What a *bean* is, `@Component`/`@Service`/`@RestController`, constructor injection. ([Spring Boot reference: Spring Beans and DI](https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html))
- **Read:** [BillSplitterBackendApplication.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/BillSplitterBackendApplication.java), constructor of [ExpenseService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseService.java).
- **Task:** Create a `@Service` class `GreetingService` with a method `greet(String name)`. Inject it into a new `@RestController` at `GET /api/hello` that returns `greet(user.getName())` for the logged-in user (`@AuthenticationPrincipal User user`). Call it with the browser DevTools or Postman using your token.
- **Check:** Who calls the `ExpenseService` constructor, and where do its 6 arguments come from?

### Day 4: REST controllers and HTTP
- **Learn:** HTTP methods and status codes (200, 201, 400, 401, 403, 404, 409). `@GetMapping`, `@PostMapping`, `@PathVariable`, `@RequestParam`, `@RequestBody`. ([MDN: HTTP status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status))
- **Read:** [ExpenseController.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseController.java). Notice `create` returns **201 or 200**. Why?
- **Task:** In the browser, open DevTools → Network. Create an expense, then record what the request URL, method, headers, body, status and response look like. Write them in a notes file.
- **Check:** What's the difference between `@PathVariable Long id` and `@RequestParam int page`?

### Day 5: Validation and error handling
- **Learn:** Bean Validation annotations, `@Valid`, `@RestControllerAdvice`, `@ExceptionHandler`. ([Spring: Validation](https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html))
- **Read:** [ApiExceptionHandler.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/controller/ApiExceptionHandler.java) and the `ExpenseRequest` record.
- **Task:** Send a bad expense on purpose (empty description, total `0`, currency `USD`) using DevTools "Copy as fetch" and edit it in the console. Look at the `fieldErrors` you get back. Then add `@Size(min = 3)` to `description` and see the new error.
- **Check:** Why does the catch-all handler return a generic message instead of `exception.getMessage()`?

### Saturday: Review
- Explain out loud (or write) the backend part of the request-flow diagram above.
- Re-do any task you skipped. Commit your notes.

---

## Week 2: Databases (PostgreSQL, SQL, JPA, Flyway)

### Day 6: SQL basics on your real data
- **Learn:** `SELECT`, `WHERE`, `JOIN`, `GROUP BY`, `SUM`. ([PostgreSQL tutorial](https://www.postgresql.org/docs/current/tutorial-sql.html))
- **Read:** [V4__create_expenses.sql](bill-splitter-backend/src/main/resources/db/migration/V4__create_expenses.sql).
- **Task:** Open `psql` or pgAdmin on your dev DB. Write queries for: (1) all expenses in one group, (2) total paid per user in a group, (3) total *share* per user in a group (join `expense_splits` with `users`).
- **Check:** Your query (2) minus query (3) should equal what the Balances page shows. Does it?

### Day 7: Constraints: the database as a safety net
- **Learn:** Primary keys, foreign keys, `UNIQUE`, `CHECK`, composite foreign keys.
- **Read:** V4 again. Find `FOREIGN KEY (group_id, payer_id) REFERENCES group_members(...)`.
- **Task:** In `psql`, try to `INSERT` an expense with `total = -5`, then one with a payer who isn't in the group. Read the errors. Then write in your notes which **business rule** each constraint enforces.
- **Check:** Why enforce "payer must be a member" in **both** Java and SQL?

### Day 8: Flyway migrations
- **Learn:** Versioned migrations, the `flyway_schema_history` table, why you never edit an applied migration. ([Flyway concepts](https://documentation.red-gate.com/fd/migrations-184127470.html))
- **Read:** All files in [db/migration](bill-splitter-backend/src/main/resources/db/migration/) in order (V1 → V6). Note: V3 is a **Java** migration.
- **Task:** `SELECT * FROM flyway_schema_history;`. Then write a `V7__add_expense_note.sql` that adds a nullable `note VARCHAR(300)` column to `expenses`. Start the app and see it applied. *(Practice branch only. Afterwards drop the column, delete the V7 row from history, and delete the file.)*
- **Check:** What does `spring.jpa.hibernate.ddl-auto=validate` do, and why is it safer than `update`?

### Day 9: JPA entities and relationships
- **Learn:** `@Entity`, `@Id`, `@ManyToOne`, `FetchType.LAZY`, `@Enumerated`. ([Spring Data JPA reference](https://docs.spring.io/spring-data/jpa/reference/))
- **Read:** [Expense.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/Expense.java), [ExpenseSplit.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseSplit.java), [User.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/entity/User.java).
- **Task:** Map each field of `Expense` to its column in V4 in a two-column table in your notes. Then temporarily set `spring.jpa.show-sql=true`, load the expenses page, and look at the SQL Hibernate generates.
- **Check:** What is the "N+1 query problem" and how does `@EntityGraph` in `ExpenseRepository` avoid it?

### Day 10: Repositories and queries
- **Learn:** Derived query methods (`findByGroupId`), `@Query` with JPQL, projections, `Pageable`.
- **Read:** [ExpenseRepository.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseRepository.java), [MoneyProjection.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/MoneyProjection.java).
- **Task:** Add a derived method `long countByGroupIdAndVoidedFalse(Long groupId)` and expose it at `GET /api/groups/{id}/expense-count` (check membership with `GroupAccess.requireMember` first!).
- **Check:** Translate the `paidByMember` JPQL into plain SQL.

### Saturday: Review
- Draw an ER diagram of all tables (users, expense_groups, group_members, group_invitations, expenses, expense_splits, expense_revisions, settlements) with their foreign keys.

---

## Week 3: Security, transactions and backend testing

### Day 11: Passwords and BCrypt
- **Learn:** Hashing vs. encryption, salt, why BCrypt is slow on purpose.
- **Read:** [AuthService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/service/AuthService.java). Find `dummyHash`. It defends against *timing attacks*. Find out what that means.
- **Task:** Look at the `password` column in `users`. Write a 5-line Java `main` that calls `new BCryptPasswordEncoder().encode("abc")` twice and prints both. Why are they different? Then use `matches()` to verify each.
- **Check:** Why does the code reject passwords longer than 72 bytes?

### Day 12: JWT
- **Learn:** JWT structure (header.payload.signature), signing with HMAC, `exp`, `iss`, `sub`. ([jwt.io intro](https://jwt.io/introduction))
- **Read:** [JwtService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/service/JwtService.java).
- **Task:** Copy your token from browser `localStorage` and paste it into jwt.io's debugger (use a **dev** token only). Identify `sub`, `iss`, `exp`. Then change one character of the payload and call `/api/user/profile` with it. What status do you get, and why?
- **Check:** The payload is readable by anyone. Why is it still secure?

### Day 13: Spring Security filter chain
- **Learn:** Filters, `SecurityFilterChain`, `OncePerRequestFilter`, `SecurityContextHolder`, CORS, stateless sessions. ([Spring Security architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html))
- **Read:** [SecurityConfig.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/security/SecurityConfig.java) and [JwtAuthenticationFilter.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/security/JwtAuthenticationFilter.java).
- **Task:** Add a `log.info` in the filter printing the request path and resolved user id. Make three requests: no header, a bad header, a valid token. Trace each through the code by hand before you look at the log.
- **Check:** Why is CSRF protection disabled here, and why is that OK for a JWT-in-header API? Why does `jwtFilterRegistration()` set `enabled(false)`?

### Day 14: Authorization (who may touch what)
- **Learn:** Authentication ≠ authorization. Why return **404** instead of 403 for groups you're not in.
- **Read:** [GroupAccess.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/groups/GroupAccess.java) and the `respond` method in [SettlementService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/settlements/SettlementService.java).
- **Task:** Log in as a user who is NOT in a group and try to `GET /api/groups/{id}` for that group. Then list every service method that calls `requireMember` or `lockForMember`.
- **Check:** Why does only the *recipient* get to confirm a repayment?

### Day 15: Transactions, isolation and locking
- **Learn:** `@Transactional`, rollback, isolation levels (`READ_COMMITTED`, `REPEATABLE_READ`), optimistic locking with `@Version`, pessimistic locking. ([Spring: Transaction management](https://docs.spring.io/spring-framework/reference/data-access/transaction.html))
- **Read:** Top of [ExpenseService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/ExpenseService.java) (`create`, `edit`), and `@Version` in `Expense.java`.
- **Task:** Open the same expense's edit page in two browser tabs. Save in tab 1, then save in tab 2. Find which handler in `ApiExceptionHandler` produced tab 2's message.
- **Check:** What would happen without `@Transactional` if saving the shares failed after the expense row was saved?

### Day 16: Backend testing
- **Learn:** JUnit 5 (`@Test`, `@BeforeEach`), AssertJ, `@SpringBootTest`, H2 in PostgreSQL mode.
- **Read:** [ExpensesHttpTests.java](bill-splitter-backend/src/test/java/com/example/bill_splitter_backend/expenses/ExpensesHttpTests.java), first 2–3 tests.
- **Task:** Run one test class: `.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' '-Dtest=ExpensesHttpTests' test`. Then write a **plain unit test** (no Spring) for `EqualSplitCalculator`: `allocate(new BigDecimal("100"), List.of(3L,1L,2L))` must give `1→33.34, 2→33.33, 3→33.33`.
- **Check:** Why is a plain unit test faster than `@SpringBootTest`? When do you need the latter?

### Saturday: Review
- Explain, step by step, what happens from "user clicks Login" to "the dashboard calls `/api/user/profile` successfully".

---

## Week 4: TypeScript and Angular basics

### Day 17: TypeScript essentials
- **Learn:** Types, interfaces, union types (`'OWNER' | 'MEMBER'`), generics (`get<GroupSummary[]>`), `readonly`, arrow functions. ([TS Handbook](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html))
- **Read:** [groups-api.ts](bill-splitter-frontend/src/app/features/groups/groups-api.ts) and [api.ts](bill-splitter-frontend/src/app/core/api.ts).
- **Task:** Compare `GroupSummary` (TS) with the Java DTO in `GroupDtos.java`. Change a field name in the TS interface and run `npm.cmd run build`. Read the compile errors, then undo.
- **Check:** TypeScript types disappear at runtime. So what actually guarantees the backend sends the right shape?

### Day 18: Components and templates
- **Learn:** Standalone components, `templateUrl`/`styleUrl`, interpolation `{{ }}`, property binding `[x]`, event binding `(x)`, new control flow `@if` / `@for`. ([angular.dev: Components](https://angular.dev/essentials/components))
- **Read:** [groups-page.html](bill-splitter-frontend/src/app/features/groups/groups-page.html) with [groups-page.ts](bill-splitter-frontend/src/app/features/groups/groups-page.ts) side by side.
- **Task:** On the Groups page, show "You own N groups" under the heading, where N counts groups with `role === 'OWNER'`.
- **Check:** Why does `@for` need `track invite.id`?

### Day 19: Signals
- **Learn:** `signal()`, `.set()`, `.update()`, `computed()`, `effect()`. ([angular.dev: Signals](https://angular.dev/guide/signals))
- **Read:** The signals at the top of `GroupsPage`.
- **Task:** Refactor yesterday's count and `visibleGroups()` into `computed()` signals. Verify the UI still updates when you toggle "show archived".
- **Check:** What's the difference between a method called in the template and a `computed()`?

### Day 20: Component inputs/outputs and reuse
- **Learn:** `input()`, `input.required()`, `output()`, `<ng-content>`.
- **Read:** [state-panel.ts](bill-splitter-frontend/src/app/shared/state-panel.ts), [confirmation-panel.ts](bill-splitter-frontend/src/app/shared/confirmation-panel.ts).
- **Task:** Create a shared `MoneyBadge` component: `input.required<string>()` amount, renders green if positive, red if negative, grey if zero. Use it on the group balances page.
- **Check:** How does `StatePanel` tell its parent the "Try again" button was clicked?

### Day 21: Routing and guards
- **Learn:** Routes, child routes, lazy `loadComponent`, `ActivatedRoute` params, functional guards. ([angular.dev: Routing](https://angular.dev/guide/routing))
- **Read:** [app.routes.ts](bill-splitter-frontend/src/app/app.routes.ts), [auth-guard.ts](bill-splitter-frontend/src/app/core/auth-guard.ts), [app-shell.html](bill-splitter-frontend/src/app/core/layout/app-shell.html).
- **Task:** Add a lazy route `/about` with a small component showing the app version. Add a nav link in the shell. Check the Network tab: is its JS file loaded only when you open it?
- **Check:** Why must `groups/:id/expenses/new` appear **before** `groups/:id` in the list?

### Saturday: Review
- Build the whole `MoneyBadge` + `/about` from memory on a fresh branch, without looking at your earlier code.

---

## Week 5: Angular forms, HTTP, RxJS and frontend testing

### Day 22: Reactive Forms
- **Learn:** `FormBuilder`, `FormGroup`, `Validators`, `nonNullable`, `markAllAsTouched`, `getRawValue`. ([angular.dev: Reactive forms](https://angular.dev/guide/forms/reactive-forms))
- **Read:** The `form` and `create()` in `GroupsPage`; then [expense-form-page.ts](bill-splitter-frontend/src/app/features/expenses/expense-form-page.ts).
- **Task:** Add a validator that rejects group names that are only digits (e.g. "1234"), with its own error message in the template.
- **Check:** Why validate on the frontend if the backend validates anyway?

### Day 23: HttpClient and API services
- **Learn:** `HttpClient.get/post/put/delete`, typed responses, `timeout` option, why API calls live in a service.
- **Read:** [expenses-api.ts](bill-splitter-frontend/src/app/features/expenses/expenses-api.ts), [settlements-api.ts](bill-splitter-frontend/src/app/features/settlements/settlements-api.ts).
- **Task:** Call the `/api/groups/{id}/expense-count` endpoint you built on Day 10 from the group detail page and display it.
- **Check:** What does `providedIn: 'root'` mean?

### Day 24: RxJS
- **Learn:** Observable vs. Promise, `subscribe`, `pipe`, `tap`, `catchError`, `finalize`, `forkJoin`, `takeUntilDestroyed`. ([RxJS overview](https://rxjs.dev/guide/overview))
- **Read:** `load()` in `GroupsPage` and [auth-interceptor.ts](bill-splitter-frontend/src/app/interceptors/auth-interceptor.ts).
- **Task:** In a scratch file, use `of`, `delay`, `forkJoin` and `finalize` to simulate two API calls (500 ms and 1500 ms). Log when each finishes and when `forkJoin` emits.
- **Check:** What happens to a `forkJoin` if one of the inner requests errors?

### Day 25: Interceptors and auth on the frontend
- **Learn:** Functional interceptors, `request.clone`, `inject()` outside constructors, `localStorage`, the `storage` event.
- **Read:** [auth.ts](bill-splitter-frontend/src/app/services/auth.ts) completely.
- **Task:** Log in, then in DevTools set `localStorage.token = 'garbage'` and click a page. Trace exactly which lines in `auth.ts` / the interceptor / the guard run. Then open two tabs and log out in one: explain why the other tab logs out too.
- **Check:** Why does the interceptor compare `currentToken === token` before logging out on a 401?

### Day 26: Frontend testing with Vitest
- **Learn:** `describe`/`it`/`expect`, `vi.fn()`, `TestBed`, mocking a service, `Subject` to control timing. ([angular.dev: Testing](https://angular.dev/guide/testing))
- **Read:** [login.spec.ts](bill-splitter-frontend/src/app/login/login.spec.ts), [groups-page.spec.ts](bill-splitter-frontend/src/app/features/groups/groups-page.spec.ts).
- **Task:** Run `npm.cmd test`. Then write tests for `toPaise` and `equalShares` in [money.ts](bill-splitter-frontend/src/app/features/expenses/money.ts): `toPaise('10.5') === 1050`, `toPaise('abc') === null`, `equalShares('100', [3,1,2])` gives 33.34/33.33/33.33. Also write one test for your `MoneyBadge`.
- **Check:** In the login test, why is a `Subject` used instead of `of(...)`?

### Saturday: Review
- Explain the **frontend** half of the request-flow diagram with every RxJS operator involved.

---

## Week 6: The hard parts, then build a feature yourself

### Day 27: Money math (the core of this app)
- **Learn:** Why `0.1 + 0.2 !== 0.3`, `BigDecimal`, integer paise, `BigInt`, largest-remainder (Hamilton) rounding.
- **Read:** [EqualSplitCalculator.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/EqualSplitCalculator.java), [SplitCalculator.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/SplitCalculator.java), `splitShares` in `money.ts`.
- **Task:** `SplitCalculator.allocate` is very dense (one-liners, short names). **Refactor it for readability**: split into `allocateExact`, `allocateProportional`, and `validateValues` methods with clear variable names. Your Day 16 tests plus `ExpensesHttpTests` must still pass.
- **Check:** By hand: split ₹10.00 by weights 1:1:1. Who gets the extra paisa and why?

### Day 28: Idempotency and safe retries
- **Learn:** What an idempotent request is; why disabling a button isn't enough; request IDs (UUID).
- **Read:** The `findByCreatorIdAndRequestId` logic in `ExpenseService.create`, `UNIQUE (creator_id, request_id)` in V4, and where the frontend generates `requestId` in `expense-form-page.ts`.
- **Task:** In DevTools, "Copy as fetch" a create-expense request and run it twice in the console. Check status codes (201 then 200) and confirm only one row in the DB. Then change the amount but keep the `requestId`. What happens?
- **Check:** Why does the server compare a *fingerprint* of the request on retry?

### Day 29: Balances and the settlement algorithm
- **Learn:** Derived data vs. stored data; invariants (balances must sum to zero); greedy algorithms.
- **Read:** [BalanceService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/expenses/BalanceService.java), `suggestions` in [SettlementService.java](bill-splitter-backend/src/main/java/com/example/bill_splitter_backend/settlements/SettlementService.java), [BALANCES.md](BALANCES.md).
- **Task:** On paper: A=+500, B=−200, C=−200, D=−100. Run the greedy algorithm by hand. Then build that exact scenario in the app and compare.
- **Check:** Why does the code *throw* if balances don't sum to zero instead of just showing them?

### Day 30: Capstone planning (Step 7 of your roadmap)
- **Read:** "Step 7 – Personal expense management" in [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md).
- **Task:** Design a **minimal** version: a `personal_expenses` table (id, owner_id, description, category, amount, expense_date, created_at). Write down: the migration, entity, repository, DTO records, 3 endpoints (create, list paged, delete), and 1 Angular page. No AI tools for code this week, only docs.

### Days 31–35: Build it yourself, one layer per day
| Day | Build | Prove it works |
|---|---|---|
| 31 | `V7__create_personal_expenses.sql` + entity + repository | App starts with `ddl-auto=validate` |
| 32 | Service + controller + DTOs with validation, owner-only access | Requests via DevTools; another user gets 404 |
| 33 | Backend HTTP test (copy the style of `ExpensesHttpTests`) | `mvnw test` is green |
| 34 | Angular API service + page with reactive form + list using signals | Create/list/delete in browser |
| 35 | Vitest spec for the page + monthly total via `computed()` | `npm.cmd test` is green |

After this, you've built a feature through every layer yourself, and you can explain every line of it in an interview.

---

## Progress tracker

Tick these off as you go:

- [ ] Week 1: Java and Spring Boot
- [ ] Week 2: Databases
- [ ] Week 3: Security, transactions, testing
- [ ] Week 4: TypeScript and Angular basics
- [ ] Week 5: Forms, HTTP, RxJS, testing
- [ ] Week 6: Hard parts and capstone

## Tips

- **Keep a `NOTES.md`** with one paragraph per day in your own words. Writing is how it sticks.
- **Break things on purpose.** Remove an annotation, a guard, a constraint, and watch what fails. That teaches you what each piece is for.
- **Don't copy-paste in Weeks 4–6.** Type it out, even if you're looking at the original.
- If a day takes more than 2 hours, split it across two days. Consistency beats speed.
