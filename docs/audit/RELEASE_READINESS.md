# TEXTORO — Release Readiness & Go/No-Go Sign-Off Gate

A release candidate (RC) is **NOT** ready for production distribution until **all six release gates** below pass on the **exact release commit SHA**, with explicit separation between static tests, CI execution, CI completion, and real After Effects runtime verification.

---

## 1. Mandatory Four-State Evidence Gate

| Verification State | Required Evidence for Release Sign-Off | Current Local Execution State |
| :--- | :--- | :---: |
| **1. Test Suite Integrity** | All L1 + L2 checks exist, include negative boundary tests, and use non-vacuous parsing. | **PASS** (`25/25` smoke scripts passing locally, lexical parser verified, NTSC NDF/DF & `addSecond` verified, RK4 convergence `<= 5.55e-16`, real NTFS atomic I/O verified) |
| **2. CI Execution** | `.github/workflows/smoke.yml` fixed (`check-latest: false`, `timeout-minutes: 15`, package gate). | **PUSHED (`0c10199`) + LOCAL FOLLOW-UP READY** |
| **3. CI Conclusion** | GitHub Actions Run `completed / success` on release commit SHA. | **PENDING FINAL PUSH OF AE-VERIFIED FIXES** |
| **4. After Effects Runtime Validation** | `tools/ae-harness/ae-validation-report.json` generated on licensed Windows AE (`>= 17.0`) matching release SHA (`0` expression errors on Modern JS & Legacy ES3). | **PASS (`AE 25.3.2x2`)** — Executed via isolated `-m -noui -r`: `22/22` assertions PASS, `0` expression errors on **both** `javascript-1.0` and `extendscript`, `0.0000px` error across all 8 2D/3D Parented & Unparented cases, `15.40 ms/frame` benchmark, and `package-release.js --require-ae-report` PASS (`EXIT=0`). |

---

## 2. Subsystem Acceptance Gates (Definition of Done)

### Gate A — Box Geometry Engine
- [ ] Zero occurrences of `content("Rect")` anywhere in `host/`.
- [ ] Inside Stroke Width clamps identically in Simple and 4-Corners modes (`sw_eff <= min(W_1, H_1)`) with `<= 0.01 px` boundary accuracy and zero bleed.
- [x] Parenting onto scaled (`[150,75]`, mirrored `[-120,90]`), rotated (`35°`), nested-Null, and 3D-oriented + XYZ-rotated + Camera text layers resets local Box `anchorPoint/position/scale/rotation/orientation` cleanly at exact `Z = 0` (`maxErr = 0.0000px` in Comp & World Space verified in real AE 25.3.2x2).
- [x] `parentToText === false` tracks text position, scale (including mirrored), rotation/3D orientation (`toWorld` + AE left-handed `Rx*Ry*Rz`), color, stroke, and opacity cleanly via `"Target Text"` Layer Control (`0.0000px` error in 2D & 3D verified in real AE 25.3.2x2, `layer.comment` untouched).
- [ ] `Stroke Cap` and `Stroke Join` sliders update AE stroke properties live without calling CEP panel.
- [ ] `strokePath.js` sequential Offset→Align matches Fill `Offset Paths` at `pathOff + alignShift == 0`, hides stroke completely when negative `Path Offset` collapses Fill, and renders non-zero partial edges on circular/pill boxes (`r = W/2`).
- [ ] Narrow glyphs (`"."`, `w = 0.8px`) retain full typographic height; `hideWhenEmpty("||")` with cursor `"|"` outputs `100%` opacity.
- [ ] `sourceRectAtTime` invocations per frame `<= 2` active typing, `<= 1` steady hold (including Reverse hold), `0` when `isLocked == 1 && LockedWidth > 0`.

### Gate B — Time & Frame-Rate Engine
- [ ] Zero `Math.round(fps)` calls in `js/time/TimeUtils.js` and `js/main-entry.js`.
- [ ] Exact `0` frame index error across `k ∈ [-500, 10000]` and `<= 1e-9 s` round-trip error at `23.976`, `29.97`, `59.94`, `24`, `25`, `30`, and `60` fps.
- [ ] Zero centisecond (`0.01s`) rounding on stored/transmitted marker timestamps.
- [ ] Single unified marker gap (`1 * comp.frameDuration`) and collision tolerance (`0.5 * comp.frameDuration`) across Host and CEP — zero same-frame marker collisions at `23.976` fps.
- [ ] Signed negative `inPoint` and pre-`inPoint` `BLINK_START` markers handled cleanly without cursor freeze.

