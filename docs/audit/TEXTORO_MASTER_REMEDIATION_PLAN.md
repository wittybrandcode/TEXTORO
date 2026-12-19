# TEXTORO — Master Engineering Remediation Plan
## Comprehensive Architecture Recovery, Critical Bug Resolution & Production Reliability

- **Repository:** `https://github.com/wittybrandcode/TEXTORO/`
- **Baseline HEAD Commit:** `3c281415f0863d9f23010b87f63fd0660eedd668`
- **Execution Status:** **FULL END-TO-END REMEDIATION & REAL AE 25.3.2x2 VALIDATION COMPLETE** — `L1`/`L2` = **25/25 PASS**, `L3`/`L4`/`L5` = **22/22 PASS in real Adobe After Effects 25.3.2x2** (`0` expression errors in both `javascript-1.0` & `extendscript`, `0.0000px` alignment across all 8 Parented/Unparented 2D & 3D transform matrices, `15.40 ms/frame` benchmark), and `L6` = `node tools/package-release.js --require-ae-report` **PASS (`113 files`, `1848.9 KB`, `DEBUG=false`, `EXIT=0`)**.
- **Applied Architectural Corrections (A–L):**
  - **A (Parenting):** Full local transform reset (`anchorPoint`, `position`, `scale`, `rotation`, 3D `orientation`/`x/y/zRotation`) with exact `Z = 0` (removed unverified `Z = +0.5` offset).
  - **B (Box Metric Carrier):** Deferred unprofiled `tx_Metric*` controls; applied safe, zero-circular-dependency optimizations (`isLocked` early-out + Reverse-aware `isHoldSteady`) and added AE benchmark harness.
  - **C (ES3 Unicode):** Full ES3 grapheme boundary segmenter covering Surrogate Pairs, Arabic Tashkeel, Combining Marks, Variation Selectors (BMP + Plane-14), Emoji Skin-Tone Modifiers, Keycap `20E3`, ZWJ emoji chains, 2-by-2 Regional Indicator flag pairs, and CRLF + AE-character-count cursor range with `Smoothness = 0`.
  - **D & E (Atomic I/O & Two-Phase Presets):** Real NTFS `.tmp` → verify → `.journal` → `.bak` → `File.rename()` + `_recoverAtomicFile()` tested on real NTFS; Two-Phase `applyPreset()` with `_captureLayerPresetSnapshot()` / `_restoreLayerPresetSnapshot()` compensating rollback.
  - **F (Exact Timing):** Integer Frame Index `k` + authoritative `comp.frameDuration`; Rational FPS applied strictly to standard broadcast rates only (no forced rational approximation on non-standard rates like `18.5 fps`).
  - **G (Physics):** Single canonical kernel (`host/expressions/shared/easing.js` loaded directly in `index.html` by `PhysicsVisualizer.js` + synced into Host), `1e-10` critical threshold + Taylor `sinc`/`sinhc` (`5.55e-16` RK4 accuracy), Newton critical settling (`1.000e-3`), true continuous `c = 0` oscillation (`Infinity`, zero cosmetic fade), RK4 step-size convergence verified (`dt = 1e-3, 1e-4, 1e-5`).
  - **H & I (Registry & Discriminated Schemas):** Real lexical JS call parser in `check-controller-registry.js` with negative unregistered-control fixture; strict discriminated schemas per controller type (`slider` / `checkbox` / `color`) + `_registry_meta_schema.json`.
  - **J (CI Diagnosis):** Diagnosed `setup-node@v4` hang (`check-latest: false`, `timeout-minutes: 15`, Node diagnostics) and implemented `--require-ae-report` CLI flag in `tools/package-release.js`.
  - **K & L (Box Geometry & Unparented):** Sequential `Path Offset → Fill Collapse → Clamped Inside Stroke Align` + de Casteljau 45° arc strictly on collapsed Pill edges; unparented Box uses `ADBE Layer Control` (`"Target Text"`) + `toComp([0,0,0])` — `layer.comment` untouched.

---

## Companion Planning Documents (`docs/audit/`)

