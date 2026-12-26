---
name: textoro-release-commander
description: >-
  TEXTORO Release Commander for atomic 16-source version bumps, 4-Gate production
  validation (Smoke, AE 25.3.2, Chrome E2E, Packaging), release hygiene, and ZXP
  signing prep. Activate before releasing a new version, bumping version numbers,
  or staging a production distribution bundle.
---

# TEXTORO Release Commander Runbook

## Step 1 — Atomic Version Bump (When Incrementing Version)

Never hand-edit versions across 16 scattered files. Preview first with `--dry-run`, then apply atomically:

```powershell
node .agents/skills/textoro-release-commander/scripts/bump-version.js 1.2.0 --dry-run
node .agents/skills/textoro-release-commander/scripts/bump-version.js 1.2.0
```

This updates all 16 SSOT version locations (`CSXS/manifest.xml`, `js/core/Config.js`, `host/modules/Config.jsx`, `host/index.jsx`, `index.html`, `js/main-entry.js`, `js/core/HostBridge.js`, `config/controllers/_registry.json`, `tools/build-css.js`, `tools/gen-contracts.js`, `README.md`, `README.ar.md`) and validates via `check-version-consistency.js`.

## Step 2 — Execute All 4 Mandatory Release Gates

1. **Gate 1 — Cross-Platform Smoke & Drift Suite:**
   ```powershell
   node tools/run-smoke.js
   ```
2. **Gate 2 — Real Adobe After Effects 25.3.2 Dual-Engine Suite:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1
   ```
   *(Required after the final commit/edit so `ae-validation-report.json` matches current HEAD.)*
3. **Gate 3 — Headless Chrome CDP UI E2E Audit (`280px/340px/460px`):**
   ```powershell
   node tools/ui-e2e/chrome-e2e-audit.js
   ```
4. **Gate 4 — Strict Production Staging Bundle:**
   ```powershell
   node tools/package-release.js --require-ae-report
   ```
   Verifies `DEBUG=false`, `0` dev/guardian/markdown artifacts in `dist/TEXTORO/`, SHA-matched AE report, and zero missing local assets.

## Step 3 — ZXP Signing (Optional Distribution Step)

```powershell
ZXPSignCmd -sign "dist/TEXTORO" "dist/TEXTORO-v<VERSION>.zxp" "<cert.p12>" "<password>" -tsa http://timestamp.digicert.com
```
