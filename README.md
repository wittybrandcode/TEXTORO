# TEXTORO

**Professional Motion Graphics Text Animation System for Adobe After Effects**

[![Version](https://img.shields.io/badge/version-1.1.0-0ea5e9.svg)](#)
[![After Effects](https://img.shields.io/badge/After%20Effects-17.0%2B%20(2020--2025%2B)-9999ff.svg)](#requirements)
[![CEP](https://img.shields.io/badge/Adobe%20CEP-CSXS%209.0-3b82f6.svg)](#requirements)
[![Expression Engines](https://img.shields.io/badge/Expressions-JS%20%26%20Legacy%20ES3-10b981.svg)](#verification--quality-assurance)
[![CI Smoke Gates](https://github.com/wittybrandcode/TEXTORO/actions/workflows/smoke.yml/badge.svg)](https://github.com/wittybrandcode/TEXTORO/actions/workflows/smoke.yml)

TEXTORO is a modular Adobe After Effects CEP extension engineered for **broadcast-grade typography animation**: live Unicode/Arabic RTL typewriter rigs, mathematically exact 2D/3D dynamic text boxes with partial-edge and inside/center/outside strokes, analytical spring physics with live preview parity, exact integer-frame NTSC/PAL marker timing, and transactional, module-isolated presets.

---

## Core Capabilities

### 1. Live Text & ES3 Unicode Typewriter Engine
- **Full Grapheme Integrity (Strict ES3):** Safe segmentation across UTF-16 surrogate pairs, Arabic Tashkeel & Quranic combining marks, Hebrew Nikud, BMP/Plane-14 Variation Selectors, Emoji skin-tone modifiers, Keycap sequences (`U+20E3`), ZWJ emoji chains, Regional Indicator flag pairs, and `CRLF` — with zero reliance on ES5+ or `Intl.Segmenter`.
- **Arabic RTL & Mixed BiDi Stability:** Automatic RTL alignment (`RIGHT_JUSTIFY` + `Direction.RIGHT_TO_LEFT`), full-text BiDi resolution (eliminating mid-typing directional flips), and narrow-glyph bounds protection.
- **MOGRT-Safe Dormant Animators:** Unconditional dormant `Type Blur` and `Cursor Blink` animators with `Smoothness = 0` allow live toggling inside Essential Graphics / Premiere Pro MOGRTs without re-invoking the CEP panel.
- **Non-Destructive Typography:** Preserves user `Source Text` keyframes (`numKeys > 0`), custom non-TEXTORO expressions, and user text color (opt-in `applyTextColor`).
- **Word Mode, Reverse Mode & Directional Type Blur:** Exact word boundaries (including NBSP `\u00A0`), symmetric IN/OUT blur settling, and customizable cursor characters, blink cadence, and spacing.

### 2. 2D & 3D Dynamic Box Geometry Engine
- **Sub-Pixel Verified 2D & 3D Tracking:** Both **Parented** (`Z = 0` clean local transform reset) and **Unparented** (`ADBE Layer Control` `"Target Text"` + `toComp()`/`toWorld()` + AE left-handed `R_x·R_y·R_z` 3D orientation extraction) verified at **`0.0000 px`** corner error in Adobe After Effects 25.3.2 across non-uniform scale, mirrored negative scale, nested Null chains, and 3D cameras — without ever touching `layer.comment`.
- **Simple & 4-Corner Asymmetric Geometry:** CSS-proportional 4-corner radius clamping, clean 4-vertex emission at `r = 0`, and de Casteljau 45° corner arcs on collapsed Pill/Circle partial edges.
- **Professional Stroke Controls:** Independent Top/Right/Bottom/Left edge toggles, sequential `Path Offset → Fill Collapse → Clamped Inside/Center/Outside Stroke Align`, live expression-bound `Stroke Cap` & `Stroke Join`, Dash/Gap, Trim Paths, and separate `Box Opacity` / `Fill Opacity` / `Stroke Opacity`.

### 3. Unified Analytical Spring Physics & Motion Engine
- **Single Canonical Solver:** `host/expressions/shared/easing.js` is the single source of truth shared directly by After Effects Motion expressions, ExtendScript host builders, and the CEP `PhysicsVisualizer` (`0.00e+0` UI/runtime divergence).
- **Numerically Stable Across All Regimes:** `1e-10` critical-damping threshold with 3-term Taylor `sinc`/`sinhc`, rationalized overdamped roots (eliminating cancellation up to `ζ = 5000`), Newton critical settling (`ε = 0.001`), and true continuous undamped oscillation at `c = 0` (`tSettle = Infinity`) verified against independent RK4 integration (`dt = 1e-5`, max error `5.55e-16`).
- **Non-Destructive Transform Binding:** Preserves `dimensionsSeparated` and user expressions on disabled channels; supports Motion Sync modes (`Independent` / `Sync Read-Only` / `Write`).

### 4. Exact Integer-Frame Time Engine & Marker Lattice
- **Zero-Drift Fractional Frame Rates:** Integer frame index `k` anchored to `comp.frameDuration`, with exact rational representations for standard NTSC rates (`24000/1001`, `30000/1001`, `60000/1001`, `120000/1001`) and direct `frameDuration` for non-standard rates.
- **SMPTE NDF & Drop-Frame Support:** Native `s:ff` / `H:MM:SS:FF` (NDF `:`) and SMPTE 12M Drop-Frame (`;`) parsing/formatting for `29.97` and `59.94` fps, verified frame-for-frame against After Effects' `timeToCurrentFormat()`.
- **Collision-Free Marker Lattice:** Unified `1 * comp.frameDuration` minimum gap and `0.5 * comp.frameDuration` collision tolerance across CEP and Host, supporting negative `inPoint` and pre-`inPoint` blink ranges.

### 5. Transactional Presets, Security & Atomic Persistence
- **Two-Phase Multi-Layer Transactions:** Preflight validation + per-layer snapshot → apply & verify → compensating rollback on mid-flight failure.
- **Strict Module Isolation:** Applying a Box preset never mutates Text or Motion; Motion `syncMode == 1` is strictly read-only on Typewriter markers; Type presets respect opt-in `applyTextColor`.
- **Hardened NTFS Atomic File I/O:** `.tmp` → write verification → JSON round-trip validation → `.journal` → `.bak` → atomic `File.rename()` + automatic crash recovery.
- **Input & JSON Hardening:** Strict filename/path allowlisting (rejecting traversal, `_index.json`, and Windows reserved device names `CON/PRN/AUX/NUL/COM1-9/LPT1-9`), UTF-8 BOM stripping, recursion depth caps, `__proto__`/`constructor`/`prototype` blocking, and finite-number enforcement.

---

## Requirements

- **Host:** Adobe After Effects `17.0` or later (CC 2020 – 2025+)
- **Runtime:** Adobe CEP / CSXS `9.0`
- **Expression Engines:** Verified with **0 errors** on both `javascript-1.0` (Modern JS) and `extendscript` (Legacy ES3)
- **Development / QA Tools:** Node.js `20+`, PowerShell `5.1+` (Windows)

---

## Installation

### Production / Local CEP Install
Copy the extension folder (or the staged `dist/TEXTORO/` production bundle) to your Adobe CEP extensions directory:

- **Windows:**
  ```
  C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO
  ```
- **macOS:**
  ```
  /Library/Application Support/Adobe/CEP/extensions/TEXTORO
  ```

### Enabling Unsigned Extensions (Development Only)
- **Windows (Registry):** Set `PlayerDebugMode = "1"` (REG_SZ) under `HKEY_CURRENT_USER\Software\Adobe\CSXS.9` through `CSXS.12`.
- **macOS (Terminal):**
  ```bash
  defaults write com.adobe.CSXS.11 PlayerDebugMode 1
  ```

Restart After Effects and open **Window → Extensions → TEXTORO**.

---

## Project Structure

```text
TEXTORO/
├── index.html                        # CEP Studio UI shell (7 main panels + PhysicsVisualizer)
├── CSXS/manifest.xml                 # CEP 9.0 manifest (com.textoro.panel v1.1.0)
├── assets/                           # Extension icons (Normal / RollOver / DarkNormal / DarkRollOver)
├── config/
│   ├── controllers/                  # Single-source controller registry + discriminated JSON schemas
│   └── presets/                      # Built-in Type, Box, Motion, Compound, Template & Toro presets
├── css/
│   ├── src/                          # Modular CSS sources (25 modules)
│   ├── phosphor/bold/                # Phosphor bold woff2 icon font
│   └── style.css                     # Compiled CSS bundle
├── host/
│   ├── index.jsx                     # ExtendScript entry point (strict ES3)
│   ├── modules/                      # Core host engines (Box, Typewriter, Motion, Presets, Time, Controllers)
│   └── expressions/                  # Versioned AE expressions (box, typewriter, cursor, motion, shared)
├── js/
│   ├── main-entry.js                 # CEP bootstrap & comp timing sync
│   ├── core/                         # Config, HostBridge allowlist, ErrorHandler
│   ├── state/                        # StateManager, SelectionMonitor
│   ├── time/TimeUtils.js             # Exact integer-frame & SMPTE NDF/DF time engine
│   ├── panels/                       # Typewriter, Box, Motion, Inspector, Markers, Presets, Settings
│   ├── operations/                   # Host command dispatchers
│   └── ui/                           # PhysicsVisualizer, SubBar, ContextMenu, Modals
├── tools/
│   ├── build-css.js                  # Modular CSS compiler
│   ├── package-release.js            # Production bundler & release gate (--require-ae-report)
│   ├── smoke/                        # 25 automated static, behavioral, numerical, security & compat suites
│   └── ae-harness/                   # Local Adobe After Effects L3/L4/L5 runtime validation suite
└── docs/audit/                       # Engineering architecture, remediation plan, ADRs & QA documentation
```

---

## Verification & Quality Assurance

TEXTORO enforces a **6-layer verification architecture**:

| Layer | Scope | Command |
| :---: | :--- | :--- |
| **L1 + L2** | Static ES3/Registry/Schema/Encoding + Behavioral/Numerical/RK4/Unicode/Security/Compat (25 suites) | `powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1` |
| **L3 + L4 + L5** | Real Adobe After Effects runtime (`-m -noui -r`): 2D/3D Parented & Unparented `0.0000px` alignment, NTSC parity, Arabic RTL + MOGRT animators, `c=0` spring, dual expression engines (`javascript-1.0` & `extendscript`), 10-layer benchmark | `powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1` |
| **L6** | Production staging (`dist/TEXTORO/`), `DEBUG=false`, allowlist/denylist, manifest verification & AE SHA gate | `node tools/package-release.js --require-ae-report` |

### Building & Signing a Release ZXP
```powershell
# 1. Run all 25 static & behavioral checks
powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1

# 2. Run real After Effects runtime validation (generates SHA-stamped report)
powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1

# 3. Stage & verify clean production bundle (excludes tools/, docs/, .debug, *.md)
node tools/package-release.js --require-ae-report

# 4. Sign with Adobe ZXPSignCmd
ZXPSignCmd -sign "dist/TEXTORO" "dist/TEXTORO-v1.1.0.zxp" "<cert.p12>" "<password>" -tsa http://timestamp.digicert.com
```

---

## Engineering Documentation

Comprehensive architecture, decision records, compatibility policies, and verification matrices are maintained in [`docs/audit/`](docs/audit/):

- [Master Remediation Plan](docs/audit/TEXTORO_MASTER_REMEDIATION_PLAN.md)
- [Target Architecture State](docs/audit/ARCHITECTURE_TARGET_STATE.md)
- [System Diagnosis](docs/audit/SYSTEM_DIAGNOSIS.md)
- [Cross-System Dependency Graph](docs/audit/DEPENDENCY_GRAPH.md)
- [Engineering Decisions (ADRs)](docs/audit/ENGINEERING_DECISIONS.md)
- [Remediation Backlog](docs/audit/REMEDIATION_BACKLOG.md)
- [Regression Test Matrix](docs/audit/REGRESSION_TEST_MATRIX.md)
- [Backward Compatibility & Migration](docs/audit/COMPATIBILITY_AND_MIGRATION.md)
- [Release Readiness Gate](docs/audit/RELEASE_READINESS.md)
