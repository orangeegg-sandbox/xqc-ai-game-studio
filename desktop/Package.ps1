# Produces a per-user Windows installer, portable ZIP and SHA-256 list.
# No publish, machine installation, registry changes or project data access.
[CmdletBinding()]
param(
  [ValidatePattern('^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$')]
  [string] $Version = '1.0.0',
  [switch] $Offline,
  [switch] $SkipWebBuild
)
$ErrorActionPreference = 'Stop'
$env:PSModulePath = Join-Path $PSHOME 'Modules'
$ProgressPreference = 'SilentlyContinue'
Set-StrictMode -Version Latest
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$hidden = Join-Path $root '.studio'
$cache = Join-Path $hidden 'desktop-cache'
$out = Join-Path $hidden ('windows/v' + $Version)
$work = Join-Path $hidden ('desktop-build-' + [guid]::NewGuid().ToString('N'))
$stage = Join-Path $work 'app'
$tag = 'v' + $Version + '-windows-x64'
$zipName = 'GameStudio-' + $tag + '.zip'
$setupName = 'GameStudio-Setup-' + $tag + '.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$project = Join-Path $PSScriptRoot 'App/GameStudio.csproj'
$icon = Join-Path $work 'GameStudio.ico'
$zip = Join-Path $work $zipName
$setup = Join-Path $work $setupName
$sha = Join-Path $work 'payload.sha256'
$assembly = Join-Path $work 'AssemblyInfo.cs'
$env:DOTNET_CLI_HOME = Join-Path $cache 'dotnet'
$env:NUGET_PACKAGES = Join-Path $cache 'packages'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'

function Test-StudioCommand([string]$task) {
  if ($LASTEXITCODE -ne 0) { throw ($task + ' failed with exit code ' + $LASTEXITCODE) }
}

# Rasterize the Studio compass in the Windows shell's multi-size ICO format.
function New-StudioIcon([string]$file) {
  Add-Type -AssemblyName System.Drawing
  $sizes = @(16,24,32,48,64,128,256)
  $offset = 6 + $sizes.Count * 16
  $images = [System.Collections.Generic.List[byte[]]]::new()
  $writer = [System.IO.BinaryWriter]::new([System.IO.File]::Create($file))
  try {
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$sizes.Count)
    foreach ($size in $sizes) {
      $bitmap = [System.Drawing.Bitmap]::new($size, $size)
      $g = [System.Drawing.Graphics]::FromImage($bitmap)
      $memory = [System.IO.MemoryStream]::new()
      $ink = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#111827'))
      $red = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#d93870'))
      $line = [System.Drawing.Pen]::new([System.Drawing.Color]::White,2)
      $shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
      try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.ScaleTransform($size / 32.0, $size / 32.0)
        $shape.AddArc(0,0,16,16,180,90)
        $shape.AddArc(16,0,16,16,270,90)
        $shape.AddArc(16,16,16,16,0,90)
        $shape.AddArc(0,16,16,16,90,90)
        $shape.CloseFigure()
        $g.FillPath($ink,$shape)
        $g.DrawEllipse($line,7,7,18,18)
        $g.FillPolygon($red, [System.Drawing.Point[]]@(
            [System.Drawing.Point]::new(16,10),[System.Drawing.Point]::new(19,16),
            [System.Drawing.Point]::new(16,22),[System.Drawing.Point]::new(13,16)))
        $bitmap.Save($memory,[System.Drawing.Imaging.ImageFormat]::Png)
        $bytes = $memory.ToArray()
        $images.Add($bytes)
        $writer.Write([byte]($size % 256))
        $writer.Write([byte]($size % 256))
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]$bytes.Length)
        $writer.Write([uint32]$offset)
        $offset += $bytes.Length
      } finally {
        foreach ($item in @($shape,$line,$red,$ink,$memory,$g,$bitmap)) { $item.Dispose() }
      }
    }
    foreach ($image in $images) { $writer.Write($image) }
  } finally { $writer.Dispose() }
}

