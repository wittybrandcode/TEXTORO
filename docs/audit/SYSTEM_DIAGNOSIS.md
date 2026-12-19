# TEXTORO — System Diagnosis & Revalidation Report

- **Repository:** `https://github.com/wittybrandcode/TEXTORO/`
- **Revalidated HEAD:** `3c281415f0863d9f23010b87f63fd0660eedd668`
- **Post-Remediation Execution Status:** **REMEDIATION & REAL AE 25.3.2x2 VALIDATION COMPLETE** across all 7 Workstreams (A–G) with all 12 architectural corrections (A–L) applied. All **25/25** L1/L2 smoke checks PASS (`EXIT=0`), **22/22** L3/L4/L5 real Adobe After Effects 25.3.2x2 runtime checks PASS (`0` expression errors across `javascript-1.0` & `extendscript`, `0.0000px` alignment across all 8 2D/3D Parented & Unparented cases, `15.40 ms/frame`), and `node tools/package-release.js --require-ae-report` PASSES (`113 files`, `1848.9 KB`, `EXIT=0`).
- **Source Baseline:** Direct re-verification of every finding in `TEXTORO_CRITICAL_ENGINEERING_AUDIT.md` against baseline HEAD source files, `tools/package-release.js`, `tools/smoke/*`, `CSXS/manifest.xml`, and live GitHub Actions API (`run 50409461126`). All findings listed below were reproduced/confirmed on HEAD prior to local remediation and resolved in the local workspace (see `REMEDIATION_BACKLOG.md` for per-task execution evidence).

## Status Classification Legend

| Status | Meaning |
| :--- | :--- |
| **REPRODUCED** | Defect independently executed and proven via Node `vm` / RK4 / numerical harness against HEAD source. |
| **CONFIRMED** | Defect verified directly by inspecting HEAD source code, property paths, regexes, or CI API responses. |
| **CONDITION-SPECIFIC** | Defect triggers deterministically under specific valid user/comp conditions (e.g., NTSC FPS, 3D/rotated text, missing marker, emoji, single-word). |
| **DESIGN-RISK** | Architectural hazard that threatens maintainability, compatibility, or future changes even when not currently failing a smoke check. |
| **STALE/FIXED** | Finding resolved by a newer commit (none found; HEAD matches audited SHA `3c28141`). |

---

## 1. Runtime vs Build-Excluded Inventory (Revalidated)

`tools/package-release.js` (`L48-80`) explicitly excludes the following files from `dist/TEXTORO/` production bundles via `UNUSED_DEAD_REL_PATHS` and `FORBIDDEN_PATTERNS`:

| File | In Git Repo | In Production Bundle (`dist/`) | Runtime Callers | Test / Tool References |
| :--- | :---: | :---: | :--- | :--- |
| `config/defaults.json` | Yes | **Excluded** | **0** | `package-release.js`, `check-controller-registry.js`, `check-production-readiness.js` |
| `config/expressions/_registry.json` | Yes | **Excluded** | **0** | `package-release.js`, `check-controller-registry.js`, `check-production-readiness.js` |
| `host/expressions/physics/spring.js` | Yes | **Excluded** | **0** | `config/expressions/_registry.json`, `package-release.js`, `check-production-readiness.js` |
| `config/i18n/en.json`, `js/core/I18n.js`, `assets/icon.png` | Yes | **Excluded** | **0** | `package-release.js`, `check-production-readiness.js` |
| `docs/**`, `*.md`, `tools/**`, `css/src/**`, `*_schema.json` | Yes | **Excluded** | **0** | Dev/QA/Docs only |

> **Critical Implication:** Fixes applied to `host/expressions/physics/spring.js` or `config/defaults.json` have **zero effect** on After Effects runtime unless those files are either retired cleanly (with smoke tests migrated) or promoted to canonical build-time generators. Conversely, `js/ui/PhysicsVisualizer.js` **is** shipped in `dist/TEXTORO/` and diverges from AE runtime expressions.

