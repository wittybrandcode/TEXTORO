# TEXTORO — Cross-System Dependency Graph & Execution Coupling

> **Execution Status:** Phases 0–5 and Phase 6 packaging/harness completed locally in strict dependency order (`Phase 0 → 1 → 2 → 3 → 4 → 5 → 6 [Packaging + Harness]`). All **25/25** L1/L2/L6 smoke checks pass (`EXIT=0`). Only the final **AE Runtime Validation (`L3`/`L4`/`L5`)** node remains pending execution inside Adobe After Effects via `tools/ae-harness/run-ae-validation.ps1`.

This document maps all 13 mandatory cross-system couplings across TEXTORO, identifies the critical execution path, defines per-workstream file ownership to prevent merge conflicts, and specifies which workstreams can run in parallel vs sequentially.

---

## 1. Cross-System Dependency Graph

```mermaid
flowchart LR
  QA["G: QA & Smoke Gates<br/>(Phase 0)"]
  REG["F: Controller Registry<br/>& Config Contract"]
  TIME["B: Exact Time &<br/>Frame-Rate Engine"]
  MK["Marker Lattice<br/>(Shared Host/CEP)"]
  TW["D: Live Text, Typewriter<br/>& Unicode Engine"]
  BOX["A: Box Geometry &<br/>Parenting Engine"]
  PHYS["C: Unified Physics<br/>Kernel"]
  MOT["C: Motion Expressions<br/>& PhysicsVisualizer"]
  PRE["E: Transactional<br/>Preset System"]
  HB["HostBridge &<br/>CEP UI Panels"]
  COMPAT["Backward Compat &<br/>Migration Suite"]
  AE_VAL["G: Real AE Runtime<br/>Validation & Release"]

  QA --> REG & BOX & PRE & TIME & PHYS & TW
  REG --> BOX & TW & MOT & PRE & HB
  TIME <--> MK
  MK --> TW & MOT & PRE
  TW -->|"sourceText, BiDi,<br/>Blur Range, Locked*"| BOX
  BOX -->|"2D/3D Parenting,<br/>Shared Metrics"| COMPAT
  PHYS --> MOT
  MOT --> PRE
  PRE --> HB
  HB --> COMPAT
  COMPAT --> AE_VAL
  BOX & TIME & MOT & TW & PRE --> AE_VAL
```

---

## 2. Mandatory 13-Edge Coupling & Impact Matrix

