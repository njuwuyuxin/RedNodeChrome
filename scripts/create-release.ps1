$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$manifestPath = Join-Path $repoRoot "public\manifest.json"
$packagePath = Join-Path $repoRoot "package.json"

$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
$package = Get-Content $packagePath -Raw | ConvertFrom-Json

if ($manifest.version -ne $package.version) {
  throw "Version mismatch: manifest.json=$($manifest.version), package.json=$($package.version)"
}

Push-Location $repoRoot
try {
  & npm.cmd run typecheck
  if ($LASTEXITCODE -ne 0) {
    throw "Typecheck failed."
  }

  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) {
    throw "Build failed."
  }
}
finally {
  Pop-Location
}

$releaseDir = Join-Path $repoRoot "release"
if (-not (Test-Path $releaseDir)) {
  New-Item -ItemType Directory -Path $releaseDir | Out-Null
}

$zipName = "rednotechrome-v$($manifest.version).zip"
$zipPath = Join-Path $releaseDir $zipName
if (Test-Path $zipPath) {
  Remove-Item $zipPath -Force
}

$distContent = Join-Path $repoRoot "dist\*"
Compress-Archive -Path $distContent -DestinationPath $zipPath -Force

Write-Host "Release package created: $zipPath"

