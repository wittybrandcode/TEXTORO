---
description: TEXTORO Architecture Guardian Constitution — mandatory engineering methodology, directory topology, and AE/CEP invariants for all future development and expansion.
---

# TEXTORO — Architecture Guardian Constitution (`AGENTS.md`)

Every agent, contributor, and future feature expansion inside `TEXTORO` MUST obey this architectural constitution. Any change violating these invariants is automatically rejected by `.agents/hooks.json` (`PreToolUse`) and `tools/smoke/check-architecture-guardian.js`.

---

## 1. Authorized Repository Topology

Do NOT introduce stray scripts, ad-hoc folders, or duplicate subsystems outside this structure:

| Path | Ownership & Responsibility | Hard Rules |
| :--- | :--- | :--- |
| `index.html` | CEP Studio UI shell (8 tabs) | Keep `DEBUG: false`; load canonical `host/expressions/shared/easing.js` before `PhysicsVisualizer.js`. |
| `CSXS/manifest.xml` | CEP 9.0 manifest | Version MUST match `package-release.js` / `Config.js` / `Config.jsx` / `host/index.jsx`. |
| `assets/` | Extension icons (4 manifest PNGs) | Never reference unbundled/dead icons. |
| `config/controllers/` | **Single Source of Truth** for all AE Effect Controls | Every control in Host MUST be registered in `{box,typewriter,motion}.json` matching discriminated `_schema.json` + `_registry.json`. |
| `config/presets/` | Built-in JSON presets | Strict module isolation (`box` never touches text/motion; `type` uses opt-in `applyTextColor`). |
| `css/src/` | Modular CSS source (26 modules) | **NEVER hand-edit `css/style.css`**. Edit `css/src/` and rebuild with `node tools/build-css.js`. |
| `host/index.jsx` | ExtendScript host bootstrap | Strict ES3; `#include` load order must preserve dependency DAG. |
| `host/modules/` | ExtendScript host engines | **Strict ES3 only**; no ES5+ syntax/APIs; every public API allowlisted in `js/core/HostBridge.js`. |
| `host/expressions/` | Versioned AE expressions (`box`, `typewriter`, `cursor`, `motion`, `shared`) | **Strict ES3 + Dual Engine (`javascript-1.0` & `extendscript`)** with `0` expression errors. |
| `js/` | CEP panel logic (`core`, `state`, `time`, `panels`, `operations`, `ui`, `legacy`) | Safe DOM construction (`textContent`, never untrusted `innerHTML`); use `HostBridge.run`. |
| `tools/` | Build, smoke QA (`tools/smoke/`), AE harness (`tools/ae-harness/`) | Never shipped in `dist/TEXTORO/`. |
| `.agents/` / `.githooks/` | Guardian hooks, skills & local pre-commit hook | Never shipped in `dist/TEXTORO/`. |

---

## 2. Twelve Non-Negotiable Engineering Laws

### Law 1 — Strict ES3 in Host & Expressions
- **NEVER** use `const`, `let`, arrow functions `=>`, `class`, template literals, `Intl.Segmenter`, `String.fromCodePoint`, `.codePointAt`, `.includes`, `.map`, `.filter`, `.forEach`, or `Object.keys` inside `host/modules/*.jsx` or `host/expressions/**/*.js`.
- All Unicode grapheme slicing MUST remain pure ES3 (handling Surrogate Pairs, Arabic Tashkeel, Combining Marks, VS16/Plane-14, Skin-Tone Modifiers, Keycap `U+20E3`, ZWJ chains, Regional Indicators, and CRLF).

### Law 2 — Verified After Effects APIs Only (Zero Hallucinated MatchNames)
- **BANNED** (non-existent / broken in real AE):
  - `Direction.RIGHT_TO_LEFT` → USE `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`) / `DIRECTION_LEFT_TO_RIGHT` (`10212`).
  - `"ADBE Text Range Smoothness"` → USE `"ADBE Text Selector Smoothness"`.
  - `"ADBE Text Range Amount"` → USE `"ADBE Text Selector Max Amount"`.
  - `thisLayer.threeDLayer` inside AE expressions → USE `(value.length > 2)`.
  - `content("Rect")` → USE `content("Box").content("Fill").content("Path")`.
  - `setMotionGraphicsTemplateControllerName` → USE `setMotionGraphicsControllerName`.
- Always enforce `ComposerEngine.UNIVERSAL_TYPE_ENGINE` (`10413`) for Arabic / RTL text.
- **AE Universal Type Engine RTL Anchor & Cursor Truth (verified in AE 25.3.2):**
  - Under `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`), `ParagraphJustification.LEFT_JUSTIFY` (`7413`) means **Logical Start = Visually Right-Aligned** (`r.right ≈ 0`, growing Right → Left); `RIGHT_JUSTIFY` (`7414`) anchors visually Left!
  - Under `DIRECTION_RIGHT_TO_LEFT`, `cursorBefore: false` (`visibleText + cursor`) puts the cursor at Logical End = **Visual Left (typing front)**; NEVER auto-force `cursorBefore: true` for RTL.

