# Exercise the actual installer and native application using disposable data.
# Both launches must work with Git, npm and system Node absent from PATH.
[CmdletBinding()]
param(
  [ValidatePattern('^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$')]
  [string] $Version = '1.0.0'
)
$ErrorActionPreference = 'Stop'
$env:PSModulePath = Join-Path $PSHOME 'Modules'
Set-StrictMode -Version Latest
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$out = Join-Path $root ('.studio/windows/v' + $Version)
$tag = 'v' + $Version + '-windows-x64'
$zip = Join-Path $out ('GameStudio-' + $tag + '.zip')
$setup = Join-Path $out ('GameStudio-Setup-' + $tag + '.exe')
$hashes = Get-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt')
foreach ($file in @($zip,$setup)) {
  $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hashes -notcontains ($actual+'  '+(Split-Path -Leaf $file))) { throw 'Artifact hash mismatch.' }
}
$checks = Join-Path $root '.studio/checks'
$work = Join-Path $checks ('desktop-proof-'+[guid]::NewGuid().ToString('N'))
$folder = Join-Path $work 'app'
$profile = Join-Path $work ('User & '+[char]0x8a66+[char]0x7528)
New-Item -ItemType Directory -Force -Path $profile | Out-Null
Set-Content -LiteralPath (Join-Path $profile 'isolated-test.marker') -Encoding ascii -Value 'Isolated native application check'

function Invoke-StudioProof([string]$program, [string]$mode, [string]$path, [int]$expected) {
  $process = Start-Process -FilePath $program -ArgumentList @($mode,('"'+$path+'"')) -WindowStyle Hidden -PassThru
  # Keep the handle alive for ExitCode on Windows PowerShell 5.1.
  $null = $process.Handle
  if (!$process.WaitForExit(120000)) { throw ('Check timed out. Inspect isolated PID '+$process.Id) }
  if ($process.ExitCode -ne $expected) {
    $detail = Join-Path $profile 'desktop-check.json'
    if (Test-Path -LiteralPath $detail) { Get-Content -LiteralPath $detail | Write-Output }
    throw ('Unexpected exit '+$process.ExitCode+' in '+$mode)
  }
}

