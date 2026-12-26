---
name: textoro-ui-studio
description: >-
  TEXTORO Industrial Slate Studio UI, SubBar icon design, WCAG AAA contrast,
  trimmed 128-icon Phosphor-Bold font verification, and Headless Chrome CDP E2E
  auditing (`280px/340px/460px`). Activate whenever modifying index.html, css/src/,
  SubBar, panels, modals, or responsive layout.
---

# TEXTORO UI Studio & Chrome CDP E2E Skill

Follow TEXTORO's Industrial Slate Studio design system whenever creating or modifying UI controls.

## 1. Design Language Laws

- **Top SubBar First (`.panel-subbar`):** Place compact boolean mode toggles as `26x26` square icon buttons (`.subbar-btn.square-icon-btn`) in the tab's top SubBar with clear `title` tooltips, backed by hidden `<input type="checkbox">` elements inside `.sr-only-controls`. Avoid bulky text banners inside collapsible cards.
- **Modular CSS Only:** Edit files under `css/src/` (`01-base`, `02-components`, `03-panels`). NEVER edit compiled `css/style.css` directly — `PostToolUse` auto-rebuilds it (or run `node tools/build-css.js`).
- **Trimmed 128-Icon Phosphor-Bold Allowlist:** Only use `ph-*` icons bundled in `css/phosphor/bold/style.css`. List available icons or validate usage:
  ```powershell
  node tools/smoke/check-phosphor-icons.js --list
  node tools/smoke/check-phosphor-icons.js
  ```
- **WCAG AAA Active Contrast:** Active emerald controls (`#10b981`) MUST use `--accent-ink: #07140f` (verified `7.42:1 >= 7.0:1`).
- **Narrow Panel Budget (`280px`):** Every panel, chip strip, and tooltip must fit cleanly at `280px`, `340px`, and `460px` with `0` horizontal overflow and `0` console errors.
- **Safe DOM:** Never pass preset names, layer names, or user input into `.innerHTML`. Use `createElement` + `textContent`.

## 2. Mandatory Real Browser Verification (Gate 3)

Run the headless Chrome CDP E2E suite after every UI, CSS, SubBar, or Modal change (or call MCP tool `textoro_run_ui_e2e`):

```powershell
node tools/ui-e2e/chrome-e2e-audit.js
```

When adding a new interactive UI control, add a targeted regression assertion to `tools/ui-e2e/chrome-e2e-audit.js`.
