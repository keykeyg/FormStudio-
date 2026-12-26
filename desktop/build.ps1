# Build-only dependencies and downloads. The installed app never calls this script.
[CmdletBinding()]
param([ValidateSet('2B','4B','9B')][string]$Model = '2B')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path $PSScriptRoot -Parent
$dist = Join-Path $root 'dist'
$app = Join-Path $dist 'FormStudio-Lite'
$cache = Join-Path $root 'build/desktop'
$runtime = Join-Path $app 'runtime'
$modelDigests = @{
  '2B' = 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223'
  '4B' = '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4'
  '9B' = '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8'
}
$llamaZip = 'llama-b12100-bin-win-cpu-x64.zip'
$llamaDigest = '2578e983b1405b6368e374b64926212229f436c40e19fcffa383e81bab73efd8'
$modelFile = "Qwen3.5-$Model-Q4_K_M.gguf"
$modelUrl = "https://huggingface.co/unsloth/Qwen3.5-$Model-GGUF/resolve/main/$modelFile"
$llamaUrl = "https://github.com/ggml-org/llama.cpp/releases/download/b12100/$llamaZip"

function Get-VerifiedAsset([string] $Uri, [string] $Destination, [string] $Digest) {
    if (Test-Path -LiteralPath $Destination) {
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Destination).Hash -eq $Digest) { return }
    }
    Write-Host "Downloading $Uri"
    & curl.exe --disable --proto '=https' --proto-redir '=https' --fail --location --silent --show-error --retry 4 --retry-all-errors --connect-timeout 45 --output "$Destination.part" $Uri
    if ($LASTEXITCODE -ne 0) { throw "Download failed for $Uri" }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath "$Destination.part").Hash -ne $Digest) {
        throw "Asset does not match its published SHA-256. Stopped before use: $Uri"
    }
    Move-Item -LiteralPath "$Destination.part" -Destination $Destination -Force
}

if (-not (Test-Path "$root/index.html")) { throw "Build the Lite index.html first." }
& python -c 'import sys, struct; assert sys.platform == "win32" and struct.calcsize("P") == 8 and sys.version_info[:2] == (3,12), "Use 64-bit Windows Python 3.12"'
if ($LASTEXITCODE -ne 0) { throw "Windows x64 Python 3.12 required." }
New-Item -ItemType Directory -Force -Path $cache | Out-Null
Get-VerifiedAsset $llamaUrl "$cache/$llamaZip" $llamaDigest
Get-VerifiedAsset $modelUrl "$cache/$modelFile" $modelDigests[$Model]
& python -m pip install --disable-pip-version-check --only-binary=:all: 'pyinstaller==6.16.0'
if ($LASTEXITCODE -ne 0) { throw "Unable to install PyInstaller." }
& node "$PSScriptRoot/icon.cjs" "$cache/FormStudio.ico"
if ($LASTEXITCODE -ne 0) { throw "Could not build the application icon." }
& python -m PyInstaller --icon "$cache/FormStudio.ico" --clean --noconfirm --noupx --onedir --windowed --name FormStudio-Lite --distpath $dist --workpath "$cache/work" --specpath $cache "$PSScriptRoot/host.py"
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed." }

# Only copy the server, its CPU backends, and runtime libraries. No CLI or developer files.
$extracted = Join-Path $cache ("llama-" + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath "$cache/$llamaZip" -DestinationPath $extracted
$server = Get-ChildItem -Path $extracted -Filter 'llama-server.exe' -File -Recurse | Select-Object -First 1
if (-not $server) { throw "llama-server.exe missing from pinned package." }
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
Copy-Item $server.FullName -Destination $runtime
Get-ChildItem -Path $server.DirectoryName -Filter '*.dll' -File | Copy-Item -Destination $runtime
Get-ChildItem -Path $server.DirectoryName -Filter 'LICENSE*' -File | Copy-Item -Destination $runtime
Copy-Item -LiteralPath "$cache/$modelFile" -Destination $runtime
Copy-Item -LiteralPath "$root/index.html" -Destination $app
Copy-Item -Path "$PSScriptRoot/LICENSE-*.txt" -Destination $runtime
$pythonHome = (& python -c 'import sys; print(sys.base_prefix)')
if (Test-Path "$pythonHome/LICENSE.txt") { Copy-Item "$pythonHome/LICENSE.txt" "$app/LICENSE-PYTHON.txt" }
# Side-by-side Microsoft runtime from the Windows build toolchain for dependency-free startup.
$vswhere = Join-Path "${env:ProgramFiles(x86)}" 'Microsoft Visual Studio/Installer/vswhere.exe'
if (Test-Path -LiteralPath $vswhere) {
    $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($vs) {
        $crt = Get-Item -Path "$vs/VC/Redist/MSVC/*/x64/Microsoft.VC*.CRT" | Sort-Object FullName -Descending | Select-Object -First 1
        if ($crt) { Get-ChildItem -Path $crt.FullName -Filter '*.dll' -File | Copy-Item -Destination $runtime }
    }
}
@"
Form Studio Lite local inference components
Qwen team, Qwen3.5-$Model. Apache License 2.0. Unsloth Q4_K_M quantization.
$modelUrl
SHA-256 $($modelDigests[$Model])
ggml authors, llama.cpp b12100. MIT license. Windows CPU binary.
$llamaUrl
Archive SHA-256 $llamaDigest
See the accompanying license files. These components operate locally.
"@ | Set-Content -LiteralPath "$runtime/NOTICES.txt" -Encoding utf8

Write-Host "Running packaged model smoke test."
$run = Start-Process -FilePath "$app/FormStudio-Lite.exe" -ArgumentList '--self-test' -PassThru -Wait
if (Test-Path "$app/smoke-test.log") { Get-Content "$app/smoke-test.log" }
if ($run.ExitCode -ne 0) {
    if (Test-Path "$app/smoke-engine.log") {
        Get-Content "$app/smoke-engine.log" -Tail 45 | Where-Object { $_ -notmatch '(?i)api[ _-]?key|bearer|authorization|token' }
    }
    throw "Local model failed its design test (exit $($run.ExitCode))."
}
Remove-Item -LiteralPath "$app/smoke-test.log", "$app/smoke-engine.log" -ErrorAction SilentlyContinue
Write-Host "Verified offline inference in $app. Add browser/chrome.exe and the browser distribution before packaging."
