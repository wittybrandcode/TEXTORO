---
description: Scoped After Effects Expression rules for TEXTORO host/expressions/**/*.js (Dual Engine).
---

# TEXTORO Expressions Rules (`host/expressions/`)

1. **Dual-Engine ES3 Purity:** Every expression MUST run with **0 errors** under BOTH `javascript-1.0` AND legacy `extendscript` engines in After Effects.
2. **Banned Expression APIs:**
   - NEVER use `thisLayer.threeDLayer` (fails in ExtendScript engine) — use `(value.length > 2)`.
   - NEVER use `content("Rect")` — use `content("Box").content("Fill").content("Path")`.
   - NEVER use ES5+/ES6 syntax (`const`, `let`, `=>`, template literals, trailing commas, `String.fromCodePoint`).
3. **Canonical Physics:** `host/expressions/shared/easing.js` is the ONLY spring/easing kernel (`solveSpring`, `solveSettlingTime`, `easeVal`). Preserve true continuous oscillation when damping `c === 0` (`tSettle = Infinity`, no cosmetic fades).
4. **Box Geometry & Smart Full-Round:**
   - Maintain sequential `Path Offset -> Fill Collapse -> Clamped Inside/Center/Outside Stroke Align`.
   - Smart Full-Round (`Corner Full Round == 1`) dynamically computes `Math.min(totalW, totalH) / 2` in both Simple Box (`roundness.js`) and 4-Corners Bezier (`path4corners.js` / `strokePath.js`).
   - Unparented Box reads `"Target Text"` Layer Control and transforms via `toComp()` (2D) / `toWorld()` (3D).
5. **Hold Cursor & Type Blur:**
   - `cursor/v1.0/blink.js` controls Hold visibility (`Blink In Hold == 0` → `0%` opacity during Hold without mutating `Source Text` length so Box width never jumps).
   - Never modify `sourceText.js` without verifying UTF-16 grapheme integrity (Arabic Tashkeel, ZWJ, Emoji) and `style.setFontSize(...).setText(...)` safety.
6. **Verify Before AE:** Run `node .agents/skills/textoro-ae-lab/scripts/eval-expression-vm.js` or `node tools/run-smoke.js`, then verify in real AE 25.3.2 (`tools/ae-harness/run-ae-validation.ps1`).
