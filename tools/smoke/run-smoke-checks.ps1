$ErrorActionPreference = 'Stop'

node "$PSScriptRoot/../run-smoke.js"
if ($LASTEXITCODE -ne 0) { throw 'Smoke suite failed.' }