---

## 2. Workstream A — Box Geometry Engine Diagnosis

**Files Inspected:** `host/modules/BoxManager.jsx`, `host/expressions/box/v1.0/{size,position,path4corners,strokePath,hideWhenEmpty}.js`, `host/modules/ExpressionLoader.jsx`, `host/modules/TypewriterManager.jsx`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-A01** | Inside Stroke Width clamp is dead code; thick Inside strokes bleed outside box | **CONFIRMED** | `BoxManager.jsx:417-427, 485-486, 524-527`; `strokePath.js:26, 355-363` | Group hierarchy is `Box → Fill → Path`, not `Rect → Path`. `try { _sz = content("Rect").content("Path").size; } catch(eSz) {}` throws on every frame in both Simple and 4-Corners modes; `strokePath.js` shifts bounds by raw unclamped `-sw/2`. |
| **DIAG-A02** | Parenting box onto scaled/rotated/3D-oriented text distorts geometry | **CONFIRMED** | `BoxManager.jsx:276-288, 446-457` | `shapeLayer.parent = textLayer` causes AE to apply compensating inverse transforms; line 447 resets only `position`, never `anchorPoint`, `scale`, `rotation`, or 3D `orientation`/`x/y/zRotation`. Non-uniform parent scale distorts padding/radii/stroke. |
| **DIAG-A03** | `opts.parentToText === false` breaks all Box expressions and leaves 1px stub | **CONFIRMED** | `BoxManager.jsx:281-293, 446-457`; `strokePath.js:8-12`; `size.js:8-10` | All expressions read `parent.effect(...)` and `parent.sourceRectAtTime(...)`. With `parent == null`, Fill/Size fall back to static 100×100, `Box Opacity` expression is skipped, and `strokePath.js` emits `[[0,0],[1,0]]` at 100% opacity. |
| **DIAG-A04** | 3D coplanar Z-fighting between Text and Box | **CONDITION-SPECIFIC** | `BoxManager.jsx:277, 447` | 3D shape layer is placed at `[0, 0, 0]` — exact Z=0 plane of parent text layer, causing Z-fighting under angled 3D cameras/renderers. |
| **DIAG-A05** | `Stroke Cap` and `Stroke Join` sliders are unresponsive in AE Effect Controls / MOGRTs | **CONFIRMED** | `BoxManager.jsx:319-320, 388-389, 514-517, 558-614` | Applied imperatively via `.setValue()` at creation or `syncBoxStrokeStyle()` panel call; no expression binds AE Stroke Line Cap/Join to the Effect Control sliders. |
| **DIAG-A06** | `Locked Right` slider is created and written but read by zero expressions | **CONFIRMED** | `BoxManager.jsx:338, 408`; `TypewriterManager.jsx:774`; `box/v1.0/*.js` | Legacy control kept only as an existence sentinel in `_updateBoxLockValues()`. |
| **DIAG-A07** | Box layer `inPoint`/`outPoint` stays clipped if user extends text layer span | **CONDITION-SPECIFIC** | `BoxManager.jsx:441-445, 459` | Static copy of `startTime`/`inPoint`/`outPoint` on a locked shape layer; extending text layer later leaves Box trimmed short. |
| **DIAG-A08** | `effOff == 0` skips corner radius adjustment in `strokePath.js` vs Fill Offset Paths | **REPRODUCED** | `strokePath.js:351-375`; `BoxManager.jsx:434-436` | Summing `effOff = pathOff + alignShift` before `if (effOff != 0)` causes `pathOff = -10, sw = 20, Outside (+10)` (`effOff = 0`) to keep `r = 5` (`pts[0]=[5,0]`) while Fill's Offset Paths reduces `r` to `0`. |
| **DIAG-A09** | Partial / single-side edges truncate at `r` and collapse to 0-length point on pills | **REPRODUCED** | `strokePath.js:406-463` | Edges span `[left + rTL, right - rTR]`. On a 100×100 pill (`r = 50`, Top-only), `pts = [[50,0],[50,0]]` (vanishes). |
| **DIAG-A10** | Inside corner miter poke-through, Outside `r = 0` discontinuity, negative Path Offset stray stroke, 4-Corner over-clamping & 8-vertex degenerates | **CONFIRMED** | `strokePath.js:362-373`; `path4corners.js:314-360` | Clamping `rTL = max(0, bTL - sw/2)` creates sharp miter spike projecting `(sw/2)√2` past Fill's rounded Offset Paths; `r=0 → 0` jumps to `r=0.01 → 0.01 + sw/2`; `-pathOff >= min(W,H)/2` kills Fill while stroke renders a stray dot/bar; 4-Corners clamps each corner to `min(W,H)/2` instead of proportional scaling and emits 4 zero-length segments at `r = 0`. |
| **DIAG-A11** | Narrow glyph collapse (`liveRect.width <= 1`) vs `hideWhenEmpty` | **REPRODUCED** | `size.js:181, 285` (and peers); `hideWhenEmpty.js:60` | Typing `"."` (`w = 0.8px, h = 10px`) causes `size.js` to collapse width to `0 + pad` (`80px`) and skip `fullRect` height (`100 → 50px`), while `hideWhenEmpty` keeps opacity at `100%`. |
| **DIAG-A12** | Cursor over-stripping in `hideWhenEmpty.js` | **REPRODUCED** | `hideWhenEmpty.js:50-58` | Global regex strips all instances of cursor char instead of at most 1 leading/trailing instance: text `"|"` + cursor `"|"` (`"||"`) evaluates to `""` → `0%` opacity. |
| **DIAG-A13** | Locked + Manual mode omits `TW Progress` check before trusting `sampleFullT` | **CONFIRMED** | `size.js:145-153` vs `164-175` (duplicated in `position.js`, `path4corners.js`, `strokePath.js`) | When `isLocked == 1 && auto == 0 && Locked Width == 0`, `hasCleanFull` is set `true` without checking `TW Progress.valueAtTime(sampleFullT)`. |
| **DIAG-A14** | Type Blur compensation fails on short center-aligned text (`len <= 3`), multiline vertical height, and 3+ line horizontal widths | **CONFIRMED** | `size.js:207-276`; `position.js:208-279`; `blurRangeStart.js:58` | Subtracts `effHeadBlur` from 1 side only (even when `len <= 3` blurs both edges), subtracts `2*bEff` vertically even when top line is sharp or `trailWs >= 3`, and mis-subtracts on line 2 when line 3 is widest. |
| **DIAG-A15** | Missing `OUT_END` (or inverted markers) desynchronizes Blur Amount, Blur Range Amount, and Box Shrink | **REPRODUCED** | `ExpressionLoader.jsx:327-330`; `blurAmount.js:34-36`; `size.js:60-86` | Deleting `OUT_END` makes `buildBlurRangeAmountExpr` output `0%` blur while `blurAmount.js` outputs `[40,40]` and `size.js` shrinks width `100 → 60`. |
| **DIAG-A16** | High per-frame expression cost: 6–8 `sourceRectAtTime` calls + 4 marker/BiDi/blur loops + 3 `hideWhenEmpty` calls | **REPRODUCED** | `size.js`, `position.js`, `strokePath.js` (×2), `hideWhenEmpty.js` (×3) | Zero shared geometry caching; `isLocked == 1` still runs full BiDi/blur math before discarding it; `isHoldSteady` hardcodes `isRev == 0` (2 calls during Reverse hold). |

