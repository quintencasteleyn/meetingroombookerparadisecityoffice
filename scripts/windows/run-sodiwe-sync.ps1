# Runs the Sodiwe sync on this Windows computer.
#
# Sodiwe's server (docs.sodiwe.be) only answers certain internet connections,
# and GitHub's servers aren't among them, so the daily sync runs here instead.
# install-sodiwe-sync.ps1 puts this file in %LOCALAPPDATA%\ParadiseCitySodiwe
# and Task Scheduler starts it every day at 11:00.
#
#   -Mode Sync       copy the approved days off into the holiday planner (the daily task)
#   -Mode Preview    show what would change, write nothing
#   -Mode Test       only test the connection to Sodiwe
#   -Mode Update     only download the latest version of the sync
#   -Mode Uninstall  remove the daily task and everything in %LOCALAPPDATA%\ParadiseCitySodiwe
#   -SkipUpdate      use the version already downloaded (the setup uses this)
#
# Every run first downloads the latest version of the sync from GitHub (the
# main branch), so fixes arrive by themselves. If that fails, it uses the
# version it already has. A log of each day is kept in the logs folder.
#
# Keep this file plain ASCII: Windows PowerShell 5.1 reads it as ANSI.

param(
  [ValidateSet('Sync', 'Preview', 'Test', 'Update', 'Uninstall')]
  [string]$Mode = 'Sync',
  [switch]$SkipUpdate
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads very slow in PowerShell 5.1
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { } # Node.js writes UTF-8

$Repo = 'quintencasteleyn/meetingroombookerparadisecityoffice'
$Branch = 'main'
$TaskName = 'Paradise City Office - Sodiwe sync'
$AppDir = Join-Path $env:LOCALAPPDATA 'ParadiseCitySodiwe'
$CodeDir = Join-Path $AppDir 'code'
$DownloadDir = Join-Path $AppDir 'download'
$LogDir = Join-Path $AppDir 'logs'
$SettingsFile = Join-Path $AppDir 'settings.json'
$SecretsFile = Join-Path $AppDir 'secrets.xml'
$MinNode = [version]'22.6.0' # the first Node.js that can read the TypeScript file the sync uses

if ($Mode -eq 'Uninstall') {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Set-Location $env:TEMP
  if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
  Write-Host 'The daily Sodiwe sync is removed from this computer (task, settings, certificate and logs).'
  exit 0
}

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$LogFile = Join-Path $LogDir ('{0:yyyy-MM-dd}.log' -f (Get-Date))

function Write-Log([string]$Text) {
  $line = '{0:HH:mm:ss} {1}' -f (Get-Date), $Text
  Write-Host $line
  Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

# Runs a program, writes its output to the log, and returns its exit code.
function Invoke-Native([string]$Exe, [string[]]$Arguments) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue' # programs write to stderr without failing
  try {
    & $Exe @Arguments 2>&1 | ForEach-Object { Write-Log ([string]$_) }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  return $code
}

function Get-Node {
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Path }
  foreach ($path in @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")) {
    if (Test-Path $path) { return $path }
  }
  throw 'Node.js is not installed. Run the setup again, or install the LTS version from https://nodejs.org.'
}

function Get-HashOrEmpty([string]$Path) {
  if (Test-Path $Path) { return (Get-FileHash -Algorithm SHA256 -Path $Path).Hash }
  return ''
}

# Downloads the latest version of the sync into $CodeDir. Keeps the installed
# packages when the package list didn't change, and the old version when the
# download fails.
function Update-Code {
  $zip = Join-Path $AppDir 'download.zip'
  if (Test-Path $DownloadDir) { Remove-Item -Recurse -Force $DownloadDir }
  try {
    Invoke-WebRequest -UseBasicParsing -TimeoutSec 120 -Uri "https://github.com/$Repo/archive/refs/heads/$Branch.zip" -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $DownloadDir -Force
    $fresh = Get-ChildItem -Path $DownloadDir -Directory | Select-Object -First 1
    if (-not $fresh -or -not (Test-Path (Join-Path $fresh.FullName 'scripts\sodiwe-sync.mjs'))) {
      throw 'the download does not contain the sync'
    }
  } catch {
    if (Test-Path (Join-Path $CodeDir 'scripts\sodiwe-sync.mjs')) {
      Write-Log "Could not download the latest version ($($_.Exception.Message)). Using the version from before."
      return
    }
    throw "Could not download the sync from GitHub: $($_.Exception.Message)"
  } finally {
    Remove-Item -Force -ErrorAction SilentlyContinue $zip
  }

  $oldModules = Join-Path $CodeDir 'node_modules'
  $samePackages = (Get-HashOrEmpty (Join-Path $CodeDir 'package-lock.json')) -eq (Get-HashOrEmpty (Join-Path $fresh.FullName 'package-lock.json'))
  if ($samePackages -and (Test-Path $oldModules)) {
    Move-Item -Path $oldModules -Destination (Join-Path $fresh.FullName 'node_modules')
  }
  if (Test-Path $CodeDir) { Remove-Item -Recurse -Force $CodeDir }
  Move-Item -Path $fresh.FullName -Destination $CodeDir
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $DownloadDir

  if (-not (Test-Path (Join-Path $CodeDir 'node_modules\@supabase\supabase-js'))) {
    Write-Log 'Installing the packages the sync needs (only the first time, or when they change)...'
    $npm = Join-Path (Split-Path (Get-Node)) 'npm.cmd'
    Push-Location $CodeDir
    try {
      $code = Invoke-Native $npm @('ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error')
    } finally {
      Pop-Location
    }
    if ($code -ne 0) { throw "Installing the packages failed (npm exit code $code)." }
  }

  # A newer version of this file takes over from the next run.
  $newRunner = Join-Path $CodeDir 'scripts\windows\run-sodiwe-sync.ps1'
  if ($PSCommandPath -and (Test-Path $newRunner) -and ((Get-HashOrEmpty $newRunner) -ne (Get-HashOrEmpty $PSCommandPath))) {
    Copy-Item -Path $newRunner -Destination $PSCommandPath -Force
    Write-Log 'This script was updated; the new version runs from next time.'
  }
}

function ConvertFrom-Secure([Security.SecureString]$Secure) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  }
}

