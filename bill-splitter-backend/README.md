# BillSplitter backend

Spring Boot, Java 18, PostgreSQL, JWT authentication, and Flyway migrations.

## Configuration and startup

Run commands from this directory. Start PostgreSQL first. For a fresh checkout,
copy `application-local.example.properties` to `application-local.properties` and
set your database password and random Base64 JWT key. Key generation and API
details are in [AUTHENTICATION.md](../AUTHENTICATION.md).

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' spring-boot:run
```

The default `dev` profile imports the ignored local configuration. Default
connection: `jdbc:postgresql://localhost:5432/login_db`, user `postgres`, port 8080.
For a fresh database, create it in PostgreSQL first and set `spring.datasource.url`
in your local configuration, or `DB_URL` if the local file does not override it.
Flyway creates its tables on the first normal startup.

The checked-in `.mvn/maven.config` uses this project's ignored `.m2/repository`
dependency cache. IntelliJ's Maven importer should have **Use settings from
.mvn/maven.config** enabled. After POM/config changes, use **Reload All Maven
Projects** in its Maven tool window. If the IDE reports that the Flyway migration
package is missing, reload Maven dependencies before building again.

For other environments, activate a profile such as `prod` with
`SPRING_PROFILES_ACTIVE=prod` and provide `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and
`JWT_SECRET`. Other active profiles do not import the developer file. Optional
settings: `PORT` and `JWT_EXPIRATION_SECONDS`. Deployment hardening remains Step 12.

## Migrations and existing databases

Hibernate uses `ddl-auto=validate`; it never creates or updates tables. Flyway has
automatic baselining disabled and clean disabled. Migrations are:

- V1: users, preserving the verified legacy table during adoption.
- V2: groups, memberships, and invitations; their APIs are implemented in Step 2.
- V3: PostgreSQL case-insensitive email uniqueness.
- V4: expenses and exact participant shares; see [EXPENSES.md](../EXPENSES.md).
- V5: repayments with recipient confirmation; see [SETTLEMENTS.md](../SETTLEMENTS.md).
- V6: expense split inputs, versions/voids and immutable revisions; see [EXPENSE_REVISIONS.md](../EXPENSE_REVISIONS.md).

Do not edit applied migrations. Add a new version for schema changes.

Normal startup refuses a non-empty database with no migration history. For the
original users-only database, run this one-time adoption command:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Adopt-LegacyDatabase.ps1
```

The process-local execution-policy override runs these checked-in scripts without
changing machine policy. The script checks the original columns, identity/primary
key, email whitespace/case duplicates, and absence of other public tables/history.
It makes a custom-format backup, checks its archive list, packages the app, and
starts a temporary server on port 18080. An explicit version 0 baseline allows all
migrations to run while preserving users. After Hibernate validates the schema,
it compares a fingerprint of every user field, prints history, and stops the
temporary server. Start normally afterward. Use adoption only once; a database
with history must use normal startup.

Baseline behavior follows [Flyway's baseline documentation](https://documentation.red-gate.com/fd/baseline-277578867.html):
versions at or below the baseline are excluded, which is why adoption explicitly
uses version 0 to retain V1 in the migration run.

Tools default to `C:\Program Files\PostgreSQL\18\bin`; set `POSTGRES_BIN` for
another installation. They use the app's local/environment connection settings,
do not print passwords, and reject JDBC URLs with query parameters.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action Inspect
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action History
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action Backup
```

Backups/logs live in ignored `.backups`. Checking an archive list is not a restore
drill. Restore with `pg_restore` into a separate empty database, inspect it, and
verify startup before directing the app to it. Never restore over development
as a routine test.

## Tests

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Database.ps1 -Action TestMigrations
```

Normal tests run 47 HTTP checks (8 authentication, 10 groups, 29 financial checks) in H2 using
the `test` profile, an isolated key, and real Flyway migrations. H2 uses uppercase `PUBLIC`. The three
PostgreSQL suites skip unless `POSTGRES_TEST_URL` is set. The script sets that URL
and credentials from the configured database, runs tests, then restores the
environment. Each test creates a unique `migration_test_*` schema and removes only
that schema afterward; public account records stay intact. The group suite uses
a generated `groups_test_*` schema to run the same group HTTP contract, including
simultaneous acceptance. The expense suite uses a generated `expenses_test_*` schema.
There are 44 PostgreSQL checks: 10 groups, 29 financial checks and 5 migration checks,
including V3/V4 preservation and V5 upgrade with legacy expense editing/history.
The role needs schema
creation permission. Alternatively, run Maven with `POSTGRES_TEST_URL`,
`POSTGRES_TEST_USERNAME`, and `POSTGRES_TEST_PASSWORD` for a dedicated test database.

PostgreSQL verification covers fresh creation, repeat migration, email uniqueness,
refusal to auto-adopt, explicit adoption with data/sequence preservation, and
login/profile against the adopted schema through Spring security.

## API examples

With the backend running:

```powershell
$baseUrl = 'http://localhost:8080/api'
$registration = @{ name = 'Demo User'; email = 'demo@example.com'; password = 'demo-password-123' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/register" -ContentType 'application/json' -Body $registration
$credentials = @{ email = 'demo@example.com'; password = 'demo-password-123' } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/login" -ContentType 'application/json' -Body $credentials
Invoke-RestMethod -Uri "$baseUrl/user/profile" -Headers @{ Authorization = "Bearer $($session.token)" }
```

Registration creates an account; use a new email or skip it for an existing demo
account. Profile returns `id`, `name`, and `email` only. Group APIs and the browser
walkthrough are documented in [GROUPS.md](../GROUPS.md). Expense endpoints,
the browser walkthrough and backed-up migration helper are in [EXPENSES.md](../EXPENSES.md).
Derived balance/summary APIs and their browser scenario are in [BALANCES.md](../BALANCES.md).
Repayment/confirmation/suggestion/activity endpoints and the core MVP demo are in
[SETTLEMENTS.md](../SETTLEMENTS.md). Use `Database.ps1 -Action Migrate` after packaging
to back up, apply pending migrations, validate startup and compare existing rows
including pre-V6 expense/share fields and complete repayment rows. It stops only
its temporary loopback server on port 18083. Step 6 editing/void/history and
activity filters are documented in [EXPENSE_REVISIONS.md](../EXPENSE_REVISIONS.md).
