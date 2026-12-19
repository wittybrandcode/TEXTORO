# TEXTORO — Target Architecture State (Implemented Locally)

> **Post-Remediation Implementation Status:** Implemented locally in `c:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO` with all 12 architectural corrections (A–L):
> - **Canonical Physics Kernel:** `host/expressions/shared/easing.js` (`v3.0.0`) loaded directly in `index.html` by `PhysicsVisualizer.js` and synced across Host/Motion expressions (`host/expressions/physics/spring.js` retired).
> - **Box Metrics (Correction B):** Deferred unprofiled `tx_MetricOrigin`/`tx_MetricSize` controls until profiled in AE (`tools/ae-harness/ae-test-suite.jsx`); implemented circular-dependency-free `isLocked` + Reverse-aware `isHoldSteady` fast paths.
> - **Parenting & Unparented Box (Corrections A & L):** Exact `Z = 0` local transform reset on parenting; `ADBE Layer Control` (`"Target Text"`) + `toComp([0,0,0])` for `parentToText === false` (zero `layer.comment` usage).
> - **ES3 Unicode (Correction C):** Full ES3 grapheme cluster scanner in `typewriter/v1.4/sourceText.js` (Surrogates, Arabic Tashkeel, Combining Marks, VS16/Plane-14, Skin-Tone Modifiers, Keycap, ZWJ chains, Regional Indicators, CRLF).
> - **Transactional Presets & Atomic NTFS I/O (Corrections D & E):** Two-phase snapshot/rollback + `.tmp → verify → .journal → .bak → rename()` verified on NTFS.

This document defines the target engineering architecture for TEXTORO after remediation. Every target contract preserves backward compatibility with existing AE projects, MOGRTs, and presets, obeys **ES3 compliance** in `host/**/*.jsx` and AE expression syntax compatibility (Legacy ExtendScript + Modern JS engines), and eliminates hidden cross-module coupling.

```mermaid
flowchart TB
  subgraph CEP["CEP Panel Layer (ES5/Modern Chromium)"]
    UI["Panels (Typewriter / Box / Motion / Inspector / Markers / Presets)"]
    TIME_UI["TEXTORO.Time (Exact Rational FPS + Integer Frame Index)"]
    PHYS_UI["PhysicsVisualizer (Consumes Canonical Physics Kernel)"]
    STATE["StateManager + SelectionMonitor"]
  end

  subgraph CONTRACT["Canonical Config & Codegen Contract (Build-Time Checked)"]
    REG["config/controllers/{box,typewriter,motion}.json + _meta_schema.json"]
    PHYS_CANON["host/expressions/shared/physics_kernel.js (Single Source of Truth)"]
  end

  subgraph HOST["ExtendScript Host Layer (Strict ES3)"]
    TIME_HOST["Utilities.jsx Time Lattice (comp.frameDuration + Integer Frames)"]
    CTRL["ControllerManager.jsx (Single Runtime Registry Loader)"]
    BOX["BoxManager.jsx (Parent-Safe 2D/3D + Shared Box Core)"]
    TW["TypewriterManager.jsx (Grapheme-Safe + Always-Present Dormant Animators)"]
    MOT["MotionManager.jsx (Non-Destructive Transform + Canonical Spring)"]
    PRE["PresetManager.jsx + ImportExport.jsx (Transactional + Atomic I/O + Module Isolation)"]
  end

  subgraph AE["After Effects Expression Engine (Legacy ES3 + V8 JS)"]
    B_EXPR["Box Expressions (Shared Metric Helper / 1-2 sourceRectAtTime per frame)"]
    T_EXPR["Typewriter & Cursor Expressions (ES3 Grapheme Table + Full-Text BiDi)"]
    M_EXPR["Motion Expressions (Canonical Rationalized Spring + Smooth Settle)"]
  end

  REG --> CTRL
  REG --> STATE
  PHYS_CANON --> PHYS_UI
  PHYS_CANON --> CTRL
  TIME_UI <-->|"Exact Frame Index + Exact Seconds"| TIME_HOST
  UI --> PRE
  CTRL --> BOX & TW & MOT
  BOX --> B_EXPR
  TW --> T_EXPR
  MOT --> M_EXPR
```

---

