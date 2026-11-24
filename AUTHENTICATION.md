# Authentication foundation

## Run locally

Your existing PostgreSQL password and a new random JWT key were saved in
`bill-splitter-backend/application-local.properties`. This file is ignored by Git.
The default database is still `login_db`, user `postgres`, port `5432`.
Start PostgreSQL before starting the backend.

From the backend directory, in PowerShell:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' spring-boot:run
```

From the frontend directory, in another terminal:

```powershell
npm.cmd start
```

Open http://localhost:4200. Create an account, log in, reload the dashboard,
then log out. Existing accounts can still log in with their saved passwords.
Old tokens are invalid after this update; log in again.

For a fresh checkout, copy `application-local.example.properties` to
`application-local.properties`, fill in your PostgreSQL password, and generate
a signing key. In PowerShell:

```powershell
$jwtBytes = New-Object byte[] 48
$jwtGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$jwtGenerator.GetBytes($jwtBytes)
$jwtGenerator.Dispose()
[Convert]::ToBase64String($jwtBytes)
```

Paste that output into your ignored local file. Do not share the key.
Always run Maven from the backend root so it finds the local configuration.

Without a local file, configure `DB_PASSWORD` and `JWT_SECRET` as environment
variables. Optional settings: `DB_URL`, `DB_USERNAME`, `PORT`,
`JWT_EXPIRATION_SECONDS` (default 3600; range 1–86400).
The default `dev` profile imports the local file and it overrides environment
password/key properties. Other active profiles do not import it. Backend startup
fails if required secrets are missing. See `bill-splitter-backend/README.md`.

The frontend API address is centralized in `src/app/core/api.ts`.
CORS currently allows the Angular development origin `http://localhost:4200`.

## How a request travels through the app

1. Angular reactive forms validate fields and show loading/errors.
2. Registration sends only name, email, and password. Confirmation stays in Angular.
3. Spring validates the request, normalizes email, hashes passwords with BCrypt,
   and saves the user through JPA.
4. Login checks the hash and returns a signed JWT plus expiry in milliseconds.
5. Angular stores the token and schedules logout at expiry.
6. The interceptor adds Bearer credentials only to protected backend API requests.
7. Spring verifies signature, issuer, and expiry and loads the account by user ID.
8. The profile endpoint returns a DTO with id, name, and email, never the password.

Frontend guards control navigation. The backend enforces access to account data.
JWT decoding in Angular is only an expiry check; Spring verifies authenticity.
An expired or rejected session returns the user to login. Network/server failures
show retryable errors rather than clearing the session. Requests time out after
15 seconds. Logout synchronizes across browser tabs.

## API contract

| Endpoint | Result |
| --- | --- |
| POST /api/auth/register | 201 with id, name, email |
| POST /api/auth/login | 200 with token, expiresAt |
| GET /api/user/profile | 200 with id, name, email; Bearer token required |

Errors have `status`, `message`, and `fieldErrors`.
Invalid input returns 400, incorrect credentials or rejected tokens return 401,
duplicate registration returns 409, and unexpected failures return a generic 500.

Passwords require 8–72 characters for new registrations and at most 72 UTF-8
bytes, matching BCrypt's byte limit. Existing shorter passwords remain usable
for login. Email lookup is case insensitive; new addresses are saved lowercase.
If older records contain multiple accounts differing only by email case,
reconcile them before using case-insensitive login.

## Verification

Backend:
```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-18.0.2.1'
.\mvnw.cmd '-Dmaven.repo.local=.m2/repository' test
```

Tests use H2 in PostgreSQL compatibility mode and an isolated test key. They do
not edit your PostgreSQL database. They exercise real HTTP requests through the
Spring security chain. H2 does not replace PostgreSQL-specific integration tests.

Verified after Step 6: the 8 authentication HTTP tests still pass, alongside
10 group and 29 financial HTTP tests, 67 Angular tests, and production build.
The 44 PostgreSQL checks cover migrations, group/financial behavior, preserved
users and migrated login. Real browser expense checks also use actual login.

Frontend:
```powershell
npm.cmd test -- --watch=false
npm.cmd run build
```

## Current session scope

This is an expiring Bearer-token system: a page reload restores the session,
and expiry requires another login. Logout removes the browser's token; it does
not revoke an already copied token on the server, which remains valid until
expiry. Tokens in localStorage must be protected from script injection.

Before a public deployment, add login rate limiting, password recovery,
email verification, HTTPS, and an explicit session/revocation design. An HttpOnly
cookie or rotating refresh-token design also needs corresponding CSRF protection.
Flyway now manages schema changes and Hibernate validates the result. See the
backend README for fresh setup and one-time legacy database adoption.
