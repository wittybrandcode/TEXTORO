#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Production Readiness Gate
 *
 * Verifies production hardening invariants:
 * 1. Zero unguarded $.writeln calls in host/*.jsx (must use _debugLog or CONFIG.DEBUG guard).
 * 2. Zero raw JSON.parse calls in host/modules/*.jsx outside Utilities.jsx / Config.jsx.
 * 3. HostBridge.ALLOWED_HOST_FUNCS excludes dev-only debugExtensionPath and has in-flight read deduplication.
 * 4. SelectionMonitor supports visibilitychange pause, focus/blur backoff, and error backoff.
 * 5. No dead legacy functions (_unusedOldBindSoga / duplicate syncSoga) in SubBar.js.
 * 6. ContextMenu.js, SettingsPanel.js, and MarkersPanel.js avoid dynamic innerHTML interpolation.
 * 7. host/index.jsx fallback VERSION matches manifest ExtensionBundleVersion.
 * 8. Phosphor fonts ship .woff2 only (no .ttf / .woff bloat) and @font-face references woff2 only.
 * 9. CSXS/manifest.xml declares all 4 AE UI icon states (Normal, RollOver, DarkNormal, DarkRollOver)
 *    and every icon file is a valid 23x23 PNG.
 * 10. tools/package-release.js exists and stages a clean production dist/TEXTORO/ bundle.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) walk(abs, out);
        else out.push(abs);
    }
    return out;
}

let fails = 0;
function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        console.log('  PASS: ' + msg);
    }
}

console.log('[SMOKE][prod-ready] Running production readiness gates...');

// 1. Zero unguarded $.writeln in host/*.jsx
const hostJsxFiles = [path.join(ROOT, 'host', 'index.jsx')]
    .concat(walk(path.join(ROOT, 'host', 'modules')).filter((f) => f.endsWith('.jsx')));

const unguardedWritelns = [];
for (const f of hostJsxFiles) {
    const base = path.basename(f);
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    let inDebugLog = false;
    let inIfDebug = false;
    let depth = 0;
    lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (base === 'Utilities.jsx' && /^function _debugLog\s*\(/.test(trimmed)) inDebugLog = true;
        if (inDebugLog) {
            if (trimmed === '}') inDebugLog = false;
            return;
        }
        if (!inIfDebug && /^if\s*\([^)]*DEBUG[^)]*\)\s*\{/.test(trimmed)) {
            inIfDebug = true;
            depth = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
            if (depth <= 0) inIfDebug = false;
            return;
        } else if (inIfDebug) {
            depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
            if (depth <= 0) inIfDebug = false;
            return;
        }
        if (!/^\s*\/\//.test(line) && !/^\s*\*/.test(line) && line.includes('$.writeln(') && !/DEBUG/.test(line)) {
            unguardedWritelns.push(`${base}:${idx + 1}`);
        }
    });
}
assert(unguardedWritelns.length === 0, 'Zero unguarded $.writeln calls in host/ (' + unguardedWritelns.length + ' found' + (unguardedWritelns.length ? ': ' + unguardedWritelns.join(', ') : '') + ')');

// 2. Zero raw JSON.parse outside Utilities.jsx & Config.jsx
const rawJsonParses = [];
for (const f of hostJsxFiles) {
    const base = path.basename(f);
    if (base === 'Utilities.jsx' || base === 'Config.jsx') continue;
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
        if (!/^\s*\/\//.test(line) && !/^\s*\*/.test(line) && /\bJSON\.parse\s*\(/.test(line)) {
            rawJsonParses.push(`${base}:${idx + 1}`);
        }
    });
}
assert(rawJsonParses.length === 0, 'Zero raw JSON.parse calls outside Utilities.jsx/Config.jsx (' + rawJsonParses.length + ' found' + (rawJsonParses.length ? ': ' + rawJsonParses.join(', ') : '') + ')');

// 3. HostBridge hardening & deduplication
const hostBridge = readText('js/core/HostBridge.js');
assert(!hostBridge.includes("'debugExtensionPath'"), 'HostBridge ALLOWED_HOST_FUNCS does not expose debugExtensionPath');
assert(hostBridge.includes('DEDUPE_READ_FUNCS') && hostBridge.includes('inFlightReads'), 'HostBridge deduplicates concurrent idempotent read-only calls');