## 1. Workstream A — Unified Box Geometry Architecture

### 1.1 Vector Hierarchy & Shared Geometry Data Architecture
To solve both geometric divergence (`size.js` vs `position.js` vs `path4corners.js` vs `strokePath.js`) and the **6–8 `sourceRectAtTime` per-frame bottleneck** without violating AE expression limits (AE expressions cannot share JS memory across properties, **only** read other properties' evaluated values):

- **Shared Box Metric Carrier (Hidden Data Properties on Shape Layer):**
  Add two lightweight hidden Expression Point Controls (or Point Effects on the locked `shapeLayer` itself — **never** adding noisy visible controls to the user's `textLayer`!):
  1. `tx_MetricOrigin` (Point Control on `shapeLayer`): evaluates the unified metric core **once per frame** and outputs `[effLeft, effTop]` (already padded, locked/unlocked, reverse-safe, and blur-compensated).
  2. `tx_MetricSize` (Point Control on `shapeLayer`): reads the same single-pass bounds or outputs `[totalW, totalH]` (width and height after padding, narrow-glyph floor, and blur compensation).
  - **AE Expression Compatibility Proof:** Reading `effect("tx_MetricOrigin")(1)` and `effect("tx_MetricSize")(1)` on `thisLayer` is standard AE since CS6 (works in both Legacy ExtendScript and Modern JS engines, zero `sourceRectAtTime` re-evaluations for downstream properties!).
  - **Net Cost Reduction:** `size.js` reads `tx_MetricSize` (0 `sourceRectAtTime`), `position.js` reads `tx_MetricOrigin + tx_MetricSize/2` (0 `sourceRectAtTime`), `path4corners.js` reads both (0 `sourceRectAtTime`), `strokePath.js` Primary & Secondary read both (0 `sourceRectAtTime`). Total `sourceRectAtTime` calls drop from **6–8/frame → 1–2/frame** (`-75%` to `-83%` reduction).
  - **Backward Compatibility:** Existing projects without `tx_MetricOrigin`/`tx_MetricSize` keep their existing expressions intact; new/upgraded boxes compute metrics via the single carrier with a graceful fallback if a control is missing.

### 1.2 Unified Mathematical Geometry Contract
Given `origin = [L, T]` and `size = [W, H]` (with `W >= 0, H >= 0`):

1. **Text Bounds & Narrow Glyph Floor:**
   - Replace `liveRect.width > 1` with `liveRect.width > 0 || liveRect.height > 0` (combined with non-empty visible text check), so narrow glyphs (`"."`, `"i"`, `"|"`, width `0.5–1.0px`) preserve full typographic height and never collapse.
   - `hideWhenEmpty.js` strips **at most one** leading (`Cursor Before Text == 1`) or trailing (`Cursor Before Text == 0`) exact cursor string instance (not a global `/g` replace), preventing `"||"` from hiding.
2. **Sequential Path Offset & Stroke Alignment (Exact Parity with AE Fill `Offset Paths`):**
   - Step 1 (Apply Fill `Path Offset` $o$):
     $$W_1 = \max(0, W + 2o), \quad H_1 = \max(0, H + 2o)$$
     $$r_i^{(1)} = \begin{cases} 0 & \text{if } o < 0 \text{ and } r_i + o \le 0 \\ r_i + o & \text{if } r_i > 0 \text{ or } o > 0 \text{ (Round Join)} \\ 0 & \text{otherwise} \end{cases}$$
     If $W_1 \le 0$ or $H_1 \le 0$ (Fill collapsed completely by negative `Path Offset`), Stroke Path returns an empty collapsed path AND Stroke Opacity evaluates to `0` (eliminating stray center-point dots).
   - Step 2 (Clamp Inside Stroke Width using exact `[W_1, H_1]`):
     - In `ADBE Vector Stroke Width`: compute `sw_eff = (align == 1) ? Math.min(sw, Math.min(W_1, H_1)) : sw` reading directly from `effect("tx_MetricSize")(1)` + `Path Offset` (works identically in **both** Simple and 4-Corners modes — zero reference to nonexistent `content("Rect")`).
     - In `strokePath.js`: compute the **exact same** `sw_eff` before shifting centerline by `alignShift = (align == 1) ? -sw_eff/2 : (align == 2 ? +sw_eff/2 : 0)`.
   - Step 3 (Sequential Align Radius Update — eliminates `effOff == 0` skip & `r = 0` jump):
     - Apply `alignShift` *after* Step 1 (`r_i^{(1)}`), never summing `pathOff + alignShift` first.
     - For Inside (`align == 1`): $r_i^{(2)} = \max(0, r_i^{(1)} - \frac{sw_{\text{eff}}}{2})$. When $r_i^{(1)} > 0$ and $r_i^{(2)} = 0$, override Line Join or bevel/round compensation note in UI/sync so miter spikes cannot poke through rounded Fill.
     - For Outside (`align == 2`): if $r_i^{(1)} == 0$ keep $0$ (sharp miter matches sharp Fill), else $r_i^{(1)} + \frac{sw_{\text{eff}}}{2}$ with smooth transition for $0 < r_i^{(1)} < 1$ via `r_i^{(1)} + (sw_eff/2) * Math.min(1, r_i^{(1)})` (or documented sharp-vs-round rule matching AE's Stroke Join).
3. **4-Corner Proportional Clamping & Clean Vertex Emission:**
   - Replace independent `min(W, H)/2` clamping with CSS-standard proportional scaling:
     $$f = \min\!\left(1,\; \frac{W}{\max(\epsilon, r_{TL}+r_{TR})},\; \frac{W}{\max(\epsilon, r_{BL}+r_{BR})},\; \frac{H}{\max(\epsilon, r_{TL}+r_{BL})},\; \frac{H}{\max(\epsilon, r_{TR}+r_{BR})}\right), \quad r_i' = f \cdot r_i.$$
   - Omit duplicate zero-length corner segments when $r_i' < 10^{-4}$ (emitting 1 sharp vertex instead of 2 coincident vertices), eliminating `Offset Paths` miter/dash artifacts.
4. **Partial Edge Geometry on Rounded / Pill Boxes:**
   - When an edge is enabled while an adjacent edge is disabled (e.g., Top-only on a pill where `rTL + rTR == W`), extend the edge symmetrically into the adjacent corner arc by `min(r_adj, edgeArcExtension)` (default: half-quarter-arc `45°` or full tangent to `[left, right]` when `rTL + rTR >= W`), guaranteeing non-zero length on circular/pill shapes.
5. **2D / 3D Parenting & `parentToText === false` Contract:**
   - **Parented (`parentToText !== false`, default):** Immediately after `shapeLayer.parent = textLayer`, reset `anchorPoint = [0,0(,0)]`, `position = shapeLayer.threeDLayer ? [0,0,0.5] : [0,0]` (0.5px Z-offset prevents 3D coplanar Z-fighting), `scale = [100,100(,100)]`, `rotation = 0`, and if 3D: `orientation = [0,0,0]`, `xRotation = yRotation = zRotation = 0`.
   - **Unparented (`parentToText === false`):** Store `TX_TARGET:<textLayerName>` (or unique `baseId` lookup helper) in `shapeLayer.comment` / Layer Control effect `"Target Text"` (`ADBE Layer Control` pointing to `textLayer`!). All expressions resolve `var src = hasParent ? parent : effect("Target Text")(1);` — giving full live tracking, padding, colors, opacity, and transform independence (even eliminating non-uniform parent scale distortion when desired!).
   - **`Stroke Cap` & `Stroke Join` Live Binding:** Bind AE `ADBE Vector Stroke Line Cap` and `ADBE Vector Stroke Line Join` via expressions (`clamp(Math.round(src.effect("Stroke Cap")(1).value), 1, 3)` — verified supported on AE 17.0+ shape strokes; fallback to `syncBoxStrokeStyle()` if AE throws in read-only/legacy context).
   - **Layer Span Protection:** Add optional `Sync Box Span` on `updateLayerText` / Inspector / Marker edits so extending `textLayer.inPoint`/`outPoint` automatically expands the paired `shapeLayer` span.

---

## 2. Workstream B — Exact Time & Frame-Rate Architecture

### 2.1 Core Data Model
Every time calculation uses the composition's exact `comp.frameDuration` as the physical ground truth, paired with a rational frame rate `{ num, den }` for lossless UI display and arithmetic:

```js
// Rational Frame Model (CEP & Host)
{
  frameDuration: 0.04170833333333333, // comp.frameDuration from AE (authoritative)
  fps: 23.976023976023978,            // 1 / frameDuration
  rational: { num: 24000, den: 1001 },// Snapped from standard table or Stern-Brocot
  isDropFrame: false                  // Display-only flag; never mutates internal frame index
}
```

- **Standard Broadcast Snap Table (within `1e-5` relative tolerance of `1 / comp.frameDuration`):**
  - `23.976` → `{ num: 24000, den: 1001 }`
  - `29.97` → `{ num: 30000, den: 1001 }`
  - `59.94` → `{ num: 60000, den: 1001 }`
  - `119.88` → `{ num: 120000, den: 1001 }`
  - Integer rates (`12, 15, 24, 25, 30, 48, 50, 60, 120`) → `{ num: N, den: 1 }`
  - Arbitrary custom FPS → exact `{ num: Math.round(1e6 / fd), den: 1000000 }` reduced by GCD (or direct `k * comp.frameDuration` on Host).

### 2.2 Canonical Conversions & Unified Marker Lattice
- **Frame Index `k` (Integer, signed — supports negative `inPoint` & pre-`inPoint` markers):**
  - `secondsToFrame(sec)`: `Math.round(sec / frameDuration)` (or `Math.round((sec * num) / den)` in CEP).
  - `frameToSeconds(k)`: `k * frameDuration` (Host) / `(k * den) / num` (CEP).
  - `snapToFrame(sec)`: `frameToSeconds(secondsToFrame(sec))`.
- **Single Marker Separation Contract (Host + CEP identical):**
  - `MIN_MARKER_GAP_FRAMES = 1` (never hardcoded `0.04s` or `0.03s`).
  - `COLLISION_TOLERANCE_SEC = 0.5 * frameDuration` (guarantees two markers map to the same AE frame iff `|t1 - t2| < 0.5 * frameDuration`).
  - **Zero Centisecond Rounding in Storage/IPC:** Remove `Math.round(x * 100) / 100` from `InspectorManager.jsx` and `TimeUtils.js` data paths; store/transmit full IEEE-754 double `frameToSeconds(k)` (plus optional integer `frame` field) and format decimals **only** at UI display rendering.

---

## 3. Workstream C — Unified Physics & Motion Architecture

### 3.1 Single Canonical Solver (`host/expressions/shared/physics_kernel.js`)
Eliminate all 4 diverging copies by establishing one canonical pure-ES3 physics & easing file (`host/expressions/shared/easing.js` as the runtime canonical kernel; retire dead `host/expressions/physics/spring.js` after migrating its reference in `_registry.json`/`package-release.js`):
- **Host Injection:** `ControllerManager.getEaseValCode()` loads `host/expressions/shared/easing.js` directly (cached in memory); `MotionManager.jsx` calls `getEaseValCode()` with a smoke-verified byte-for-byte parity check against its emergency inline fallback.
- **CEP Preview:** `js/ui/PhysicsVisualizer.js` loads or shares the **exact** same mathematical kernel (verified by CI parity test across 50 parameter tuples including `Motion Easing Strength != 100%` and `c = 0`).

### 3.2 Numerically Stable Formulation & Settling Contract
Given clamped physical inputs `k = max(0.01, finite(k))`, `c = max(0, finite(c))`, `m = max(0.001, finite(m))`, `v0 = clamp(finite(v0), -5000, 5000) / 100` (units: normalized `progress / second`, i.e., `Velocity Boost = 100` imparts initial rate `y'(0) = 1.0 s⁻¹`), and `str = clamp(finite(strength), 1, 500) / 100`:
- **Consistent Strength Scaling (Runtime + Visualizer identical):**
  $$k_{\text{eff}} = k \cdot \text{str}^2, \quad c_{\text{eff}} = c \cdot \text{str}, \quad v_{0,\text{eff}} = v_0 \cdot \text{str}$$
  (Preserves damping ratio $\zeta = \frac{c_{\text{eff}}}{2\sqrt{k_{\text{eff}} m}} = \frac{c}{2\sqrt{km}}$ identically while scaling natural frequency $\omega_0 \mapsto \text{str}\cdot\omega_0$.)
- **Continuity Near Critical Damping (Eliminates `|zeta - 1| < 0.001` Plateau):**
  - Narrow branch switch to `|zeta - 1| < 1e-5`, AND for `|w * t| < 1e-2` use the 3-term Taylor expansion:
    $$\frac{\sin(\omega_d t)}{\omega_d} \approx t\!\left(1 - \frac{(\omega_d t)^2}{6} + \frac{(\omega_d t)^4}{120}\right), \qquad \frac{\sinh(\omega_h t)}{\omega_h} \approx t\!\left(1 + \frac{(\omega_h t)^2}{6} + \frac{(\omega_h t)^4}{120}\right).$$
  - Always use rationalized overdamped slow root $r_1 = -\frac{\omega_0^2}{\alpha + \omega_h}$, $r_2 = -(\alpha + \omega_h)$.
- **Exact Settling Criterion (`eps = 0.001`) & Physically Faithful No-Snap Behavior:**
  - **Underdamped ($0 < \zeta < 1$):** $t_{\text{settle}} = \min\!\left(T_{\max},\; \frac{-\ln(\epsilon) + \ln\!\left(\sqrt{1 + \left(\frac{\alpha - v_0}{\omega_d}\right)^2}\right)}{\alpha}\right)$.
  - **Critically Damped ($\zeta = 1$):** Solve $(1 + |\omega_0 - v_0| t) e^{-\omega_0 t} = \epsilon$ via 3 Newton-Raphson iterations starting from $t_0 = \frac{-\ln(\epsilon) + \ln(1 - \ln(\epsilon))}{\omega_0}$.
  - **Overdamped ($\zeta > 1$):** $t_{\text{settle}} = \min\!\left(T_{\max},\; \frac{-\ln(\epsilon) + \ln(\max(1, |C_1|))}{|r_1|}\right)$.
  - **Undamped ($\zeta = 0$):** True undamped springs never settle physically; **do not teleport to `1.0` at `t = 5s`**! Instead, continue clean harmonic oscillation until `outStart` (if OUT exists) or comp end, and in `PhysicsVisualizer.js` display an explicit "Continuous Oscillation (`c = 0`)" indicator instead of clamping `c = 0.001`.
  - **Capped Long-Tail Settling ($t_{\text{settle}} = T_{\max} = 10\text{s}$ when residual $> \epsilon$):** Instead of a discontinuous step jump to `1.0`, let the spring continue evaluating analytically up to `outStart` (when `t < outStart`), and apply a smooth $C^1$ cosine/cubic tail taper *only* over the final `min(0.25s, 0.1 * T_avail)` immediately preceding an explicit `OUT` handoff so the motion never visually pops while remaining 100% physically faithful during active spring decay.

---

## 4. Workstream D — Live Text, Typewriter & ES3-Safe Unicode Architecture

### 4.1 ES3-Compatible Grapheme Cluster Segmentation (No `Intl.Segmenter`)
Because ExtendScript and Legacy AE Expression engines are ES3 (lacking `Intl.Segmenter` and ES6 `Array.from`), `sourceText.js` and `cursor/range*.js` must use a lightweight (~25-line), O(N) ES3 grapheme-boundary scanner building an array of UTF-16 start offsets `starts[]`:
- **Handles:**
  1. UTF-16 Surrogate Pairs (`0xD800–0xDBFF` followed by `0xDC00–0xDFFF`) — never splits emojis (`🚀`, `🔥`).
  2. Combining Diacritical Marks & Arabic Tashkeel (`0x0300–0x036F`, `0x0610–0x061A`, `0x064B–0x065F`, `0x0670`, `0x06D6–0x06ED`, `0xFE00–0xFE0F` variation selectors) — attaches diacritics atomically to their base glyph.
  3. ZWJ Emoji Sequences (`0x200D` connecting two non-whitespace clusters when preceded/followed by emoji surrogates) and Regional Indicator pairs (`0xD83C 0xDDE6..0xDDFF`).
  4. `\r\n` CRLF pairs treated as a single newline cluster.
- **Explicit Documented Limitations:** Complex Indic conjuncts beyond standard combining marks and future Unicode 16+ extended emoji modifiers not covered by surrogate+VS16+ZWJ rules are documented clearly as ES3-engine limits.
- **Slicing Contract:** `visibleText = X.substring(0, starts[visibleGraphemeCount])` guarantees zero broken surrogates and zero detached Tashkeel.

### 4.2 Grapheme-Aware Cursor Range & Animator Lifecycle
- **Range Selector Alignment:** Set `ADBE Text Range Units` = `2` (**Index** instead of Percentage!) OR compute percentage using AE-equivalent code-point counts (surrogate pairs count as `1`, matching AE's Text Engine) AND explicitly set `ADBE Text Range Smoothness = 0` on both `"Cursor Blink"` and `"Color Control"` animators in `TypewriterManager.jsx` and `Utilities.jsx`. Using **Index units with Smoothness = 0** completely eliminates floating-point percentage drift and adjacent-character color/opacity bleed!
- **Always-Present Dormant Animators:** Always create `"Type Blur"` (with `Blur = [0,0]` when `typeBlur == 0`), `"Blur Out"` checkbox, and `"Cursor Blink"` (with Range Start = End = 0 when disabled) at Typewriter creation time. Toggling `Type Blur` or `Show Cursor` live in AE Effect Controls or MOGRTs works seamlessly without missing-animator desync.
- **Full-Text Direction Resolution:** Box expressions read direction from full text (`TW_TEXT:` when `Live Text == 0`, or pre-expression `parent.text.sourceText.value` when `Live Text == 1`), scanning accented Latin (`0x00C0–0x024F`), Cyrillic, Greek, and Arabic (excluding BOM `0xFEFF`), eliminating mid-typing BiDi flips. On new Arabic layer creation, Host sets `textDocument.justification = ParagraphJustification.RIGHT_JUSTIFY` and sets `Direction.RIGHT_TO_LEFT` inside a guarded `try/catch` (for AE Middle Eastern / South Asian text engine builds).
- **Safe Text Reads/Writes:** Guard all `textProp.setValue(doc)` calls with `numKeys > 0 ? setValueAtTime(comp.time, doc) : setValue(doc)`; read pre-expression text via `valueAtTime(comp.time, true)`; distinguish empty Live Text `""` from missing text using an explicit `isLiveText` flag rather than `.length > 0`.

---

## 5. Workstream E — Transactional Preset & Data Integrity Architecture

### 5.1 Strict Cross-Module Isolation Contract
| Preset Apply Mode | Allowed Mutations | Forbidden Mutations (Hard Enforced) |
| :--- | :--- | :--- |
| **`onlyModule: "box"`** | Box Shape Layer, Box Controllers, `B` layer flag | **Never** creates Typewriter rig (ignore `presetsWithTypewriter` UI flag), **never** touches text/color/markers/Motion. |
| **`onlyModule: "type"`** | Typewriter Controllers, Typewriter/Cursor/Blur Animators, `sourceText` expr, `IN_*/OUT_*/BLINK_*/TW_TEXT/CURSOR_CHAR` markers, `T` flag | **Never** modifies text color unless `applyTextColor === true`; **never** touches `M_*` markers or Box; preserves pre-existing custom `sourceText` expression in a backup warning/preflight check; preserves `layer.comment` (uses markers for metadata). |
| **`onlyModule: "motion"`** | Motion Controllers, Transform expressions *only on enabled channels*, `M_*` markers (only when `syncMode == 2`), `M` flag | **Never** writes `IN_*`/`OUT_*` into Typewriter's marker namespace (`syncMode == 1` is read-only sync!); **never** deletes existing `M_*` markers unless preset explicitly specifies markers; **never** sets `dimensionsSeparated = false` unless Position animation is enabled. |

### 5.2 Transactional Apply & Atomic File Persistence
1. **Preflight Validation Gate:** Validate schema version, finite numeric bounds (`typeof v === 'number' && !isNaN(v) && isFinite(v)`), safe filename (`^[A-Za-z0-9_-]{1,64}\.json$`, rejecting `_index.json` and Windows reserved names `CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]`), UTF-8 BOM stripping, `__proto__`/`constructor`/`prototype` key rejection, and max JSON depth (`<= 16`).
2. **Multi-Layer Snapshot & Rollback:** Wrap multi-layer `applyPreset` in a single `app.beginUndoGroup(...)`; capture per-layer preflight state before destructive mutations; if any layer fails, restore cleanly or abort via structured error reporting without partial silent mutation.
3. **True Atomic File Persistence & Disk-Authoritative Index:**
   - Write to `<target>.tmp.<timestamp>`, verify `file.write()` returned `true` and `tmp.length > 0`, close, verify JSON round-trip parse, then backup old file and atomically `rename()` into place.
   - Reconcile `_index.json` automatically against disk on startup/load (adding orphaned valid `.json` presets and pruning dead entries) rather than wiping `_index.json` on transient read errors.

---

## 6. Workstream F — Single-Source Configuration Contract

- **Canonical Definition:** `config/controllers/{box,typewriter,motion}.json` validated against `config/controllers/_category_schema.json`; `config/controllers/_registry.json` validated against a separate `config/controllers/_registry_meta_schema.json`.
- **Zero Drift Verification:**
  - Every controller defines `{ type, default, min, max, unit, group, expressionRef, usedInExpressions, runtimeBinding }`.
  - `tools/smoke/check-controller-registry.js` enforces **100% bidirectional parity** between:
    1. `config/controllers/*.json` definitions
    2. Actual `addSlider`/`addCheckbox`/`addColor` calls in `BoxManager.jsx`, `TypewriterManager.jsx`, `MotionManager.jsx`
    3. Inline fallback defaults in `Config.jsx`, `InspectorManager.jsx`, `PresetManager.jsx`, `MultiLinesManager.jsx`, `js/state/Defaults.js`, and panel JS files
    4. HTML `<input min/max/value>` attributes and unit labels (`Cursor Spacing` → `spaces`, not `px`)
    5. Expression `effect("...")` references in `host/expressions/**/*.js`
- **Dead Artifact Retirement (Dependency-Verified):** Retire `config/defaults.json`, `config/expressions/_registry.json`, and `host/expressions/physics/spring.js` only after migrating their 3 build/smoke references (`package-release.js`, `check-controller-registry.js`, `check-production-readiness.js`), and prune or mark internal-only (`_`-prefixed) dead `ControllerManager.jsx` helpers.

---

## 7. Workstream G — Six-Layer Verification Architecture

| Layer | Execution Environment | Automated in GitHub CI? | Responsibility |
| :--- | :--- | :---: | :--- |
| **L1 — Static Analysis** | Node.js (Windows/Linux) | Yes | ES3 syntax/API compliance, JSON schema + meta-schema, bidirectional controller registry parity, encoding, global collisions, manifest/version parity. |
| **L2 — Node Behavioral** | Node.js `vm` + RK4 | Yes | Rational FPS math (`23.976/29.97/59.94/int`), ODE RK4 parity (`<= 1e-6`), critical continuity, grapheme segmentation, Box geometry & `strokePath` parity, hostile preset fuzzing, atomic file simulation. |
| **L3 — ExtendScript Host** | Local / Self-Hosted Windows AE Runner | Pre-Release Gate (Self-Hosted) | Real `app.project` comp creation, 2D/3D parenting transforms, `sourceRectAtTime`, `numKeys > 0` text safety, undo/redo rollback, `PresetManager` multi-layer transactions. |
| **L4 — Expression & Render** | `afterfx.exe` / `aerender` | Pre-Release Gate (Self-Hosted) | Zero expression errors on Legacy ES3 + Modern JS engines; pixel/bounds verification for Box Inside/Outside/Center strokes, 4-Corners, Pills, Arabic RTL/Tashkeel, Mixed BiDi, MOGRT live toggles. |
| **L5 — Performance & Stress** | Local / Self-Hosted AE Runner | Pre-Release Gate | 20+ animated text+box+motion layers, 60-second comp at 59.94 fps; frame evaluation time benchmark (target `>= 40%` improvement from shared Box metrics). |
| **L6 — Release Gate** | Node.js + Staging Bundle | Yes (`package-release.js`) | `dist/TEXTORO/` allowlist/denylist, `DEBUG: false`, zero dead files, upgrade/legacy `.aep` & legacy preset compatibility suite. |
