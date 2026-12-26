---
description: Scoped CEP Frontend UI & JS rules for TEXTORO js/**/*.js and index.html.
---

# TEXTORO CEP Frontend Rules (`js/`)

1. **Host IPC Contract:** Route ALL ExtendScript calls through `TEXTORO.HostBridge.run(fn, args, cb)` and ensure every new host function is registered in `ALLOWED_HOST_FUNCS` inside `js/core/HostBridge.js`. Keep `DEBUG: false` in `js/core/Config.js`.
2. **Safe DOM Construction:** Never inject preset names, layer names, or user text via `.innerHTML`. Use `document.createElement` + `textContent`.
3. **Industrial Slate Studio UI & SubBar Philosophy:**
   - Compact boolean mode toggles belong as square icon buttons (`26x26`) in the tab's top `.panel-subbar` with descriptive `title` tooltips (backed by `.sr-only-controls` checkboxes) — NOT bulky text banners inside cards.
   - Maintain **WCAG AAA contrast (`>= 7.0:1`)** using `--accent-ink: #07140f` on emerald `#10b981` active states.
   - Zero horizontal overflow at **`280px`, `340px`, and `460px`** panel widths.
4. **Trimmed Phosphor Icons (128 Subset):** ONLY use `ph-*` icon classes present in `css/phosphor/bold/style.css`. Verify with `node tools/smoke/check-phosphor-icons.js` (or `textoro_list_phosphor_icons` MCP tool).
5. **CSS & Contracts Discipline:** Never edit `css/style.css` directly (edit `css/src/` → `node tools/build-css.js`). Keep UI bounds synced with `js/state/ControllerContracts.js` (`node tools/gen-contracts.js`) and `js/state/Defaults.js`.
6. **Exact Frame-Rate Math:** Never call `Math.round(fps)` in `js/time/TimeUtils.js` or `js/main-entry.js`. Use `TEXTORO.Time.setCompTiming()` with `comp.frameDuration`.
7. **Verification:** Run `node tools/ui-e2e/chrome-e2e-audit.js` after any UI/CSS/SubBar/Modal edit.