| # | Coupled Systems | Shared Contract / Interface | Change Impact / Failure Mode if Uncoordinated | Required Cross-System Regression Test |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Time Engine ↔ Marker System** | `comp.frameDuration`, integer frame index `k`, `MIN_MARKER_GAP_FRAMES = 1`, `tol = 0.5 * fd` | Changing `TimeUtils` without updating `Utilities.jsx` (`GAP = 0.04`) and `InspectorManager.jsx` (`0.01s` rounding) causes UI and Host to fight over marker positions on 23.976/59.94 fps. | Round-trip UI→Host→UI marker write/read at `23.976`, `29.97`, `59.94`, `24`, `30`, `60` fps across frames `0..2000`. |
| **2** | **Marker System ↔ Typewriter** | `IN_START`, `IN_END`, `OUT_START`, `OUT_END`, `BLINK_START`, `BLINK_END`, `TW_TEXT:`, `CURSOR_CHAR:` | Duplicate `CURSOR_CHAR:` lookup order (`first` vs `last`), missing `OUT_END`, or inverted `IN_END <= IN_START` desynchronizes `sourceText.js`, `blurAmount.js`, `blurRange*.js`, and `blink.js`. | Single shared marker-resolution test across all 8 Typewriter/Cursor expressions. |
| **3** | **Marker System ↔ Motion** | `M_IN_START`, `M_IN_END`, `M_OUT_START`, `M_OUT_END` vs `Motion Sync Mode` (`0/1/2`) | Writing `OUT_START`/`OUT_END` into Typewriter's namespace when applying Motion `syncMode: 1` activates unwanted Typewriter OUT deletion. | Apply Motion preset (`syncMode: 0, 1, 2`) on existing Typewriter layer; assert zero Typewriter marker mutation. |
| **4** | **Typewriter ↔ Box Geometry** | `sourceRectAtTime(t)`, `Type Blur`, `Blur Out`, `TW Auto`, `TW Progress`, `TW Reverse`, `Live Text`, `Show Cursor`, `Locked *` | Toggling `Type Blur` live without animator shrinks Box with zero text blur; `hideWhenEmpty` cursor stripping breaks when `CURSOR_CHAR:` mismatches; `Locked *` goes stale on Live Text edits. | Cross-expression `vm` harness coupling `sourceText` + `blurAmount` + `blurRangeAmount` + `size`/`position`/`strokePath`/`hideWhenEmpty`. |
| **5** | **Unicode ↔ Text Bounds** | ES3 grapheme cluster boundaries (`starts[]`), full-text BiDi detection, AE Index Range Selector | UTF-16 slicing splits Tashkeel/surrogates causing frame-to-frame height jumps and tofu glyphs; partial-text BiDi flips box `+32px` mid-typing; percentage cursor drift bleeds opacity onto adjacent text. | Arabic + Tashkeel + Emoji + Mixed `"AE مرحبا"` frame-by-frame sequence test. |
| **6** | **Box Geometry ↔ Parenting** | `shapeLayer.parent`, `anchorPoint/position/scale/rotation/orientation`, `Target Text` Layer Control (`parentToText === false`) | Parenting on transformed text injects inverse scale/rotation; unparenting breaks all `parent.effect(...)` lookups; 3D `Z = 0` causes Z-fighting. | AE Host script creating Boxes on scaled (`[150,80]`), rotated (`35°`), 3D-oriented, and unparented text layers. |
| **7** | **Preset System ↔ Controller Registry** | Preset `values` keys ↔ Registry controller names, types, bounds, and defaults | Applying a preset drops `parentToText`/`autoResize`/`hideWhenEmpty`/`twAuto` or writes out-of-range/NaN/`Infinity` values. | Round-trip save→serialize→parse→apply parity test for every controller in `box.json`, `typewriter.json`, `motion.json`. |
| **8** | **Controller Registry ↔ UI Defaults** | `config/controllers/*.json` ↔ `js/state/Defaults.js`, `index.html` attributes/units, `InspectorPanel`/`BoxPanel`/`MotionPanel` | Default conflicts (`#3366E6` vs `#ffffff`, `Motion In End` `1` vs `0.8`, `Cursor Spacing` `px` vs spaces) cause unexpected live-diff mutations on first panel touch. | Automated bidirectional registry-to-UI/HTML parity check in `check-controller-registry.js`. |
| **9** | **Physics Solver ↔ Motion Expressions** | `solveSpring`, `solveSettlingTime`, `easeVal`, `Motion Easing Strength` scaling | Divergent copies or hard snap at `tSettle` cause visual teleports (`44.59%` undamped, `36.79%` overdamped) and critical-damping step jumps. | RK4 reference comparison (`<= 1e-6`) + continuity check across `zeta ∈ [0.998, 1.002]` + no-teleport check on all 4 `motion/v1.0/*.js`. |
| **10** | **Physics Solver ↔ Physics Visualizer** | Canonical `solveSpring` + `solveSettlingTime` + `Motion Easing Strength` + `c = 0` handling | Preview curve in CEP panel shows completely different speed/duration than AE render whenever `Motion Easing Strength != 100%` or `c = 0`. | Direct parity test executing `PhysicsVisualizer.js` math against `shared/easing.js` across 50 parameter tuples. |
| **11** | **HostBridge ↔ Host Modules** | JSON IPC payloads, error envelope `{ success, error, data }`, non-lossy double timestamps | Centisecond rounding or unescaped/non-string fields crash panel renderers (`PresetsPanel.render()`) or silently drop sync flags (`syncWithMarkers`, `onlyModule`). | `check-hostbridge-contract.js` extended with payload schema & malformed response tests. |
| **12** | **Configuration ↔ Backward Compatibility** | Legacy controller names (`Locked Right`, `Stroke Cap/Join`), legacy marker names, preset schema v1→v2 migration | Renaming/deleting controllers or changing preset schema breaks saved `.aep` projects and exported `.mogrt` templates. | Legacy `.json` preset & legacy layer fixture migration suite. |
| **13** | **CI ↔ All Subsystems** | `tools/smoke/run-smoke-checks.ps1`, `.github/workflows/smoke.yml`, Local/Self-Hosted AE Harness | Vacuous regexes (`0` matches in `check-controller-registry.js`) or stalled CI runners create false green confidence. | Strict non-zero match-count assertions in every static regex check + explicit CI completion gate. |