// 4. SelectionMonitor adaptive lifecycle & backoff
const selMon = readText('js/state/SelectionMonitor.js');
const uiCfg = readText('js/core/Config.js');
assert(selMon.includes('visibilitychange') && selMon.includes('document.hidden'), 'SelectionMonitor pauses polling when panel is hidden');
assert(selMon.includes('consecutiveErrors >= 3') && selMon.includes('SELECTION_BLUR_INTERVAL'), 'SelectionMonitor implements blur slowdown and error backoff');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
const uiCfgStripped = stripComments(uiCfg);
assert(/\bDEBUG\s*:\s*false\b/.test(uiCfgStripped) && !/\bDEBUG\s*:\s*true\b/.test(uiCfgStripped), 'js/core/Config.js has active DEBUG: false');

const hostCfg = readText('host/modules/Config.jsx');
const hostCfgStripped = stripComments(hostCfg);
assert(/\bDEBUG\s*:\s*false\b/.test(hostCfgStripped) && !/\bDEBUG\s*:\s*true\b/.test(hostCfgStripped), 'host/modules/Config.jsx has active DEBUG: false');

// 5. SubBar dead code & retired legacy files stay removed
const subBar = readText('js/ui/SubBar.js');
assert(!subBar.includes('_unusedOldBindSoga') && !/function syncSoga\(/.test(subBar), 'SubBar.js has zero dead _unusedOldBindSoga / duplicate syncSoga code');
for (const retired of ['assets/icon.png', 'js/core/ErrorHandler.js', 'js/legacy/aliases.js', 'host/expressions/typewriter/v1.0/sourceText.js', 'host/expressions/typewriter/v1.3/sourceText.js']) {
    assert(!fs.existsSync(path.join(ROOT, retired)), `Retired dead file stays removed: ${retired}`);
}

// 6. Safe DOM construction in ContextMenu, SettingsPanel, MarkersPanel, MogrtPanel
const ctxMenu = readText('js/ui/ContextMenu.js');
const settingsPanel = readText('js/panels/SettingsPanel.js');
const markersPanel = readText('js/panels/MarkersPanel.js');
const mogrtPanel = readText('js/panels/MogrtPanel.js');
assert(!ctxMenu.includes('.innerHTML'), 'ContextMenu.js avoids innerHTML (uses safe DOM nodes)');
assert(!settingsPanel.includes('.innerHTML'), 'SettingsPanel.js avoids innerHTML (uses safe DOM nodes)');
assert(!markersPanel.includes('tr.innerHTML'), 'MarkersPanel.js builds table rows via safe DOM nodes instead of tr.innerHTML');
assert(!mogrtPanel.includes('.innerHTML'), 'MogrtPanel.js avoids innerHTML (uses safe DOM nodes)');

// 7. host/index.jsx fallback VERSION synced with manifest
const manifest = readText('CSXS/manifest.xml');
const manifestVer = (manifest.match(/ExtensionBundleVersion="([^"]+)"/) || [])[1];
const hostIndex = readText('host/index.jsx');
const hostFallbackVers = [...hostIndex.matchAll(/VERSION:\s*"([^"]+)"/g)].map((m) => m[1]);
assert(
    hostFallbackVers.length >= 2 && hostFallbackVers.every((v) => v === manifestVer),
    `host/index.jsx fallback VERSIONs [${hostFallbackVers.join(', ')}] match manifest ${manifestVer}`
);

// 8. Phosphor fonts ship bold woff2 only (zero .ttf / .woff / unused regular weight bloat)
const phosphorFiles = walk(path.join(ROOT, 'css', 'phosphor')).map((p) => path.relative(ROOT, p).replace(/\\/g, '/'));
const legacyFonts = phosphorFiles.filter((f) => /\.(ttf|woff)$/i.test(f));
const woff2Fonts = phosphorFiles.filter((f) => /\.woff2$/i.test(f));
const regularFiles = phosphorFiles.filter((f) => /(^|\/)regular\//i.test(f));
assert(legacyFonts.length === 0 && regularFiles.length === 0 && woff2Fonts.length === 1, 'Phosphor ships 1 bold .woff2 font only (0 .ttf/.woff/regular bloat)');
const phBoldCss = readText('css/phosphor/bold/style.css');
assert(!phBoldCss.includes('.ttf') && !phBoldCss.includes('.woff"'), 'Phosphor @font-face declarations reference .woff2 only');

// 9. CSXS/manifest.xml 4-state icons all exist and are valid 23x23 PNGs
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const requiredIconTypes = ['Normal', 'RollOver', 'DarkNormal', 'DarkRollOver'];
for (const iconType of requiredIconTypes) {
    const m = manifest.match(new RegExp(`<Icon\\s+Type="${iconType}">([^<]+)</Icon>`));
    assert(Boolean(m), `manifest.xml declares <Icon Type="${iconType}">`);
    if (m) {
        const relIcon = m[1].trim().replace(/^\.\//, '');
        const absIcon = path.join(ROOT, relIcon);
        const exists = fs.existsSync(absIcon);
        let valid23 = false;
        if (exists) {
            const buf = fs.readFileSync(absIcon);
            valid23 = buf.length >= 24 && buf.slice(0, 8).equals(PNG_SIG) && buf.readUInt32BE(16) === 23 && buf.readUInt32BE(20) === 23;
        }
        assert(valid23, `${relIcon} exists and is a valid 23x23 PNG`);
    }
}

// 10. Production release packager builds dist/TEXTORO/ cleanly and strips dead/dev files
const cp = require('child_process');
const pkgScript = path.join(ROOT, 'tools', 'package-release.js');
assert(fs.existsSync(pkgScript), 'tools/package-release.js production bundler exists');
let pkgOk = false;
try {
    cp.execFileSync(process.execPath, [pkgScript, '--skip-css'], { cwd: ROOT, stdio: 'pipe' });
    pkgOk = true;
} catch (_ePkg) {
    pkgOk = false;
}
const stageDir = path.join(ROOT, 'dist', 'TEXTORO');
assert(pkgOk && fs.existsSync(path.join(stageDir, 'CSXS', 'manifest.xml')) && fs.existsSync(path.join(stageDir, 'index.html')), 'package-release.js --skip-css stages dist/TEXTORO/ cleanly');
for (const forbidden of ['.debug', 'tools', 'docs', 'assets/icon.png', 'config/defaults.json', 'config/expressions/_registry.json', 'config/i18n/en.json', 'js/core/I18n.js', 'host/expressions/physics/spring.js']) {
    assert(!fs.existsSync(path.join(stageDir, forbidden)), `dist/TEXTORO/ excludes "${forbidden}"`);
}
const stagedIndexHtml = fs.readFileSync(path.join(stageDir, 'index.html'), 'utf8');
const missingStagedAssets = [];
for (const m of stagedIndexHtml.matchAll(/<(?:script[^>]+src|link[^>]+href)="([^"]+)"/gi)) {
    const rawRef = m[1].trim().split('?')[0].split('#')[0];
    if (!rawRef || /^(?:https?:|data:|mailto:)/i.test(rawRef)) continue;
    const relRef = rawRef.replace(/^\.\//, '');
    if (!fs.existsSync(path.join(stageDir, relRef))) missingStagedAssets.push(relRef);
}
assert(missingStagedAssets.length === 0, 'dist/TEXTORO/index.html has zero missing local script/link assets (' + (missingStagedAssets.join(', ') || 'clean') + ')');

// 11. Main tab tooltips & SubBar dead-ID hygiene
const indexHtml = readText('index.html');
const tabMatches = [...indexHtml.matchAll(/<button[^>]*class="[^"]*\bstudio-tab-btn\b[^"]*"[^>]*>/g)];
assert(tabMatches.length === 8, 'index.html declares 8 main studio tab buttons');
assert(tabMatches.every((m) => /\btitle="[^"]+"/.test(m[0])), 'All 8 main studio tabs have explicit title tooltip attributes');
for (const deadId of ['motionLibraryInBtn', 'motionArenaInBtn', 'motionLibraryOutBtn', 'motionArenaOutBtn', 'settingsResetBtn']) {
    assert(!subBar.includes(deadId), `SubBar.js does not reference non-existent DOM ID "${deadId}"`);
}

if (fails > 0) {
    console.error('[SMOKE][prod-ready] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][prod-ready] ALL PASSED.');
