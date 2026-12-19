---
name: textoro-guardian
description: >-
  Architecture Guardian & Feature Expansion Reviewer for TEXTORO. Activate whenever
  proposing, designing, reviewing, or implementing new features, refactors, modules,
  controllers, expressions, presets, or UI panels in TEXTORO to verify strict compliance
  with TEXTORO's methodology, topology, AE APIs, ES3 purity, and QA gates.
---

# TEXTORO Architecture Guardian — Expansion & Review Runbook

Use this runbook before designing or approving any new feature, module, or refactor in TEXTORO.

## Step 1 — Run the Automated Architecture Guardian Audit

Execute the repository-wide architectural audit first:

```powershell
node tools/smoke/check-architecture-guardian.js
```

If any check fails, stop and fix the architectural violation before adding new code.

## Step 2 — Feature Fit & Topology Pre-Flight Checklist

Before creating or editing files, verify every item below:

1. **Module Placement:**
   - Host logic belongs strictly in `host/modules/<Domain>Manager.jsx` (and included in `host/index.jsx` in DAG order).
   - AE expressions belong in `host/expressions/<domain>/vX.Y/<prop>.js` and loaded through `host/modules/ExpressionLoader.jsx`.
   - CEP UI logic belongs in `js/{core,state,time,panels,operations,ui}/` with host calls allowlisted in `js/core/HostBridge.js`.
   - Styles belong in `css/src/` and MUST be compiled via `node tools/build-css.js` (never edit `css/style.css`).
2. **Single Source of Truth Contracts:**
   - Any new Effect Control is declared in `config/controllers/{box,typewriter,motion}.json` (matching discriminated `_schema.json`) and `_registry.json`.
   - Any `TextDocument` mutation routes through `enforceTextDocumentProperties()` / `syncTextColorAnimator()` in `host/modules/Utilities.jsx`.
   - Any timing calculation uses `comp.frameDuration` / `TEXTORO.Time` / `txGetCompFrameStep` / `txSetMarkerSafe`.
   - Any spring/easing math uses `host/expressions/shared/easing.js`.
   - Any JSON persistence uses `_atomicWriteJsonFile()` / `_recoverAtomicFile()` and `safeJSONParse()`.
3. **After Effects Compatibility & Safety:**
   - Strict ES3 in `host/**/*.jsx` and `host/expressions/**/*.js`.
   - Zero banned/non-existent AE APIs (`Direction.RIGHT_TO_LEFT`, `ADBE Text Range Smoothness`, `ADBE Text Range Amount`, `content("Rect")`, `thisLayer.threeDLayer` in expressions).
   - Zero mutation of unrelated modules or `layer.comment` (for Box metadata).
   - Backward compatibility preserved for existing `.aep` projects, MOGRTs, and v1.0/v1.1 presets.

## Step 3 — Mandatory Test-Driven Verification

Every new feature or fix MUST ship with:
1. A negative regression test under `tools/smoke/` wired into `tools/smoke/run-smoke-checks.ps1`.
2. Real Adobe After Effects runtime coverage in `tools/ae-harness/ae-test-suite.jsx` (for any Host/Expression/Box/Text/Motion change).
3. Full green pass on all three gates:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1
   powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1
   node tools/package-release.js --require-ae-report
   ```