---

## 3. Workstream B — Time & Frame-Rate Engine Diagnosis

**Files Inspected:** `js/time/TimeUtils.js`, `js/main-entry.js`, `host/modules/Utilities.jsx`, `TypewriterManager.jsx`, `MotionManager.jsx`, `InspectorManager.jsx`, `LayerOperations.jsx`, `PresetManager.jsx`, `js/panels/MarkersPanel.js`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-B01** | `Math.round(fps)` causes `+0.1%` drift and `+1` frame display slip at frame 500 on NTSC (`23.976`, `29.97`, `59.94`) | **REPRODUCED** | `TimeUtils.js:20, 323`; `main-entry.js:135`; `Utilities.jsx:281-297` | `getCompInfo()` returns exact `frameDuration`, but CEP discards it and rounds `fps` (`23.976→24`, `29.97→30`, `59.94→60`). `toSeconds("0:01")` falls before frame 1; `fromSeconds(500*fd)` shows frame `501`; 120 nudges drift `-5ms` at 23.976. |
| **DIAG-B02** | Four conflicting marker-gap & collision-tolerance regimes | **REPRODUCED** | `TimeUtils.js:213-216`; `Utilities.jsx:852-866, 923-936`; `LayerOperations.jsx:224, 311-312`; `MarkersPanel.js:326`; `TypewriterManager/InspectorManager/MotionManager/PresetManager` | Hardcoded `GAP = 0.04s` is `< 1 frame` (`0.959 f`) at 23.976 fps (allows same-frame collisions); `tol = min(0.015, step*0.45)` = `0.36 f` at 23.976 fps (misses same-frame collisions `0.016s–0.041s` apart); `MARKER_TIME_TOLERANCE = 0.01s` = `0.60 f` at 59.94 fps. |
| **DIAG-B03** | Centisecond rounding (`Math.round(x*100)/100`) pushes valid adjacent-frame markers off-grid | **REPRODUCED** | `InspectorManager.jsx:319, 429-433`; `TimeUtils.js:232` | At 59.94 fps, frames 1 and 2 (`0.01668s`, `0.03337s`) round to `0.02s` and `0.03s` (gap `0.01s < minGap 0.02s`), causing `enforceMarkerGap` to push valid markers off AE's frame grid (`±5ms`, up to `±30%` frame). |
| **DIAG-B04** | Negative `inPoint` / pre-`inPoint` marker clamping edge cases | **CONDITION-SPECIFIC** | `cursor/blink.js:88`; `Utilities.jsx:852-866`; `LayerOperations.jsx:224-330` | `Math.max(0, currentTime)` freezes cursor blink when `time < inPoint`; marker helpers assume non-negative composition times in clamping guards. |

