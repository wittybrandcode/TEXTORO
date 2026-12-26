#!/usr/bin/env node
/**
 * TEXTORO - Cross-Platform Smoke & Drift Verification Runner (Windows / macOS / Linux)
 * Executes build/codegen drift gates (--check) and every smoke check in deterministic order.
 *
 * Usage:
 *   node tools/run-smoke.js
 */
'use strict';

const cp = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const STEPS = [
    { label: 'Modular CSS drift & orphan check', script: 'tools/build-css.js', args: ['--check'] },
    { label: 'SSOT ControllerContracts drift check', script: 'tools/gen-contracts.js', args: ['--check'] },
    { label: 'Panel CSS Class Coverage', script: 'tools/smoke/check-css-coverage.js' },
    { label: 'Dynamic JS CSS Coverage', script: 'tools/smoke/check-js-css-coverage.js' },
    { label: 'Bundled Phosphor-Bold Icon Subset', script: 'tools/smoke/check-phosphor-icons.js' },
    { label: 'UI Syntax', script: 'tools/smoke/check-ui-syntax.js' },
    { label: 'UI/Host Contract', script: 'tools/smoke/check-hostbridge-contract.js' },
    { label: 'Host ES5/ES3 Compliance', script: 'tools/smoke/check-es5-host.js' },
    { label: 'JSON Polyfill Parser', script: 'tools/smoke/check-json-polyfill.js' },
    { label: 'Version Consistency', script: 'tools/smoke/check-version-consistency.js' },
    { label: 'UTF-8 Encoding (strict)', script: 'tools/smoke/check-encoding.js' },
    { label: 'Preset Input Boundaries', script: 'tools/smoke/check-preset-input-boundaries.js' },
    { label: 'Preset UI Safety', script: 'tools/smoke/check-preset-ui-safety.js' },
    { label: 'Host Global Collisions', script: 'tools/smoke/check-host-global-collisions.js' },
    { label: 'File.encoding Order', script: 'tools/smoke/check-encoding-order.js' },
    { label: 'Physics Engine Math & Controllers', script: 'tools/smoke/check-physics-engine.js' },
    { label: 'Controller Registry & Defaults', script: 'tools/smoke/check-controller-registry.js' },
    { label: 'Box Performance & OUT Type Blur Expressions', script: 'tools/smoke/check-box-blur-expressions.js' },
    { label: 'Preset Module Isolation', script: 'tools/smoke/check-preset-module-isolation.js' },
    { label: 'Text Color Enforcement', script: 'tools/smoke/check-text-color-enforcement.js' },
    { label: 'Proactive Audit Behavioral Checks', script: 'tools/smoke/check-audit-fixes.js' },
    { label: 'Markers Unification & Frame-Overlap Guard', script: 'tools/smoke/check-markers-system.js' },
    { label: 'Box Geometry & Stroke Contract', script: 'tools/smoke/check-box-geometry-contract.js' },
    { label: 'Exact Frame-Rate Math & Marker Lattice', script: 'tools/smoke/check-framerate-math.js' },
    { label: 'ES3 Unicode, Arabic BiDi & Live Text', script: 'tools/smoke/check-unicode-typewriter.js' },
    { label: 'Preset Security, Hostile Inputs & NTFS Atomic I/O', script: 'tools/smoke/check-preset-security.js' },
    { label: 'Backward Compatibility & Legacy Migration', script: 'tools/smoke/check-backward-compat.js' },
    { label: 'Preset & WYSIWYG Parity', script: 'tools/smoke/check-preset-parity.js' },
    { label: 'MOGRT Builder System', script: 'tools/smoke/check-mogrt-system.js' },
    { label: 'Architecture Guardian & Methodology Enforcement', script: 'tools/smoke/check-architecture-guardian.js' },
    { label: 'Deep Audit P0/P1 Behavioral Regressions', script: 'tools/smoke/check-deep-audit-regressions.js' },
    { label: 'Pro Upgrade Roadmap (Phases 0-5) Regressions', script: 'tools/smoke/check-pro-roadmap-regressions.js' },
    { label: 'Zero-Defect Refinement Regressions', script: 'tools/smoke/check-zero-defect-regressions.js' },
    { label: 'Markers & Motion Remediation Regressions (MM-01..MM-14)', script: 'tools/smoke/check-markers-motion-remediation.js' },
    { label: 'Production Readiness Gates', script: 'tools/smoke/check-production-readiness.js' }
];

const tStart = Date.now();
console.log(`[SMOKE] Running ${STEPS.length} cross-platform verification checks on ${process.platform} (Node ${process.version})...`);

for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i];
    const num = String(i + 1).padStart(2, '0');
    console.log(`\n[SMOKE ${num}/${STEPS.length}] ${step.label}...`);
    const absScript = path.join(ROOT, step.script);
    const res = cp.spawnSync(process.execPath, [absScript].concat(step.args || []), {
        cwd: ROOT,
        stdio: 'inherit'
    });
    if (res.error) {
        console.error(`[SMOKE] ERROR launching ${step.script}: ${res.error.message}`);
        process.exit(1);
    }
    if (res.status !== 0) {
        console.error(`[SMOKE] FAILED at step ${num}/${STEPS.length}: ${step.label} (exit ${res.status})`);
        process.exit(res.status || 1);
    }
}

const elapsedSec = ((Date.now() - tStart) / 1000).toFixed(2);
console.log(`\n[SMOKE] ALL ${STEPS.length}/${STEPS.length} CHECKS PASSED in ${elapsedSec}s`);
