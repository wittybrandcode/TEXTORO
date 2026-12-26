---
name: textoro-preset-mogrt
description: >-
  TEXTORO Preset authoring (schema v2, strict module isolation, LTR + Arabic RTL
  WYSIWYG parity) and MOGRT v3 Essential Graphics Builder (Clean Clone, Protected
  Regions, Font Audit, Dormant Animators). Activate when adding/editing presets,
  PresetManager.jsx, ImportExport.jsx, or MogrtManager.jsx.
---

# TEXTORO Presets & MOGRT v3 Engineering Skill

## 1. Built-In & User Preset Contracts (`config/presets/`, `PresetManager.jsx`)

- **Schema v2 Strictness:** Every serialized preset field MUST exist in `config/presets/_schema.json` and pass `node tools/smoke/check-preset-parity.js`.
- **Strict Module Isolation:**
  - `box` presets MUST NOT alter text content, text color, typewriter markers, or motion controllers.
  - `type` presets MUST keep `applyTextColor` opt-in (`false` unless explicitly requested) and preserve custom non-TEXTORO expressions and `Source Text` keyframes.
  - `motion` presets with `syncMode == 1` are strictly read-only on Typewriter markers and preserve `dimensionsSeparated`.
- **Bilingual WYSIWYG Parity (LTR & Arabic RTL):**
  - Applying any preset with `preferredDirection: 'rtl'` routes through `enforceTextDocumentProperties()` → `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` + `ComposerEngine.UNIVERSAL_TYPE_ENGINE` + `ParagraphJustification.LEFT_JUSTIFY` (right-anchored) + `cursorBefore: false` (logical-end left typing front).
- **Atomic NTFS I/O:** All user preset writes/renames MUST use `_atomicWriteJsonFile()` / `_recoverAtomicFile()` and validate filenames against traversal, `_index.json`, and Windows reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`).

## 2. MOGRT v3 Essential Graphics Contracts (`MogrtManager.jsx`)

- **Dormant Animators:** Keep `"Type Blur"` and `"Cursor Blink"` animators present (with `"ADBE Text Selector Smoothness" = 0`) so Premiere Pro / MOGRT toggles work live without CEP.
- **Reverse-Order EGP Push:** `addToMotionGraphicsTemplateAs()` prepends to Essential Graphics; push properties in reverse order so Premiere displays them in exact UI order.
- **Zero-Stale Clean Clone Export:** Duplicate target comp, rebuild EGP cleanly in the clone (verifying parented Box local `[0, 0]` stays intact), export via `exportAsMotionGraphicsTemplate()`, and ALWAYS delete the clone in `finally`.
- **Broadcast Protected Regions & Font Audit:** Anchor Intro (`0s`..`inEnd`) and Outro (`outStart`..`comp.duration`) with `MarkerValue.protectedRegion = true`; inspect layer fonts using `readPreExpressionTextDoc()`.

## 3. Verification Commands

```powershell
node tools/smoke/check-preset-parity.js
node tools/smoke/check-preset-module-isolation.js
node tools/smoke/check-preset-security.js
node tools/smoke/check-mogrt-system.js
```
