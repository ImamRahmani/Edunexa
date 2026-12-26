<#
.SYNOPSIS
  Build Release APK Android Edunexa Home (--release --split-per-abi) di Windows.
  Otomatis membersihkan cache depfile Flutter dan memetakan drive `W:` via `subst`
  agar bebas bug path berspasi pada Flutter 3.32.1.

.EXAMPLE
  .\scripts\build-release-apk.ps1 -ApiBaseUrl "https://edunexa.buildev.my.id/api/v1"
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$ApiBaseUrl
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$intermDir = Join-Path $repoRoot 'apps\mobile\build\app\intermediates\flutter'
$driveLetter = 'W:'

if (Test-Path $intermDir) {
  Write-Host "Membersihkan cache depfile: $intermDir"
  Remove-Item -Recurse -Force $intermDir
}

# Lepas mapping W: bila masih tersisa dari sesi sebelumnya
subst $driveLetter /D 2>$null | Out-Null
subst $driveLetter $repoRoot
if ($LASTEXITCODE -ne 0) {
  throw "Gagal memetakan $driveLetter ke $repoRoot"
}

try {
  Push-Location "$driveLetter\apps\mobile"
  Write-Host "Membangun Release APK (--split-per-abi) untuk API_BASE_URL=$ApiBaseUrl ..."
  flutter.bat --no-version-check build apk --release --split-per-abi "--dart-define=API_BASE_URL=$ApiBaseUrl"
  if ($LASTEXITCODE -ne 0) {
    throw "flutter build apk gagal dengan exit code $LASTEXITCODE"
  }

  $outDir = Join-Path $repoRoot 'apps\mobile\build\app\outputs\flutter-apk'
  Write-Host "`n=== HASIL RELEASE APK ($outDir) ==="
  Get-ChildItem -Path $outDir -Filter 'app-*-release.apk' |
    Select-Object Name, @{N='SizeMB';E={[math]::Round($_.Length / 1MB, 2)}}, LastWriteTime |
    Format-Table -AutoSize
} finally {
  Pop-Location -ErrorAction SilentlyContinue
  subst $driveLetter /D 2>$null | Out-Null
  Write-Host "Drive $driveLetter telah dilepas bersih."
}
