#Requires -Version 7.2
[CmdletBinding()]
param(
    [string]$ChromiumZip,
    [string]$Compiler
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not $IsWindows) { throw 'Use Windows x64 to build the installer.' }

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$app = Join-Path $dist 'FormStudio-Lite'
$setup = Join-Path $dist 'FormStudio-Lite-Setup.exe'
$browser = Join-Path $app 'browser'
if (-not (Test-Path -LiteralPath "$app\FormStudio-Lite.exe" -PathType Leaf)) {
    throw 'Run ./desktop/build.ps1 -Model 2B before packaging.'
}
$models = @(Get-ChildItem -LiteralPath $app -Recurse -File -Filter '*.gguf')
if ($models.Count -ne 1 -or $models[0].Length -lt 100MB) {
    throw 'Expected one complete offline GGUF file in the app directory.'
}
if (-not $Compiler) {
    $iscc = Get-Command ISCC.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($iscc) { $Compiler = $iscc.Source }
    else {
        $Compiler = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, "$env:LOCALAPPDATA\Programs") |
            ForEach-Object { Join-Path $_ 'Inno Setup 6\ISCC.exe' } |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    }
}
if (-not $Compiler -or -not (Test-Path -LiteralPath $Compiler -PathType Leaf)) {
    throw 'Inno Setup 6.3+ is required. Supply -Compiler with the full path to ISCC.exe.'
}

# The publisher's x64 ZIP release digest pins the browser independently of any local cache.
# Refresh the version, digest and chromium-notices.txt together when upgrading.
$version = '159.0.8154.112-1.1'
$sha256 = '0605aabc71e05a580023bc660d07ba2bbc704c2605f641d955e35d01d27d311f'
$asset = "ungoogled-chromium_${version}_windows_x64.zip"
$uri = "https://github.com/ungoogled-software/ungoogled-chromium-windows/releases/download/$version/$asset"
$stage = Join-Path $dist ("stage-" + [guid]::NewGuid().ToString('N'))
New-Item -Path $stage -ItemType Directory | Out-Null
try {
    if (-not $ChromiumZip) {
        $ChromiumZip = Join-Path $stage $asset
        Write-Host "Downloading pinned Chromium $version"
        Invoke-WebRequest -Uri $uri -OutFile $ChromiumZip -MaximumRetryCount 3 -RetryIntervalSec 4
    }
    $zip = (Get-Item -LiteralPath $ChromiumZip).FullName
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha256) {
        throw 'Chromium ZIP checksum mismatch. Stopping before extraction.'
    }
    $expanded = Join-Path $stage 'archive'
    [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $expanded)
    $entries = @(Get-ChildItem -LiteralPath $expanded -File -Recurse -Filter 'chrome.exe')
    if ($entries.Count -ne 1) { throw 'Expected exactly one chrome.exe in Chromium x64.' }
    $bin = $entries[0].DirectoryName
    foreach ($file in 'chrome.dll', 'resources.pak', 'icudtl.dat', 'locales\en-US.pak') {
        if (-not (Test-Path -LiteralPath (Join-Path $bin $file) -PathType Leaf)) {
            throw "Missing Chromium runtime file $file"
        }
    }
    if (Test-Path -LiteralPath $browser) {
        if (-not (Test-Path -LiteralPath "$browser\FormStudio-Chromium-Notices.txt" -PathType Leaf)) {
            throw 'Unexpected browser directory. Rebuild the desktop output before packaging.'
        }
        Remove-Item -LiteralPath $browser -Recurse -Force
    }
    Move-Item -LiteralPath $bin -Destination $browser
    Copy-Item -LiteralPath "$PSScriptRoot\chromium-notices.txt" -Destination "$browser\FormStudio-Chromium-Notices.txt"
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}

foreach ($old in $setup, "$setup.sha256") {
    if (Test-Path -LiteralPath $old -PathType Leaf) { Remove-Item -LiteralPath $old -Force }
}
& $Compiler '/Qp' "$PSScriptRoot\FormStudio-Lite.iss"
if ($LASTEXITCODE -ne 0) { throw "Inno Setup returned $LASTEXITCODE." }
$file = Get-Item -LiteralPath $setup
if ($file.Length -ge 2000000000 -or $file.Length -le $models[0].Length) {
    throw "Unexpected installer size ($($file.Length) bytes). Check bundled files and the model."
}
$hash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$setup.sha256" -Value "$hash  $($file.Name)" -Encoding ascii
Write-Host "$($file.Name)  $($file.Length) bytes  SHA256 $hash"
