$ErrorActionPreference = 'Stop'

$HarnessDir = $PSScriptRoot
$RootDir = Resolve-Path (Join-Path $HarnessDir '..\..')
$ReportPath = Join-Path $HarnessDir 'ae-validation-report.json'
$TempReportPath = Join-Path $env:TEMP 'textoro-ae-validation-report.json'
$ShaTmp = Join-Path $env:TEMP 'textoro-ae-head-sha.tmp'
$QuitTmp = Join-Path $env:TEMP 'textoro-ae-harness-quit.tmp'
$LauncherJsx = Join-Path $env:TEMP 'textoro-ae-launcher.jsx'
$SuiteScript = Join-Path $HarnessDir 'ae-test-suite.jsx'

# Locate installed Adobe After Effects
$aeDir = Get-ChildItem 'C:\Program Files\Adobe' -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -like '*After Effects*' } |
    Sort-Object Name -Descending |
    Select-Object -First 1

if (-not $aeDir) {
    Write-Error 'No Adobe After Effects installation found under C:\Program Files\Adobe'
    exit 1
}

$aeExe = Join-Path $aeDir.FullName 'Support Files\AfterFX.exe'
if (-not (Test-Path $aeExe)) {
    Write-Error "AfterFX.exe not found at $aeExe"
    exit 1
}

# Stamp current HEAD SHA & isolated-quit flag in %TEMP% (writable without UAC elevation)
$headSha = (git -C $RootDir rev-parse HEAD).Trim()
Set-Content -Path $ShaTmp -Value $headSha -NoNewline -Encoding UTF8
Set-Content -Path $QuitTmp -Value '1' -NoNewline -Encoding UTF8
if (Test-Path $TempReportPath) { Remove-Item $TempReportPath -Force }
if (Test-Path $ReportPath) { Remove-Item $ReportPath -Force }

# Write space-free %TEMP% launcher that evals the real suite script
$escapedSuite = $SuiteScript.Replace('\', '/')
"$.evalFile(new File(`"$escapedSuite`"));" | Set-Content -Path $LauncherJsx -Encoding UTF8

Write-Host "[AE-HARNESS] Launching isolated instance: $aeExe -m -noui -r $LauncherJsx (HEAD $headSha)..."
$proc = Start-Process -FilePath $aeExe -ArgumentList @('-m', '-noui', '-r', $LauncherJsx) -PassThru

$timeoutSec = 180
$elapsed = 0
while (-not (Test-Path $TempReportPath) -and $elapsed -lt $timeoutSec) {
    Start-Sleep -Seconds 2
    $elapsed += 2
    if ($proc.HasExited) { break }
}

if (-not $proc.HasExited) {
    $waitExit = 0
    while (-not $proc.HasExited -and $waitExit -lt 15) {
        Start-Sleep -Seconds 1
        $waitExit++
    }
    if (-not $proc.HasExited) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
    }
}

foreach ($tmp in @($ShaTmp, $QuitTmp, $LauncherJsx)) {
    if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
}

if (-not (Test-Path $TempReportPath)) {
    Write-Error "[AE-HARNESS] Finished/timed out without generating $TempReportPath."
    exit 1
}

Copy-Item -Path $TempReportPath -Destination $ReportPath -Force
Remove-Item $TempReportPath -Force -ErrorAction SilentlyContinue

$rep = Get-Content $ReportPath -Raw | ConvertFrom-Json
Write-Host ("[AE-HARNESS] AE=" + $rep.aeVersion + " Engine=" + $rep.expressionEngine + " EnginesTested=" + ($rep.enginesTested -join ',') + " Total=" + $rep.totalAssertions + " Failed=" + $rep.failedAssertions + " ExprErrors=" + $rep.expressionErrors + " Benchmark=" + $rep.benchmarkMsPerFrame + "ms/f")
foreach ($r in $rep.results) {
    $tag = if ($r.ok) { 'PASS' } else { 'FAIL' }
    Write-Host ("  [" + $tag + "] " + $r.name + $(if ($r.detail) { " (" + $r.detail + ")" } else { "" }))
}

if (-not $rep.passed) {
    exit 1
}
Write-Host '[AE-HARNESS] ALL AFTER EFFECTS RUNTIME CHECKS PASSED.'
