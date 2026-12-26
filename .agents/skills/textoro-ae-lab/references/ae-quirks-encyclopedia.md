# After Effects 25.3.2 Production Quirks Encyclopedia (TEXTORO)

Hard-won lessons discovered and proven inside real Adobe After Effects 25.3.2x2. Never repeat these traps:

## 1. `TextDocument` `valueAtTime(t, true)` Cursor-Leak Bug
- **Symptom:** Repeatedly changing Font Size (`#numFontSize`) accumulates trailing cursors (`"Unleash the Text|||||||"`).
- **Root Cause:** When `sourceText.js` returns `style.setFontSize(...).setText(outText)`, AE ignores `preExpression = true` on `textProp.valueAtTime(t, true)` while `textProp.expressionEnabled === true`, returning the evaluated post-expression text (with `"|"`).
- **Permanent Fix:** ALWAYS read raw `TextDocument` through `readPreExpressionTextDoc(textProp, sampleT)` in `host/modules/Utilities.jsx` (temporarily disables `expressionEnabled` inside `try/finally`), and perform mutations through `enforceTextDocumentProperties()`.

## 2. Arabic RTL Anchor & Cursor Polarity Inversion
- Under `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`) + `ComposerEngine.UNIVERSAL_TYPE_ENGINE` (`10413`):
  - `ParagraphJustification.LEFT_JUSTIFY` (`7413`) = **Logical Start = Visual Right-Aligned** (`sourceRect.right ≈ 0`).
  - `cursorBefore: false` (`visibleText + cursor`) = **Logical End = Visual Left (typing front)**.
  - NEVER invert these for Arabic!

## 3. Hold Cursor Architecture (No Box Width Jitter)
- Removing `"|"` from `Source Text` during Hold causes Box width to snap inward at `IN_END` and outward at `OUT_START`, and causes `range.js` to select the last real letter!
- Keeping `"|"` controlled by `Cursor Blink` animator (`blink.js` returning `0%` opacity when `Blink In Hold == 0` during Hold) gives clean invisibility with zero geometry jump.

## 4. `-noui` Headless Harness Gotchas
- **NEVER call `app.executeCommand(16)`** inside `-noui` (native AE crash).
- `exportAsMotionGraphicsTemplate()` returns `true` with `0` bytes in `-noui` because Essential Graphics thumbnail rendering is disabled without UI.
- Always run AE validation with `-m -noui -r` (isolated instance) so the user's open AE project is untouched.

## 5. Dual-Engine Expression Traps (`javascript-1.0` vs Legacy `extendscript`)
- `thisLayer.threeDLayer` throws in `extendscript` → use `(value.length > 2)`.
- `content("Rect")` fails → use `content("Box").content("Fill").content("Path")`.
- Any trailing comma or ES6 syntax breaks Legacy `extendscript` immediately.

## 6. Clean Clone Parented Box Reset Trap
- Duplicating a comp containing a parented Box must preserve local `[0, 0]` position (never collapse to `[-960, -540]`). Verified by AE Harness test `P0-1`.