Invoke-StudioProof $setup '--extract' $folder 0
# A second install at the same path must preserve the first copy.
Invoke-StudioProof $setup '--extract' $folder 1
Write-Output 'Installer, embedded ZIP, checksum and existing-folder protection passed.'
foreach ($file in @('GameStudio.exe','WebView2Loader.dll','runtime/node.exe','runtime/LICENSE','LICENSE',
   'Notices/WebView2-LICENSE.txt','studio-template/desktop/boot.mjs','studio-template/dist/index.html',
   'studio-template/projects/server.mjs','studio-template/projects/pixel-worker.mjs',
   'studio-template/projects/pixel-assets.mjs','studio-template/library/snapshots/texel.json',
   'studio-template/node_modules/three/LICENSE','studio-template/node_modules/playwright-core/LICENSE')) {
  if (!(Test-Path -LiteralPath (Join-Path $folder $file) -PathType Leaf)) { throw ('Missing installed file '+$file) }
}
# Workers and engine scripts can load after the initial launch. Prove the
# packaged copies match the checkout even when the smoke test never uses them.
$scripts = git -C $root -c core.quotepath=false ls-files -- studio-template/projects studio-template/engines studio-template/aseprite studio-template/blender
if ($LASTEXITCODE -ne 0 -or !$scripts) { throw 'Cannot verify tracked runtime files.' }
foreach ($file in $scripts) {
  $source = (Get-FileHash -LiteralPath (Join-Path $root $file) -Algorithm SHA256).Hash
  $installed = (Get-FileHash -LiteralPath (Join-Path $folder $file) -Algorithm SHA256).Hash
  if ($source -ne $installed) { throw ('Runtime mismatch in '+$file) }
}
Write-Output ('Verified '+$scripts.Count+' tracked project, worker, engine and bridge files.')
if (Test-Path -LiteralPath (Join-Path $folder 'studio-template/node_modules/vite')) { throw 'Vite leaked into the package.' }
if (Test-Path -LiteralPath (Join-Path $folder 'runtime/node_modules/npm')) { throw 'npm leaked into the package.' }
function Get-FixtureSnapshot([string]$path) {
  $lines = foreach ($item in Get-ChildItem -LiteralPath $path -Force -Recurse | Sort-Object FullName) {
    # File enumeration on Windows can return a freshly copied directory's
    # creation time as LastWriteTime. Read current attributes before comparing.
    $item.Refresh()
    $hash = if($item.PSIsContainer) { 'directory' } else { (Get-FileHash -LiteralPath $item.FullName).Hash }
    $item.FullName.Substring($path.Length) + '|' + $item.LastWriteTimeUtc.Ticks + '|' + $hash
  }
  return $lines -join '|'
}
$previous = $env:PATH
try {
  $env:PATH = $env:WINDIR + '\System32;' + $env:WINDIR
  if (Get-Command npm,node,git -ErrorAction SilentlyContinue) { throw 'Developer tools still on test PATH.' }
  foreach ($round in @(1,2)) {
    Invoke-StudioProof (Join-Path $folder 'GameStudio.exe') '--smoke' $profile 0
    $result = Get-Content -LiteralPath (Join-Path $profile 'desktop-check.json') -Raw | ConvertFrom-Json
    if (!$result.success -or $result.version -ne $Version) { throw 'Desktop reported a failed check.' }
    $runtime = Get-Content -LiteralPath (Join-Path $profile 'runtime-check.json') -Raw | ConvertFrom-Json
    if (!$runtime.guest -or $runtime.externalRequests -ne 0 -or $runtime.assets.versions -ne 1 -or
        $runtime.assets.sprite -ne '32x48' -or $runtime.assets.triangles -lt 1 -or $runtime.scripts -lt 2) {
      throw 'Expected the packaged workers, version, lazy tabs and local guest to work offline.'
    }
    Write-Output ('Named version, '+$runtime.assets.sprite+' PNG, '+$runtime.assets.triangles+' triangle GLB, '+$runtime.scripts+' script resources and local reviewer/editor passed. No external application requests.')
    $childId = [int](Get-Content -LiteralPath (Join-Path $profile 'private-node-pid'))
    if (Get-Process -Id $childId -ErrorAction SilentlyContinue) { throw 'The private Node worker was left running.' }
    $sample = @(Get-ChildItem -LiteralPath (Join-Path $profile '.studio/projects') -Filter 'project.json' -File -Recurse)
    if ($sample.Count -ne 1) { throw 'Expected one disposable sample.' }
    $saved = Get-Content -LiteralPath $sample[0].FullName -Encoding utf8 -Raw | ConvertFrom-Json
    if ($saved.plan.sections[0].text -ne 'Saved on close.') { throw 'The last editor change was not saved.' }
    $external = Join-Path $profile 'Existing Studio'
    $example = Join-Path $external 'project.json'
    if ($round -eq 1) {
      New-Item -ItemType Directory -Path $external | Out-Null
      $record = [IO.File]::ReadAllText($sample[0].FullName).Replace($saved.id,[guid]::NewGuid().ToString())
      [IO.File]::WriteAllText($example,$record)
      foreach ($kind in @('media','models')) {
        Copy-Item -LiteralPath (Join-Path $sample[0].DirectoryName $kind) -Destination $external -Recurse
      }
      $before = Get-FixtureSnapshot $external
    } else {
      $after = Get-FixtureSnapshot $external
      if ($before -ne $after) {
        throw 'Native relinking changed the selected project.'
      }
      Write-Output 'Desktop picker bridge, existing Studio folder review and nondestructive detach passed.'
    }
    Write-Output ('Native start '+$round+', profile, update safeguards, local project, final edit and private worker exit passed.')
  }
} finally { $env:PATH = $previous }

Copy-Item -LiteralPath (Join-Path $profile 'desktop.png') -Destination (Join-Path $checks 'desktop.png') -Force
# The only recursive cleanup is our uniquely created, marked fixture. WebView
# may hold profile files briefly after the last native window has closed.
$actual = (Resolve-Path -LiteralPath $work).Path
if ((Split-Path -Parent $actual) -ne $checks -or (Split-Path -Leaf $actual) -notmatch '^desktop-proof-[0-9a-f]{32}$' -or
    ((Get-Item -LiteralPath $actual).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    !(Test-Path -LiteralPath (Join-Path $profile 'isolated-test.marker'))) { throw 'Unexpected fixture path.' }
for ($i=0; $i -lt 12; $i++) {
  try { Remove-Item -LiteralPath $actual -Recurse -Force; break }
  catch { if ($i -eq 11) { throw }; Start-Sleep -Milliseconds 350 }
}
Write-Output 'Windows package verified, using offline fixtures only.'
