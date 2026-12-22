# TEXTORO

**Broadcast-Grade Motion Graphics Typography, Parametric Box, Kinetic Physics & MOGRT Studio for Adobe After Effects**

[![Version](https://img.shields.io/badge/version-1.1.0-10b981.svg)](#)
[![After Effects](https://img.shields.io/badge/After%20Effects-17.0%2B%20(2020--2025%2B)-9999ff.svg)](#requirements)
[![CEP](https://img.shields.io/badge/Adobe%20CEP-CSXS%209.0-3b82f6.svg)](#requirements)
[![Expression Engines](https://img.shields.io/badge/Expressions-JS%20%26%20Legacy%20ES3-10b981.svg)](#verification--quality-assurance)
[![CI Smoke Gates](https://github.com/wittybrandcode/TEXTORO/actions/workflows/smoke.yml/badge.svg)](https://github.com/wittybrandcode/TEXTORO/actions/workflows/smoke.yml)

TEXTORO is a modular Adobe After Effects CEP extension engineered for **broadcast-grade kinetic typography** and **Premiere Pro Motion Graphics Templates (`.mogrt`)**: live Unicode & native Arabic RTL typewriter rigs, sub-pixel 2D/3D parametric text boxes, analytically stable spring physics with exact preview-to-render parity, integer-frame NTSC/PAL marker lattices, module-isolated presets with live Arabic/English preview, and an integrated Essential Graphics MOGRT Builder.

---

## Highlights & Studio Panels

TEXTORO organizes its workflow into **8 focused studio tabs** with an industrial high-density UI (`280px`–`460px+` responsive, Phosphor Bold icon scale, zero horizontal overflow):

### 1. Type — Live Text, Arabic RTL & ES3 Unicode Typewriter
- **Full ES3 Grapheme Integrity:** Safe segmentation across UTF-16 surrogate pairs, Arabic Tashkeel & Quranic combining marks, Hebrew Nikud, BMP/Plane-14 Variation Selectors, Emoji skin-tone modifiers, Keycap sequences (`U+20E3`), ZWJ emoji chains, Regional Indicator flag pairs, and `CRLF` — with zero reliance on ES5+ or `Intl.Segmenter`.
- **Native Arabic RTL & Mixed BiDi Stability:** Uses verified After Effects APIs (`ComposerEngine.UNIVERSAL_TYPE_ENGINE` + `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` + logical-start `ParagraphJustification.LEFT_JUSTIFY`) with full-text direction resolution so mixed Arabic/Latin sentences never flip mid-typing.
- **Live Typography Overrides (MOGRT-Ready):** Live expression-driven `Font Size`, `Tracking`, `Line Spacing` (via `style.setFontSize / setTracking / setLeading` with dual-engine ES3 fallback), plus live `Text Color` via synchronized Color Control animator.
- **Cinematic Reveal Controls:** Word-by-word mode (NBSP-safe), Reverse delete mode, Random Speed jitter, directional `Type Blur` with symmetric `Blur Out` settling, customizable cursor glyphs (`|`, `_`, blocks, circles, custom character), blink rate/window, and Multi-Line staggered rigs.
- **Non-Destructive:** Preserves existing `Source Text` keyframes (`numKeys > 0`), custom user expressions, and opt-in `applyTextColor`.

### 2. Box — Sub-Pixel 2D & 3D Parametric Shape Engine
- **Verified `0.0000 px` 2D & 3D Tracking:** Both **Parented** (`Z = 0` clean local transform reset) and **Unparented** (`ADBE Layer Control` `"Target Text"` + `toComp()` / `toWorld()` + AE left-handed `R_x·R_y·R_z` 3D orientation extraction) verified across non-uniform scale, negative mirrored scale, nested Null chains, and 3D cameras — without ever touching `layer.comment`.
- **Simple & 4-Corner Asymmetric Geometry:** CSS-proportional 4-corner radius clamping, clean 4-vertex emission at `r = 0`, and de Casteljau 45° arcs for collapsed Pill/Circle partial edges.
- **Broadcast Stroke & Opacity Controls:** Independent Top/Right/Bottom/Left edge toggles, sequential `Path Offset → Fill Collapse → Clamped Inside / Center / Outside Stroke Align`, live expression-bound `Stroke Cap` & `Stroke Join`, Dash/Gap, Trim Paths, and independent `Box Opacity` / `Fill Opacity` / `Stroke Opacity`.
- **Dynamic Bounds Stability:** Narrow-glyph protection, cursor-aware `Hide When Empty`, `Lock Box Size` snapshot metrics, and Type Blur expansion compensation.

### 3. Presets — Visual Browser with Live Arabic/English Preview
- **Strict Module Isolation:** Built-in & user presets cleanly separate `Type`, `Box`, `Motion`, `Compound`, and `Templates` — applying a Box preset never alters user text or Motion, and `Type` presets honor opt-in text color.
- **Live Parametric Canvas Preview:** Real-time SVG Box geometry (exact padding, 4-corner radii, stroke alignment, per-side edges, dashes) and live rAF kinetic physics preview with an instant **Arabic (`عربي`) / English (`EN`)** preview toggle.
- **Transactional Apply & Atomic NTFS Persistence:** Two-phase multi-layer apply with preflight snapshot & compensating rollback; atomic `.tmp → verify → .journal → .bak → rename` persistence with crash recovery and strict filename/path/JSON security hardening.

### 4. Inspector — Live Selected-Layer Controller Hub
- Instant bidirectional sync with the selected After Effects layer (standalone text layers and full TEXTORO Type/Box/Motion rigs), live `Font Size` & `Text Color` controls, IN/OUT Motion inspection, and quick section navigation.

### 5. Markers — Exact Integer-Frame Timeline Lattice
- **Zero-Drift Fractional Frame Rates:** Integer frame index `k` anchored to `comp.frameDuration`, with exact rational math for standard NTSC rates (`23.976`, `29.97`, `59.94`, `119.88`) and direct `frameDuration` for custom rates.
- **SMPTE NDF & Drop-Frame Support:** Native `s:ff` / `H:MM:SS:FF` (NDF `:`) and SMPTE 12M Drop-Frame (`;`) parsing/formatting verified frame-for-frame against After Effects' `timeToCurrentFormat()`.
- **Collision-Free Batch Operations:** Offset, Stagger (Ascending/Descending), and Align across `IN_*`, `OUT_*`, `BLINK_*`, and `M_*` marker namespaces with unified `1 * frameDuration` gap enforcement and negative `inPoint` support.

### 6. Motion — Unified Analytical Spring Physics Engine
- **Single Canonical Solver:** `host/expressions/shared/easing.js` powers After Effects Motion expressions, ExtendScript host builders, and the interactive `PhysicsVisualizer` canvas (`0.00e+0` UI-to-render divergence).
- **Numerically Stable Across All Regimes:** `1e-10` critical-damping threshold with 3-term Taylor `sinc`/`sinhc`, rationalized overdamped roots (cancellation-free up to `ζ = 5000`), Newton critical settling (`ε = 0.001`), and true continuous undamped oscillation at `c = 0` (`tSettle = Infinity`) verified against independent RK4 integration (`dt = 1e-5`, max error `5.55e-16`).
- **Non-Destructive Transform Channels:** Independent IN/OUT or Linked-Mirror Position, Scale, Rotation, and Opacity channels preserving `dimensionsSeparated` and user expressions on disabled channels.

### 7. MOGRT Builder — Essential Graphics & Premiere Pro Export Studio
- **Interactive Control Picker:** Per-layer, color-coded 2-column control chips (`Text`, `Box`, `Motion`) with curated bundles (`Essential`, `Standard`, `Pro`), custom EGP label renaming (`✎`), explicit EGP display ordering (`↑ ↓`), and per-comp persistent profiles.
- **True Zero-Stale Clean Clone Export:** Exports from an isolated clean clone composition (zero stale Essential Graphics slots, zero mutation to your working comp, guaranteed `finally` cleanup, temporary unlock/relock of locked Box layers, and 1-to-1 parent & `"Target Text"` link preservation).
- **Native Premiere Pro Dropdowns:** Automatically upgrades 6 enum sliders (`Stroke Align`, `Stroke Cap`, `Stroke Join`, `Cursor Type`, `Easing Type`, `Motion Easing Type`) into native `ADBE Dropdown Control` menus on Clean Clone export.
- **Broadcast Responsive Design — Time:** One-click `Sync` & `Apply` for Protected Intro/Outro time regions anchored precisely to `0.0s .. max(IN_END, M_IN_END, Spring tSettle) + 1f` and `min(OUT_START, M_OUT_START) - 1f .. duration`.
- **Auto Peak Poster Frame & Auto-Provisioning:** Automatically positions the composition poster frame at the full-text Hold midpoint (no blank frame `0:00` thumbnails in Premiere Pro) and auto-provisions `Font Size`, `Text Color`, `Tracking`, and `Line Spacing` even on plain or legacy text layers.
- **Preflight v2 Readiness Audit:** 6 automated checks (`Project Saved (.aep)`, `Live Text`, `Expression Engine & Health`, `Dormant Animators`, `Arabic RTL / Universal`, `Dynamic Box & Timing`) with one-click Auto-Fix.

### 8. Settings — Workspace Configuration & Maintenance
- Custom user presets directory selector & Explorer shortcut, cache reset, instant panel reload, and project metadata.

---

## Requirements

- **Host:** Adobe After Effects `17.0` or later (CC 2020 – 2025+; verified end-to-end on AE `25.3.2`)
- **Runtime:** Adobe CEP / CSXS `9.0`
- **Expression Engines:** Verified with **0 errors** on both `javascript-1.0` (Modern JS) and `extendscript` (Legacy ES3)
- **Development / QA Tools:** Node.js `20+`, PowerShell `5.1+` (Windows)

---

## Installation

### Production / Local CEP Install
Copy the extension folder (or the staged `dist/TEXTORO/` production bundle) to your Adobe CEP extensions directory:

- **Windows:**
  ```text
  C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO
  ```
- **macOS:**
  ```text
  /Library/Application Support/Adobe/CEP/extensions/TEXTORO
  ```

### Enabling Unsigned Extensions (Development Only)
- **Windows (Registry):** Set `PlayerDebugMode = "1"` (`REG_SZ`) under `HKEY_CURRENT_USER\Software\Adobe\CSXS.9` through `CSXS.12`.
- **macOS (Terminal):**
  ```bash
  defaults write com.adobe.CSXS.11 PlayerDebugMode 1
  ```

Restart After Effects and open **Window → Extensions → TEXTORO**.

---

## Project Structure

```text
TEXTORO/
├── index.html                        # CEP Studio UI shell (8 studio panels + PhysicsVisualizer)
├── CSXS/manifest.xml                 # CEP 9.0 manifest (com.textoro.panel v1.1.0)
├── AGENTS.md                         # Architecture Guardian constitution & 12 engineering laws
├── .agents/                          # Automated PreToolUse guardian hook & skill
├── assets/                           # 4-state 23×23 extension icons (Normal/RollOver/DarkNormal/DarkRollOver)
├── config/
│   ├── controllers/                  # Single-source controller registry + discriminated JSON schemas
│   └── presets/                      # Built-in Type, Box, Motion, Compound, Template & Toro presets
├── css/
│   ├── src/                          # Modular CSS sources (26 modules + Unified Studio Icon Scale)
│   ├── phosphor/bold/                # Phosphor Bold single .woff2 icon font
│   └── style.css                     # Compiled CSS bundle (generated via tools/build-css.js)
├── host/
│   ├── index.jsx                     # ExtendScript entry point (strict ES3)
│   ├── modules/                      # Core host engines (Typewriter, Box, Motion, MOGRT, Presets, Inspector, Time)
│   └── expressions/                  # Versioned dual-engine AE expressions (box, typewriter, cursor, motion, shared)
├── js/
│   ├── main-entry.js                 # CEP bootstrap & comp timing sync
│   ├── core/                         # Config, HostBridge allowlist, Utils, ErrorHandler
│   ├── state/                        # Defaults, StateManager, SelectionMonitor
│   ├── time/TimeUtils.js             # Exact integer-frame & SMPTE NDF/DF time engine
│   ├── panels/                       # Typewriter, Box, Presets, Inspector, Markers, Motion, MOGRT, Settings, MultiLines
│   ├── operations/                   # Host command dispatchers
│   └── ui/                           # PhysicsVisualizer, SubBar, ContextMenu, Modals, Tooltips, Spinners
└── tools/
    ├── build-css.js                  # Modular CSS compiler
    ├── package-release.js            # Production bundler & release gate (--require-ae-report)
    ├── smoke/                        # 28 automated static, behavioral, numerical, guardian & security suites
    └── ae-harness/                   # Local Adobe After Effects L3/L4/L5 runtime validation suite (38 tests)
```

---

## Verification & Quality Assurance

TEXTORO enforces a **6-layer verification architecture** plus an automated **Architecture Guardian** ([AGENTS.md](AGENTS.md)):

| Layer | Scope | Command |
| :---: | :--- | :--- |
| **L1 + L2** | 28 automated suites: CSS/JS coverage, ES3 compliance, HostBridge contract, controller registry & discriminated schemas, RK4 spring parity, NTSC/DF time engine, Unicode ES3 grapheme integrity, Box geometry/blur, Presets parity & NTFS atomic I/O, MOGRT system, Architecture Guardian & Production Readiness | `powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1` |
| **L3 + L4 + L5** | Real Adobe After Effects runtime (`-m -noui -r`, 38 tests): 2D/3D Parented & Unparented `0.0000 px` alignment, NTSC SMPTE parity, Arabic RTL + Universal Type Engine, MOGRT Clean Clone + Native Dropdowns + Protected Regions + Auto Poster Frame + Live Font Size/Tracking/Leading, `c = 0` spring, dual expression engines (`javascript-1.0` & `extendscript`), 10-layer performance benchmark | `powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1` |
| **L6** | Clean production staging (`dist/TEXTORO/`), `DEBUG = false`, zero dev/guardian artifacts, manifest + `index.html` asset integrity, and SHA-matched AE runtime gate | `node tools/package-release.js --require-ae-report` |

### Building & Signing a Release ZXP

```powershell
# 1. Run all 28 static, behavioral & guardian checks
powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1

# 2. Run real After Effects runtime validation (38 tests, generates SHA-stamped report)
powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1

# 3. Stage & verify clean production bundle (excludes tools/, .agents/, .debug, *.md)
node tools/package-release.js --require-ae-report

# 4. Sign with Adobe ZXPSignCmd
ZXPSignCmd -sign "dist/TEXTORO" "dist/TEXTORO-v1.1.0.zxp" "<cert.p12>" "<password>" -tsa http://timestamp.digicert.com
```

---

## Architecture & Development Rules

All future contributions and feature expansions must adhere to [AGENTS.md](AGENTS.md):
- Never hand-edit `css/style.css` — edit modules inside `css/src/` and compile with `node tools/build-css.js`.
- Keep all `host/modules/*.jsx` and `host/expressions/**/*.js` strictly **ES3-compliant** and error-free in both `javascript-1.0` and `extendscript`.
- Keep `config/controllers/*.json` as the single source of truth for all AE effect controls.
- Route all `TextDocument` direction, composer engine, and color mutations through `enforceTextDocumentProperties()` in `host/modules/Utilities.jsx`.
- Keep `host/expressions/shared/easing.js` as the single canonical physics & easing kernel.

---

## License & Author

Developed by **WittyBrandCode** — [github.com/wittybrandcode/TEXTORO](https://github.com/wittybrandcode/TEXTORO)
