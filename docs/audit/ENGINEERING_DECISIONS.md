# TEXTORO — Architectural Decision Records (ENGINEERING_DECISIONS)

This document records every engineering decision that involves architectural trade-offs, compatibility consequences, or product-behavior choices. Decisions marked **Requires Human Approval** must be confirmed before their corresponding phase begins.

---

## Execution Amendment Log (Applied Corrections A–L)

- **ADR-001 (Amended per Correction B):** Deferred unprofiled hidden `tx_MetricOrigin`/`tx_MetricSize` controls until profiled inside AE via `tools/ae-harness/`; implemented safe, circular-dependency-free early-outs (`isLocked` skip + Reverse-aware `isHoldSteady`) in all 4 Box expressions.
- **ADR-002 (Implemented per Correction L):** Unparented Box (`parentToText === false`) implemented strictly via `ADBE Layer Control` (`"Target Text"`) + `toComp([0,0,0])` (zero `layer.comment` usage). Parented Box resets full local transform (`anchorPoint/position/scale/rotation/3D orientation`) at `Z = 0` (no arbitrary `Z = +0.5`).
- **ADR-003 (Implemented per Correction F):** Integer Frame Index `k` + authoritative `comp.frameDuration`; standard broadcast rationals applied only to standard rates (no forced rational approximation on non-standard rates like `18.5 fps`).
- **ADR-004 (Implemented per Correction G):** Canonical `shared/easing.js` loaded directly in `index.html` by `PhysicsVisualizer.js`; `c = 0` oscillates continuously (`tSettle = Infinity`) with zero cosmetic fades and zero hard snaps; `1e-10` critical threshold + Taylor `sinc`/`sinhc`.
- **ADR-005 (Implemented per Correction C):** Full ES3 grapheme boundary segmenter in `sourceText.js` + AE-character-count cursor range + `Smoothness = 0` (keeping legacy Percentage units compatible with existing `.aep` projects).
- **ADR-006 (Implemented):** Dormant `"Type Blur"`, `"Blur Out"`, and `"Cursor Blink"` animators created unconditionally in `TypewriterManager.jsx`.
- **ADR-007 (Implemented):** Strict opt-in `applyTextColor === true` in `_applyTypePreset`; built-in `type/*.json` set `applyTextColor: false`, full `templates/*.json` set `applyTextColor: true`.
- **ADR-008 (Implemented per Correction K):** 45° de Casteljau arc extension activates strictly when a single partial edge collapses (`|s - e| < 0.5px` on Pill/Circle), keeping standard rounded underlines clean and straight.
- **ADR-009 (Implemented):** Retired verified dead `config/defaults.json`, `config/expressions/_registry.json`, and `host/expressions/physics/spring.js`.
- **ADR-010 (Implemented):** Created `tools/ae-harness/{ae-test-suite.jsx,run-ae-validation.ps1}` and implemented `--require-ae-report` CLI flag in `tools/package-release.js`.

---

## ADR-001: Shared Box Geometry Data Architecture (`tx_MetricOrigin` / `tx_MetricSize`)
- **Status:** Proposed (Recommended)
- **Context:** `size.js`, `position.js`, `path4corners.js`, and 1–2 instances of `strokePath.js` currently duplicate ~280 lines of marker/BiDi/blur logic and call `parent.sourceRectAtTime()` **6–8 times per frame**. Additionally, Inside Stroke Width clamping failed because `BoxManager.jsx:525` referenced nonexistent `content("Rect").content("Path").size`, and 4-Corners mode has no Rect `.size` property at all.
- **Options Considered:**
  1. **Option A (Recommended):** Add two hidden Point Controls (`tx_MetricOrigin`, `tx_MetricSize`) on the **locked Box Shape Layer** (not on the Text Layer). They compute padded/locked/blur-compensated bounds once per frame; all Box sub-expressions (`size`, `position`, `path4corners`, `strokePath`, `Stroke Width` clamp) read them with zero extra `sourceRectAtTime` calls.
  2. **Option B:** Keep duplicated calculations in all 5 expressions and fix `content("Box").content("Fill").content("Path").size` (Simple only) + duplicate full calculation in `Stroke Width` (4-Corners).
  3. **Option C:** Place metric controls on the Text Layer.
- **Decision:** **Option A.** Keeps the Text Layer's Effect Controls and MOGRT Essential Graphics surface 100% clean, works identically for both Simple and 4-Corners modes, cuts `sourceRectAtTime` by 75–83%, and preserves full compatibility with existing projects (existing boxes keep their embedded expressions untouched).
- **Trade-off:** Adds 2 internal effects on newly created locked Box shape layers; expressions include a safe fallback if a user manually deletes those effects.

---

