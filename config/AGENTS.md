---
description: Scoped Configuration, Controller Registry & Preset rules for TEXTORO config/**/*.json.
---

# TEXTORO Configuration & Presets Rules (`config/`)

1. **Single Source of Truth (`config/controllers/`):**
   - Every AE Effect Control MUST be defined in `box.json`, `typewriter.json`, or `motion.json` matching the discriminated `_schema.json` (`slider` / `checkbox` / `color`) and registered in `_registry.json`.
   - After ANY edit under `config/controllers/`, immediately run `node tools/gen-contracts.js` to keep `js/state/ControllerContracts.js` synchronized (zero drift).
   - Never recreate retired dead files (`config/defaults.json`, `config/expressions/_registry.json`).
2. **Preset Schema v2 & Strict Module Isolation (`config/presets/`):**
   - Built-in presets MUST conform to `config/presets/_schema.json`.
   - `box` presets MUST NEVER alter user text, text color, typewriter markers, or motion controllers.
   - `type` presets MUST keep `applyTextColor` opt-in so user text colors are protected by default.
   - Support seamless LTR + Arabic RTL preview parity (`preferredDirection: 'rtl'`) without hardcoding broken LTR-only alignment.
3. **Version Sync:** `_registry.json`'s `"version"` MUST always equal `CSXS/manifest.xml` (`ExtensionBundleVersion`). Use `node .agents/skills/textoro-release-commander/scripts/bump-version.js <ver>` when bumping versions.
