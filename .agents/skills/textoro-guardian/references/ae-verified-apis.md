# Verified Adobe After Effects 25.3.2 APIs & Banned Traps

Every entry below was live-verified against Adobe After Effects 25.3.2 (`javascript-1.0` & `extendscript` engines).

## 1. Banned / Hallucinated APIs vs. Verified Replacements

| Banned (Broken / Null in AE) | Verified Replacement | Notes |
| :--- | :--- | :--- |
| `Direction.RIGHT_TO_LEFT` / `LEFT_TO_RIGHT` | `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`) / `DIRECTION_LEFT_TO_RIGHT` (`10212`) | `Direction` enum does not exist in ExtendScript |
| `"ADBE Text Range Smoothness"` | `"ADBE Text Selector Smoothness"` | Required (`0`) for crisp Type Blur & Cursor Blink animators |
| `"ADBE Text Range Amount"` | `"ADBE Text Selector Max Amount"` | Controls Range Selector max intensity |
| `content("Rect").content("Path")` | `content("Box").content("Fill").content("Path")` | Actual TEXTORO Box shape hierarchy |
| `thisLayer.threeDLayer` (in expressions) | `(value.length > 2)` | Fails under Legacy `extendscript` expression engine |
| `setMotionGraphicsTemplateControllerName` | `setMotionGraphicsControllerName` | Verified AE 25.3.2 Essential Graphics rename API |
| Bare `textProp.valueAtTime(t, true)` (expr ON) | `readPreExpressionTextDoc(textProp, sampleT)` | AE ignores `preExpression=true` when expr returns `TextStyle` (`style.setText`), leaking `"\|"` |
| `app.executeCommand(16)` inside `-noui` | Never call in `-noui` headless scripts | Native AE crash in `-noui` mode |

## 2. Verified Arabic RTL & Universal Type Engine Truths

- **Engine:** `ComposerEngine.UNIVERSAL_TYPE_ENGINE` (`10413`) is required for proper Arabic shaping & BiDi.
- **Logical-Start Justification:** Under `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`), `ParagraphJustification.LEFT_JUSTIFY` (`7413`) anchors visually at the **Right Edge** (`sourceRect.right ≈ 0`, growing Right → Left). `RIGHT_JUSTIFY` (`7414`) anchors visually Left!
- **Logical-End Cursor:** Under RTL, `cursorBefore: false` (`visibleText + cursor`) places the cursor at the visual Left typing front. Never auto-force `cursorBefore: true` for Arabic.

## 3. Verified MOGRT / Essential Graphics APIs (AE 25.3.2)

- **Add Property to EGP:** `prop.addToMotionGraphicsTemplateAs(comp, label)` — AE prepends at top of EGP list, so push in **reverse order** to match UI list order.
- **Protected Regions:** Set `mv.protectedRegion = true` on `comp.markerProperty` (`Intro`: `0s`..`inEnd`, `Outro`: `outStart`..`comp.duration`).
- **Zero-Stale Clean Clone Export:** Duplicate target comp, rebuild EGP cleanly in the clone, export via `cloneComp.exportAsMotionGraphicsTemplate(true, filePath)`, and ALWAYS remove the clone in `finally`. (Note: in `-noui` mode, `exportAsMotionGraphicsTemplate` returns `true` with `0` bytes because thumbnail rendering requires UI.)
- **Line Spacing (`setAutoLeading`):** In `sourceText.js`, apply `style.setAutoLeading(false).setLeading(ls)` whenever Line Spacing slider `> 0`.
