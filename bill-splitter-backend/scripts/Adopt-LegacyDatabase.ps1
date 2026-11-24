param([int]$Port = 18080)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Database.ps1') -Action VerifyLegacy
& (Join-Path $PSScriptRoot 'Database.ps1') -Action Backup
$before = & (Join-Path $PSScriptRoot 'Database.ps1') -Action Fingerprint
$backendRoot = Split-Path -Parent $PSScriptRoot
Push-Location $backendRoot
try {
    & '.\mvnw.cmd' ('-Dmaven.repo.local=' + (Join-Path $backendRoot '.m2\repository')) '-DskipTests' '--no-transfer-progress' package
    if ($LASTEXITCODE -ne 0) { throw 'Backend packaging failed; no baseline was applied.' }
    $javaPath = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\java.exe' } else { 'java.exe' }
    $logFile = Join-Path $backendRoot '.backups\adoption-startup.log'
    $errorFile = Join-Path $backendRoot '.backups\adoption-startup-error.log'
    # Direct Java process so we can stop only the temporary server we started.
    # Version 0 runs V1 too; the preflight-verified users table is preserved.
    $server = Start-Process -FilePath $javaPath -ArgumentList @('-jar', 'target/bill-splitter-backend-0.0.1-SNAPSHOT.jar', '--spring.profiles.active=dev', '--spring.flyway.baseline-on-migrate=true', '--spring.flyway.baseline-version=0', ('--server.port=' + $Port)) -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $logFile -RedirectStandardError $errorFile
    try {
        $deadline = (Get-Date).AddSeconds(60)
        do {
            if ($server.HasExited) { throw ('Temporary backend exited. Inspect ' + $logFile + ' and ' + $errorFile) }
            $started = (Test-Path -LiteralPath $logFile) -and (Select-String -LiteralPath $logFile -Pattern 'Started BillSplitterBackendApplication' -Quiet)
            if (-not $started) { Start-Sleep -Seconds 1 }
        } until ($started -or (Get-Date) -gt $deadline)
        if (-not $started) { throw ('Backend startup timed out. Inspect ' + $logFile) }
        $after = & (Join-Path $PSScriptRoot 'Database.ps1') -Action Fingerprint
        if (($before -join "`n") -ne ($after -join "`n")) { throw 'User records changed during adoption; inspect the backup and database before proceeding.' }
        & (Join-Path $PSScriptRoot 'Database.ps1') -Action History
        Write-Output 'Database adopted; Hibernate validation passed and every existing user field is unchanged. Start the backend normally now.'
    } finally {
        if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
    }
} finally {
    Pop-Location
}
