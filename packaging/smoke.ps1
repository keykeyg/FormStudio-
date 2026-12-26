#Requires -Version 7.2
# Use a clean Windows runner. Only the temporary test firewall rules need elevation.
[CmdletBinding()]
param([switch]$SkipFirewall)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Use Windows x64 for this smoke test.' }

$root = Split-Path -Parent $PSScriptRoot
$setup = Join-Path $root 'dist\FormStudio-Lite-Setup.exe'
$source = Join-Path $root 'dist\FormStudio-Lite'
$session = 'FormStudioLite-Test-' + [guid]::NewGuid().ToString('N')
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) $session
$install = Join-Path $tempRoot 'Offline install'
$exe = Join-Path $install 'FormStudio-Lite.exe'
$server = Join-Path $install 'runtime\llama-server.exe'
$browser = Join-Path $install 'browser\chrome.exe'
$uninstaller = Join-Path $install 'unins000.exe'
$rules = @()
$oldPath = $env:PATH
if (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\FormStudioLite_is1') {
    throw 'This user has an existing installation. Run on a clean test account.'
}
if (!(Test-Path -LiteralPath $setup -PathType Leaf)) { throw 'Run packaging/pack.ps1 first.' }
$checksum = ((Get-Content -LiteralPath "$setup.sha256" -Raw) -split '\s+')[0]
if ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $checksum) {
    throw 'The setup file has changed since packaging.'
}

function Invoke-TestProgram([string]$Binary, [string]$Arguments) {
    $proc = Start-Process -FilePath $Binary -ArgumentList $Arguments -WorkingDirectory $tempRoot -PassThru -Wait
    if ($proc.ExitCode -ne 0) { throw "$Binary returned exit code $($proc.ExitCode)." }
}

New-Item -ItemType Directory -Path $tempRoot | Out-Null
try {
    if ($SkipFirewall) {
        Write-Warning 'Firewall isolation skipped. This verifies functionality only.'
    } else {
        # Outbound-only per-process rules. Keep all loopback traffic and the CI agent untouched.
        foreach ($binary in $setup, $exe, $server, $browser) {
            $name = "$session-$($rules.Count)"
            New-NetFirewallRule -Name $name -DisplayName $name -Direction Outbound -Profile Any -Action Block -Program $binary -RemoteAddress Internet | Out-Null
            $rules += $name
        }
        Write-Host "Applied temporary Internet blocks to $($rules.Count) executables."
        Get-NetFirewallProfile -PolicyStore ActiveStore | Select-Object Name, Enabled | Format-Table
    }
    # Keep the installed app away from the build directory and developer toolchains.
    $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
    $setupArgs = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /NOICONS /MERGETASKS="!desktopicon" /DIR="{0}" /LOG="{1}\setup.log"' -f $install, $tempRoot
    Invoke-TestProgram $setup $setupArgs
    foreach ($binary in $exe, $server, $browser, $uninstaller) {
        if (!(Test-Path -LiteralPath $binary -PathType Leaf)) { throw "Missing installed file $binary" }
    }
    $models = @(Get-ChildItem -LiteralPath $install -Filter '*.gguf' -Recurse -File)
    if ($models.Count -ne 1) { throw 'Expected one installed GGUF model.' }
    foreach ($file in $models[0].FullName, $exe, $server, $browser, "$install\index.html") {
        $relative = [IO.Path]::GetRelativePath($install, $file)
        $original = Get-FileHash -LiteralPath (Join-Path $source $relative) -Algorithm SHA256
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $original.Hash) {
            throw "Installation mismatch for $relative"
        }
    }
    try { Invoke-TestProgram $exe '--self-test --browser-test' }
    finally { if (Test-Path "$install/smoke-test.log") { Get-Content "$install/smoke-test.log" } }
    Write-Host 'Installed app passed local inference and bundled headless browser checks.'
} finally {
    $env:PATH = $oldPath
    foreach ($name in $rules) {
        Remove-NetFirewallRule -Name $name -ErrorAction Continue
    }
    if (Test-Path -LiteralPath $uninstaller -PathType Leaf) {
        Invoke-TestProgram $uninstaller '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART'
        foreach ($binary in $exe, $server, $browser) {
            if (Test-Path -LiteralPath $binary) { throw "Uninstall left $binary behind." }
        }
        Write-Host 'Uninstall passed.'
    }
    Remove-Item -LiteralPath $tempRoot -Recurse -Force
}
