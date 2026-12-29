#!/usr/bin/env node
/**
 * TEXTORO - Production Release Packager
 * Builds a clean, production-only staging bundle in dist/TEXTORO/
 * ready for Adobe ZXPSignCmd signing or direct distribution.
 *
 * Usage:
 *   node tools/package-release.js                     # Build dist/TEXTORO/ + verify gates
 *   node tools/package-release.js --clean             # Clean dist/ only
 *   node tools/package-release.js --skip-css          # Skip rebuilding css/style.css
 *   node tools/package-release.js --require-ae-report # Require fresh SHA-matched AE runtime report
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST_ROOT = path.join(ROOT, 'dist');
const STAGE_DIR = path.join(DIST_ROOT, 'TEXTORO');

const args = new Set(process.argv.slice(2));

function rmDirRecursive(target) {
    if (!fs.existsSync(target)) return;
    fs.rmSync(target, { recursive: true, force: true });
}

function ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
}

function walkFiles(dir, relBase = '') {
    let out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            out = out.concat(walkFiles(abs, rel));
        } else {
            out.push({ abs, rel, size: fs.statSync(abs).size });
        }
    }
    return out;
}

// Explicit production allowlist — dev tools, docs, .debug, css/modules, .git, *.md, and dead unused files are NEVER copied.
const UNUSED_DEAD_REL_PATHS = new Set([
    'assets/icon.png',
    'config/defaults.json',
    'config/expressions/_registry.json',
    'config/i18n/en.json',
    'js/core/I18n.js',
    'host/expressions/physics/spring.js'
]);

const COPY_SPEC = [
    { type: 'file', rel: 'index.html' },
    { type: 'file', rel: 'LICENSE' },
    { type: 'dir', rel: 'CSXS' },
    { type: 'dir', rel: 'assets', filter: (rel) => !UNUSED_DEAD_REL_PATHS.has(rel) && !/^assets\/readme-/i.test(rel) },
    { type: 'dir', rel: 'config', filter: (rel) => !/(^|\/)_.*schema\.json$/i.test(rel) && !UNUSED_DEAD_REL_PATHS.has(rel) },
    { type: 'file', rel: 'css/style.css' },
    { type: 'dir', rel: 'css/phosphor/bold', filter: (rel) => /\.(css|woff2)$/i.test(rel) },
    { type: 'dir', rel: 'host', filter: (rel) => !UNUSED_DEAD_REL_PATHS.has(rel) },
    { type: 'dir', rel: 'js', filter: (rel) => !UNUSED_DEAD_REL_PATHS.has(rel) }
];

const FORBIDDEN_PATTERNS = [
    /(^|\/)\.debug$/i,
    /(^|\/)\.git(\/|$)/i,
    /(^|\/)\.githooks(\/|$)/i,
    /(^|\/)\.agents(\/|$)/i,
    /(^|\/)tools(\/|$)/i,
    /(^|\/)docs(\/|$)/i,
    /(^|\/)css\/(modules|src)(\/|$)/i,
    /(^|\/)css\/phosphor\/regular(\/|$)/i,
    /(^|\/)_.*schema\.json$/i,
    /(^|\/)assets\/readme-/i,
    /\.md$/i,
    /\.(ttf|woff)$/i,
    /\.bak-/i,
    /\.log$/i
];

if (args.has('--clean')) {
    rmDirRecursive(DIST_ROOT);
    console.log('[PACKAGE] Cleaned dist/');
    process.exit(0);
}

// 1. Rebuild modular CSS bundle unless skipped
if (!args.has('--skip-css')) {
    console.log('[PACKAGE] Building modular CSS...');
    cp.execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-css.js')], {
        cwd: ROOT,
        stdio: 'inherit'
    });
}

// 2. Clean and stage dist/TEXTORO
rmDirRecursive(STAGE_DIR);
ensureDir(STAGE_DIR);

let copiedFiles = 0;
let copiedBytes = 0;

function copySingleFile(rel) {
    const src = path.join(ROOT, rel);
    const dst = path.join(STAGE_DIR, rel);
    if (!fs.existsSync(src)) {
        throw new Error('Required production file missing: ' + rel);
    }
    ensureDir(path.dirname(dst));
    fs.copyFileSync(src, dst);
    copiedFiles++;
    copiedBytes += fs.statSync(dst).size;
}

for (const item of COPY_SPEC) {
    if (item.type === 'file') {
        copySingleFile(item.rel);
    } else if (item.type === 'dir') {
        const srcDir = path.join(ROOT, item.rel);
        if (!fs.existsSync(srcDir)) {
            throw new Error('Required production directory missing: ' + item.rel);
        }
        const files = walkFiles(srcDir, item.rel);
        for (const f of files) {
            if (item.filter && !item.filter(f.rel)) continue;
            if (/\.md$/i.test(f.rel)) continue;
            if (/\.bak-/i.test(f.rel) || /(^|\/)(Thumbs\.db|\.DS_Store|desktop\.ini)$/i.test(f.rel)) continue;
            copySingleFile(f.rel);
        }
    }
}

// 3. Automated Production Release Gates on staged dist/TEXTORO/
const stagedFiles = walkFiles(STAGE_DIR);
const gateErrors = [];

// Gate A: Forbidden or dead files must not exist in dist/TEXTORO
for (const f of stagedFiles) {
    if (UNUSED_DEAD_REL_PATHS.has(f.rel)) {
        gateErrors.push('Unused dead file in production bundle: ' + f.rel);
    }
    for (const pat of FORBIDDEN_PATTERNS) {
        if (pat.test(f.rel)) {
            gateErrors.push('Forbidden artifact in production bundle: ' + f.rel);
        }
    }
}

function stripJsComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

// Gate B: DEBUG must be false in both UI Config.js and Host Config.jsx (comment-stripped)
const uiCfgStripped = stripJsComments(fs.readFileSync(path.join(STAGE_DIR, 'js/core/Config.js'), 'utf8'));
if (!/\bDEBUG\s*:\s*false\b/.test(uiCfgStripped) || /\bDEBUG\s*:\s*true\b/.test(uiCfgStripped)) {
    gateErrors.push('js/core/Config.js must have active DEBUG: false for production');
}
const hostCfgStripped = stripJsComments(fs.readFileSync(path.join(STAGE_DIR, 'host/modules/Config.jsx'), 'utf8'));
if (!/\bDEBUG\s*:\s*false\b/.test(hostCfgStripped) || /\bDEBUG\s*:\s*true\b/.test(hostCfgStripped)) {
    gateErrors.push('host/modules/Config.jsx must have active DEBUG: false for production');
}

// Gate C (optional strict release gate): Verify fresh SHA-matched After Effects runtime report
if (args.has('--require-ae-report')) {
    const reportPath = path.join(ROOT, 'tools', 'ae-harness', 'ae-validation-report.json');
    if (!fs.existsSync(reportPath)) {
        gateErrors.push('Missing After Effects runtime validation report: tools/ae-harness/ae-validation-report.json');
    } else {
        try {
            const rep = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
            const headSha = cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
            if (!rep.passed || rep.expressionErrors > 0) {
                gateErrors.push('AE runtime validation report indicates failures or expression errors');
            }
            if (rep.commitSha !== headSha) {
                gateErrors.push(`AE runtime report SHA (${rep.commitSha}) does not match HEAD (${headSha})`);
            }
        } catch (err) {
            gateErrors.push('Failed to parse AE runtime report: ' + err.message);
        }
    }
}

// Gate D: All paths referenced in CSXS/manifest.xml must exist inside dist/TEXTORO
const manifestPath = path.join(STAGE_DIR, 'CSXS/manifest.xml');
const manifestXml = fs.readFileSync(manifestPath, 'utf8');
const verMatch = manifestXml.match(/ExtensionBundleVersion="([^"]+)"/);
const version = verMatch ? verMatch[1] : 'unknown';

const refTags = [...manifestXml.matchAll(/<(?:MainPath|ScriptPath|Icon\b[^>]*)>([^<]+)<\//g)];
if (refTags.length < 6) {
    gateErrors.push('CSXS/manifest.xml expected MainPath, ScriptPath, and 4 Icon entries (found ' + refTags.length + ')');
}
for (const m of refTags) {
    const relRef = m[1].trim().replace(/^\.\//, '');
    const absRef = path.join(STAGE_DIR, relRef);
    if (!fs.existsSync(absRef)) {
        gateErrors.push('Manifest referenced file missing in bundle: ' + relRef);
    }
}

// Gate E: Every local <script src> and <link href> in dist/TEXTORO/index.html must exist inside dist/TEXTORO
const stagedHtml = fs.readFileSync(path.join(STAGE_DIR, 'index.html'), 'utf8');
for (const m of stagedHtml.matchAll(/<(?:script[^>]+src|link[^>]+href)="([^"]+)"/gi)) {
    const rawRef = m[1].trim().split('?')[0].split('#')[0];
    if (!rawRef || /^(?:https?:|data:|mailto:)/i.test(rawRef)) continue;
    const relRef = rawRef.replace(/^\.\//, '');
    if (!fs.existsSync(path.join(STAGE_DIR, relRef))) {
        gateErrors.push('index.html referenced asset missing in bundle: ' + relRef);
    }
}

if (gateErrors.length > 0) {
    console.error('[PACKAGE] FAILED release gates:');
    gateErrors.forEach((e) => console.error('  - ' + e));
    process.exit(1);
}

console.log('[PACKAGE] Staged production bundle: ' + STAGE_DIR);
console.log('[PACKAGE] Version: ' + version);
console.log('[PACKAGE] Files: ' + copiedFiles + ' | Total size: ' + (copiedBytes / 1024).toFixed(1) + ' KB (' + (copiedBytes / (1024 * 1024)).toFixed(2) + ' MB)');
console.log('[PACKAGE] Release gates: PASS (DEBUG=false, 0 dev/debug artifacts, all manifest assets verified)');
console.log('[PACKAGE] Next step (signing): ZXPSignCmd -sign "dist/TEXTORO" "dist/TEXTORO-v' + version + '.zxp" "<cert.p12>" "<password>" -tsa http://timestamp.digicert.com');
