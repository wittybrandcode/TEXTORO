#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — SessionStart Telemetry Hook
 * Runs once per new session (<150ms) and injects live workspace health:
 * Git HEAD, dirty files, CSS/ControllerContracts drift, AE 25.3.2 report SHA freshness.
 *
 * Contract: Antigravity SessionStart strict camelCase JSON on stdout.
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

function safeExec(cmd, args) {
    try {
        const res = cp.spawnSync(cmd, args, { cwd: REPO_ROOT, encoding: 'utf8', timeout: 4000 });
        if (res.status === 0) return String(res.stdout || '').trim();
    } catch (_e) {}
    return '';
}

function checkNodeGate(relScript) {
    try {
        const res = cp.spawnSync(process.execPath, [path.join(REPO_ROOT, relScript), '--check'], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
            timeout: 4000
        });
        return res.status === 0 ? 'SYNCED' : 'DRIFT';
    } catch (_e) {
        return 'UNKNOWN';
    }
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
    try {
        const headFull = safeExec('git', ['rev-parse', 'HEAD']) || 'unknown';
        const headShort = headFull.slice(0, 7);
        const branch = safeExec('git', ['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown';
        const statusLines = safeExec('git', ['status', '--short']).split(/\r?\n/).filter(Boolean);

        const cssState = checkNodeGate('tools/build-css.js');
        const contractsState = checkNodeGate('tools/gen-contracts.js');

        let aeSummary = 'missing';
        const aeReportPath = path.join(REPO_ROOT, 'tools', 'ae-harness', 'ae-validation-report.json');
        if (fs.existsSync(aeReportPath)) {
            try {
                const rep = JSON.parse(fs.readFileSync(aeReportPath, 'utf8'));
                const repSha = rep.commitSha || rep.gitSha || '';
                const total = rep.totalAssertions !== undefined ? rep.totalAssertions : (rep.total || 0);
                const failed = rep.failedAssertions !== undefined ? rep.failedAssertions : (rep.failed || 0);
                const shaMatch = Boolean(repSha && headFull !== 'unknown' && repSha === headFull);
                const passed = Math.max(0, total - failed);
                aeSummary = `AE ${rep.aeVersion || '?'} (${passed}/${total || '?'} PASS, errs=${rep.expressionErrors || 0}, sha=${shaMatch ? 'FRESH' : 'STALE'})`;
            } catch (_eR) {
                aeSummary = 'unreadable';
            }
        }

        const lines = [
            '[TEXTORO DevKit v2.0 — Live Workspace Health]',
            `Repo: ${REPO_ROOT} | Branch: ${branch} @ ${headShort} | Dirty files: ${statusLines.length}`,
            `Gates: CSS=${cssState} | ControllerContracts=${contractsState} | AE Report: ${aeSummary}`,
            'Quick commands: `node tools/run-smoke.js` | `node tools/ui-e2e/chrome-e2e-audit.js` | `powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1` | `node tools/package-release.js --require-ae-report`',
            'Skills: textoro-guardian, textoro-feature-scaffold, textoro-ae-lab, textoro-ui-studio, textoro-preset-mogrt, textoro-release-commander | MCP Plugin: textoro-studio'
        ];
        if (statusLines.length > 0) {
            lines.push('Modified: ' + statusLines.slice(0, 8).join(', ') + (statusLines.length > 8 ? ` (+${statusLines.length - 8} more)` : ''));
        }

        emit({
            injectSteps: [
                {
                    systemMessage: {
                        systemMessage: lines.join('\n')
                    }
                }
            ]
        });
    } catch (_e) {
        emit({});
    }
});
