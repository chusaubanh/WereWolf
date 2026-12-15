param(
  [string]$Root = (Split-Path -Parent $PSScriptRoot),
  [string]$OutputDirectory = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$Label = (Get-Date -Format 'yyyyMMdd-HHmmss')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$rootPath = (Resolve-Path -LiteralPath $Root).Path.TrimEnd('\', '/')
$outputPath = [System.IO.Path]::GetFullPath($OutputDirectory)
[System.IO.Directory]::CreateDirectory($outputPath) | Out-Null
$sourcePath = Join-Path $outputPath "ma-soi-source-$Label.zip"
$evidencePath = Join-Path $outputPath "ma-soi-evidence-$Label.zip"
$blockedDirectories = @('.git', '.next', '.vercel', '.wrangler', '.handoff', '.cache', '.turbo', '.parcel-cache',
  'node_modules', 'dist', 'build', 'out', 'coverage', 'database', 'databases', 'db',
  'graphify-out', 'playwright-report', 'test-results', '__pycache__', '.venv', 'venv', 'tmp', 'temp')
$allowedRootDirectories = @('.github', 'app', 'cloudflare', 'components', 'docs', 'lib', 'public',
  'screenshots', 'scripts', 'Spec', 'tests', 'werewolf-ws', 'werewolf-ws-v2')
$allowedRootFiles = @('.gitattributes', '.gitignore', '.graphifyignore', 'AGENTS.md', 'HANDOFF-ma-soi.md',
  'next.config.ts', 'package-lock.json', 'package.json', 'README.md', 'README.vi.md', 'tsconfig.json')

function ExcludedFile([string]$name) {
  return $name -match '^(?i:\.env(?:\.|$)|\.dev\.vars(?:\.|$)|\.git$)' -or
    $name -match '(?i:\.(?:db|db3|sqlite|sqlite3)(?:-wal|-shm|-journal)?)$' -or
    $name -match '(?i:\.(?:zip|rar|7z|tsbuildinfo|log|partial))$' -or $name -eq 'next-env.d.ts'
}

$sourceTemp = "$sourcePath.partial"
$evidenceTemp = "$evidencePath.partial"
$source = $null
$evidence = $null
$counts = @{ source = 0; evidence = 0 }
try {
  foreach ($partial in @($sourceTemp, $evidenceTemp)) {
    if ([System.IO.File]::Exists($partial)) { [System.IO.File]::Delete($partial) }
  }
  $source = [System.IO.Compression.ZipFile]::Open($sourceTemp, [System.IO.Compression.ZipArchiveMode]::Create)
  $evidence = [System.IO.Compression.ZipFile]::Open($evidenceTemp, [System.IO.Compression.ZipArchiveMode]::Create)
  $pending = [System.Collections.Generic.Stack[object]]::new()
  $pending.Push(@([System.IO.DirectoryInfo]::new($rootPath), $false))
  while ($pending.Count -gt 0) {
    $item = $pending.Pop()
    $directory = [System.IO.DirectoryInfo]$item[0]
    $isEvidence = [bool]$item[1]
    foreach ($file in $directory.GetFiles()) {
      if (($file.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0 -or (ExcludedFile $file.Name) -or
        ($directory.FullName -eq $rootPath -and !$allowedRootFiles.Contains($file.Name))) { continue }
      $relative = [System.IO.Path]::GetRelativePath($rootPath, $file.FullName).Replace('\', '/')
      $archive = if ($isEvidence) { $evidence } else { $source }
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $relative,
        [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
      if ($isEvidence) { $counts.evidence++ } else { $counts.source++ }
    }
    foreach ($child in $directory.GetDirectories()) {
      if (($child.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0 -or
        $blockedDirectories.Contains($child.Name.ToLowerInvariant()) -or $child.FullName.TrimEnd('\', '/') -eq $outputPath -or
        ($directory.FullName -eq $rootPath -and !$allowedRootDirectories.Contains($child.Name))) { continue }
      $relative = [System.IO.Path]::GetRelativePath($rootPath, $child.FullName).Replace('\', '/')
      $childEvidence = $isEvidence -or $relative -eq 'screenshots' -or $relative -match '^Spec/[^/]*-screenshots$'
      $pending.Push(@($child, $childEvidence))
    }
  }
} finally {
  if ($source) { $source.Dispose() }
  if ($evidence) { $evidence.Dispose() }
}
Move-Item -LiteralPath $sourceTemp -Destination $sourcePath -Force
Move-Item -LiteralPath $evidenceTemp -Destination $evidencePath -Force
[pscustomobject]@{ Source = $sourcePath; SourceFiles = $counts.source; Evidence = $evidencePath; EvidenceFiles = $counts.evidence }