### Law 3 — Unified TextDocument Enforcement (Single Source of Truth)
- **NEVER** scatter ad-hoc `doc.direction =` or `doc.fillColor =` overrides across modules.
- ALL `TextDocument` mutations (new layers, LTR/RTL switching, live updates, preset creation) MUST flow through `enforceTextDocumentProperties(textLayer, opts)` and `syncTextColorAnimator(...)` in `host/modules/Utilities.jsx` using `setTextDocumentSafe` (`numKeys > 0` safe).

### Law 4 — Single-Source Controller Registry & Discriminated Schemas
- Adding a new feature controller requires:
  1. Declaring it in `config/controllers/{box,typewriter,motion}.json` (matching discriminated `slider` / `checkbox` / `color` schema in `_schema.json`).
  2. Updating `config/controllers/_registry.json`.
  3. Consuming identical defaults across Host fallback, `js/state/Defaults.js`, and UI panels.
  4. Never recreating retired dead files (`config/defaults.json`, `config/expressions/_registry.json`).

### Law 5 — Single Canonical Physics Kernel
- `host/expressions/shared/easing.js` is the **ONLY** spring/easing solver.
- It MUST remain bit-for-bit synced with `ControllerManager.getEaseValCode()`, `MotionManager.EASE_VAL_CODE`, and `js/ui/PhysicsVisualizer.js`.
- **NEVER** recreate `host/expressions/physics/spring.js` or introduce cosmetic fades that destroy continuous `c = 0` oscillation (`tSettle = Infinity`).

### Law 6 — Exact Integer-Frame Time Engine & Marker Lattice
- **NEVER** use `Math.round(fps)`, centisecond rounding (`Math.round(t * 100) / 100`), or hardcoded `GAP = 0.04`.
- All timing math MUST use `comp.frameDuration`, integer frame index `k`, `TEXTORO.Time` (NDF `:` & SMPTE 12M DF `;`), `txGetCompFrameStep`, and `txSetMarkerSafe`.

### Law 7 — Module Isolation & User Data Protection
- Box operations MUST NOT mutate text content, text color, or Motion controllers.
- Motion `syncMode == 1` is strictly read-only on Typewriter markers.
- **NEVER** store Box metadata in `layer.comment` — use `ADBE Layer Control` (`"Target Text"`).
- Always preserve `dimensionsSeparated`, `Source Text` keyframes, custom non-TEXTORO expressions, and user text color unless `applyTextColor === true`.

### Law 8 — Atomic NTFS Persistence & Input Hardening
- All user JSON persistence MUST use `_atomicWriteJsonFile()` and `_recoverAtomicFile()` in `host/modules/Utilities.jsx`.
- All JSON parsing MUST use `safeJSONParse()` (never raw `JSON.parse` outside `Config.jsx` / `Utilities.jsx`).
- Every `File.encoding = "UTF-8"` assignment MUST precede `.open(...)`.
- Validate preset filenames against traversal, `_index.json`, and Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`).

### Law 9 — 2D & 3D Box Geometry Contract
- Parented Box resets local transforms cleanly at exact `Z = 0`.
- Unparented Box (`parentToText === false`) tracks via `"Target Text"` + `toComp()` (2D) / `toWorld()` (3D) + AE left-handed `R_x·R_y·R_z` orientation extraction (`0.0000 px` verified tolerance).
- Preserve sequential `Path Offset -> Fill Collapse -> Clamped Inside/Center/Outside Stroke Align`.

### Law 10 — MOGRT & Dormant Animator Readiness
- Keep `"Type Blur"` and `"Cursor Blink"` animators present (dormant when off) with `ADBE Text Selector Smoothness = 0` so Essential Graphics / MOGRT toggles work live without CEP.
- All Essential Graphics / MOGRT operations live in `host/modules/MogrtManager.jsx` using verified AE 25.3.2 APIs (`setMotionGraphicsControllerName`, reverse-order `addToMotionGraphicsTemplateAs`, `MarkerValue.protectedRegion`, and Clean Clone `exportAsMotionGraphicsTemplate` with `finally` cleanup).

### Law 11 — Production & Packaging Hygiene
- `DEBUG` MUST remain `false` in `js/core/Config.js` and `host/modules/Config.jsx`.
- Zero unguarded `$.writeln(...)` calls in `host/`.
- Dev/guardian artifacts (`tools/`, `docs/`, `.agents/`, `AGENTS.md`, `README.md`, `.debug`) MUST NEVER enter `dist/TEXTORO/`.

### Law 12 — Mandatory Verification Gate Before Completion
Before marking ANY feature, fix, or refactor complete:
1. Run `powershell -ExecutionPolicy Bypass -File tools/smoke/run-smoke-checks.ps1` (**100% PASS**, including `check-architecture-guardian.js`).
2. For any Host, Expression, Box, Time, Physics, Preset, or Typography change: run `powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1` (**0 failures, 0 expression errors in both `javascript-1.0` & `extendscript`**).
3. Verify clean production staging with `node tools/package-release.js` (and `--require-ae-report` before release).

---

## 3. Expanding TEXTORO Safely

When adding a new feature or subsystem, activate the **`textoro-guardian`** skill (`.agents/skills/textoro-guardian/SKILL.md`) to run a full architectural pre-flight review before writing code.
