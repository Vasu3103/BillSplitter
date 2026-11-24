param(
    [ValidateSet('Inspect', 'Backup', 'Migrate', 'VerifyLegacy', 'TestMigrations', 'TestBrowser', 'History', 'Fingerprint')]
    [string]$Action = 'Inspect',
    [ValidateSet('groups', 'expenses', 'balances', 'settlements', 'revisions')][string]$BrowserScenario = 'groups'
)
$ErrorActionPreference = 'Stop'
$backendRoot = Split-Path -Parent $PSScriptRoot
$localSettings = @{}
$localPath = Join-Path $backendRoot 'application-local.properties'
if (Test-Path -LiteralPath $localPath) {
    foreach ($line in Get-Content -LiteralPath $localPath) {
        $separator = $line.IndexOf('=')
        if ($separator -gt 0 -and -not $line.StartsWith('#')) {
            $localSettings[$line.Substring(0, $separator).Trim()] = $line.Substring($separator + 1)
        }
    }
}
$dbAddress = if ($localSettings.ContainsKey('spring.datasource.url')) { $localSettings['spring.datasource.url'] } elseif ($env:DB_URL) { $env:DB_URL } else { 'jdbc:postgresql://localhost:5432/login_db' }
$dbUri = [Uri]($dbAddress -replace '^jdbc:', '')
if ($dbUri.Query) { throw 'Database tools require a JDBC URL without query parameters.' }
$dbUser = if ($localSettings.ContainsKey('spring.datasource.username')) { $localSettings['spring.datasource.username'] } elseif ($env:DB_USERNAME) { $env:DB_USERNAME } else { 'postgres' }
$dbPassword = if ($localSettings.ContainsKey('spring.datasource.password')) { $localSettings['spring.datasource.password'] } else { $env:DB_PASSWORD }
if (-not $dbPassword) { throw 'Set DB_PASSWORD or configure application-local.properties.' }
$toolDirectory = if ($env:POSTGRES_BIN) { $env:POSTGRES_BIN } else { 'C:\Program Files\PostgreSQL\18\bin' }
$psqlPath = Join-Path $toolDirectory 'psql.exe'
$dumpPath = Join-Path $toolDirectory 'pg_dump.exe'
$connectionArguments = @('--host', $dbUri.Host, '--port', $(if ($dbUri.Port -gt 0) { $dbUri.Port } else { 5432 }), '--username', $dbUser, '--dbname', $dbUri.AbsolutePath.TrimStart('/'), '--no-password')
$previousPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = $dbPassword
    switch ($Action) {
        'Migrate' {
            # Back up before normal Flyway startup, and compare all pre-existing rows.
            & $PSCommandPath -Action Backup
            $fingerprintSql = @'
SELECT md5(coalesce(string_agg(row(t.*)::text, '|' ORDER BY id), '')) FROM public.users t
UNION ALL SELECT md5(coalesce(string_agg(row(t.*)::text, '|' ORDER BY id), '')) FROM public.expense_groups t
UNION ALL SELECT md5(coalesce(string_agg(row(t.*)::text, '|' ORDER BY id), '')) FROM public.group_members t
UNION ALL SELECT md5(coalesce(string_agg(row(t.*)::text, '|' ORDER BY id), '')) FROM public.group_invitations t
UNION ALL SELECT md5(coalesce(string_agg(row(id,group_id,payer_id,creator_id,request_id,description,category,total,currency,expense_date,created_at)::text, '|' ORDER BY id), '')) FROM public.expenses
UNION ALL SELECT md5(coalesce(string_agg(row(id,expense_id,group_id,user_id,amount)::text, '|' ORDER BY id), '')) FROM public.expense_splits
UNION ALL SELECT md5(coalesce(string_agg(row(t.*)::text, '|' ORDER BY id), '')) FROM public.settlements t;
'@
            $before = & $psqlPath @connectionArguments -X -At -v ON_ERROR_STOP=1 -c $fingerprintSql
            if ($LASTEXITCODE -ne 0) { throw 'Existing data fingerprint failed; use one-time adoption for a users-only database.' }
            $jarPath = Join-Path $backendRoot 'target\bill-splitter-backend-0.0.1-SNAPSHOT.jar'
            if (-not (Test-Path -LiteralPath $jarPath)) { throw 'Package the backend before migrating.' }
            $javaPath = Join-Path $env:JAVA_HOME 'bin\java.exe'
            $logPath = Join-Path $backendRoot ('.backups\migration-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
            $errorPath = $logPath + '.err'
            $oldUrl = $env:DB_URL; $oldUser = $env:DB_USERNAME; $oldPassword = $env:DB_PASSWORD; $oldKey = $env:JWT_SECRET
            $process = $null
            try {
                $env:DB_URL = $dbAddress; $env:DB_USERNAME = $dbUser; $env:DB_PASSWORD = $dbPassword
                $env:JWT_SECRET = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
                $process = Start-Process -FilePath $javaPath -ArgumentList @('-jar', ('"' + $jarPath + '"'), '--spring.profiles.active=migration-run', '--server.port=18083', '--server.address=127.0.0.1') -WorkingDirectory $backendRoot -WindowStyle Hidden -RedirectStandardOutput $logPath -RedirectStandardError $errorPath -PassThru
                $ready = $false
                for ($attempt = 0; $attempt -lt 400; $attempt++) {
                    $process.Refresh()
                    if ($process.HasExited) { throw ('Migration startup failed; inspect ' + $logPath) }
                    if ((Get-Content -LiteralPath $logPath -Raw -ErrorAction SilentlyContinue) -match 'Started BillSplitterBackendApplication') { $ready = $true; break }
                    Start-Sleep -Milliseconds 100
                }
                if (-not $ready) { throw ('Migration startup timed out; inspect ' + $logPath) }
                $after = & $psqlPath @connectionArguments -X -At -v ON_ERROR_STOP=1 -c $fingerprintSql
                if ($LASTEXITCODE -ne 0 -or ($before -join '|') -ne ($after -join '|')) { throw 'Existing data preservation check failed.' }
                & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c 'SELECT version,description,success FROM public.flyway_schema_history ORDER BY installed_rank;'
                if ($LASTEXITCODE -ne 0) { throw 'Migration history check failed.' }
                Write-Output 'Normal Flyway startup and Hibernate validation passed; existing users, groups, memberships, invitations, pre-V6 expense/share fields and repayments are unchanged.'
            } finally {
                if ($process) { $process.Refresh(); if (-not $process.HasExited) { Stop-Process -Id $process.Id; $process.WaitForExit() } }
                $env:DB_URL = $oldUrl; $env:DB_USERNAME = $oldUser; $env:DB_PASSWORD = $oldPassword; $env:JWT_SECRET = $oldKey
            }
        }
        'TestBrowser' {
            Push-Location $backendRoot
            try {
                & '.\mvnw.cmd' ('-Dmaven.repo.local=' + (Join-Path $backendRoot '.m2\repository')) '-DskipTests' '--no-transfer-progress' package
                if ($LASTEXITCODE -ne 0) { throw 'Backend packaging failed.' }
            } finally { Pop-Location }
            $testSchema = 'browser_groups_' + [Guid]::NewGuid().ToString('N')
            $fingerprintSql = "SELECT md5(coalesce(string_agg(row(id,name,email,password)::text, '|' ORDER BY id), '')) FROM public.users;"
            $before = & $psqlPath @connectionArguments -X -At -v ON_ERROR_STOP=1 -c $fingerprintSql
            if ($LASTEXITCODE -ne 0) { throw 'Could not fingerprint existing users.' }
            & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c ('CREATE SCHEMA ' + $testSchema)
            if ($LASTEXITCODE -ne 0) { throw 'Could not create browser test schema.' }
            $oldUrl = $env:BROWSER_DB_URL; $oldUser = $env:BROWSER_DB_USERNAME; $oldPassword = $env:BROWSER_DB_PASSWORD; $oldSchema = $env:BROWSER_DB_SCHEMA
            try {
                $env:BROWSER_DB_URL = $dbAddress + '?currentSchema=' + $testSchema
                $env:BROWSER_DB_USERNAME = $dbUser; $env:BROWSER_DB_PASSWORD = $dbPassword; $env:BROWSER_DB_SCHEMA = $testSchema
                & node.exe (Join-Path $backendRoot '..\bill-splitter-frontend\scripts\verify-groups.cjs') $BrowserScenario
                if ($LASTEXITCODE -ne 0) { throw 'Browser walkthrough failed.' }
            } finally {
                $env:BROWSER_DB_URL = $oldUrl; $env:BROWSER_DB_USERNAME = $oldUser; $env:BROWSER_DB_PASSWORD = $oldPassword; $env:BROWSER_DB_SCHEMA = $oldSchema
                # The only dropped schema is this invocation's generated test schema.
                & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c ('DROP SCHEMA ' + $testSchema + ' CASCADE')
                if ($LASTEXITCODE -ne 0) { throw 'Could not remove browser test schema.' }
                $after = & $psqlPath @connectionArguments -X -At -v ON_ERROR_STOP=1 -c $fingerprintSql
                if ($LASTEXITCODE -ne 0 -or ($before -join '') -ne ($after -join '')) { throw 'Existing user preservation check failed.' }
                Write-Output 'Temporary browser data removed; existing user records are unchanged.'
            }
        }
        'TestMigrations' {
            $previousUrl = $env:POSTGRES_TEST_URL
            $previousUser = $env:POSTGRES_TEST_USERNAME
            $previousTestPassword = $env:POSTGRES_TEST_PASSWORD
            Push-Location $backendRoot
            try {
                $env:POSTGRES_TEST_URL = $dbAddress
                $env:POSTGRES_TEST_USERNAME = $dbUser
                $env:POSTGRES_TEST_PASSWORD = $dbPassword
                & '.\mvnw.cmd' ('-Dmaven.repo.local=' + (Join-Path $backendRoot '.m2\repository')) '-Dtest=PostgresMigrationTests,PostgresGroupsHttpTests,PostgresExpensesHttpTests' test
                if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL migration tests failed.' }
            } finally {
                Pop-Location
                $env:POSTGRES_TEST_URL = $previousUrl
                $env:POSTGRES_TEST_USERNAME = $previousUser
                $env:POSTGRES_TEST_PASSWORD = $previousTestPassword
            }
        }
        'History' {
            & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c 'SELECT installed_rank, version, description, type, success FROM public.flyway_schema_history ORDER BY installed_rank;'
            if ($LASTEXITCODE -ne 0) { throw 'Migration history inspection failed.' }
        }
        'Fingerprint' {
            # Compare before/after without displaying account fields or password hashes.
            & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c "SELECT count(*) AS user_count, md5(coalesce(string_agg(row(id,name,email,password)::text, '|' ORDER BY id), '')) AS user_fingerprint FROM public.users;"
            if ($LASTEXITCODE -ne 0) { throw 'User preservation check failed.' }
        }
        'Inspect' {
            & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 -c "SELECT table_name, column_name, data_type, is_nullable, is_identity FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;"
            if ($LASTEXITCODE -ne 0) { throw 'Database inspection failed.' }
        }
        'VerifyLegacy' {
            & $psqlPath @connectionArguments -X -v ON_ERROR_STOP=1 --file (Join-Path $PSScriptRoot 'verify-legacy.sql')
            if ($LASTEXITCODE -ne 0) { throw 'Legacy schema verification failed; no baseline was applied.' }
        }
        'Backup' {
            $backupDirectory = Join-Path $backendRoot '.backups'
            New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
            $backupFile = Join-Path $backupDirectory ('before-flyway-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
            & $dumpPath @connectionArguments --format=custom --file $backupFile
            if ($LASTEXITCODE -ne 0) { throw 'Database backup failed.' }
            if ((Get-Item -LiteralPath $backupFile).Length -eq 0) { throw 'Database backup is empty.' }
            & (Join-Path $toolDirectory 'pg_restore.exe') --list $backupFile | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'Database backup archive verification failed.' }
            Write-Output ('Verified backup: ' + $backupFile)
        }
    }
} finally {
    $env:PGPASSWORD = $previousPassword
}