---

## 3. Critical Path

The minimum-risk **Critical Path** (longest chain of mandatory sequential dependencies):

```
[Phase 0: QA-001..004 Fix Vacuous Gates & Repro Harness]
   │
   ▼
[Phase 1: REG-001..003 Canonical Controller Contract] ──► [Phase 1: PRE-001..006 Preset Isolation & Atomic I/O]
   │
   ▼
[Phase 2: TIME-001..004 Rational Frame Lattice & Unified Marker Gap]
   │
   ▼
[Phase 4: TXT-001..006 ES3 Grapheme/BiDi/Dormant Animators] ──► [Phase 1/5: BOX-001..008 Unified Box Geometry & Shared Metric Carrier]
   │
   ▼
[Phase 6: REL-001..004 Real AE Runtime Harness, Compatibility & Release Gate]
```

> **Note on Box Geometry (`Phase 1` vs `Phase 5`):** P0 structural correctness fixes (`BOX-001` Inside clamp, `BOX-002` parenting transform reset, `BOX-003` unparented target, `BOX-004` `strokePath` sequential offset/align & pill edges) execute immediately in **Phase 1**, while the shared hidden-metric-carrier optimization (`PERF-001`) executes in **Phase 5** *after* Phase 2 (Marker Lattice) and Phase 4 (Unicode/BiDi/Blur unification) finalize the exact metric formula — preventing double rewrites of the Box expression core!

---

## 4. File Ownership & Parallelization Strategy

| Workstream | Primary Owned Files (Exclusive Write Scope) | Shared Coordination Files (Sequential Merge Only) | Parallelizable With |
| :--- | :--- | :--- | :--- |
| **A — Box Geometry** | `host/modules/BoxManager.jsx`, `host/expressions/box/v1.0/*`, `js/panels/BoxPanel.js` | `host/modules/ExpressionLoader.jsx`, `config/controllers/box.json` | Workstream C (Physics) after Phase 0 |
| **B — Time Engine** | `js/time/TimeUtils.js`, `js/main-entry.js`, `js/panels/MarkersPanel.js`, `host/modules/LayerOperations.jsx` | `host/modules/Utilities.jsx`, `host/modules/InspectorManager.jsx` | Workstream C (Physics) after Phase 1 |
| **C — Physics & Motion** | `host/expressions/shared/easing.js`, `host/expressions/motion/v1.0/*`, `host/modules/MotionManager.jsx`, `js/ui/PhysicsVisualizer.js`, `js/panels/MotionPanel.js` | `host/modules/ControllerManager.jsx`, `config/controllers/motion.json` | Workstream A (Box) & Workstream B (Time) |
| **D — Live Text & Unicode** | `host/modules/TypewriterManager.jsx`, `host/expressions/typewriter/v1.4/*`, `host/expressions/cursor/v1.0/*`, `js/panels/TypewriterPanel.js` | `host/modules/Utilities.jsx`, `host/modules/ExpressionLoader.jsx`, `box/v1.0/*` (BiDi/Blur) | Must follow Phase 2 (Markers) and coordinate with Workstream A |
| **E — Presets & Data** | `host/modules/PresetManager.jsx`, `host/modules/ImportExport.jsx`, `config/presets/**`, `js/panels/PresetsPanel.js` | `host/modules/Config.jsx`, `host/modules/MotionManager.jsx` | Follows REG-001/002; coordinates with MotionManager (`dimensionsSeparated`) |
| **F — Registry & Config** | `config/controllers/*`, `host/modules/ControllerManager.jsx`, `js/state/Defaults.js` | `index.html`, `host/modules/Config.jsx`, `tools/package-release.js` | Runs first in Phase 1 before Preset & UI default fixes |
| **G — QA & CI** | `tools/smoke/*`, `.github/workflows/smoke.yml`, `tools/ae-harness/*` (new) | `tools/package-release.js` | Runs first in Phase 0 (test gates) and continuously alongside every PR |
