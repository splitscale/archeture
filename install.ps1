# Installs the latest archeture release on Windows:
#   irm https://raw.githubusercontent.com/splitscale/archeture/main/install.ps1 | iex
# Set $env:ARCHETURE_VERSION (for example 0.2.0) for another release, and $env:ARCHETURE_DIR for another
# folder (default %LOCALAPPDATA%\Programs\archeture).
# After a successful install the script sends one anonymous event (os, arch, version, whether it ran in CI)
# to count installs. Set $env:DO_NOT_TRACK=1 or $env:ARCHETURE_NO_TELEMETRY=1 to skip it.
$ErrorActionPreference = 'Stop'
$repo = 'splitscale/archeture'
$dir = if ($env:ARCHETURE_DIR) { $env:ARCHETURE_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\archeture' }

$version = if ($env:ARCHETURE_VERSION) { $env:ARCHETURE_VERSION.TrimStart('v') }
  else { (Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest").tag_name.TrimStart('v') }

$name = "archeture-$version-windows-x86_64"
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
New-Item -ItemType Directory $tmp | Out-Null
try {
  Write-Host "Downloading archeture $version"
  try { Invoke-WebRequest "https://github.com/$repo/releases/download/v$version/$name.zip" -OutFile "$tmp\a.zip" -UseBasicParsing }
  catch { throw "Release v$version has no $name.zip." }
  Expand-Archive "$tmp\a.zip" $tmp
  New-Item -ItemType Directory -Force $dir | Out-Null
  Copy-Item "$tmp\$name\archeture.exe" $dir -Force
} finally { Remove-Item -Recurse -Force $tmp }
Write-Host "Installed $dir\archeture.exe"

if (-not $env:DO_NOT_TRACK -and -not $env:ARCHETURE_NO_TELEMETRY) {
  $installEvent = @{ type = 'event'; payload = @{ website = 'd15e5097-c1a5-4713-941b-50efa167572c'; hostname = 'install'; url = '/install'; name = 'install'
    data = @{ os = 'windows'; arch = 'x86_64'; version = $version; ci = $(if ($env:CI) { $env:CI } else { 'false' }) } } }
  try {
    Invoke-RestMethod 'https://umami-production-326efb09.up.railway.app/api/send' -Method Post -TimeoutSec 3 `
      -ContentType 'application/json' -UserAgent "archeture-installer/$version" -Body ($installEvent | ConvertTo-Json -Depth 4 -Compress) | Out-Null
  } catch {}
}

$path = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($path -split ';') -notcontains $dir) {
  [Environment]::SetEnvironmentVariable('Path', "$path;$dir".TrimStart(';'), 'User')
  Write-Host "Added $dir to your PATH. Open a new terminal, then run archeture in a project folder."
}