## ADR-002: Unparented Box Support (`opts.parentToText === false`)
- **Status:** **Requires Human Approval**
- **Context:** `opts.parentToText` is exposed across `BoxPanel.js`, `BoxManager.jsx`, `InspectorManager.jsx`, `MultiLinesManager.jsx`, and `config/presets/_schema.json`, yet setting `parentToText === false` currently leaves `shapeLayer.parent = null` and breaks every Box expression.
- **Options Considered:**
  1. **Option A (Recommended):** Support `parentToText === false` properly by adding an AE `ADBE Layer Control` (`"Target Text"`) on `shapeLayer` pointing to `textLayer`, and resolving `var src = hasParent ? parent : effect("Target Text")(1);` across all Box expressions (plus syncing world-space position via `src.toComp(src.anchorPoint)`).
  2. **Option B:** Deprecate and remove `parentToText === false` from UI/schema, forcing all Boxes to be parented (with fixed scale/rotation/3D transform resets).
- **Recommendation:** **Option A.** Preserves existing UI option and preset schema contract AND gives broadcast designers a legitimate way to prevent non-uniform text scale from distorting rounded corners/strokes.

---

## ADR-003: Exact Composition Time Representation (`comp.frameDuration` + Rational FPS + Integer Frames)
- **Status:** Proposed (Recommended)
- **Context:** `Math.round(fps)` causes `+1` frame display slip at frame 500 on `23.976`/`29.97`/`59.94` fps; hardcoded `GAP = 0.04s` is `< 1 frame` at 23.976 fps; centisecond rounding (`0.01s`) shifts valid 59.94 fps markers off-grid.
- **Options Considered:**
  1. **Option A (Recommended):** Use `comp.frameDuration` from AE as the authoritative physical step on Host, snap to exact rational `{ num, den }` in CEP (`24000/1001`, `30000/1001`, `60000/1001`, integer `N/1`), perform all nudges/gaps/collisions in integer frame indices `k` (`minGap = 1 frame`, `tol = 0.5 * fd`), and store/transmit full IEEE-754 seconds (never centisecond-rounded).
  2. **Option B:** Use rational FPS alone without storing `comp.frameDuration`.
- **Decision:** **Option A.** After Effects itself quantizes frames to `comp.frameDuration`; combining `comp.frameDuration` with rational display/arithmetic handles both standard NTSC rates and arbitrary non-standard comp frame rates cleanly while remaining 100% compatible with legacy second-based presets and projects.

---

## ADR-004: Zero-Damping (`c = 0`) & Long-Tail Settling Behavior in Physics Engine
- **Status:** **Requires Human Approval**
- **Context:** Currently, `motion/v1.0/*` hard-snaps to `1.0` at `tSettle` (causing a `44.59%` teleport at `t = 5.0s` when `c = 0`, and a `36.79%` teleport at `t = 10.0s` when `k=10, c=100, m=1`).
- **Options Considered:**
  1. **Option A (Recommended — Physically Faithful):**
     - For `c = 0` (undamped): do **not** teleport to `1.0`; continue pure harmonic oscillation across the hold phase until `outStart` (if OUT is active) or comp end.
     - For damped springs (`c > 0`): fix critical-damping `solveSettlingTime` via Newton iteration (`eps = 0.001`), continue evaluating analytically past `10.0s` if not yet settled (removing the artificial `10s` snap cap during hold!), and apply a smooth $C^1$ cosine handoff *only* across the final `min(0.15s, 0.1 * holdDur)` before `outStart` if residual `|1 - y| > eps`.
  2. **Option B:** Keep `tSettle` capped at `5s`/`10s` and apply a forced Hermite fade to `1.0` over the last `0.25s` before `tSettle` (including `c = 0`).
- **Recommendation:** **Option A.** Option B artificially damps an explicitly undamped (`c = 0`) spring and alters physical decay envelopes; Option A preserves exact physical ODE trajectories while eliminating every discontinuous snap.

---

## ADR-005: Unicode Segmentation & Cursor Range Selector Units in ES3 / After Effects
- **Status:** Proposed (Recommended)
- **Context:** ExtendScript and AE's Legacy Expression engine are ES3 (no `Intl.Segmenter`). UTF-16 `.substring()` splits emojis and Arabic Tashkeel; percentage-based Range Selectors drift on non-BMP characters and bleed opacity because `Smoothness` defaults to `100%`.
- **Options Considered:**
  1. **Option A (Recommended):** Implement an ES3-safe grapheme cluster boundary scanner (`starts[]` handling surrogate pairs, Arabic Tashkeel `U+0610–061A, U+064B–065F, U+0670, U+06D6–06ED`, combining marks `U+0300–036F`, VS16, ZWJ emoji pairs, CRLF) inside `sourceText.js`; switch Cursor & Color Control Range Selectors to **Index units** (`ADBE Text Range Units = 2`) with `ADBE Text Range Smoothness = 0`.
  2. **Option B:** Keep Percentage units and try to approximate AE's internal character count in JS.
