#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — PostToolUse AutoPilot (Micro-Feedback Loop)
 * Triggered immediately after successful write_file / edit_file calls:
 *   - css/src/**/*.css          -> auto-rebuilds css/style.css (~12ms)
 *   - config/controllers/*.json -> auto-regenerates js/state/ControllerContracts.js (~20ms)
 *   - host/modules/*.jsx & host/expressions/**/*.js -> instant ES3 & File.encoding micro-check
 *   - index.html                -> duplicate DOM id check
 *
 * Keeps stdout silent (`{}`) on clean passes to preserve original tool output;
 * emits `overwriteResult` ONLY when an auto-build or micro-lint fails so the agent self-corrects immediately.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function emit(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
    process.exit(0);
}

function normalizeRelPath(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return null;
    const abs = path.resolve(rawPath);
    const rel = path.relative(REPO_ROOT, abs);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return rel.replace(/\\/g, '/');
}

function runNode(relScript, args) {
    return cp.spawnSync(process.execPath, [path.join(REPO_ROOT, relScript)].concat(args || []), {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        timeout: 10000
    });
}

function checkDuplicateHtmlIds() {
    const htmlPath = path.join(REPO_ROOT, 'index.html');
    if (!fs.existsSync(htmlPath)) return [];
    const html = fs.readFileSync(htmlPath, 'utf8');
    const seen = new Set();
    const dups = new Set();
    const re = /\bid="([^"]+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
        if (seen.has(m[1])) dups.add(m[1]);
        seen.add(m[1]);
    }
    return Array.from(dups);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
    try {
        if (!raw.trim()) return emit({});
        const payload = JSON.parse(raw);
        if (payload && payload.error) return emit({});
        const toolCall = payload && payload.toolCall;
        if (!toolCall || !toolCall.args) return emit({});
        const relPath = normalizeRelPath(toolCall.args.Path || toolCall.args.path);
        if (!relPath) return emit({});
        const lowerRel = relPath.toLowerCase();

        // 1. Modular CSS edit -> Auto-rebuild css/style.css
        if (/^css\/src\/.+\.css$/.test(lowerRel)) {
            const res = runNode('tools/build-css.js');
            if (res.status !== 0) {
                return emit({
                    overwriteResult: `[TEXTORO PostToolUse AutoPilot] File saved (${relPath}), but auto-rebuild \`node tools/build-css.js\` FAILED:\n${(res.stderr || res.stdout || '').trim()}`
                });
            }
            return emit({});
        }

        // 2. Controller Registry edit -> Auto-regenerate ControllerContracts.js
        if (/^config\/controllers\/(box|typewriter|motion|_registry)\.json$/.test(lowerRel)) {
            const res = runNode('tools/gen-contracts.js');
            if (res.status !== 0) {
                return emit({
                    overwriteResult: `[TEXTORO PostToolUse AutoPilot] File saved (${relPath}), but auto-codegen \`node tools/gen-contracts.js\` FAILED:\n${(res.stderr || res.stdout || '').trim()}`
                });
            }
            return emit({});
        }

        // 3. Host or Expression edit -> Fast ES3 + File.encoding micro-check
        if (/^host\/(index\.jsx|modules\/.+\.jsx|expressions\/.+\.js)$/.test(lowerRel)) {
            const es5Res = runNode('tools/smoke/check-es5-host.js');
            if (es5Res.status !== 0) {
                return emit({
                    overwriteResult: `[TEXTORO PostToolUse AutoPilot] File saved (${relPath}), but ES3 compliance failed:\n${(es5Res.stderr || es5Res.stdout || '').trim()}`
                });
            }
            if (/^host\/(index\.jsx|modules\/.+\.jsx)$/.test(lowerRel)) {
                const encRes = runNode('tools/smoke/check-encoding-order.js');
                if (encRes.status !== 0) {
                    return emit({
                        overwriteResult: `[TEXTORO PostToolUse AutoPilot] File saved (${relPath}), but File.encoding order check failed:\n${(encRes.stderr || encRes.stdout || '').trim()}`
                    });
                }
            }
            return emit({});
        }

        // 4. index.html edit -> Duplicate ID check
        if (lowerRel === 'index.html') {
            const dups = checkDuplicateHtmlIds();
            if (dups.length > 0) {
                return emit({
                    overwriteResult: `[TEXTORO PostToolUse AutoPilot] File saved (index.html), but duplicate DOM IDs detected: ${dups.join(', ')}. Fix duplicate IDs immediately.`
                });
            }
            return emit({});
        }

        return emit({});
    } catch (_e) {
        return emit({});
    }
});
