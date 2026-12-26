---
name: textoro-guardian
description: >-
  Architecture Guardian & Feature Expansion Reviewer for TEXTORO (v2.0). Activate whenever
  proposing, designing, reviewing, or implementing features, refactors, modules, controllers,
  expressions, presets, MOGRTs, or UI panels to verify strict compliance with TEXTORO's
  12 Laws, topology, verified AE 25.3.2 APIs, ES3 purity, and 4-Gate verification.
---

# TEXTORO Architecture Guardian (v2.0)

Run this pre-flight before designing, modifying, or approving changes in TEXTORO.

## Step 1 — Instant Architectural & Health Audit

Run the automated architecture guardian check (or call MCP tool `textoro_project_health`):

```powershell
node tools/smoke/check-architecture-guardian.js
```

If any check fails, fix the violation before introducing new code.

## Step 2 — Topology & Single-Source Pre-Flight

1. **Module Ownership:**
   - Host engines: `host/modules/<Domain>Manager.jsx` (registered in `host/index.jsx` DAG order; UI calls allowlisted in `js/core/HostBridge.js`).
   - Expressions: `host/expressions/<domain>/vX.Y/<prop>.js` (loaded via `ExpressionLoader.jsx`; dual-engine `javascript-1.0` & `extendscript`).
   - CEP UI: `js/{core,state,time,panels,operations,ui}/` (safe DOM via `textContent`; compact boolean toggles in top `.panel-subbar`).
   - Styles: `css/src/` ONLY (rebuilt automatically via `PostToolUse` hook or `node tools/build-css.js`).
   - Icons: ONLY the 128 icons bundled in `css/phosphor/bold/style.css` (verify via `node tools/smoke/check-phosphor-icons.js`).
2. **Canonical Single Sources of Truth:**
   - Controllers: `config/controllers/{box,typewriter,motion}.json` + `_registry.json` → `node tools/gen-contracts.js` (`ControllerContracts.js`).
   - TextDocument reads & writes: `readPreExpressionTextDoc()` & `enforceTextDocumentProperties()` in `host/modules/Utilities.jsx` (**never** bare `textProp.valueAtTime(t, true)` while expression is enabled).
   - Timing & Markers: `comp.frameDuration`, `TEXTORO.Time`, `txGetCompFrameStep(comp)`, `txSetMarkerSafe(...)`.
   - Physics: `host/expressions/shared/easing.js` ONLY.
   - Persistence: `_atomicWriteJsonFile()`, `_recoverAtomicFile()`, `safeJSONParse()`, and `File.encoding = "UTF-8"` BEFORE `.open(...)`.
3. **Verified AE 25.3.2 APIs:**
   - Consult [references/ae-verified-apis.md](./references/ae-verified-apis.md) whenever touching `TextDocument`, Animators, Shapes, 3D transforms, or Essential Graphics / MOGRT APIs.

## Step 3 — Mandatory 4-Gate Verification

Before claiming any task complete, pass all applicable gates:
1. **Gate 1 (Smoke & Drift):** `node tools/run-smoke.js`
2. **Gate 2 (Real AE 25.3.2):** `powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1`
3. **Gate 3 (Chrome CDP UI E2E):** `node tools/ui-e2e/chrome-e2e-audit.js`
4. **Gate 4 (Packaging):** `node tools/package-release.js --require-ae-report`
