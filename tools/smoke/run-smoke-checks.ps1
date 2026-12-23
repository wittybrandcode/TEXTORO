$ErrorActionPreference = 'Stop'

Write-Host '[SMOKE] Building & verifying Modular CSS bundle...'
node "$PSScriptRoot/../build-css.js"
if ($LASTEXITCODE -ne 0) { throw 'CSS build failed.' }

Write-Host '[SMOKE] Verifying Panel CSS Class Coverage...'
node "$PSScriptRoot/check-css-coverage.js"
if ($LASTEXITCODE -ne 0) { throw 'CSS coverage check failed.' }

Write-Host '[SMOKE] Verifying Dynamic JS CSS Coverage...'
node "$PSScriptRoot/check-js-css-coverage.js"
if ($LASTEXITCODE -ne 0) { throw 'Dynamic JS CSS coverage check failed.' }

Write-Host '[SMOKE] Running UI syntax checks...'
node "$PSScriptRoot/check-ui-syntax.js"
if ($LASTEXITCODE -ne 0) { throw 'UI syntax check failed.' }

Write-Host '[SMOKE] Running UI/Host contract checks...'
node "$PSScriptRoot/check-hostbridge-contract.js"
if ($LASTEXITCODE -ne 0) { throw 'UI/Host contract check failed.' }

Write-Host '[SMOKE] Running host ES5/ES3 compliance checks...'
node "$PSScriptRoot/check-es5-host.js"
if ($LASTEXITCODE -ne 0) { throw 'Host ES5 compliance check failed.' }

Write-Host '[SMOKE] Running JSON polyfill parser checks...'
node "$PSScriptRoot/check-json-polyfill.js"
if ($LASTEXITCODE -ne 0) { throw 'JSON polyfill check failed.' }

Write-Host '[SMOKE] Running version consistency checks...'
node "$PSScriptRoot/check-version-consistency.js"
if ($LASTEXITCODE -ne 0) { throw 'Version consistency check failed.' }

Write-Host '[SMOKE] Running encoding checks (strict since F-04)...'
node "$PSScriptRoot/check-encoding.js"
if ($LASTEXITCODE -ne 0) { throw 'Encoding check failed.' }

Write-Host '[SMOKE] Running preset input boundary checks...'
node "$PSScriptRoot/check-preset-input-boundaries.js"
if ($LASTEXITCODE -ne 0) { throw 'Preset input boundary check failed.' }

Write-Host '[SMOKE] Running preset UI safety checks...'
node "$PSScriptRoot/check-preset-ui-safety.js"
if ($LASTEXITCODE -ne 0) { throw 'Preset UI safety check failed.' }

Write-Host '[SMOKE] Running host global collision checks...'
node "$PSScriptRoot/check-host-global-collisions.js"
if ($LASTEXITCODE -ne 0) { throw 'Host global collision check failed.' }

Write-Host '[SMOKE] Running File.encoding order checks...'
node "$PSScriptRoot/check-encoding-order.js"
if ($LASTEXITCODE -ne 0) { throw 'Encoding order check failed.' }

Write-Host '[SMOKE] Running Physics Engine mathematical and controller checks...'
node "$PSScriptRoot/check-physics-engine.js"
if ($LASTEXITCODE -ne 0) { throw 'Physics engine check failed.' }

Write-Host '[SMOKE] Running Controller Registry, Defaults & Preset Category checks...'
node "$PSScriptRoot/check-controller-registry.js"
if ($LASTEXITCODE -ne 0) { throw 'Controller registry check failed.' }

Write-Host '[SMOKE] Running Box Performance & OUT Type Blur expression checks...'
node "$PSScriptRoot/check-box-blur-expressions.js"
if ($LASTEXITCODE -ne 0) { throw 'Box/Blur expression check failed.' }

Write-Host '[SMOKE] Running Preset Module Isolation checks...'
node "$PSScriptRoot/check-preset-module-isolation.js"
if ($LASTEXITCODE -ne 0) { throw 'Preset module isolation check failed.' }

Write-Host '[SMOKE] Running Text Color Enforcement checks...'
node "$PSScriptRoot/check-text-color-enforcement.js"
if ($LASTEXITCODE -ne 0) { throw 'Text color enforcement check failed.' }

Write-Host '[SMOKE] Running Proactive Audit Behavioral checks...'
node "$PSScriptRoot/check-audit-fixes.js"
if ($LASTEXITCODE -ne 0) { throw 'Proactive audit behavioral check failed.' }

Write-Host '[SMOKE] Running Markers Unification & UI Frame-Overlap Guard checks...'
node "$PSScriptRoot/check-markers-system.js"
if ($LASTEXITCODE -ne 0) { throw 'Markers system check failed.' }

Write-Host '[SMOKE] Running Box Geometry & Stroke Contract checks...'
node "$PSScriptRoot/check-box-geometry-contract.js"
if ($LASTEXITCODE -ne 0) { throw 'Box geometry contract check failed.' }

Write-Host '[SMOKE] Running Exact Frame-Rate Math & Marker Lattice checks...'
node "$PSScriptRoot/check-framerate-math.js"
if ($LASTEXITCODE -ne 0) { throw 'Frame-rate math check failed.' }

Write-Host '[SMOKE] Running ES3 Unicode, Arabic BiDi & Live Text checks...'
node "$PSScriptRoot/check-unicode-typewriter.js"
if ($LASTEXITCODE -ne 0) { throw 'Unicode/Typewriter check failed.' }

Write-Host '[SMOKE] Running Preset Security, Hostile Inputs & NTFS Atomic I/O checks...'
node "$PSScriptRoot/check-preset-security.js"
if ($LASTEXITCODE -ne 0) { throw 'Preset security check failed.' }

Write-Host '[SMOKE] Running Backward Compatibility & Legacy Migration checks...'
node "$PSScriptRoot/check-backward-compat.js"
if ($LASTEXITCODE -ne 0) { throw 'Backward compatibility check failed.' }

Write-Host '[SMOKE] Running Preset & WYSIWYG Parity checks...'
node "$PSScriptRoot/check-preset-parity.js"
if ($LASTEXITCODE -ne 0) { throw 'Preset parity check failed.' }

Write-Host '[SMOKE] Running MOGRT Builder System checks...'
node "$PSScriptRoot/check-mogrt-system.js"
if ($LASTEXITCODE -ne 0) { throw 'MOGRT system check failed.' }

Write-Host '[SMOKE] Running Architecture Guardian & Methodology Enforcement checks...'
node "$PSScriptRoot/check-architecture-guardian.js"
if ($LASTEXITCODE -ne 0) { throw 'Architecture guardian check failed.' }

Write-Host '[SMOKE] Running Deep Audit P0/P1 Behavioral Regressions...'
node "$PSScriptRoot/check-deep-audit-regressions.js"
if ($LASTEXITCODE -ne 0) { throw 'Deep audit regression check failed.' }

Write-Host '[SMOKE] Running Production Readiness gates...'
node "$PSScriptRoot/check-production-readiness.js"
if ($LASTEXITCODE -ne 0) { throw 'Production readiness check failed.' }

Write-Host '[SMOKE] ALL CHECKS PASSED'