if (!(Test-Path -LiteralPath $compiler)) { throw 'Use Windows x64 with .NET Framework 4.8 and the .NET 10 SDK.' }
New-Item -ItemType Directory -Force -Path $stage,$cache,$out | Out-Null
Push-Location $root
try {
  if (!$SkipWebBuild) {
    npm --prefix studio-template run build
    Test-StudioCommand 'Web build'
  }
  New-StudioIcon $icon
  $source = if ($Offline) { $cache } else { 'https://api.nuget.org/v3/index.json' }
  dotnet restore $project -r win-x64 --locked-mode --source $source
  Test-StudioCommand 'Desktop dependency restore'
  dotnet publish $project --no-restore -r win-x64 -c Release --self-contained true "-p:Version=$Version" "-p:StudioIcon=$icon" -p:DebugSymbols=false -p:DebugType=None -o $stage
  Test-StudioCommand 'Desktop publish'

  # Pin the official archive, including its license. Never ship a shim from
  # a version manager, a user's global npm packages or the machine environment.
  $distribution = 'node-v26.15.0-win-x64'
  $runtimeHash = '879421a4c4fc4c77a55c8e12ac1e1dadb3c4d4a52292d89d86a853468ba97f53'
  $runtimeZip = Join-Path $cache ($distribution+'.zip')
  if (!(Test-Path -LiteralPath $runtimeZip)) {
    if ($Offline) { throw 'The verified Node archive is not cached. Build once online.' }
    Invoke-WebRequest -UseBasicParsing -Uri ('https://nodejs.org/dist/v26.15.0/'+$distribution+'.zip') -OutFile $runtimeZip -TimeoutSec 180
  }
  if ((Get-FileHash -LiteralPath $runtimeZip -Algorithm SHA256).Hash -ne $runtimeHash) { throw 'Unexpected Node archive digest.' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $runtime = Join-Path $stage 'runtime'
  New-Item -ItemType Directory -Path $runtime | Out-Null
  $archive = [System.IO.Compression.ZipFile]::OpenRead($runtimeZip)
  try {
    foreach ($name in @('node.exe','LICENSE')) {
      [System.IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry($distribution+'/'+$name),(Join-Path $runtime $name))
    }
  } finally { $archive.Dispose() }
  node desktop/stage.mjs $stage
  Test-StudioCommand 'Runtime packaging'

  Add-Type -AssemblyName System.IO.Compression
  $package = [System.IO.Compression.ZipFile]::Open($zip,[System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($item in [System.IO.Directory]::EnumerateFiles($stage,'*',[System.IO.SearchOption]::AllDirectories)) {
      $key = $item.Substring($stage.Length+1).Replace('\','/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($package,$item,$key,[System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $package.Dispose() }
  $zipHash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -LiteralPath $sha -Value $zipHash -Encoding ascii
  Set-Content -LiteralPath $assembly -Value ('[assembly:System.Reflection.AssemblyVersion("'+$Version+'.0")]') -Encoding ascii
  & $compiler /nologo /platform:x64 /target:winexe /optimize+ /codepage:65001 /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.IO.Compression.dll /reference:Microsoft.CSharp.dll "/win32manifest:$PSScriptRoot/Setup.manifest" "/win32icon:$icon" "/resource:$zip,Studio.zip" "/resource:$sha,Studio.sha256" "/out:$setup" $assembly (Join-Path $PSScriptRoot 'Setup.cs') (Join-Path $PSScriptRoot 'ExplorerFolderPicker.cs')
  Test-StudioCommand 'Installer compilation'
  $setupHash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
  Copy-Item -LiteralPath $zip,$setup -Destination $out -Force
  @(($zipHash+'  '+$zipName), ($setupHash+'  '+$setupName)) | Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ascii
  Write-Output ('Local Windows build: '+$out)
  # Clean only our unique, generated staging directory after both artifacts
  # were written. No release folder or end-user data is in this directory.
  $actual = (Resolve-Path -LiteralPath $work).Path
  if ((Split-Path -Parent $actual) -eq $hidden -and (Split-Path -Leaf $actual) -match '^desktop-build-[0-9a-f]{32}$' -and
      !((Get-Item -LiteralPath $actual).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    Remove-Item -LiteralPath $actual -Recurse -Force
  }
} finally { Pop-Location }