- **Decision:** **Option A.** Index units + `Smoothness = 0` eliminate floating-point rounding and percentage drift completely while remaining 100% native to After Effects' Text Engine (no custom text rendering hacks).

---

## ADR-006: Live / MOGRT Toggling of `Type Blur` and `Show Cursor`
- **Status:** Proposed (Recommended)
- **Context:** Conditionally omitting `"Type Blur"` or `"Cursor Blink"` animators at creation time causes live Effect Control / MOGRT edits to silently desynchronize Box bounds from rendered text.
- **Options Considered:**
  1. **Option A (Recommended):** Always create both `"Type Blur"` (including `"Blur Out"`) and `"Cursor Blink"` animators in dormant/zeroed state when applying Typewriter, so live toggles in AE or Premiere Pro MOGRTs work immediately.
  2. **Option B:** Keep conditional creation and guard Box expressions by detecting animator existence via `try { parent.property("Text").property("Animators").property("Type Blur") }`.
- **Decision:** **Option A** for newly created layers + **Option B guard** inside Box expressions so legacy layers created before this fix also never falsely shrink when `Type Blur` is raised!

---

## ADR-007: Built-In Preset `textColor` Override Policy
- **Status:** **Requires Human Approval**
- **Context:** All 9 built-in Type / Compound / Template presets set `"textColor": [1, 1, 1]` without `"applyTextColor"`, silently overwriting the user's text color to white.
- **Options Considered:**
  1. **Option A (Recommended):** Enforce opt-in `applyTextColor === true` in `PresetManager.jsx` (default `false` when omitted) and set `"applyTextColor": false` explicitly in built-in Type/Compound presets (keeping `true` only on full new-layer Templates where no user color exists yet, or letting UI checkbox override explicitly).
  2. **Option B:** Always apply `textColor` when present in JSON.
- **Recommendation:** **Option A.** Protects existing user typography styling in broadcast workflows while allowing intentional color presets when `applyTextColor: true` is explicitly declared.

---

## ADR-008: Stroke Partial Edges on Pill / High-Radius Boxes
- **Status:** **Requires Human Approval**
- **Context:** On a pill/circle box (`rTL == rTR == W/2`), enabling only `Stroke Top` produces a zero-length edge `[cx, top] → [cx, top]` that vanishes completely.
- **Options Considered:**
  1. **Option A (Recommended):** When an edge is enabled while an adjacent edge is disabled, smoothly include the half-corner arc (`45°` split of the Bezier quarter-circle via de Casteljau subdivision) on the unjoined corner so partial borders remain visible and geometrically continuous even on pills/circles.
  2. **Option B:** Extend straight segments to `[left, right]` ignoring corner radius on unjoined ends.
- **Recommendation:** **Option A.** De Casteljau midpoint subdivision of a cubic Bezier quarter-circle is exact, takes ~6 lines of ES3 arithmetic, keeps the stroke flush on the rounded fill boundary, and never collapses to zero length.

---

## ADR-009: Dead Configuration Files & Unused `ControllerManager.jsx` Exports
- **Status:** Proposed (Recommended)
- **Context:** Dependency search confirmed `config/defaults.json`, `config/expressions/_registry.json`, and `host/expressions/physics/spring.js` have **zero** runtime callers and are already stripped from `dist/TEXTORO/` by `tools/package-release.js`.
- **Options Considered:**
  1. **Option A (Recommended):** Delete `config/defaults.json` and `config/expressions/_registry.json` after migrating `check-controller-registry.js`, `check-production-readiness.js`, and `package-release.js` to validate `config/controllers/*.json` and `host/expressions/_config.json` directly. Retire `host/expressions/physics/spring.js` (canonical physics kernel lives in `host/expressions/shared/easing.js`). Retain internal `ControllerManager.jsx` helpers used internally (prefix with `_` if private) and remove only truly unreferenced dead functions after deprecation check.
  2. **Option B:** Keep dead files and synchronize them via CI.
- **Decision:** **Option A.** Maintaining dead files excluded from production builds creates ongoing drift traps without runtime benefit.

---

## ADR-010: After Effects Runtime Validation Environment
- **Status:** **Requires Human Approval (Infrastructure)**
- **Context:** GitHub-hosted `windows-latest` runners do not include licensed Adobe After Effects; Node `vm` mocks cannot detect AE DOM path errors (`content("Rect")`), AE parenting inverse transforms, `Smoothness = 100%`, or `Direction.RIGHT_TO_LEFT`.
- **Decision:** Keep Layers 1, 2, and 6 on GitHub-hosted `windows-latest` CI for every push/PR, AND build a deterministic **Local / Self-Hosted Windows After Effects Verification Harness** (`tools/ae-harness/run-ae-validation.ps1` + `ae-test-suite.jsx`) invoked via `afterfx.exe -noui -r` (or `aerender`) that produces a machine-readable `ae-validation-report.json` required before every release tag.
