$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$envPath = Join-Path $projectRoot '.env'

Write-Host ''
Write-Host 'Mood to Music - YouTube Data API setup' -ForegroundColor Cyan
Write-Host 'The API key is stored only in this local project folder.'
Write-Host 'Do not share it in chat or commit .env to Git.'
Write-Host ''
Write-Host 'Before entering the key: enable YouTube Data API v3 in Google Cloud Console.' -ForegroundColor Yellow
Write-Host 'Create an API key and restrict it to YouTube Data API v3.'
Write-Host ''

$existingLines = @()
if (Test-Path -LiteralPath $envPath) {
    $existingLines = @(Get-Content -LiteralPath $envPath)
    $existingKeyLine = $existingLines | Where-Object { $_ -match '^\s*YOUTUBE_API_KEY\s*=' } | Select-Object -First 1
    if ($existingKeyLine) {
        Write-Host 'A YouTube API key is already configured in this folder.' -ForegroundColor Green
        $replace = Read-Host 'Replace it? Type Y to replace, or press Enter to keep it'
        if ($replace -notmatch '^(y|yes)$') {
            Write-Host 'Existing key kept. Nothing changed.' -ForegroundColor Green
            exit 0
        }
    }
}

$apiKey = (Read-Host 'Paste your YouTube Data API key').Trim()
if ([string]::IsNullOrWhiteSpace($apiKey)) {
    Write-Host 'No API key entered. Nothing changed.' -ForegroundColor Yellow
    exit 1
}
if ($apiKey -match '[\r\n=\s]') {
    Write-Host 'The API key contains unsupported whitespace or characters.' -ForegroundColor Red
    exit 1
}

$keptLines = @($existingLines | Where-Object { $_ -notmatch '^\s*YOUTUBE_API_KEY\s*=' })
$keptLines += "YOUTUBE_API_KEY=$apiKey"
if (-not ($keptLines | Where-Object { $_ -match '^\s*YOUTUBE_REGION\s*=' })) {
    $keptLines += 'YOUTUBE_REGION=ID'
}
$contents = ($keptLines -join "`r`n") + "`r`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($envPath, $contents, $utf8NoBom)
Write-Host ''
Write-Host 'YouTube API key saved to .env.' -ForegroundColor Green
Write-Host 'Restart Mood to Music after closing the running server (Ctrl+C).' -ForegroundColor Cyan
