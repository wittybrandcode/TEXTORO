#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — Stop Hook (Macro Verification Gate)
 * Prevents premature completion when dirty source code breaks `node tools/run-smoke.js`.
 *
 * Loop-Safe Guarantees:
 *   1. Immediately stops if `continuationActive === true` (zero infinite loops).
 *   2. Immediately stops if `terminationReason !== "NO_TOOL_CALL"` (respects cancels/errors).
 *   3. Immediately stops if zero core source files are dirty in git (zero latency on Q&A turns).
 *
 * Contract: Antigravity Stop strict camelCase JSON on stdout (`decision: "continue"` blocks stop).
 */
'use strict';

const path = require('path');
const cp = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const CORE_CODE_RE = /^(host\/|js\/|css\/src\/|config\/|index\.html$|CSXS\/)/i;

function emit(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
    process.exit(0);
}

function allowStop() {
    emit({ decision: 'allow' });
}

function getDirtyCoreFiles() {
    try {
        const res = cp.spawnSync('git', ['status', '--porcelain'], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
            timeout: 4000
        });
        if (res.status !== 0) return [];
        return String(res.stdout || '')
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => line.slice(3).trim().replace(/^"|"$/g, '').replace(/\\/g, '/'))
            .filter((rel) => CORE_CODE_RE.test(rel));
    } catch (_e) {
        return [];
    }
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
    try {
        const payload = raw.trim() ? JSON.parse(raw) : {};

        // 1. Strict infinite-loop guard
        if (payload.continuationActive === true) return allowStop();

        // 2. Only gate normal turn completions
        if (payload.terminationReason && payload.terminationReason !== 'NO_TOOL_CALL') {
            return allowStop();
        }

        // 3. Skip completely when no core code files are dirty (zero overhead for Q&A / docs)
        const dirtyCore = getDirtyCoreFiles();
        if (dirtyCore.length === 0) return allowStop();

        // 4. Run cross-platform Smoke Suite
        const smokeRes = cp.spawnSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'run-smoke.js')], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
            timeout: 22000
        });

        if (smokeRes.status === 0) return allowStop();

        const combined = ((smokeRes.stdout || '') + '\n' + (smokeRes.stderr || '')).trim();
        const tail = combined.split(/\r?\n/).slice(-18).join('\n');
        emit({
            decision: 'continue',
            reason: `[TEXTORO Stop Gate] Core files modified (${dirtyCore.slice(0, 5).join(', ')}) failed \`node tools/run-smoke.js\`. Fix all errors before finishing:\n${tail}`
        });
    } catch (_e) {
        allowStop();
    }
});