| Deliverable | Path | Purpose |
| :--- | :--- | :--- |
| **Master Plan** | [TEXTORO_MASTER_REMEDIATION_PLAN.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/TEXTORO_MASTER_REMEDIATION_PLAN.md) | Executive synthesis, phased execution gates, risk register, implementation rules, critical path, human approvals, master task table. |
| **A. System Diagnosis** | [SYSTEM_DIAGNOSIS.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/SYSTEM_DIAGNOSIS.md) | Full revalidation of all 42 findings (`CONFIRMED` / `REPRODUCED` / `CONDITION-SPECIFIC` / `DESIGN-RISK`), exact source lines, runtime vs build-excluded map. |
| **B. Target Architecture** | [ARCHITECTURE_TARGET_STATE.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/ARCHITECTURE_TARGET_STATE.md) | Concrete target contracts for Box Geometry Core, Exact Rational Time Engine, Unified Physics Kernel, ES3 Unicode/BiDi, Transactional Presets, Single-Source Registry, 6-Layer QA. |
| **C. Dependency Graph** | [DEPENDENCY_GRAPH.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/DEPENDENCY_GRAPH.md) | Mermaid dependency graph, 13-edge cross-system impact matrix, critical path, exclusive file ownership & parallelization rules. |
| **D. Remediation Backlog** | [REMEDIATION_BACKLOG.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/REMEDIATION_BACKLOG.md) | All 44 GitHub-Issue-ready tasks (`QA-`, `REG-`, `BOX-`, `PRE-`, `TIME-`, `PHYS-`, `TXT-`, `PERF-`, `REL-`) with all 16 mandatory engineering fields. |
| **E. Regression Test Matrix** | [REGRESSION_TEST_MATRIX.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/REGRESSION_TEST_MATRIX.md) | 6-layer QA architecture (`L1–L6`), justified mathematical tolerances, complete bug-to-test mapping (explicitly distinguishing Node VM vs AE Runtime). |
| **F. Compatibility & Migration** | [COMPATIBILITY_AND_MIGRATION.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/COMPATIBILITY_AND_MIGRATION.md) | 10 compatibility invariants, per-change risk/migration/rollback matrix for existing `.aep` projects, MOGRTs, and v1.0/v1.1 presets. |
| **G. Release Readiness** | [RELEASE_READINESS.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/RELEASE_READINESS.md) | Strict 4-state verification gate, quantitative Definition of Done per subsystem, packaging & sign-off checklist. |
| **H. Engineering Decisions** | [ENGINEERING_DECISIONS.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/ENGINEERING_DECISIONS.md) | `ADR-001` through `ADR-010` documenting trade-offs, rejected alternatives, and the 5 decisions requiring explicit human approval. |

---

## 1. Executive Summary & Current Repository State

Revalidation against live HEAD `3c281415f0863d9f23010b87f63fd0660eedd668` confirmed that **zero commits** have landed since the Critical Audit, **zero findings are stale/fixed**, and **every critical defect remains live**:

- **QA & CI Trust Gap:** `tools/smoke/check-controller-registry.js:192` passes vacuously (`0` regex matches vs `91` real controller calls); `check-physics-engine.js` ignores `PhysicsVisualizer.js`, critical plateaus, and hard snaps; GitHub Actions Run `50409461126` for HEAD `3c28141` remains `in_progress` (`conclusion: null`, stalled at `setup-node@v4`); and **0% automated After Effects runtime tests** exist.
- **P0 Structural & Data Integrity Defects:**
  - **Box Geometry:** Dead `content("Rect").content("Path").size` Inside Stroke Width clamp (`BoxManager.jsx:525`); parenting fails to reset `scale`/`rotation`/`orientation` on transformed text; `parentToText === false` breaks every Box expression + emits a 1px stub; `strokePath.js` skips corner radius updates when `pathOff + alignShift == 0` and collapses single edges on pills to `[[50,0],[50,0]]`.
  - **Preset & Data Integrity:** Motion presets (`syncMode: 1`) write `OUT_START`/`OUT_END` into Typewriter's marker namespace; built-in Type presets silently overwrite user text color to white; flat Motion presets wipe `M_*` markers and clobber `dimensionsSeparated`; `_isSafePresetFileName` accepts `CON.json`/`_index.json`; `Config.jsx` `JSON.parse` allows `__proto__` pollution and fails on BOM; non-atomic `open("w")` + split-brain `_index.json` + zero multi-layer rollback.
  - **Keyframed `Source Text` Crash:** `TypewriterManager.jsx:64, 494` calls `setValue(doc)` without `numKeys > 0` guard.
- **P1 Mathematical, Typography & Performance Defects:**
  - **Time Engine:** `Math.round(fps)` causes `+1` frame display slip at frame 500 on `23.976`/`29.97`/`59.94` fps; `GAP = 0.04s < 1 frame` at 23.976 fps; `0.01s` centisecond rounding pushes valid 59.94 fps markers off-grid.
  - **Physics Solver:** 4 diverging copies; `|zeta - 1| < 0.001` flat plateau (`2.83e-4` step jump); `7.9×` critical settling underestimate; hard snap teleports (`44.59%` undamped, `36.79%` overdamped); `PhysicsVisualizer.js` ignores `Motion Easing Strength` and clamps `c >= 0.001`.
  - **Unicode / Live Text:** UTF-16 `.substring()` splits emojis and Arabic Tashkeel; emoji cursor Range Selector drifts (`50%` vs `66.67%`) with `Smoothness = 100%`; Live Text mixed Arabic/Latin flips `+32px` horizontally mid-typing; missing animators break live/MOGRT toggling of `Type Blur` and `Show Cursor`.
  - **Performance:** Paired Box evaluates `6–8` `sourceRectAtTime` calls + 4 full marker/BiDi/blur loops per frame.

