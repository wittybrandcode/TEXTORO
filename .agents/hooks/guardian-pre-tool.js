#!/usr/bin/env node
/**
 * TEXTORO Architecture Guardian v2.0 — Real-Time PreToolUse File Enforcement Hook
 * Guards write_file & edit_file calls against:
 *   1. Direct edits to compiled css/style.css or retired dead files
 *   2. Unauthorized root / host topology files
 *   3. Banned / hallucinated AE APIs & bare Source Text valueAtTime(..., true) cursor leaks
 *   4. ES5+/ES6 syntax & modern Unicode APIs inside ExtendScript / AE expressions
 *   5. Unbundled Phosphor icon classes not present in the 128-icon css/phosphor/bold/style.css subset
 *   6. Tautological / skipped assertions (Test-Integrity Guard) inside smoke/AE test suites
 *
 * Contract: Reads Antigravity PreToolUse JSON on stdin, emits strict camelCase JSON on stdout.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

const PHOSPHOR_UTILITY_CLASSES = new Set([
    'ph-bold', 'ph-regular', 'ph-fill', 'ph-duotone', 'ph-light', 'ph-thin',
    'ph-spin', 'ph-pulse', 'ph-sm', 'ph-lg', 'ph-xl', 'ph-2x', 'ph-3x'
]);

let _cachedPhosphorIcons = null;
function loadBundledPhosphorIcons() {
    if (_cachedPhosphorIcons) return _cachedPhosphorIcons;
    const set = new Set();
    try {
        const cssPath = path.join(REPO_ROOT, 'css', 'phosphor', 'bold', 'style.css');
        if (fs.existsSync(cssPath)) {
            const css = fs.readFileSync(cssPath, 'utf8');
            const re = /\.(ph-[a-z0-9-]+):before\b/g;
            let m;
            while ((m = re.exec(css)) !== null) set.add(m[1]);
        }
    } catch (_e) {}
    _cachedPhosphorIcons = set;
    return set;
}

function emit(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
    process.exit(0);
}

function allow() {
    emit({ decision: 'allow' });
}

function deny(reason) {
    emit({ decision: 'deny', reason: '[TEXTORO Architecture Guardian] ' + reason });
}

function stripCommentsAndStrings(code) {
    let out = '';
    let i = 0;
    const n = code.length;
    while (i < n) {
        const ch = code[i];
        const nx = code[i + 1];
        if (ch === '/' && nx === '/') {
            while (i < n && code[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && nx === '*') {
            i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === '"' || ch === "'") {
            const q = ch;
            out += '""';
            i++;
            while (i < n && code[i] !== q) {
                if (code[i] === '\\') i++;
                i++;
            }
            i++;
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}

function stripCommentsOnly(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function collectCandidateText(toolName, args) {
    if (!args || typeof args !== 'object') return '';
    if (typeof args.Content === 'string') return args.Content;
    if (typeof args.Replacement === 'string') return args.Replacement;
    if (Array.isArray(args.Edits)) {
        return args.Edits.map((e) => (e && typeof e.Replacement === 'string') ? e.Replacement : '').join('\n');
    }
    return '';
}

function normalizeRelPath(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return null;
    const abs = path.resolve(rawPath);
    const rel = path.relative(REPO_ROOT, abs);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return rel.replace(/\\/g, '/');
}

function findUnbundledPhosphorIcons(text) {
    const bundled = loadBundledPhosphorIcons();
    if (bundled.size === 0) return [];
    const missing = new Set();
    const re = /\bph-bold\s+(ph-[a-z0-9-]+)\b/g;
    let m;
    while ((m = re.exec(text)) !== null) {
        const cls = m[1];
        if (!PHOSPHOR_UTILITY_CLASSES.has(cls) && !bundled.has(cls)) {
            missing.add(cls);
        }
    }
    return Array.from(missing);
}

function validate(toolName, relPath, text) {
    const lowerRel = relPath.toLowerCase();

    // Test-Integrity Guard on smoke & AE test suites (prevent test tampering / tautological asserts)
    if (/^(tools\/smoke\/.+\.js|tools\/ae-harness\/ae-test-suite\.jsx)$/.test(lowerRel)) {
        const cleanTest = stripCommentsAndStrings(text);
        if (/\b(?:it|test|describe)\.skip\s*\(/.test(cleanTest)) {
            return 'Test-Integrity Guard: `.skip()` is forbidden in TEXTORO verification suites.';
        }
        if (/\bassert\s*\(\s*true\s*,/.test(cleanTest)) {
            return 'Test-Integrity Guard: Tautological `assert(true, ...)` is forbidden — write a real behavioral assertion.';
        }
        return null;
    }

    // Never block documentation, license, scoped AGENTS.md, tools, git hooks, or guardian files themselves
    if (/^(docs\/|tools\/|\.agents\/|\.githooks\/|agents\.md$|readme\.md$|readme\.ar\.md$|contributing\.md$|license$|\.github\/|\.gitignore$|\.gitattributes$)/.test(lowerRel)) {
        return null;
    }
    if (/^(host|host\/expressions|js|config)\/agents\.md$/.test(lowerRel)) {
        return null;
    }

    // 1. Block direct edits to compiled CSS bundle
    if (lowerRel === 'css/style.css') {
        return 'Do not edit compiled css/style.css directly. Edit modular sources under css/src/ and rebuild via `node tools/build-css.js`.';
    }

    // 2. Block recreating retired dead files
    const RETIRED = new Set([
        'config/defaults.json',
        'config/expressions/_registry.json',
        'host/expressions/physics/spring.js',
        'assets/icon.png',
        'js/core/errorhandler.js',
        'js/legacy/aliases.js',
        'host/expressions/typewriter/v1.0/sourcetext.js',
        'host/expressions/typewriter/v1.3/sourcetext.js'
    ]);
    if (RETIRED.has(lowerRel)) {
        return `File "${relPath}" is a retired dead artifact forbidden by TEXTORO architecture. Use the canonical registries (config/controllers/) or physics kernel (host/expressions/shared/easing.js).`;
    }

    // 3. Enforce authorized repository topology on new file writes
    if (toolName === 'write_file') {
        if (!relPath.includes('/')) {
            const allowedRootFiles = new Set(['index.html', 'README.md', 'README.ar.md', 'CONTRIBUTING.md', 'LICENSE', 'AGENTS.md', '.gitignore', '.gitattributes', '.debug']);
            if (!allowedRootFiles.has(relPath)) {
                return `Unauthorized root file "${relPath}". Place host code in host/modules/, expressions in host/expressions/, UI in js/, styles in css/src/, or dev scripts in tools/.`;
            }
        }
        if (/^host\/[^/]+\.jsx?$/i.test(lowerRel) && lowerRel !== 'host/index.jsx') {
            return `Unauthorized host root file "${relPath}". Host modules must live under host/modules/ and expressions under host/expressions/.`;
        }
    }

    const codeNoComments = stripCommentsOnly(text);
    const codeStripped = stripCommentsAndStrings(text);

    // 4. Guards for Host ExtendScript & AE Expressions
    const isHostModule = /^host\/modules\/.+\.jsx$/i.test(lowerRel) || lowerRel === 'host/index.jsx';
    const isExpression = /^host\/expressions\/.+\.js$/i.test(lowerRel);

    if (isHostModule || isExpression) {
        // 4a. Banned / non-existent After Effects APIs
        if (/\bDirection\.(RIGHT_TO_LEFT|LEFT_TO_RIGHT)\b/.test(codeNoComments)) {
            return 'Banned non-existent AE enum `Direction.RIGHT_TO_LEFT/LEFT_TO_RIGHT`. Use `ParagraphDirection.DIRECTION_RIGHT_TO_LEFT` / `DIRECTION_LEFT_TO_RIGHT` via `enforceTextDocumentProperties()`.';
        }
        if (/ADBE Text Range Smoothness/.test(codeNoComments)) {
            return 'Invalid AE matchName `"ADBE Text Range Smoothness"` (returns null in AE). Use `"ADBE Text Selector Smoothness"`.';
        }
        if (/ADBE Text Range Amount/.test(codeNoComments)) {
            return 'Invalid AE matchName `"ADBE Text Range Amount"` (returns null in AE). Use `"ADBE Text Selector Max Amount"`.';
        }
        if (/content\s*\(\s*["']Rect["']\s*\)/.test(codeNoComments)) {
            return 'Invalid dead shape path `content("Rect")`. Use `content("Box").content("Fill").content("Path")`.';
        }
        if (/\bsetMotionGraphicsTemplateControllerName\b/.test(codeNoComments)) {
            return 'Non-existent AE API `setMotionGraphicsTemplateControllerName`. Use verified `setMotionGraphicsControllerName`.';
        }
        if (isExpression && /\bthisLayer\.threeDLayer\b/.test(codeNoComments)) {
            return '`thisLayer.threeDLayer` does not exist in AE Expressions (breaks ExtendScript engine). Use `(value.length > 2)`.';
        }
        if (isHostModule && /['"][^'"]*thisLayer\.threeDLayer[^'"]*['"]/.test(codeNoComments)) {
            return '`thisLayer.threeDLayer` inside an AE expression string fails in ExtendScript engine. Use `(value.length > 2)`.';
        }

        // 4b. Strict ES3 syntax & runtime API compliance
        if (/\b(const|let|class)\s+[A-Za-z_$]/.test(codeStripped)) {
            return 'ES5+/ES6 keyword (`const`/`let`/`class`) is forbidden in ExtendScript/AE expressions. Use ES3 `var`.';
        }
        if (/=>/.test(codeStripped)) {
            return 'ES6 arrow function (`=>`) is forbidden in ExtendScript/AE expressions. Use `function() {}`.';
        }
        if (/`/.test(codeStripped)) {
            return 'ES6 template literal backtick (`` ` ``) is forbidden in ExtendScript/AE expressions. Use string concatenation `+`.';
        }
        if (/,\s*[\}\]]/.test(codeStripped)) {
            return 'Trailing comma before `}` or `]` is forbidden in ES3 ExtendScript/AE expressions.';
        }
        if (/\bIntl\.Segmenter\b|\bString\.fromCodePoint\b|\.codePointAt\s*\(/.test(codeNoComments)) {
            return 'Modern Unicode API (`Intl.Segmenter` / `fromCodePoint` / `codePointAt`) is forbidden in ES3 ExtendScript/expressions.';
        }
    }

    if (isHostModule) {
        if (lowerRel !== 'host/modules/config.jsx' && lowerRel !== 'host/modules/utilities.jsx') {
            if (/\bJSON\.parse\s*\(/.test(codeStripped)) {
                return 'Raw `JSON.parse()` is forbidden outside Config.jsx/Utilities.jsx. Use `safeJSONParse()`.';
            }
            // AE 25.3.2 style.setText() cursor-leak guard: never call bare textProp.valueAtTime(t, true)
            if (/\b[A-Za-z0-9_]*(?:text|src|source)[A-Za-z0-9_]*Prop\.valueAtTime\s*\([^)]*,\s*true\s*\)/i.test(codeStripped)) {
                return 'Bare `textProp.valueAtTime(t, true)` leaks cursor "|" when expression returns TextStyle in AE 25.3.2. Use `readPreExpressionTextDoc(textProp, sampleT)` from Utilities.jsx.';
            }
        }
        if (lowerRel === 'host/modules/boxmanager.jsx' && /\.comment\s*=/.test(codeStripped)) {
            return 'BoxManager.jsx must never overwrite `layer.comment` (user metadata). Use `"Target Text"` ADBE Layer Control.';
        }
        if (/\bvar\s+GAP\s*=\s*0\.04\b/.test(codeStripped)) {
            return 'Hardcoded `GAP = 0.04` is forbidden across all host modules (< 1 frame at 23.976 fps). Use `txGetCompFrameStep(comp)`.';
        }
        if (lowerRel === 'host/modules/config.jsx' && /\bDEBUG\s*:\s*true\b/.test(codeStripped)) {
            return 'Production `CONFIG.DEBUG` must remain `false` in host/modules/Config.jsx.';
        }
    }

    // 5. Guards for CEP UI (index.html & js/)
    if (lowerRel === 'index.html' || /^js\/.+\.js$/i.test(lowerRel)) {
        const missingIcons = findUnbundledPhosphorIcons(text);
        if (missingIcons.length > 0) {
            return `Unbundled Phosphor icon class(es) [${missingIcons.join(', ')}] not in 128-icon css/phosphor/bold/style.css subset. Run \`node tools/smoke/check-phosphor-icons.js --list\` to pick a bundled icon.`;
        }
    }
    if (lowerRel === 'js/core/config.js' && /\bDEBUG\s*:\s*true\b/.test(codeStripped)) {
        return 'Production `DEBUG` must remain `false` in js/core/Config.js.';
    }
    if ((lowerRel === 'js/time/timeutils.js' || lowerRel === 'js/main-entry.js') && (/\bsetFPS\s*\(\s*Math\.round/.test(codeStripped) || /\bfps\s*=\s*Math\.round\s*\(/.test(codeStripped))) {
        return 'Do not round comp FPS (`fps = Math.round(...)` or `setFPS(Math.round(...))`). Use exact `comp.frameDuration` and `TEXTORO.Time.setCompTiming()`.';
    }

    return null;
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', () => {
    try {
        if (!raw.trim()) return allow();
        const payload = JSON.parse(raw);
        const toolCall = payload && payload.toolCall;
        if (!toolCall || !toolCall.args) return allow();
        const toolName = String(toolCall.name || '');
        const rawPath = toolCall.args.Path || toolCall.args.path || '';

        // Absolute safety guard: block writing to the stale Documents\TEXTORO copy
        if (/[\\\/]documents[\\\/]textoro([\\\/]|$)/i.test(rawPath)) {
            return deny('Blocked attempt to edit forbidden duplicate folder `Documents\\TEXTORO`. Only edit inside `C:\\Program Files (x86)\\Common Files\\Adobe\\CEP\\extensions\\TEXTORO`.');
        }

        const relPath = normalizeRelPath(rawPath);
        if (!relPath) return allow();
        const text = collectCandidateText(toolName, toolCall.args);
        const violation = validate(toolName, relPath, text);
        if (violation) return deny(violation);
        return allow();
    } catch (_e) {
        return allow();
    }
});
