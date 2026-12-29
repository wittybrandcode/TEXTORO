#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — Atomic 16-Source Version Bumper
 * Updates every version source checked by `tools/smoke/check-version-consistency.js`
 * and `check-production-readiness.js`, then verifies 100% consistency.
 *
 * Usage:
 *   node bump-version.js 1.2.0 --dry-run
 *   node bump-version.js 1.2.0
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const nextVer = argv.find((a) => !a.startsWith('--'));

if (!nextVer || !/^\d+\.\d+\.\d+$/.test(nextVer)) {
    console.error('Usage: node bump-version.js <MAJOR.MINOR.PATCH> [--dry-run]');
    process.exit(1);
}

const TARGETS = [
    {
        rel: 'CSXS/manifest.xml',
        transform: (s) => s
            .replace(/ExtensionBundleVersion="[^"]+"/, `ExtensionBundleVersion="${nextVer}"`)
            .replace(/(<Extension\s+Id="[^"]+"\s+Version=")[^"]+"/, `$1${nextVer}"`)
    },
    {
        rel: 'js/core/Config.js',
        transform: (s) => s.replace(/VERSION:\s*'[^']+'/, `VERSION: '${nextVer}'`)
    },
    {
        rel: 'host/modules/Config.jsx',
        transform: (s) => s
            .replace(/VERSION:\s*"[^"]+"/, `VERSION: "${nextVer}"`)
            .replace(/CONFIG_MODULE_VERSION\s*=\s*"[^"]+"/, `CONFIG_MODULE_VERSION = "${nextVer}"`)
    },
    {
        rel: 'host/index.jsx',
        transform: (s) => s
            .replace(/v[\d.]+(\s*-\s*Modular Architecture)/, `v${nextVer}$1`)
            .replace(/VERSION:\s*"[\d.]+"/g, `VERSION: "${nextVer}"`)
    },
    {
        rel: 'index.html',
        transform: (s) => s
            .replace(/((?:src|href)="(?:js\/[^"]*|css\/style\.css|host\/expressions\/shared\/easing\.js)\?v=)[\d.]+(")/g, `$1${nextVer}$2`)
            .replace(/(id="verBadge"[^>]*>)v[^<]+(<)/, `$1v${nextVer}$2`)
            .replace(/(id="aboutVersion"[^>]*>)v[^<]+(<)/, `$1v${nextVer}$2`)
    },
    {
        rel: 'js/main-entry.js',
        transform: (s) => s.replace(/(@version\s+)[\d.]+/, `$1${nextVer}`)
    },
    {
        rel: 'js/core/HostBridge.js',
        transform: (s) => s.replace(/(bridgeBuild\s*=\s*['"])[\d.]+(['"])/, `$1${nextVer}$2`)
    },
    {
        rel: 'config/controllers/_registry.json',
        transform: (s) => s.replace(/("version"\s*:\s*")[^"]+(")/, `$1${nextVer}$2`)
    },
    {
        rel: 'tools/build-css.js',
        transform: (s) => s.replace(/(@version\s+)[\d.]+/, `$1${nextVer}`)
    },
    {
        rel: 'tools/gen-contracts.js',
        transform: (s) => s.replace(/(@version\s+)[\d.]+/, `$1${nextVer}`)
    },
    {
        rel: 'README.md',
        transform: (s) => s.replace(/(badge\/Version-)[\d.]+(-)/, `$1${nextVer}$2`)
    },
    {
        rel: 'README.ar.md',
        transform: (s) => s.replace(/(badge\/[^/\s]+-)[\d.]+(-10b981)/, `$1${nextVer}$2`)
    }
];

let changed = 0;
for (const t of TARGETS) {
    const abs = path.join(ROOT, t.rel);
    const before = fs.readFileSync(abs, 'utf8');
    const after = t.transform(before);
    const didChange = before !== after;
    if (didChange) changed++;
    console.log(`  ${didChange ? (dryRun ? '[WOULD UPDATE]' : '[UPDATED]     ') : '[UNCHANGED]   '} ${t.rel}`);
    if (didChange && !dryRun) {
        fs.writeFileSync(abs, after, 'utf8');
    }
}

if (dryRun) {
    console.log(`[BUMP-VERSION] Dry-run complete (${changed}/${TARGETS.length} files would change to ${nextVer}).`);
    process.exit(0);
}

const check = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'smoke', 'check-version-consistency.js')], {
    cwd: ROOT,
    stdio: 'inherit'
});
process.exit(check.status || 0);