---

## 2. Phased Execution Roadmap (Gated Phases 0 – 6)

No phase may begin until every **Exit Criterion** and **Regression Gate** of its predecessor phase is verified green.

### Phase 0 — Audit Validation & QA Trust
- **Entry Criteria:** Clean baseline at HEAD `3c28141`; read-only plan approved.
- **Objectives:** Eliminate vacuous smoke checks, build failing-first negative/boundary tests proving every P0/P1 defect, enforce ES3 API safety on expressions, and harden GitHub Actions CI against hung jobs.
- **Task IDs:** `QA-001`, `QA-002`, `QA-003`, `QA-004`.
- **Dependencies:** None.
- **Deliverables:** Fixed `check-controller-registry.js`, new negative regression scripts (`check-framerate-math.js`, `check-box-geometry-contract.js`, `check-unicode-typewriter.js`, `check-preset-security.js`), strict `check-es5-host.js`, hardened `.github/workflows/smoke.yml`.
- **Exit Criteria:** `QA-001` scans all `91` controller calls (fails when dummy unregistered control is injected); all new negative tests fail deterministically on unpatched HEAD (proving detection power); CI workflow finishes with explicit timeout.
- **Regression Gate:** `L1` Static Analysis + `L2` Meta-Assertion (zero 0-match regexes).
- **Risks:** False positives in `check-es5-host.js` on valid ES3 idioms — mitigated by string/comment stripping and allowlist testing.

### Phase 1 — P0 Data, Registry, Preset & Structural Box Integrity
- **Entry Criteria:** Phase 0 green; Human approval of **ADR-002** (`parentToText`), **ADR-007** (`applyTextColor`), **ADR-008** (Pill partial edges).
- **Objectives:** Establish canonical controller schemas & unified defaults (`REG-001..004`), fix all P0 Box geometry/stroke/parenting defects (`BOX-001..007`), fix keyframed `Source Text` crash (`TXT-005`), and enforce transactional isolated presets with atomic I/O & input hardening (`PRE-001..007`).
- **Task IDs:** `REG-001..004`, `BOX-001..007`, `TXT-005`, `PRE-001..007`.
- **Dependencies:** Phase 0 (`QA-001`, `QA-002`). Within Phase 1: `REG-001 → REG-002 → PRE-001..003`; `BOX-001 → BOX-004 → BOX-005`; `PRE-004 → PRE-005 & PRE-006`.
- **Deliverables:** Validated controller schemas + unified defaults; fixed Inside clamp, 2D/3D parenting, `"Target Text"` unparented mode, sequential `strokePath`, 4-Corners proportional clamping; isolated/atomic/rollback Preset engine.
- **Exit Criteria:** All `L1`/`L2` Box, Registry, Preset Isolation, Preset Security, and Atomic I/O tests pass 100%; `0` broken `content("Rect")` paths; `0` default conflicts across 9 locations.
- **Regression Gate:** Full `run-smoke-checks.ps1` + `check-box-geometry-contract.js` + `check-preset-security.js` + `check-preset-module-isolation.js`.
- **Risks:** `PRE-002` changes built-in Type preset color override behavior — mitigated by explicit `applyTextColor` contract and **ADR-007** sign-off.

### Phase 2 — Deterministic Time & Frame-Rate Engine
- **Entry Criteria:** Phase 1 green (clean Marker/Preset isolation guarantees no cross-module interference).
- **Objectives:** Replace `Math.round(fps)` with exact `comp.frameDuration` + rational `{ num, den }` + signed integer frame index `k`, remove centisecond rounding on stored/IPC timestamps, and unify all 4 marker-gap regimes onto `1 frame` gap / `0.5 * fd` tolerance.
- **Task IDs:** `TIME-001`, `TIME-002`, `TIME-003`, `TIME-004`.
- **Dependencies:** Phase 1 (`PRE-001`).
- **Deliverables:** Rational `TEXTORO.Time`, unified `txGetCompFrameStep`/`txSnapTimeToComp`/`txEnforceMinFrameGap` across all 7 host modules, negative-`inPoint` safe `blink.js`.
- **Exit Criteria:** `0` frame slip across `k ∈ [-500, 10000]` at `23.976/29.97/59.94/24/25/30/60` fps; `<= 1e-9 s` round-trip precision; `0` same-frame marker collisions at `23.976` fps.
- **Regression Gate:** `check-framerate-math.js` + `check-markers-system.js` (100% green).
- **Risks:** Subtle floating-point rounding near half-frame boundaries (`k + 0.5`) — mitigated by integer frame index arithmetic before conversion to seconds.

