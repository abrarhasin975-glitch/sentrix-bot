# SENTRIX bot + dashboard keeper
# Starts the bot, and restarts it automatically if it ever stops.
# Dashboard: https://sentrix.tail6993d9.ts.net
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$env:PORT = '3000'
$logDir = Join-Path $root 'logs'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$log = Join-Path $logDir 'bot.log'

while ($true) {
  if ((Test-Path $log) -and ((Get-Item $log).Length -gt 5MB)) {
    Move-Item $log "$log.old" -Force
  }
  Add-Content -Path $log -Value ("[{0}] starting SENTRIX" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
  & cmd /c "node index.js >> `"$log`" 2>&1"
  Add-Content -Path $log -Value ("[{0}] SENTRIX stopped, restarting in 10s" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
  Start-Sleep -Seconds 10
}