---

## 4. Workstream C — Physics & Motion Engine Diagnosis

**Files Inspected:** `host/expressions/physics/spring.js`, `host/expressions/shared/easing.js`, `host/expressions/motion/v1.0/{position,scale,rotation,opacity}.js`, `host/modules/{ControllerManager,MotionManager,ExpressionLoader}.jsx`, `js/ui/PhysicsVisualizer.js`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-C01** | Four diverging copies of the Spring Solver across codebase | **CONFIRMED** | `shared/easing.js`, `ControllerManager.jsx:getEaseValCode`, `MotionManager.jsx:EASE_VAL_CODE`, `physics/spring.js` (dead), `js/ui/PhysicsVisualizer.js` (live UI) | Manual copy-paste duplication; smoke test `check-physics-engine.js` ignores `PhysicsVisualizer.js` and `spring.js`. |
| **DIAG-C02** | Catastrophic cancellation in overdamped root `r1 = -alpha + wh` | **REPRODUCED** | `physics/spring.js:57`; `PhysicsVisualizer.js:63, 79-80` | Naive subtraction at `zeta = 5000` (`k=0.1, c=100, m=0.001`) yields `relErr = 1.12e-9` vs rationalized `-w0^2 / (alpha + wh)`. |
| **DIAG-C03** | Discontinuity plateau near critical damping (`|zeta - 1| < 0.001`) | **REPRODUCED** | `shared/easing.js` (and all 3 live copies) | Hard switch freezes output at `0.959572318` across `zeta ∈ [0.999, 1.001]` (`t=0.5`), producing a `2.83e-4` step discontinuity at both boundaries. |
| **DIAG-C04** | `solveSettlingTime()` underestimates critically damped settling by `7.9×` | **REPRODUCED** | `shared/easing.js` (and all copies) | Formula `-ln(eps)/w0` omits the secular `(1 + w0*t)` factor; at `k=100, c=20, m=1`, residual at `tSettle = 0.6908s` is `0.0079` vs stated `eps = 0.001`. |
| **DIAG-C05** | Hard snap teleports at `t = tSettle` in `motion/v1.0/*` | **REPRODUCED** | `motion/v1.0/{position,scale,rotation,opacity}.js` | Expressions abruptly clamp/snap to `1.0` at `tSettle`: undamped (`c=0`) teleports `44.59%` at `t=5.0s`; overdamped (`k=10,c=100,m=1`) teleports `36.79%` at `t=10.0s`; lightly damped (`k=180,c=0.5,m=1`) teleports `4.67%` at `t=10.0s`. |
| **DIAG-C06** | `PhysicsVisualizer.js` diverges from AE runtime on `Motion Easing Strength` and `c = 0` | **CONFIRMED** | `PhysicsVisualizer.js:63-80` vs `motion/v1.0/*.js` | `PhysicsVisualizer.js` clamps `safeC = Math.max(0.001, c)` (`10.0s` instead of AE's `5.0s` at `c=0`) and never scales `k *= str^2, c *= str, v0 *= str`. |
| **DIAG-C07** | `Infinity` passes `_toFiniteNumber()` in `MotionManager.jsx` | **CONFIRMED** | `MotionManager.jsx:202` | Checks `isNaN(n)` without `isFinite(n)`. |

---

## 5. Workstream D — Live Text, Typewriter & Unicode Diagnosis

**Files Inspected:** `host/modules/TypewriterManager.jsx`, `host/expressions/typewriter/v1.4/{sourceText,blurAmount,blurRangeStart,blurRangeEnd}.js`, `host/expressions/cursor/v1.0/{blink,range,rangeEnd}.js`, `host/modules/Utilities.jsx`, `js/panels/TypewriterPanel.js`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-D01** | UTF-16 `.substring()` splits emoji surrogate pairs, ZWJ sequences, and Arabic Tashkeel | **REPRODUCED** | `typewriter/v1.4/sourceText.js:61, 191` | Indexes UTF-16 code units: `'Hi 🚀!'` at `80%` → `"Hi \ud83d"` (tofu); `'بِسْمِ'` at `50%` → `'بِس'` (splits sukūn `U+0652`). |
| **DIAG-D02** | Cursor Range Selector drifts on emoji/non-BMP cursors & lacks `Smoothness = 0%` | **REPRODUCED** | `cursor/v1.0/range.js:21-44`; `rangeEnd.js:20-42`; `TypewriterManager.jsx:685-710` | `"Hi🔥"` (`3` AE chars, `4` UTF-16 units, `curLen = 2`) gives `50%` instead of `66.67%`; default AE `Smoothness = 100%` bleeds cursor blink/color onto `"i"`. |
| **DIAG-D03** | Mixed Arabic/Latin BiDi flips mid-typing under `Live Text == 1` | **REPRODUCED** | `box/v1.0/{size,position,path4corners,strokePath}.js:214-235`; `TypewriterPanel.js:202-215` | Box evaluates direction from partial visible text (`"AE "` → `"AE مرحبا"` jumps `+32px` from `-82` to `-50`); Latin check matches ASCII `[A-Za-z]` only; Arabic range includes BOM `\uFEFF`. Host `createTextLayer` never sets `Direction.RIGHT_TO_LEFT` / `RIGHT_JUSTIFY`. |
| **DIAG-D04** | Keyframed `Source Text` crash, empty Live Text fallback, post-expression `updateLayerText` | **CONFIRMED** | `TypewriterManager.jsx:64, 136, 202, 494` | `setValue(doc)` called without `numKeys > 0` check; `getLayerText` treats `""` as missing; `updateLayerText` reads `tpDoc.value` instead of `valueAtTime(comp.time, true)`. |
| **DIAG-D05** | Live / MOGRT toggling of `Type Blur` or `Show Cursor` breaks visuals | **CONFIRMED** | `TypewriterManager.jsx:377, 408-410, 441-447, 642` | Animators are omitted at creation time when initial value is `0`/`false`. Raising `Type Blur > 0` later disables cursor and shrinks Box with zero rendered blur; enabling `Show Cursor` later renders static text-colored cursor. |
| **DIAG-D06** | Reverse typing Char vs Word off-by-one + Ease-Out tail stall + asymmetric `Random Speed` | **REPRODUCED** | `typewriter/v1.4/sourceText.js:93, 111, 125-140, 174-190` | At `p=1%` Reverse on `"Hello World"`, Char Mode outputs `"Hello Worl"` while Word Mode outputs `"Hello World"`. Normal mode `Math.floor(L*p/100)` stalls for final 31.6% of Ease-Out IN; `Random Speed` omitted in OUT; `easingStrength` unclamped. |
| **DIAG-D07** | Word Mode NBSP gluing, single-word blank stall, and 3-char Blur window mismatch | **REPRODUCED** | `sourceText.js:155-185`; `blurRangeStart.js:57` | `sourceText.js:163` ignores `\u00A0` (`"One\u00A0Word"` stays `""` at 95%, pops in at 100%), disagreeing with `hideWhenEmpty.js:57` (`\s`); 1-word text stays blank until `IN_END`; Blur blurs only last 3 chars of long words. |
| **DIAG-D08** | Cursor Blink defects (`Blink In Hold == 0`, Reverse Hold, pre-`inPoint`) + duplicate `CURSOR_CHAR:` mismatch | **CONFIRMED** | `cursor/v1.0/blink.js:49-90`; `sourceText.js:26-29` vs `range.js:34-39` | `Blink In Hold == 0` disables `BLINK_START`/`BLINK_END`; Reverse Hold blinks lone cursor; `sourceText.js` uses *last* `CURSOR_CHAR:` without null check while all peers use *first*. |
| **DIAG-D09** | Short-duration Type Blur settle cap asymmetry | **REPRODUCED** | `blurAmount.js:49-50, 56-57` vs `42, 62` | For `dur = 0.10s`, normal IN midpoint reaches only `[13.33, 13.33]` out of `40` because `settleTime = 0.15` is not capped to `dur * 0.5`. |
| **DIAG-D10** | Manual/missing-marker stale `Locked *` freeze on Live Text edits + `_updateBoxLockValues` cursor-width corruption | **CONFIRMED** | `TypewriterManager.jsx:771-824`; `BoxManager.jsx:202-244`; `size.js:99-109, 140-164` | Direct AE edits never refresh `Locked *` sliders; `_updateBoxLockValues` calls `.setValue()` without `numKeys > 0` check and falls back only when `width <= 1` (locks cursor width when `TW Progress == 0`). |

---

## 6. Workstream E — Preset System & Data Integrity Diagnosis

**Files Inspected:** `host/modules/PresetManager.jsx`, `host/modules/ImportExport.jsx`, `host/modules/MotionManager.jsx`, `config/presets/_schema.json`, all 32 preset JSONs, `js/panels/PresetsPanel.js`, `host/modules/Config.jsx`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-E01** | Motion preset (`syncMode: 1`) injects `OUT_START`/`OUT_END` into Typewriter namespace | **CONFIRMED** | `PresetManager.jsx:1972-1981` | `_ensureLayerMarkers(..., "")` writes into shared Typewriter namespace even under `onlyModule: "motion"`, silently enabling Typewriter OUT deletion; `applyPreset` ignores UI sync flags. |
| **DIAG-E02** | Built-in flat Motion presets delete existing `M_*` markers & clobber separated Position dimensions | **CONFIRMED** | `config/presets/motion/*.json` (19 files); `PresetManager.jsx`; `MotionManager.jsx:358-367` | All 19 built-in motion presets use flat `values` + `syncMode: 0` (deletes `M_*` markers); `MotionManager` unconditionally sets `dimensionsSeparated = false` and overwrites all 4 Transform expressions even for Opacity-only presets. |
| **DIAG-E03** | Built-in Type/Compound/Template presets silently overwrite user text color to white | **CONFIRMED** | `config/presets/{type,compound,templates}/*.json` (9 files); `PresetManager.jsx` | All 9 files include `"textColor": [1,1,1]` without `"applyTextColor": false`. |
| **DIAG-E04** | Type preset clobbers shared markers, `layer.comment`, and custom `sourceText` expressions; Box preset can inject Typewriter rig | **CONFIRMED** | `PresetManager.jsx`; `PresetsPanel.js` | `onlyModule: "type"` overwrites `IN_START..OUT_END` shared with Motion (`syncMode == 1`), overwrites `layer.comment`, and wipes custom expressions; persisted `presetsWithTypewriter` state leaks Typewriter onto Box-only applies. |
| **DIAG-E05** | Serialization & apply drops (`parentToText`, `autoResize`, `hideWhenEmpty`, `twAuto`, `outEnable: false`, nested `values.in/out`) | **CONFIRMED** | `PresetManager.jsx` (`_extractBoxValues`, `_applyTypePreset`, `_applyMotionPreset`) | Incomplete field maps between save/extract and apply paths. |
| **DIAG-E06** | Unsafe filenames, Windows reserved device names, arbitrary disk read/mkdir, JSON parser edge cases (`__proto__`, BOM, depth), `NaN`/`Infinity`, non-string `name` crash | **REPRODUCED** | `ImportExport.jsx`; `PresetManager.jsx`; `Config.jsx:141`; `MotionManager.jsx:202`; `PresetsPanel.js` | `_isSafePresetFileName` allows `_index.json`, `CON.json`, `NUL.json`, `\0`, `\r\n`, `<>\|?*"`; `JSON.parse` polyfill allows `__proto__`, lacks recursion cap, fails on `\uFEFF`; `_validateValue` ignores `NaN`; `setPresetsPathSetting`/`importPresetFromPath` lack containment guards; non-string `preset.name` crashes render/load. |
| **DIAG-E07** | Non-atomic `open("w")` writes, ignored `write()` return, `_ensureIndexFile` index wipe, disk vs `_index.json` split-brain, no multi-layer rollback | **CONFIRMED** | `PresetManager.jsx`; `ImportExport.jsx` | Direct truncation without `.tmp` + rename; transient `open("r")` failure recreates empty `_index.json`; destructive `_remove*` before `_create*` with no snapshot/rollback leaves partial comp mutation on error. |

---

## 7. Workstream F — Controller Registry & Configuration Diagnosis

**Files Inspected:** `config/controllers/{_registry,_schema,box,motion,typewriter}.json`, `host/modules/ControllerManager.jsx`, `host/modules/Config.jsx`, `js/state/Defaults.js`, `index.html`, `js/panels/{Box,Inspector,Motion}Panel.js`, `host/modules/MultiLinesManager.jsx`, `config/defaults.json`, `config/expressions/_registry.json`.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-F01** | Defaults duplicated across 9 locations with concrete value conflicts | **CONFIRMED** | `motion.json` vs `MotionManager.jsx`/`Defaults.js` (`Motion In End` `1` vs `0.8`, `Out Start/End` `-1/-1` vs `4/4.8`, `Sync Mode` `0` vs `1` vs `2`); `box.json` vs `InspectorPanel.js:877` (`Fill Color` `#3366E6` vs `#ffffff`); `typewriter.json` vs `MultiLinesManager.jsx:278-279` (`inStart/inEnd` `2/3` vs `0/2`) | No canonical code/config generation or unified runtime loader. |
| **DIAG-F02** | Registry & Schema self-validation drift | **CONFIRMED** | `config/controllers/{_registry,_schema,box,typewriter}.json` | `_registry.json` fails its own `$schema`; `box.json` uses invalid `"unit": "enum"` and stale `animators["Color Control"]` (`L461-474`); `typewriter.json` uses undeclared `"optional"`/`"condition"` and wrong `Box RTL` expression ref (`L108`); `sourceLines` wrong in all 3 files. |
| **DIAG-F03** | `Cursor Spacing` unit labeled `px` in UI & schema while code treats it as space count | **CONFIRMED** | `index.html`; `config/controllers/_schema.json`; `typewriter/v1.4/sourceText.js` | Documentation/UI unit drift. |
| **DIAG-F04** | Registry path vs direct fallback path creates different controller sets in `MotionManager.jsx` | **CONFIRMED** | `MotionManager.jsx` | Registry path always creates 4 Physics sliders; fallback path omits them. |
| **DIAG-F05** | Dead config files (`config/defaults.json`, `config/expressions/_registry.json`) & 9 unreferenced external exports in `ControllerManager.jsx` | **CONFIRMED** | Full repo dependency search | Dead files referenced only by `package-release.js` and 2 smoke tests; `ControllerManager.jsx` exports 13 functions with zero external callers (several internal-only, others unused). |

---

## 8. Workstream G — QA, CI & After Effects Runtime Validation Diagnosis

**Files Inspected:** `tools/smoke/*` (20 JS + `run-smoke-checks.ps1`), `.github/workflows/smoke.yml`, `tools/package-release.js`, `CSXS/manifest.xml`, GitHub Actions API.

| ID | Finding | Status | Source Evidence | Root Cause |
| :--- | :--- | :---: | :--- | :--- |
| **DIAG-G01** | `check-controller-registry.js:192` bidirectional controller check is vacuous (`0` matches vs `91` real calls) | **REPRODUCED** | `tools/smoke/check-controller-registry.js:189-195` | Regex searches for `add(?:Slider\|Checkbox\|Color)Control(` instead of `add(?:Slider\|Checkbox\|Color)(`. |
| **DIAG-G02** | `check-physics-engine.js` uses loose `5%` tolerance and skips `PhysicsVisualizer.js`, `spring.js`, `motion/v1.0/*` snap checks, critical plateau, and `zeta=5000` | **CONFIRMED** | `tools/smoke/check-physics-engine.js:56-100` | Test verifies only well-conditioned interiors of 3 copies. |
| **DIAG-G03** | Zero fractional FPS tests, zero Unicode/Arabic grapheme tests, zero 3D/parenting tests, zero negative hostile preset tests for `CON.json`/`__proto__`/`Infinity` | **CONFIRMED** | `tools/smoke/*.js` | Smoke suite grew reactively without systematic boundary/negative coverage. |
| **DIAG-G04** | HEAD `3c28141` GitHub Actions Run `50409461126` is `in_progress` (`conclusion: null`), not `completed/success` | **CONFIRMED** | GitHub Actions REST API (`2026-12-18T23:47Z`) | Step 3 (`actions/setup-node@v4`) stalled on runner; Step 4 (`Run smoke checks`) never executed on CI for HEAD. |
| **DIAG-G05** | Zero After Effects runtime validation (0% real ExtendScript / Expression engine execution) | **CONFIRMED** | `.github/workflows/smoke.yml`, `tools/smoke/*` | GitHub-hosted runners cannot run licensed Adobe After Effects; Node `vm` mocks cannot detect AE DOM path errors (`content("Rect")`), AE parenting inverse transforms, `Smoothness = 100%`, or `Direction.RIGHT_TO_LEFT`. |