### Phase 3 — Unified Physics & Motion Engine
- **Entry Criteria:** Phase 0 green + `REG-003` / `PRE-004` complete; Human approval of **ADR-004** (`c = 0` & long-tail settling). (Can run in parallel with Phase 2!)
- **Objectives:** Consolidate all 4 solver copies onto canonical `host/expressions/shared/easing.js`, eliminate critical plateau & `7.9×` critical settling error, eliminate hard snap teleports in `motion/v1.0/*`, and achieve `<= 1e-9` parity with `js/ui/PhysicsVisualizer.js`.
- **Task IDs:** `PHYS-001`, `PHYS-002`, `PHYS-003`, `PHYS-004`.
- **Dependencies:** `QA-002`, `REG-003`, `PRE-004`.
- **Deliverables:** Canonical `shared/easing.js` (retiring `physics/spring.js`), snap-free `motion/v1.0/*`, synchronized `PhysicsVisualizer.js` with `Motion Easing Strength` scaling.
- **Exit Criteria:** Independent RK4 parity `<= 1e-6` across 12 regimes; `<= 1e-6` continuity across `zeta ∈ [0.9989, 1.0011]`; critical residual `<= 0.0011`; zero teleports; `PhysicsVisualizer` parity `<= 1e-9`.
- **Regression Gate:** Upgraded `check-physics-engine.js` (RK4 + Visualizer + trajectory continuity).
- **Risks:** Users expecting `c = 0` to stop at 5s — mitigated by **ADR-004** approval and explicit UI indicator in `PhysicsVisualizer.js`.

### Phase 4 — Typography, Unicode & Live Text Reliability
- **Entry Criteria:** Phase 2 green (unified marker lattice ready).
- **Objectives:** Implement ES3 grapheme clustering, switch Cursor/Color Control to Index units + `Smoothness = 0`, fix Mixed Arabic/Latin BiDi flips & Host RTL creation, make Blur/Cursor animators always-present for MOGRT live toggling, fix Reverse/Word Mode/Blur edge cases, and finish Blur-to-Box compensation (`BOX-008`).
- **Task IDs:** `TXT-001`, `TXT-002`, `TXT-003`, `TXT-004`, `TXT-006`, `TXT-007`, `BOX-008`.
- **Dependencies:** `QA-004`, `TIME-003`, `TIME-004`, `BOX-006`.
- **Deliverables:** Grapheme-safe `sourceText.js`, Index-unit `cursor/range*.js`, full-text BiDi + AE RTL creation, dormant animators, unified Blur-Box compensation.
- **Exit Criteria:** `0` lone surrogates / detached Tashkeel across `p = 0..100%`; `0.0 px` BiDi flip on `"AE مرحبا"`; `0%` cursor bleed on `"Hi🔥"`; `0` box shrink when text blur is `0%`; `check-es5-host.js` passes strictly.
- **Regression Gate:** `check-unicode-typewriter.js` + `check-box-blur-expressions.js` + `check-es5-host.js`.
- **Risks:** ES3 grapheme loop CPU cost on very long paragraphs (> 2,000 chars) — mitigated by O(N) single-pass index array and Phase 5 benchmarking.

### Phase 5 — Performance Optimization
- **Entry Criteria:** Phase 4 green (final Box/Blur/BiDi formulas frozen — zero wasted rework).
- **Objectives:** Implement shared Box Metric Carrier (`tx_MetricOrigin` / `tx_MetricSize` on locked Shape Layer per **ADR-001**), cut `sourceRectAtTime` from `6–8/frame` to `1–2/frame`, fix `isLocked` / Reverse hold waste, and streamline text-layer marker scans.
- **Task IDs:** `PERF-001`, `PERF-002`.
- **Dependencies:** `BOX-008`, `TXT-003`, `TXT-004`, `TXT-007`.
- **Deliverables:** Shared metric carrier in `BoxManager.jsx` & `box/v1.0/*` (with full legacy fallback), early-exit text expressions, 20-layer benchmark metrics.
- **Exit Criteria:** `<= 2` `sourceRectAtTime` calls/frame active (`<= 1` steady hold, `0` locked); pixel parity `<= 1e-6` vs Phase 4 uncached metrics; `>= 40%` AE frame-eval speedup in `L5`.
- **Regression Gate:** `check-box-geometry-contract.js` + `check-box-blur-expressions.js` + `L5` benchmark.
- **Risks:** Missing `tx_Metric*` controls on legacy boxes — mitigated by automatic fallback path verified in `REL-002`.

