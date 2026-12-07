$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$envPath = Join-Path $projectRoot '.env'

Write-Host ''
Write-Host 'Mood to Music - Jamendo setup' -ForegroundColor Cyan
Write-Host 'Your Client ID is saved only in this local project folder.'
Write-Host 'It is not included in ZIP updates.'
Write-Host ''

$existingLines = @()
if (Test-Path $envPath) {
    $existingLines = @(Get-Content -LiteralPath $envPath)
    $existingKeyLine = $existingLines | Where-Object { $_ -match '^\s*JAMENDO_CLIENT_ID\s*=' } | Select-Object -First 1
    if ($existingKeyLine) {
        Write-Host 'A Jamendo Client ID is already configured in this folder.' -ForegroundColor Green
        $replace = Read-Host 'Replace it? Type Y to replace, or press Enter to keep it'
        if ($replace -notmatch '^(y|yes)$') {
            Write-Host 'Existing configuration kept. Nothing changed.' -ForegroundColor Green
            exit 0
        }
    }
}

$clientId = (Read-Host 'Paste your personal Jamendo Client ID').Trim()
if ([string]::IsNullOrWhiteSpace($clientId)) {
    Write-Host 'No Client ID entered. Nothing changed.' -ForegroundColor Yellow
    exit 1
}
if ($clientId -eq '709fa152' -or $clientId -match '^(your[_ -]?own[_ -]?client[_ -]?id|your[_ -]?client[_ -]?id|change[_ -]?me)$') {
    Write-Host 'That is a public test/placeholder ID. Use your own Client ID from Jamendo Developer Portal.' -ForegroundColor Red
    exit 1
}
if ($clientId -match '[\r\n=]') {
    Write-Host 'The Client ID contains unsupported characters.' -ForegroundColor Red
    exit 1
}

$keptLines = @($existingLines | Where-Object { $_ -notmatch '^\s*JAMENDO_CLIENT_ID\s*=' })
$keptLines += "JAMENDO_CLIENT_ID=$clientId"
$contents = ($keptLines -join "`r`n") + "`r`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($envPath, $contents, $utf8NoBom)
Write-Host ''
Write-Host 'Jamendo Client ID saved to .env.' -ForegroundColor Green
Write-Host 'Restart Mood to Music after closing the running server (Ctrl+C).' 
