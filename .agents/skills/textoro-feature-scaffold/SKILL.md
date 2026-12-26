---
name: textoro-feature-scaffold
description: >-
  End-to-end 8-layer feature and Effect Control builder for TEXTORO. Activate when
  adding any new controller, toggle, slider, UI control, or feature across Registry,
  ControllerContracts, Defaults, HTML/SubBar, Panels, Inspector, Host Managers,
  Presets, MOGRT, Expressions, and Regression Tests.
---

# TEXTORO Feature & Controller 8-Layer Scaffold Runbook

Every Effect Control or user-facing setting in TEXTORO flows through **8 synchronized layers**. Missing even one layer causes silent sync bugs, preset drops, or MOGRT mismatches.

## Step 1 — Trace Existing Coverage Before Editing

Run the cross-repo 8-layer property tracer (or MCP tool `textoro_trace_property`):

```powershell
node .agents/skills/textoro-feature-scaffold/scripts/trace-property.js "<ControllerNameOrKey>"
```

## Step 2 — Wire All 8 Layers in Exact Order

1. **Layer 1 — Controller Registry SSOT (`config/controllers/`):**
   - Declare the control in `box.json`, `typewriter.json`, or `motion.json` matching discriminated `_schema.json` (`slider`, `checkbox`, or `color`).
   - Register it in `config/controllers/_registry.json`.
   - Regenerate contracts: `node tools/gen-contracts.js` (also runs automatically via `PostToolUse` hook).
2. **Layer 2 — UI State Defaults (`js/state/Defaults.js`):**
   - Add the exact matching default key/value in `Defaults.js`.
3. **Layer 3 — CEP UI Shell & SubBar (`index.html`, `css/src/`, `js/ui/SubBar.js`):**
   - Boolean mode toggles belong as compact `26x26` icon buttons in the tab's top `.panel-subbar` (backed by hidden `.sr-only-controls` checkboxes) — use ONLY icons from the 128-icon Phosphor subset (`node tools/smoke/check-phosphor-icons.js --list`).
   - Numeric/slider controls belong in a `.studio-card` matching `ControllerContracts.js` min/max/step.
   - Edit CSS strictly in `css/src/` (never `css/style.css`).
4. **Layer 4 — Panel & Inspector Live Binding (`js/panels/*Panel.js`, `js/panels/InspectorPanel.js`):**
   - Wire `getValues()`, `syncFromLayer()`, live change listeners, and `InspectorPanel` (`INSPECTOR_FIELD_IDS`, `populate*`, `applyChanges`).
5. **Layer 5 — Host Effect Creation & Live Sync (`host/modules/`):**
   - Ensure `ControllerManager.jsx`, the domain Manager (`TypewriterManager.jsx` / `BoxManager.jsx` / `MotionManager.jsx`), and `InspectorManager.jsx` read/write the exact controller name with identical fallback default.
   - Allowlist any new host entry point in `js/core/HostBridge.js`.
6. **Layer 6 — Presets & MOGRT Exposure (`PresetManager.jsx`, `config/presets/_schema.json`, `MogrtManager.jsx`):**
   - Update `_extract*Values`, `_apply*Preset`, `_schema.json` if serialized in presets, and `MOGRT_*_EFFECTS` if useful in Essential Graphics.
7. **Layer 7 — AE Expressions (`host/expressions/`):**
   - Read via `try { effect("...")(1).value } catch(e) { defaultVal }` using strict ES3 compatible with BOTH `javascript-1.0` & `extendscript`.
8. **Layer 8 — Verification & Regression Tests:**
   - Re-run `trace-property.js` to confirm all intended layers show `[OK]`.
   - Add a Node VM test in `tools/smoke/check-pro-roadmap-regressions.js`, a real AE test in `tools/ae-harness/ae-test-suite.jsx`, and a UI interaction check in `tools/ui-e2e/chrome-e2e-audit.js`.
   - Run all 4 gates: Smoke + AE 25.3.2 + Chrome E2E + Package Release.
