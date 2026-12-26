# Writes the licences of the libraries built into the program, which they ask to have along.
param([Parameter(Mandatory)][string]$Platform, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$meta = cargo metadata --format-version 1 --locked --filter-platform $Platform | ConvertFrom-Json
$text = New-Object Text.StringBuilder
[void]$text.AppendLine('The Defilade battle report viewer contains these open source libraries.')
foreach ($p in $meta.packages | Where-Object { $_.source } | Sort-Object name) {
    [void]$text.AppendLine("`r`n==== $($p.name) $($p.version): $($p.license)  $($p.repository)")
    Get-ChildItem (Split-Path $p.manifest_path) -File | Where-Object { $_.Name -match '^(licen[sc]e|copying|notice|unlicense)' } |
        ForEach-Object { [void]$text.AppendLine([IO.File]::ReadAllText($_.FullName)) }
}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot $Out), $text.ToString())