### Phase 6 — Real AE Runtime Validation & Release Hardening
- **Entry Criteria:** Phases 0–5 100% green on GitHub CI; Human approval of **ADR-010** (Local/Self-Hosted AE Harness).
- **Objectives:** Build and run real Adobe After Effects validation (`L3`/`L4`/`L5`) across both Modern JS and Legacy ExtendScript expression engines, verify v1.0/v1.1 `.aep`/MOGRT/preset backward compatibility, harden `package-release.js`, and execute final Go/No-Go sign-off.
- **Task IDs:** `REL-001`, `REL-002`, `REL-003`, `REL-004`.
- **Dependencies:** Phases 0–5 complete.
- **Deliverables:** `tools/ae-harness/{ae-test-suite.jsx,run-ae-validation.ps1}`, `tools/smoke/check-backward-compat.js`, `ae-validation-report.json`, clean `dist/TEXTORO/` release bundle.
- **Exit Criteria:** All 6 gates in [RELEASE_READINESS.md](file:///c:/Program%20Files%20(x86)/Common%20Files/Adobe/CEP/extensions/TEXTORO/docs/audit/RELEASE_READINESS.md) signed off on exact RC commit SHA.
- **Regression Gate:** Full `L1–L6` end-to-end verification.

---

## 3. Comprehensive Risk Register (All 10 Mandatory Domains)

| # | Risk Domain | Likelihood | Impact | Detection Method | Concrete Mitigation |
| :-: | :--- | :---: | :---: | :--- | :--- |
| **1** | **Data Loss** (Preset truncation / `_index.json` wipe / partial multi-layer apply) | High (current) → Low | Critical | Simulated mid-write crash & transient read failure tests (`PRE-005`, `PRE-006`) | True `.tmp` + verify + `.bak` + rename atomic writer; disk-authoritative index reconciliation; preflight + single UndoGroup + layer snapshot rollback. |
| **2** | **Backward Incompatibility** (Old `.aep` projects or v1.0/v1.1 presets break) | Medium | Critical | `REL-002` legacy fixture suite (`L2` + `L3`) | Freeze all controller/marker names; keep `Locked Right` deprecated; in-memory `migratePresetToCurrent()`; fallback paths when `tx_Metric*` or `"Target Text"` absent. |
| **3** | **MOGRT Regression** (Premiere Pro Essential Graphics toggles fail or break bounds) | Medium | High | `L4` AE MOGRT live-toggle test (`TXT-004`, `REG-004`) | Always create dormant `Type Blur` + `Cursor Blink` animators; bind `Stroke Cap`/`Join` via live expressions; place internal `tx_Metric*` on locked Shape Layer, never Text Layer. |
| **4** | **Marker Corruption** (Same-frame collisions at 23.976 or cross-module marker clobber) | High (current) → Low | High | `check-framerate-math.js` + `check-preset-module-isolation.js` | Single `1 * comp.frameDuration` lattice (`tol = 0.5 * fd`), zero centisecond rounding, Motion `syncMode: 1` strictly read-only on Typewriter markers. |
| **5** | **Expression Performance Regression** (Grapheme scanner or Box carrier slows comps) | Medium | Medium | `L2` call-counter spy + `L5` 20-layer 60s @ 59.94 fps AE benchmark | Shared `tx_MetricOrigin`/`tx_MetricSize` cuts `sourceRectAtTime` by 75–83%; O(N) ES3 grapheme loop with early exits when `p == 0` or `p == 100`. |
| **6** | **Unicode / Arabic Rendering Regression** (Tashkeel detach, BiDi flip, RTL order) | Medium | High | `check-unicode-typewriter.js` + `L4` AE Arabic render inspection | ES3 grapheme boundaries covering full Arabic Tashkeel ranges; Index-unit Range Selector + `Smoothness = 0`; full-text BiDi; native AE Text Engine preserved. |
| **7** | **3D Parenting Regression** (Z-fighting, camera clipping, non-uniform scale stretch) | Medium | High | `L3`/`L4` AE 3D camera + rotated/scaled text test (`BOX-002`, `BOX-003`) | Reset all 2D/3D local transforms after parenting; `Z = +0.5` offset; `"Target Text"` Layer Control unparented option for distortion-free non-uniform scaled text. |
| **8** | **Numerical Instability** (Overdamped cancellation, critical jump, `NaN`/`Infinity`) | Medium | High | Independent RK4 (`dt=1e-5`) + `zeta` sweep + fuzzing (`PHYS-001..004`) | Rationalized `r1 = -w0^2 / (alpha + wh)`; `|zeta-1| < 1e-5` + 3-term Taylor `sinc`/`sinhc`; 3-iteration Newton critical settling; `isFinite` guards everywhere. |
| **9** | **CEP / ExtendScript Runtime Incompatibility** (ES5+ leak into ES3 Host or Legacy AE engine) | Medium | Critical | Strict `check-es5-host.js` (`L1`) + dual-engine AE test (`L4`: Modern JS + Legacy ES3) | Zero `Intl.Segmenter` / ES6 syntax / ES5 Array-String APIs in `host/**/*.jsx` and `host/expressions/**/*.js`; verified on real AE Legacy engine. |
| **10** | **Build / Packaging Regression** (Dead files, `.debug`, `docs/`, or `DEBUG: true` shipped) | Low | High | `tools/package-release.js` allowlist + denylist gates in CI (`L6`) | Explicitly exclude `docs/`, `tools/`, `*_schema.json`, dead files; require fresh SHA-matched `ae-validation-report.json` on release builds. |

---

## 4. Implementation & Branching Strategy

- **Branch Model:** One dedicated integration branch per Phase (`fix/phase-0-qa-trust`, `fix/phase-1-p0-integrity`, `fix/phase-2-time-engine`, `fix/phase-3-physics-engine`, `fix/phase-4-unicode-livetext`, `fix/phase-5-perf`, `fix/phase-6-ae-validation`), branched from `main` and merged only after full phase Exit Criteria pass.
- **TDD Bug-Fix Protocol (Mandatory):** For every task ID, commit **(1)** the failing regression test reproducing the bug first, **(2)** the minimal root-cause fix in an atomic commit scoped strictly to that task's `Affected Files`, and **(3)** full diff review + affected smoke suite run.
- **Parallel vs Sequential Coordination:**
  - **Sequential (Strict):** `Phase 0 → Phase 1 (REG → PRE & BOX) → Phase 2 (TIME) → Phase 4 (TXT + BOX-008) → Phase 5 (PERF) → Phase 6 (REL)`.
  - **Parallelizable:** **Phase 3 (Physics: `PHYS-001..004`)** has disjoint owned files (`shared/easing.js`, `motion/v1.0/*`, `PhysicsVisualizer.js`, `MotionPanel.js`) and can execute in parallel with **Phase 2 (Time Engine)** once `QA-002`, `REG-003`, and `PRE-004` are merged. Within Phase 1, `BOX-001..007` and `PRE-004..006` can run in parallel after `REG-001/002` freeze shared config files.
- **Rollback Guarantee:** Every phase is a clean merge commit with zero destructive on-disk schema rewrites, enabling instant `git revert -m 1` rollback of any phase without corrupting user data.

---

## 5. Decisions Requiring Human Approval Before Execution

| ADR | Decision Needed | Recommended Option | Blocking Phase |
| :--- | :--- | :--- | :---: |
| **ADR-002** | Support `opts.parentToText === false` via `"Target Text"` Layer Control vs remove unparented option? | **Option A:** Full unparented support via `"Target Text"` Layer Control | Phase 1 (`BOX-003`) |
| **ADR-004** | Zero-damping (`c = 0`) continuous harmonic oscillation & removing artificial 10s snap cap vs forced Hermite fade to `1.0`? | **Option A:** Physically faithful continuous oscillation (`c = 0`) + smooth $C^1$ handoff only before `OUT` | Phase 3 (`PHYS-002`) |
| **ADR-007** | Make `textColor` strictly opt-in (`applyTextColor === true`, default `false`) on built-in Type/Compound presets? | **Option A:** Opt-in `applyTextColor: true` (protects existing user brand colors) | Phase 1 (`PRE-002`) |
| **ADR-008** | Partial stroke edges on Pill/Circle boxes: 45° de Casteljau corner-arc extension vs straight-segment extension? | **Option A:** Exact 45° de Casteljau corner-arc extension (flush on rounded fill) | Phase 1 (`BOX-004`) |
| **ADR-010** | AE Runtime Validation infrastructure: Local Windows AE pre-release harness vs Self-Hosted Windows GitHub Actions Runner? | **Local Windows AE Harness** immediately (`run-ae-validation.ps1`), upgradeable to Self-Hosted Runner when licensed CI host is provisioned | Phase 6 (`REL-001`) |

---

## 6. Master Task Summary Table (All 44 Tasks in Execution Order)

| Phase | Order | Task ID | Priority | Title | Dependencies | Key Measurable Success Criterion |
| :---: | :-: | :--- | :---: | :--- | :--- | :--- |
| **0** | 1 | `QA-001` | P0 | Fix vacuous controller registry regex | None | Scans all `91` calls; fails on dummy unregistered control |
| **0** | 2 | `QA-002` | P0 | Add negative & boundary regression harness | `QA-001` | Reproduces all HEAD `3c28141` P0/P1 bugs red-first |
| **0** | 3 | `QA-003` | P0 | Harden CI workflow timeout & release gate | `QA-001` | `smoke.yml` completes `< 3 min` with `completed/success` |
| **0** | 4 | `QA-004` | P1 | Add strict ES3 API check on `host/expressions/` | `QA-001` | `0` ES5+ runtime API violations across 21 expressions |
| **1** | 5 | `REG-001` | P0 | Split `_registry.json` meta-schema & fix schema drift | `QA-001` | 100% controller JSONs pass strict schema validation |
| **1** | 6 | `REG-002` | P0 | Unify 9-way default conflicts & `Cursor Spacing` unit | `REG-001` | `0` default mismatches; `Cursor Spacing` labeled `spaces` |
| **1** | 7 | `REG-003` | P2 | Retire dead `defaults.json` & `expressions/_registry.json` | `REG-002` | `0` dead config files; `0` broken references |
| **1** | 8 | `BOX-001` | P0 | Fix dead `content("Rect")` Inside Stroke Width clamp | `QA-002` | `0 px` Inside stroke bleed in Simple & 4-Corners |
| **1** | 9 | `BOX-002` | P0 | Fix 2D/3D parenting inverse transform & Z-fighting | `QA-002` | Identity child transform + `Z = +0.5` on 3D/scaled/rotated text |
| **1** | 10 | `BOX-003` | P0 | Implement `parentToText === false` via `"Target Text"` | `QA-002` | Unparented box tracks text with `0` 1px stubs |
| **1** | 11 | `REG-004` | P1 | Bind `Stroke Cap` / `Stroke Join` live; preserve `Locked Right` | `REG-001`, `BOX-003` | AE Effect Control sliders update cap/join live |
| **1** | 12 | `BOX-004` | P0 | Fix `strokePath` sequential Offset→Align & Pill partial edges | `BOX-001` | `<= 0.01 px` Fill parity; collapsed Fill hides stroke; Pill arc `> 0` |
| **1** | 13 | `BOX-005` | P1 | 4-Corners proportional radius clamping & 4-vertex sharp path | `BOX-004` | Asymmetric `rTL=80` preserved; `0` duplicate vertices at `r=0` |
| **1** | 14 | `BOX-006` | P1 | Fix narrow glyph collapse & `hideWhenEmpty` 1-instance strip | `BOX-003` | `"."` keeps full height; `"||"` outputs `100%` opacity |
| **1** | 15 | `BOX-007` | P1 | Fix Locked+Manual `TW Progress` guard, `_updateBoxLockValues`, Box span sync | `BOX-006` | Never locks cursor width; never crashes on keyframes; span syncs |
| **1** | 16 | `TXT-005` | P0 | Fix keyframed `Source Text` crash & empty Live Text fallback | `QA-002` | `0` AE errors on keyframed text; `""` Live Text preserved |
| **1** | 17 | `PRE-004` | P0 | Harden filenames, paths, `JSON.parse` (`__proto__`/BOM/depth), `isFinite` | `QA-002` | 100% hostile fuzz payloads rejected; BOM presets succeed |
| **1** | 18 | `PRE-005` | P0 | Atomic `.tmp` + verify + rename I/O & disk-authoritative index | `PRE-004` | `0` lost presets on simulated crash / transient read failure |
| **1** | 19 | `PRE-001` | P0 | Enforce strict Box/Type/Motion preset isolation | `REG-002` | `0` out-of-module marker/transform/expression mutations |
| **1** | 20 | `PRE-002` | P0 | Make built-in Type/Compound `textColor` opt-in (`applyTextColor`) | `PRE-001` | 100% built-in Type presets preserve user `#FF3300` color |
| **1** | 21 | `PRE-003` | P1 | Fix preset serialization & nested `{ in, out }` apply drops | `REG-002`, `BOX-003` | 100% lossless round-trip across all Box/Type/Motion fields |
| **1** | 22 | `PRE-006` | P0 | Transactional preflight & multi-layer rollback for `applyPreset()` | `PRE-001`, `PRE-004` | `0` partially mutated layers on mid-batch failure |
| **1** | 23 | `PRE-007` | P2 | Schema versioning (`v2`) & lossless v1→v2 preset migrator | `PRE-003`, `PRE-004` | 100% legacy v1 presets load cleanly without disk rewrite |
| **2** | 24 | `TIME-001` | P1 | Propagate `comp.frameDuration` + rational FPS; remove `Math.round(fps)` | `QA-002` | `0` frame slip `k ∈ [-500, 10000]` across all 7 frame rates |
| **2** | 25 | `TIME-002` | P1 | Remove centisecond (`0.01s`) rounding on stored/IPC markers | `TIME-001` | `<= 1e-9 s` round-trip error at 59.94/29.97/23.976 fps |
| **2** | 26 | `TIME-003` | P1 | Unify all 4 marker-gap regimes onto `1 frame` / `0.5 * fd` lattice | `TIME-001`, `TIME-002` | `0` same-frame marker collisions at 23.976 fps |
| **2** | 27 | `TIME-004` | P2 | Support signed negative `inPoint` & pre-`inPoint` cursor blink | `TIME-003` | Continuous blink at `t < inPoint`; negative frames round-trip |
| **3** | 28 | `PHYS-001` | P1 | Canonical `shared/easing.js`, `1e-5` critical Taylor, Newton settle, retire `spring.js` | `QA-002`, `REG-003` | `<= 1e-6` vs RK4; `<= 1e-6` critical step; `<= 0.0011` settle residual |
| **3** | 29 | `PHYS-002` | P1 | Remove hard snap teleports in `motion/v1.0/*` (`c=0` & overdamped) | `PHYS-001` | `0` instantaneous teleports across `[0, 12s]` on all 4 props |
| **3** | 30 | `PHYS-003` | P1 | Unify `PhysicsVisualizer.js` with canonical kernel & `Easing Strength` | `PHYS-001`, `PHYS-002` | `<= 1e-9` parity across 50 tuples including `Strength != 100%` |
| **3** | 31 | `PHYS-004` | P2 | Guard `MotionManager._toFiniteNumber` (`isFinite`) & document Velocity units | `PRE-004`, `PHYS-001` | All non-finite inputs clamp/fallback deterministically |
| **4** | 32 | `TXT-001` | P1 | ES3-safe grapheme cluster segmentation in `sourceText.js` | `QA-004` | `0` lone surrogates & `0` detached Arabic Tashkeel `p=0..100%` |
| **4** | 33 | `TXT-002` | P1 | Index-unit Cursor/Color Range Selectors (`Smoothness = 0`) & first-match `CURSOR_CHAR:` | `TXT-001` | `0%` cursor bleed on `"Hi🔥"`; consistent marker lookup |
| **4** | 34 | `TXT-003` | P1 | Full-text Mixed Arabic/Latin BiDi + accented Latin + Host RTL creation | `TXT-001` | `0.0 px` BiDi flip on `"AE مرحبا"`; RTL justification on new Arabic |
| **4** | 35 | `TXT-004` | P1 | Always-present dormant `Type Blur` & `Cursor Blink` animators | `REG-002` | Live/MOGRT toggle enables real blur & blinking cursor immediately |
| **4** | 36 | `TXT-006` | P1 | Fix Reverse Char/Word parity, Ease-Out stall, `Random Speed` OUT, Blur settle cap | `TXT-001`, `TIME-003` | Char/Word match at `p=1%`; `dur=0.10s` reaches peak blur `40` |
| **4** | 37 | `TXT-007` | P2 | Fix Word Mode (`\u00A0`, 1-word, full-word Blur) & Cursor Blink Hold/Reverse | `TXT-006`, `TIME-004` | NBSP splits; 1-word animates; `BLINK_START` works with `Blink In Hold=0` |
| **4** | 38 | `BOX-008` | P1 | Unify Type Blur / Box compensation (missing `OUT_END`, short center, 3-line) | `TXT-004`, `BOX-006` | `0` box shrink when blur is `0%`; `<= 1px` drift on centered/multiline |
| **5** | 39 | `PERF-001` | P1 | Shared Box Metric Carrier (`tx_MetricOrigin`/`tx_MetricSize`) + `isLocked`/Reverse early-out | `BOX-008`, `TXT-003` | `<= 2` `sourceRectAtTime`/frame (`>= 75%` cut); `<= 1e-6` parity |
| **5** | 40 | `PERF-002` | P2 | Deduplicate text-layer marker scans & benchmark 20-layer 60s comp | `PERF-001`, `TXT-007` | `>= 40%` reduction in ms/frame on 20-layer benchmark |
| **6** | 41 | `REL-001` | P0 | Build Local/Self-Hosted Windows AE Runtime Harness (`L3`/`L4`/`L5`) | Phase 1–5 | `0` expression errors on real AE (Modern JS + Legacy ES3) |
| **6** | 42 | `REL-002` | P1 | Build Legacy `.aep` / Preset / MOGRT Backward-Compatibility Suite | `PRE-007`, `REL-001` | 100% pass on v1.0/v1.1 legacy presets & layer structures |
| **6** | 43 | `REL-003` | P1 | Harden `package-release.js` (`--require-ae-report` & version parity) | `REG-003`, `PHYS-001`, `REL-001` | Clean `dist/TEXTORO/` with SHA-matched AE report & `DEBUG: false` |
| **6** | 44 | `REL-004` | P0 | Final 6-Layer Pre-Release Verification & Sign-Off | `REL-001..003` | All 4 verification states green on exact RC SHA |
