#!/usr/bin/env node
/**
 * TEXTORO Architecture Guardian — Real-Time PreToolUse Enforcement Hook
 * Guards write_file & edit_file calls against architectural drift, banned AE APIs,
 * ES3 violations in ExtendScript/expressions, compiled CSS edits, and retired dead files.
 *
 * Contract: Reads Antigravity PreToolUse JSON on stdin, emits strict camelCase JSON on stdout.
 */
'use strict';

const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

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

function validate(toolName, relPath, text) {
    const lowerRel = relPath.toLowerCase();

    // Never block documentation, smoke tests, AE harness, git hooks, or guardian files themselves
    if (/^(docs\/|tools\/|\.agents\/|\.githooks\/|agents\.md$|readme\.md$|readme\.ar\.md$|\.github\/|\.gitignore$|\.gitattributes$)/.test(lowerRel)) {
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
        'host/expressions/physics/spring.js'
    ]);
    if (RETIRED.has(lowerRel)) {
        return `File "${relPath}" is a retired dead artifact forbidden by TEXTORO architecture. Use the canonical registries (config/controllers/) or physics kernel (host/expressions/shared/easing.js).`;
    }

    // 3. Enforce authorized repository topology on new file writes
    if (toolName === 'write_file') {
        if (!relPath.includes('/')) {
            const allowedRootFiles = new Set(['index.html', 'README.md', 'README.ar.md', 'AGENTS.md', '.gitignore', '.gitattributes', '.debug']);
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

    // 5. Guards for CEP JS modules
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
        const relPath = normalizeRelPath(toolCall.args.Path || toolCall.args.path);
        if (!relPath) return allow();
        const text = collectCandidateText(toolName, toolCall.args);
        const violation = validate(toolName, relPath, text);
        if (violation) return deny(violation);
        return allow();
    } catch (_e) {
        // Fail open on unexpected stdin shapes per hook contract
        return allow();
    }
});