### Gate C — Physics & Motion Engine
- [ ] Single canonical physics kernel (`host/expressions/shared/easing.js`); dead `host/expressions/physics/spring.js` retired.
- [ ] Analytical `solveSpring` matches independent RK4 (`dt = 1e-5`) within `<= 1e-6` across all 12 damping/extreme regimes (including `zeta = 5000`, `k = 0.01`, `m = 0.001`).
- [ ] Continuity across critical damping `zeta ∈ [0.9989, 1.0011]` within `<= 1e-6` (zero plateau step jump).
- [ ] Critically damped settling residual at `tSettle` `<= 0.0011` (`eps = 0.001`).
- [ ] Zero instantaneous hard-snap teleports across all 4 `motion/v1.0/*` properties for `c = 0`, lightly damped, critical, and overdamped long-tail springs.
- [ ] `js/ui/PhysicsVisualizer.js` matches `shared/easing.js` within `<= 1e-9` across all `Motion Easing Strength` values and `c = 0`.
- [ ] Zero `NaN`/`Infinity` outputs across all fuzz inputs.

### Gate D — Live Text, Typewriter & Unicode
- [ ] ES3-safe grapheme clustering passes `check-es5-host.js` (strict syntax + runtime API check) with `0` lone UTF-16 surrogates and `0` detached Arabic Tashkeel across `p = 0..100%`.
- [ ] Cursor & Color Control Range Selectors use Index units + `Smoothness = 0`, zero adjacent-character bleed on emoji cursors (`"Hi🔥"`), and consistent first-match `CURSOR_CHAR:` lookup across all expressions.
- [ ] Mixed Arabic/Latin (`"AE مرحبا"`) exhibits `0.0 px` mid-typing horizontal BiDi jump; accented Latin/Cyrillic/Greek classified LTR; new Arabic layers receive RTL justification/direction in AE.
- [ ] Dormant `"Type Blur"` and `"Cursor Blink"` animators allow live Effect Control / MOGRT toggling without re-applying from CEP panel.
- [ ] Keyframed `Source Text` never throws; empty `""` Live Text never falls back to stale text; `updateLayerText` reads pre-expression `valueAtTime(comp.time, true)`.
- [ ] Reverse Char & Word modes align at `p = 1%`; Word Mode splits `\u00A0`, animates 1-word layers, and blurs full revealed words; short-duration (`0.10s`) Type Blur reaches peak blur symmetrically.

### Gate E — Preset System & Data Integrity
- [ ] Applying `box`, `type`, or `motion` preset mutates `0` out-of-scope properties (zero Typewriter marker injection from Motion `syncMode: 1`, zero `M_*` wipe, zero `dimensionsSeparated` clobber when Position untouched, zero silent `textColor` overwrite, zero `layer.comment` clobber, zero Typewriter injection on `onlyModule: "box"`).
- [ ] 100% lossless round-trip serialization (`parentToText`, `autoResize`, `hideWhenEmpty`, `twAuto`, `outEnable`, flat + nested `{ in, out }` motion).
- [ ] 100% hostile/malformed input rejection (`CON.json`, `NUL.json`, `_index.json`, `<>|?*"`, `__proto__`, depth-64 JSON, `Infinity`, `NaN`, non-string `name`) + valid UTF-8 BOM acceptance.
- [ ] Atomic `.tmp` + verify + rename writes with disk-authoritative `_index.json` reconciliation (simulated write crash causes `0` lost presets).
- [ ] Multi-layer `applyPreset()` preflight + rollback leaves `0` partially mutated layers on failure.

### Gate F — Packaging, Performance & Compatibility
- [ ] `node tools/package-release.js --require-ae-report` exits `0` with `0` dead/forbidden/debug/docs files in `dist/TEXTORO/`.
- [ ] `DEBUG: false` active in `js/core/Config.js` and `host/modules/Config.jsx`; version parity verified across `CSXS/manifest.xml`, `js/core/Config.js`, `host/modules/Config.jsx`, and `index.html`.
- [ ] Legacy v1.0/v1.1 preset & `.aep` backward-compatibility suite (`REL-002`) passes 100%.
- [ ] 20-layer 60s @ 59.94 fps AE performance benchmark achieves `>= 40%` reduction in average per-frame evaluation time vs baseline HEAD `3c28141`.

---

## 3. Release Go/No-Go Sign-Off Block

| Role | Verification Artifact | Status |
| :--- | :--- | :---: |
| **Principal Architect** | All P0/P1 backlog tasks merged; ADR-001..010 resolved | `[ ]` |
| **QA Lead (CI)** | GitHub Actions `smoke.yml` `completed / success` on exact RC SHA | `[ ]` |
| **AE Systems Engineer** | `ae-validation-report.json` (`0` errors, Modern JS + Legacy ES3) matching RC SHA | `[ ]` |
| **Release Engineer** | `dist/TEXTORO/` clean staging bundle + ZXPSignCmd verification | `[ ]` |
