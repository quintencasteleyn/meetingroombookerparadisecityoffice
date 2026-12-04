# Sets up the daily Sodiwe sync on this Windows computer.
#
# Open PowerShell (Start menu, type "PowerShell") and paste this one line:
#
#   irm https://raw.githubusercontent.com/quintencasteleyn/meetingroombookerparadisecityoffice/main/scripts/windows/install-sodiwe-sync.ps1 | iex
#
# It:
#   1. installs Node.js if needed (Node.js runs the sync),
#   2. downloads the sync into %LOCALAPPDATA%\ParadiseCitySodiwe,
#   3. asks for the Sodiwe certificate (.pfx) and the Supabase secret key, and
#      keeps them encrypted so that only your Windows user can read them,
#   4. tests the connection to Sodiwe and shows what the sync would change,
#   5. creates a task that syncs every day at 11:00 (or as soon as the computer
#      is on again, when it was off or asleep at 11:00).
#
# Running it again lets you change the certificate or the key. To remove
# everything later, paste:
#
#   powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\ParadiseCitySodiwe\run-sodiwe-sync.ps1" -Mode Uninstall
#
# Keep this file plain ASCII: Windows PowerShell 5.1 reads files as ANSI.

function Install-ParadiseCitySodiweSync {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads very slow in PowerShell 5.1
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $repo = 'quintencasteleyn/meetingroombookerparadisecityoffice'
  $appDir = Join-Path $env:LOCALAPPDATA 'ParadiseCitySodiwe'
  $runner = Join-Path $appDir 'run-sodiwe-sync.ps1'
  $settingsFile = Join-Path $appDir 'settings.json'
  $secretsFile = Join-Path $appDir 'secrets.xml'
  $taskName = 'Paradise City Office - Sodiwe sync'
  $windowsPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $minNode = [version]'22.6.0'
  $defaults = @{
    SupabaseUrl  = 'https://fsuvlliepsukjrfgyqdu.supabase.co'
    Employer     = '29717'   # Paradise City's employer number in Sodiwe
    BaseUrl      = ''        # empty: the sync's default, Sodiwe's own address (docs.sodiwe.be)
    AbsenceCodes = ''        # optional: only these absence codes show
    ExcludeCodes = ''        # optional: these absence codes never show (for example sick leave)
  }

  function Write-Step([string]$Text) {
    Write-Host ''
    Write-Host "== $Text" -ForegroundColor Cyan
  }

  function Read-YesNo([string]$Question, [bool]$Default) {
    $hint = '[y/N]'
    if ($Default) { $hint = '[Y/n]' }
    while ($true) {
      $answer = ([string](Read-Host "$Question $hint")).Trim().ToLower()
      if ($answer -eq '') { return $Default }
      if (@('y', 'yes', 'j', 'ja') -contains $answer) { return $true }
      if (@('n', 'no', 'nee') -contains $answer) { return $false }
    }
  }

  # Runs the daily script in Windows PowerShell and returns its exit code. Only
  # the first call downloads the sync; the ones right after use that copy.
  function Invoke-Runner([string]$Mode) {
    if ($Mode -eq 'Update') {
      & $windowsPowerShell -NoProfile -ExecutionPolicy Bypass -File $runner -Mode $Mode | Out-Host
    } else {
      & $windowsPowerShell -NoProfile -ExecutionPolicy Bypass -File $runner -Mode $Mode -SkipUpdate | Out-Host
    }
    return $LASTEXITCODE
  }

  function Find-Node {
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Path }
    foreach ($path in @("$env:ProgramFiles\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")) {
      if (Test-Path $path) { return $path }
    }
    return $null
  }

  function Get-NodeVersion {
    $node = Find-Node
    if (-not $node) { return $null }
    try { return [version](& $node -p 'process.versions.node') } catch { return $null }
  }

  function ConvertFrom-Secure([Security.SecureString]$Secure) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try {
      return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    } finally {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    }
  }

  function Select-CertificateFile {
    $path = $null
    try {
      Add-Type -AssemblyName System.Windows.Forms
      $owner = New-Object System.Windows.Forms.Form
      $owner.TopMost = $true
      $dialog = New-Object System.Windows.Forms.OpenFileDialog
      $dialog.Title = 'Choose the Sodiwe certificate (.pfx)'
      $dialog.Filter = 'Certificate (*.pfx;*.p12)|*.pfx;*.p12|All files (*.*)|*.*'
      $dialog.InitialDirectory = [Environment]::GetFolderPath('MyDocuments')
      if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $path = $dialog.FileName }
      $owner.Dispose()
    } catch {
      $path = $null
    }
    if (-not $path) {
      $path = ([string](Read-Host 'Type or paste the full path of the .pfx file')).Trim().Trim('"')
    }
    if (-not $path -or -not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "No certificate file found at '$path'." }
    return $path
  }

  # Shows who the certificate is for and until when; $null when Windows can't read it.
  function Get-CertificateInfo([byte[]]$Bytes) {
    # EphemeralKeySet keeps the private key out of Windows' key store; older Windows lacks it.
    $cert = $null
    foreach ($flags in @('EphemeralKeySet', 'DefaultKeySet')) {
      try {
        $storage = [Security.Cryptography.X509Certificates.X509KeyStorageFlags]$flags
        $cert = New-Object Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList @($Bytes, '', $storage)
        break
      } catch {
        $cert = $null
      }
    }
    if (-not $cert) { return $null }
    $info = [pscustomobject]@{ Subject = $cert.Subject; NotAfter = $cert.NotAfter; HasPrivateKey = $cert.HasPrivateKey }
    $cert.Reset()
    return $info
  }

  # $null when the key works for the sync, otherwise what is wrong with it.
  function Test-SupabaseKey([string]$Url, [string]$Key) {
    if (-not $Key) { return 'Nothing was pasted.' }
    if ($Key -like 'sb_publishable_*') {
      return 'That is the publishable key. The sync needs a secret key (sb_secret_...) or the service_role key.'
    }
    $headers = @{ apikey = $Key }
    if ($Key -match '^[\w-]+\.([\w-]+)\.[\w-]+$') {
      # An older (JWT) key: it says which role it is for.
      $headers['Authorization'] = "Bearer $Key"
      try {
        $payload = $Matches[1].Replace('-', '+').Replace('_', '/')
        while ($payload.Length % 4) { $payload += '=' }
        $role = ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payload)) | ConvertFrom-Json).role
        if ($role -and $role -ne 'service_role') {
          return "That is the $role key. The sync needs the service_role key or a secret key (sb_secret_...)."
        }
      } catch { }
    }
    try {
      # Windows PowerShell introduces itself as a browser ("Mozilla/5.0 ..."), and Supabase
      # refuses secret keys from browsers with 401. So it gets a name of its own here.
      Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -UserAgent 'ParadiseCityOffice-SodiweSetup' -Uri "$Url/rest/v1/staff?select=email&limit=1" -Headers $headers | Out-Null
      return $null
    } catch {
      $status = $null
      try { $status = [int]$_.Exception.Response.StatusCode } catch { }
      if ($status -eq 401) {
        return 'Supabase did not accept the key (401). Check that you copied the whole secret key, from this project.'
      }
      return "Supabase did not accept the key ($($_.Exception.Message))."
    }
  }

  Write-Host 'Paradise City Office: daily Sodiwe sync on this computer' -ForegroundColor Cyan
  if ($env:OS -ne 'Windows_NT') { throw 'This setup is for Windows.' }

  # 1. Node.js
  Write-Step 'Node.js (it runs the sync)'
  $version = Get-NodeVersion
  if ($version -and $version -ge $minNode) {
    Write-Host "Node.js $version is installed."
  } else {
    if ($version) { Write-Host "Node.js $version is too old: $minNode or newer is needed." } else { Write-Host 'Node.js is not installed yet.' }
    $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $winget) { throw 'Install the LTS version of Node.js from https://nodejs.org, then run this setup again.' }
    if (-not (Read-YesNo 'Install the LTS version of Node.js now? Windows may ask for permission.' $true)) {
      throw 'Node.js is needed. Install the LTS version from https://nodejs.org, then run this setup again.'
    }
    & $winget.Path install --id OpenJS.NodeJS.LTS --exact --silent --accept-source-agreements --accept-package-agreements | Out-Host
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $version = Get-NodeVersion
    if (-not $version -or $version -lt $minNode) {
      throw 'Node.js could not be installed. Install the LTS version from https://nodejs.org, then run this setup again.'
    }
    Write-Host "Node.js $version is installed."
  }

  # 2. The sync itself
  Write-Step 'Downloading the sync'
  New-Item -ItemType Directory -Force -Path $appDir | Out-Null
  Invoke-WebRequest -UseBasicParsing -TimeoutSec 120 -Uri "https://raw.githubusercontent.com/$repo/main/scripts/windows/run-sodiwe-sync.ps1" -OutFile $runner
  if ((Invoke-Runner 'Update') -ne 0) { throw 'Downloading the sync failed (see above).' }

  $settings = $defaults.Clone()
  if (Test-Path $settingsFile) {
    $saved = Get-Content -Raw -Path $settingsFile | ConvertFrom-Json
    foreach ($key in @($defaults.Keys)) {
      if ($null -ne $saved.$key) { $settings[$key] = [string]$saved.$key }
    }
  }
  $old = $null
  if (Test-Path $secretsFile) {
    try { $old = Import-Clixml -Path $secretsFile } catch { $old = $null }
  }

  # 3. The certificate
  Write-Step 'The Sodiwe certificate'
  $certSecure = $null
  if ($old -and $old.CertBase64 -and (Read-YesNo 'Keep the certificate you chose last time?' $true)) {
    $certSecure = $old.CertBase64
  } else {
    Write-Host 'Choose the certificate file Sodiwe sent (PARADISECITY.pubpri.pfx).'
    Write-Host 'A window opens to pick it; it may open behind this one.'
    $path = Select-CertificateFile
    $bytes = [IO.File]::ReadAllBytes($path)
    $info = Get-CertificateInfo $bytes
    if ($info) {
      Write-Host ("Certificate: {0}, valid until {1:d MMMM yyyy}." -f $info.Subject, $info.NotAfter)
      if (-not $info.HasPrivateKey) { throw 'This file has no private key. Choose the .pfx file Sodiwe sent (pubpri).' }
      if ($info.NotAfter -lt (Get-Date)) { Write-Host 'Warning: this certificate has expired. Ask Sodiwe for a new one.' -ForegroundColor Yellow }
    } elseif (-not (Read-YesNo 'Windows cannot read this file as a certificate. Use it anyway?' $false)) {
      throw 'No certificate chosen.'
    }
    $certSecure = ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
  }

  # 4. The Supabase key
  Write-Step 'The Supabase secret key'
  $keySecure = $null
  if ($old -and $old.ServiceRoleKey -and (Read-YesNo 'Keep the Supabase key you entered last time?' $true)) {
    $keySecure = $old.ServiceRoleKey
  } else {
    Write-Host 'In Supabase: Project Settings, then API Keys. Copy a secret key (it starts with sb_secret_),'
    Write-Host 'or the service_role key under "Legacy API keys". Never share this key: it can read and change everything.'
    while ($true) {
      $key = (ConvertFrom-Secure (Read-Host -AsSecureString 'Paste the key here (it stays hidden), then press Enter')).Trim()
      $problem = Test-SupabaseKey $settings.SupabaseUrl $key
      if (-not $problem) {
        Write-Host 'Supabase accepts the key.'
        $keySecure = ConvertTo-SecureString -String $key -AsPlainText -Force
        break
      }
      Write-Host $problem -ForegroundColor Yellow
      if (-not (Read-YesNo 'Try again?' $true)) { throw 'No working Supabase key.' }
    }
  }

  # 5. Save
  Write-Step 'Saving the settings'
  ($settings | ConvertTo-Json) | Set-Content -Path $settingsFile -Encoding UTF8
  @{ CertBase64 = $certSecure; ServiceRoleKey = $keySecure } | Export-Clixml -Path $secretsFile
  Write-Host "Saved in $appDir."
  Write-Host 'The certificate and the key are encrypted: only your Windows user on this computer can read them.'

  # 6. Test, preview, and the first sync
  Write-Step 'Testing the connection to Sodiwe'
  $testOk = (Invoke-Runner 'Test') -eq 0
  if ($testOk) {
    Write-Step 'What the sync would change (nothing is written yet)'
    $previewOk = (Invoke-Runner 'Preview') -eq 0
    if (-not $previewOk) {
      Write-Host 'The preview failed (see above). If it says nobody on the employee list has a Sodiwe number:' -ForegroundColor Yellow
      Write-Host 'paste the employee list in the planner (Admin, Holidays). The daily sync picks it up after that.' -ForegroundColor Yellow
    } elseif (Read-YesNo 'Copy these days off into the holiday planner now?' $true) {
      Write-Step 'Syncing'
      [void](Invoke-Runner 'Sync')
    }
  } else {
    Write-Host 'The connection test failed. Send Claude the lines above (they are also in the logs folder).' -ForegroundColor Yellow
    if (-not (Read-YesNo 'Set up the daily 11:00 task anyway?' $false)) { return }
  }

  # 7. The daily task
  Write-Step 'The daily task'
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action = New-ScheduledTaskAction -Execute $windowsPowerShell -Argument ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -Mode Sync' -f $runner)
  $trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::Today.AddHours(11))
  $taskSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $taskName -Description 'Copies the approved days off from Sodiwe into the Paradise City Office holiday planner. Set up by install-sodiwe-sync.ps1.' -Action $action -Trigger $trigger -Settings $taskSettings -Principal $principal -Force | Out-Null

  Write-Host ''
  Write-Host "All set. '$taskName' runs every day at 11:00." -ForegroundColor Green
  Write-Host 'If the computer is off or asleep at 11:00, it runs as soon as you are back.'
  Write-Host 'Each sync shows in the planner under Admin, Holidays, Sodiwe connection.'
  Write-Host "Logs: $(Join-Path $appDir 'logs')"
  Write-Host 'To sync right away: open Task Scheduler, right-click the task, Run.'
}

$paradiseCityEncoding = [Console]::OutputEncoding
try {
  try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { } # Node.js writes UTF-8
  Install-ParadiseCitySodiweSync
} catch {
  Write-Host ''
  Write-Host "The setup stopped: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Run it again after fixing this, or send Claude this message.'
} finally {
  try { [Console]::OutputEncoding = $paradiseCityEncoding } catch { }
}