# Does this Node.js accept a command-line option? (Newer versions drop some "experimental" ones.)
function Test-NodeOption([string]$Node, [string]$Option) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $Node $Option -e 'process.exit(0)' 2>&1 | Out-Null
    return ($LASTEXITCODE -eq 0)
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Invoke-Sync([string]$Flag) {
  if (-not (Test-Path $SettingsFile) -or -not (Test-Path $SecretsFile)) {
    throw 'The settings are missing. Run the setup (install-sodiwe-sync.ps1) again.'
  }
  $node = Get-Node
  $version = [version](& $node -p 'process.versions.node')
  if ($version -lt $MinNode) { throw "Node.js $version is too old: $MinNode or newer is needed. Install the LTS version from https://nodejs.org." }

  $settings = Get-Content -Raw -Path $SettingsFile | ConvertFrom-Json
  $secrets = Import-Clixml -Path $SecretsFile # only this Windows user can decrypt it
  $names = @('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SODIWE_CERT_PFX_BASE64', 'SODIWE_CERT_PASSWORD', 'SODIWE_BASE_URL', 'SODIWE_EMPLOYER', 'SODIWE_ABSENCE_CODES', 'SODIWE_EXCLUDE_CODES')
  $env:SUPABASE_URL = [string]$settings.SupabaseUrl
  $env:SODIWE_EMPLOYER = [string]$settings.Employer
  $env:SODIWE_BASE_URL = [string]$settings.BaseUrl
  $env:SODIWE_ABSENCE_CODES = [string]$settings.AbsenceCodes
  $env:SODIWE_EXCLUDE_CODES = [string]$settings.ExcludeCodes
  $env:SODIWE_CERT_PFX_BASE64 = ConvertFrom-Secure $secrets.CertBase64
  $env:SUPABASE_SERVICE_ROLE_KEY = ConvertFrom-Secure $secrets.ServiceRoleKey

  $arguments = @('--no-warnings')
  foreach ($option in @('--openssl-legacy-provider', '--experimental-strip-types')) {
    # --openssl-legacy-provider: Sodiwe's certificate uses an older encryption.
    if (Test-NodeOption $node $option) { $arguments += $option }
  }
  $arguments += 'scripts/sodiwe-sync.mjs'
  if ($Flag) { $arguments += $Flag }

  Push-Location $CodeDir
  try {
    return Invoke-Native $node $arguments
  } finally {
    Pop-Location
    foreach ($name in $names) { Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue }
  }
}

Write-Log "=== $Mode ==="
try {
  if ($Mode -eq 'Update' -or -not $SkipUpdate -or -not (Test-Path (Join-Path $CodeDir 'scripts\sodiwe-sync.mjs'))) {
    Update-Code
  }
  if ($Mode -eq 'Update') {
    Write-Log 'The sync is up to date.'
    exit 0
  }
  $flags = @{ Sync = ''; Preview = '--dry-run'; Test = '--test' }
  $code = Invoke-Sync ($flags[$Mode])
  Get-ChildItem -Path $LogDir -Filter '*.log' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-60) } | Remove-Item -Force -ErrorAction SilentlyContinue
  if ($code -eq 0) { Write-Log 'Done.' } else { Write-Log "Finished with errors (exit code $code)." }
  exit $code
} catch {
  Write-Log "FAILED: $($_.Exception.Message)"
  exit 1
}
