<#
.SYNOPSIS
    TEXTORO AI DevKit v2.0 — Isolated After Effects 25.3.2 One-Off Probe Runner
.DESCRIPTION
    Executes a short ExtendScript probe snippet inside a fresh, isolated After Effects
    instance (-m -noui -r), writes JSON output to a temp file, and prints it cleanly.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .agents/skills/textoro-ae-lab/scripts/run-ae-probe.ps1 -Snippet 'return app.version;'
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Snippet,
    [int]$TimeoutSec = 45
)

$ErrorActionPreference = 'Stop'

$aeCandidates = @(
    'C:\Program Files\Adobe\Adobe After Effects 2025\Support Files\AfterFX.exe',
    'C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\AfterFX.exe'
)
$aeExe = $aeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $aeExe) {
    throw 'AfterFX.exe not found in standard Adobe install paths.'
}

$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$outFile = Join-Path $env:TEMP "textoro-ae-probe-$stamp.json"
$jsxFile = Join-Path $env:TEMP "textoro-ae-probe-$stamp.jsx"
$outEsc = $outFile.Replace('\', '/')

$wrapper = @"
(function() {
    var outPath = "$outEsc";
    function writeOut(str) {
        var f = new File(outPath);
        f.encoding = "UTF-8";
        if (f.open("w")) { f.write(str); f.close(); }
    }
    try {
        app.beginSuppressDialogs();
        var res = (function() {
            $Snippet
        })();
        writeOut('{"ok":true,"aeVersion":"' + String(app.version) + '","result":' + (typeof res === 'string' ? '"' + res.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r?\n/g,'\\n') + '"' : String(res)) + '}');
    } catch (e) {
        writeOut('{"ok":false,"error":"' + String(e).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r?\n/g,'\\n') + '"}');
    } finally {
        try { app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES); } catch (_c) {}
        try { app.quit(); } catch (_q) {}
    }
})();
"@

[System.IO.File]::WriteAllText($jsxFile, $wrapper, [System.Text.UTF8Encoding]::new($false))

try {
    $proc = Start-Process -FilePath $aeExe -ArgumentList @('-m', '-noui', '-r', $jsxFile) -PassThru
    $exited = $proc.WaitForExit($TimeoutSec * 1000)
    if (-not $exited) {
        try { $proc.Kill() } catch {}
        throw "AE probe timed out after ${TimeoutSec}s."
    }
    if (-not (Test-Path $outFile)) {
        throw 'AE probe exited without writing output JSON.'
    }
    Get-Content -Raw -Encoding UTF8 $outFile
} finally {
    Remove-Item -Force -ErrorAction SilentlyContinue $jsxFile, $outFile
}
