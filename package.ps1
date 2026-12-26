# Builds dist\DefiladeViewer-<version>-windows.zip, the download for players.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# Keeps this computer's folder names, and so the user name, out of the program.
$cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE '.cargo' }
$before = $env:CARGO_ENCODED_RUSTFLAGS
$env:CARGO_ENCODED_RUSTFLAGS = "--remap-path-prefix=$cargoHome=cargo$([char]0x1f)--remap-path-prefix=$PSScriptRoot=viewer"
try { cargo build --release --locked --target-dir target\package } finally { $env:CARGO_ENCODED_RUSTFLAGS = $before }
if ($LASTEXITCODE) { throw 'The build failed.' }

$exe = 'target\package\release\defilade-viewer.exe'
$bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $exe))
if ([Text.Encoding]::ASCII.GetString($bytes).Contains($env:USERPROFILE)) { throw 'The program still contains your user folder.' }

$meta = cargo metadata --format-version 1 --locked --filter-platform x86_64-pc-windows-gnu | ConvertFrom-Json
$folder = 'dist\DefiladeViewer'
if (Test-Path $folder) { Remove-Item -Recurse -Force $folder }
New-Item -ItemType Directory -Force $folder | Out-Null
Copy-Item $exe "$folder\DefiladeViewer.exe"
Copy-Item 'package\README.txt' $folder

# The libraries inside ask for their licences to come along.
$text = New-Object Text.StringBuilder
[void]$text.AppendLine('DefiladeViewer contains these open source libraries.')
foreach ($p in $meta.packages | Where-Object { $_.source } | Sort-Object name) {
    [void]$text.AppendLine("`r`n==== $($p.name) $($p.version): $($p.license)  $($p.repository)")
    Get-ChildItem (Split-Path $p.manifest_path) -File | Where-Object { $_.Name -match '^(licen[sc]e|copying|notice|unlicense)' } |
        ForEach-Object { [void]$text.AppendLine([IO.File]::ReadAllText($_.FullName)) }
}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot "$folder\LICENSES.txt"), $text.ToString())

$version = ($meta.packages | Where-Object { $_.name -eq 'defilade-viewer' }).version
$zip = "dist\DefiladeViewer-$version-windows.zip"
Compress-Archive -Path $folder -DestinationPath $zip -Force
Write-Output "Made $zip"
