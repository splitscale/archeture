# Installs the latest archeture release on Windows:
#   irm https://raw.githubusercontent.com/splitscale/archeture/main/install.ps1 | iex
# Set $env:ARCHETURE_VERSION (for example 0.2.0) for another release, and $env:ARCHETURE_DIR for another
# folder (default %LOCALAPPDATA%\Programs\archeture).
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

$path = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($path -split ';') -notcontains $dir) {
  [Environment]::SetEnvironmentVariable('Path', "$path;$dir".TrimStart(';'), 'User')
  Write-Host "Added $dir to your PATH. Open a new terminal, then run archeture in a project folder."
}
