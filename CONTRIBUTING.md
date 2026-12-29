# Contributing to TEXTORO

Thank you for contributing to **TEXTORO**! This guide covers local setup, architecture rules, and the verification gates every Pull Request must pass.

## Requirements

- **Node.js 20+** (zero npm runtime dependencies — all build & smoke tools use Node built-ins)
- **Adobe After Effects 2020 (v17.0) or later** for live CEP testing and runtime verification

## Local Development Setup

1. Clone or symlink this repository into your Adobe CEP extensions directory:
   - **Windows:** `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO`
   - **macOS:** `/Library/Application Support/Adobe/CEP/extensions/TEXTORO`
2. Enable Adobe CEP `PlayerDebugMode` (see `README.md`).
3. Optional: enable the included git pre-commit hook:
   ```bash
   git config core.hooksPath .githooks
   ```

## Architecture Rules

Before making changes, review [AGENTS.md](AGENTS.md) (and scoped `AGENTS.md` files in `host/`, `host/expressions/`, `js/`, and `config/`). Key invariants:

- **ExtendScript & Expressions (`host/`):** Strict ES3 syntax (`var`, `function() {}`, no arrow functions, no template literals, no trailing commas) so both `javascript-1.0` and legacy `extendscript` engines run cleanly.
- **Modular CSS (`css/src/`):** Never edit compiled `css/style.css` directly — edit `css/src/*.css` and run `node tools/build-css.js`.
- **Single Source of Truth (`config/controllers/`):** After modifying controller definitions, regenerate UI contracts via `node tools/gen-contracts.js`.
- **Phosphor Icons:** Only use icons included in the bundled 136-icon subset (`css/phosphor/bold/style.css`). Run `node tools/smoke/check-phosphor-icons.js --list` to browse available icons.
- **Production Flags:** Keep `DEBUG: false` in both `js/core/Config.js` and `host/modules/Config.jsx`.

## Verification Commands

Run these checks before opening a Pull Request:

```bash
# 1. Full cross-platform smoke & drift suite (35 checks)
node tools/run-smoke.js

# 2. Headless Chrome UI E2E audit (requires Chrome/Edge installed)
node tools/ui-e2e/chrome-e2e-audit.js

# 3. Real After Effects dual-engine runtime harness (Windows with AE installed)
powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1

# 4. Production release staging & gate check
node tools/package-release.js
```

## Pull Request Checklist

- [ ] `node tools/run-smoke.js` passes all checks (`0` failures)
- [ ] New fixes include a behavioral regression test under `tools/smoke/` (and `tools/ae-harness/ae-test-suite.jsx` for AE runtime changes)
- [ ] No temporary, backup, or `.debug` files included in the commit
