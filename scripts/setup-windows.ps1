# Prepares a Windows PC for working on Sokgi. Run it once, in the project folder:
#
#   powershell -ExecutionPolicy Bypass -File scripts\setup-windows.ps1
#
# It installs Go, Bun, MSYS2 (which has the C++ compiler) and Wails, skips what is
# already there, and builds the speech engine into native\windows-amd64. Running it
# again is fine, for example when TRANSCRIBE_VERSION in build-native.sh changes.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$msys = 'C:\msys64'
$bash = "$msys\usr\bin\bash.exe"

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }

# PowerShell goes on when a program fails, so ask after each one.
function Assert-Worked($what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

# Programs that were just installed are only in the PATH of new windows. This
# reads the new PATH into this one.
function Update-Path {
    $env:Path = @($env:Path, [Environment]::GetEnvironmentVariable('Path', 'Machine'),
        [Environment]::GetEnvironmentVariable('Path', 'User')) -join ';'
}

function Install($name, $id) {
    winget install --exact --id $id --architecture x64 --source winget --silent `
        --accept-source-agreements --accept-package-agreements
    Assert-Worked "Installing $name"
    Update-Path
}

# Adds a folder to the user's PATH, for good. It goes through the registry because
# [Environment] would replace parts such as %USERPROFILE% in the PATH.
function Add-ToPath($folder) {
    $key = Get-Item 'HKCU:\Environment'
    $path = $key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
    if (($path -split ';') -notcontains $folder) {
        Set-ItemProperty 'HKCU:\Environment' Path "$($path.TrimEnd(';'));$folder".TrimStart(';') -Type ExpandString
        # Changing any variable this way tells Windows to read them all again.
        [Environment]::SetEnvironmentVariable('SOKGI_SETUP', $null, 'User')
    }
    if (($env:Path -split ';') -notcontains $folder) { $env:Path += ";$folder" }
}

if ($root -match '[^\x21-\x7e]') {
    throw "The C++ tools can have trouble with spaces and non-English letters in '$root'. Move the project to a folder such as C:\sokgi and run this again."
}
if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {
    Write-Warning 'This PC has an Arm processor. Sokgi is built for Intel and AMD, so it runs more slowly here, and nobody has tried this setup on Arm yet.'
}

Step 'Go, Bun and MSYS2'
if (-not (Get-Command go -ErrorAction SilentlyContinue)) { Install 'Go' 'GoLang.Go' }
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) { Install 'Bun' 'Oven-sh.Bun' }
if (-not (Test-Path $bash)) { Install 'MSYS2' 'MSYS2.MSYS2' }

Step 'The C++ compiler'
$env:MSYSTEM = 'UCRT64'
$env:CHERE_INVOKING = '1' # Stay in this folder instead of going to MSYS2's home folder.
# The first update can end early, because it replaces MSYS2 itself. The second does the rest.
& $bash -lc 'pacman -Syu --noconfirm'
& $bash -lc 'pacman -Syu --noconfirm'
Assert-Worked 'Updating MSYS2'
& $bash -lc 'pacman -S --needed --noconfirm mingw-w64-ucrt-x86_64-{gcc,cmake,ninja,shaderc,vulkan-headers,spirv-headers}'
Assert-Worked 'Installing the C++ compiler'
Add-ToPath "$msys\ucrt64\bin"

Step 'Wails'
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
Assert-Worked 'Installing Wails'
Add-ToPath "$(go env GOPATH)\bin"

Step 'The speech engine (this takes the longest)'
Push-Location $root
try {
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    & $bash -lc 'bash scripts/build-native.sh'
    Assert-Worked 'Building the speech engine'
} finally {
    Remove-Item Env:GOOS, Env:GOARCH
    Pop-Location
}

Write-Host "`nReady. Open a new terminal in $root and run: wails3 dev" -ForegroundColor Green
