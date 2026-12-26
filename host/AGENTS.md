---
description: Scoped ExtendScript Host rules for TEXTORO host/modules/*.jsx and host/index.jsx.
---

# TEXTORO Host ExtendScript Rules (`host/`)

1. **Strict ES3 Only:** Only `var`, `function() {}`, `+` string concat, and manual `for` loops. Never use `const`, `let`, `=>`, `class`, template literals, trailing commas, `Object.keys`, `.map/.filter/.forEach`, `Intl.Segmenter`, or `codePointAt`.
2. **Safe Pre-Expression Text Reads (Cursor-Leak Prevention):** NEVER call bare `textProp.valueAtTime(t, true)` while `expressionEnabled === true` (AE 2020–2025 ignores `preExpression=true` when the expression returns a `TextStyle`, baking `"|"` into raw `Source Text`). ALWAYS use `readPreExpressionTextDoc(textProp, sampleT)` and `enforceTextDocumentProperties(layer, opts)` in `host/modules/Utilities.jsx`.
3. **Undo & Locked Layer Safety:** Wrap every mutating host entry point in `withUndoGroup(label, fn)` and guard locked layers before writing.
4. **Exact Timing & Markers:** Never hardcode `GAP = 0.04` or `Math.round(fps)`. Use `comp.frameDuration`, `txGetCompFrameStep(comp)`, and `txSetMarkerSafe(...)`.
5. **Atomic NTFS I/O & Encoding:** Always assign `f.encoding = "UTF-8"` BEFORE `f.open(...)`. Use `_atomicWriteJsonFile()` / `_recoverAtomicFile()` and `safeJSONParse()` (never raw `JSON.parse` outside `Config.jsx` / `Utilities.jsx`).
6. **Verified AE 25.3.2 APIs:**
   - Direction: `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` (`10213`) / `DIRECTION_LEFT_TO_RIGHT` (`10212`) + `ComposerEngine.UNIVERSAL_TYPE_ENGINE` (`10413`).
   - RTL Anchor: Under `DIRECTION_RIGHT_TO_LEFT`, `ParagraphJustification.LEFT_JUSTIFY` (`7413`) = visually Right-Aligned (logical start).
   - Animators: `"ADBE Text Selector Smoothness"` & `"ADBE Text Selector Max Amount"`.
   - MOGRT: `setMotionGraphicsControllerName` (never `setMotionGraphicsTemplateControllerName`); never call `app.executeCommand(16)` inside `-noui`.
7. **Zero Production Noise:** Keep `CONFIG.DEBUG = false` and zero unguarded `$.writeln(...)` calls. Every public host function called from UI MUST be allowlisted in `js/core/HostBridge.js`.
