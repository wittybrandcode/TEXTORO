#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — Zero-Dependency Local Stdio MCP Server
 * Protocol: Model Context Protocol (JSON-RPC 2.0 over newline-delimited stdin/stdout).
 * Strict Stdio Rule: NEVER write logs to stdout; stderr only.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const readline = require('readline');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

const { getBundledIcons, scanUsedIcons } = require(path.join(REPO_ROOT, 'tools', 'smoke', 'check-phosphor-icons.js'));
const { traceProperty } = require(path.join(REPO_ROOT, '.agents', 'skills', 'textoro-feature-scaffold', 'scripts', 'trace-property.js'));
const { evalExpression } = require(path.join(REPO_ROOT, '.agents', 'skills', 'textoro-ae-lab', 'scripts', 'eval-expression-vm.js'));

const SERVER_INFO = { name: 'textoro-studio', version: '2.0.0' };

const TOOLS = [
    {
        name: 'textoro_project_health',
        description: 'Return live TEXTORO workspace health: Git HEAD, dirty files, CSS & ControllerContracts drift status, AE 25.3.2 validation report SHA freshness, and Phosphor icon integrity.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    },
    {
        name: 'textoro_lookup_controller',
        description: 'Search the SSOT controller registries (config/controllers/{box,typewriter,motion}.json) by name, key, or domain to inspect exact AE effect names, types, defaults, bounds, and UI bindings.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Optional substring to match controller name/id/label (omit to list summary by domain).' },
                domain: { type: 'string', enum: ['box', 'typewriter', 'motion', 'all'], description: 'Filter by controller domain (default: all).' }
            }
        }
    },
    {
        name: 'textoro_trace_property',
        description: 'Trace any controller or property name across all 8 TEXTORO layers (Registry, Contracts/Defaults, HTML/SubBar, Panels/Inspector, Host Managers, Presets/MOGRT, Expressions, Tests) to spot missing wires.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Controller name or camelCase key (e.g. "Blink In Hold", "cornerFullRound").' }
            },
            required: ['query']
        }
    },
    {
        name: 'textoro_list_phosphor_icons',
        description: 'List/filter the 128 bundled Phosphor-Bold icons in css/phosphor/bold/style.css and audit index.html + js/ for any unbundled icon references.',
        inputSchema: {
            type: 'object',
            properties: {
                filter: { type: 'string', description: 'Optional substring filter for icon names (e.g. "arrow", "cursor", "hand").' }
            }
        }
    },
    {
        name: 'textoro_eval_expression',
        description: 'Evaluate any TEXTORO AE expression under host/expressions/ inside a fast Node VM sandbox with custom time, effects, text, rect, and markers.',
        inputSchema: {
            type: 'object',
            properties: {
                expressionPath: { type: 'string', description: 'Relative path under host/expressions/, e.g. "host/expressions/cursor/v1.0/blink.js".' },
                time: { type: 'number', description: 'Evaluation time in seconds (default 2.5).' },
                frameDuration: { type: 'number', description: 'Comp frameDuration in seconds (default 0.04).' },
                text: { type: 'string', description: 'Mock Source Text value.' },
                effects: { type: 'object', description: 'Override effect slider/checkbox values by AE effect name.' },
                rect: { type: 'object', description: 'Override sourceRectAtTime { left, top, width, height }.' }
            },
            required: ['expressionPath']
        }
    },
    {
        name: 'textoro_run_smoke',
        description: 'Run either a single targeted TEXTORO smoke script by keyword (e.g. "guardian", "phosphor", "physics", "pro-roadmap") or the full cross-platform suite ("all").',
        inputSchema: {
            type: 'object',
            properties: {
                target: { type: 'string', description: 'Script keyword or "all" (default: "all").' }
            }
        }
    },
    {
        name: 'textoro_run_ui_e2e',
        description: 'Run the headless Chrome CDP E2E UI audit (tools/ui-e2e/chrome-e2e-audit.js) across 280px, 340px, 460px viewports, WCAG AAA contrast, and interactive controls.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    }
];

function safeExec(cmd, args, timeoutMs) {
    const res = cp.spawnSync(cmd, args, {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        timeout: timeoutMs || 15000
    });
    return {
        status: res.status,
        stdout: String(res.stdout || '').trim(),
        stderr: String(res.stderr || '').trim(),
        error: res.error ? res.error.message : null
    };
}

function handleProjectHealth() {
    const head = safeExec('git', ['rev-parse', 'HEAD'], 4000).stdout || 'unknown';
    const branch = safeExec('git', ['rev-parse', '--abbrev-ref', 'HEAD'], 4000).stdout || 'unknown';
    const dirty = safeExec('git', ['status', '--short'], 4000).stdout.split(/\r?\n/).filter(Boolean);
    const cssOk = safeExec(process.execPath, [path.join(REPO_ROOT, 'tools', 'build-css.js'), '--check'], 5000).status === 0;
    const contractsOk = safeExec(process.execPath, [path.join(REPO_ROOT, 'tools', 'gen-contracts.js'), '--check'], 5000).status === 0;
    const phosphor = scanUsedIcons();

    let aeReport = { exists: false };
    const aePath = path.join(REPO_ROOT, 'tools', 'ae-harness', 'ae-validation-report.json');
    if (fs.existsSync(aePath)) {
        try {
            const rep = JSON.parse(fs.readFileSync(aePath, 'utf8'));
            const repSha = rep.commitSha || rep.gitSha || '';
            const total = rep.totalAssertions !== undefined ? rep.totalAssertions : (rep.total || 0);
            const failed = rep.failedAssertions !== undefined ? rep.failedAssertions : (rep.failed || 0);
            aeReport = {
                exists: true,
                aeVersion: rep.aeVersion,
                total: total,
                failed: failed,
                passed: Boolean(rep.passed),
                expressionErrors: rep.expressionErrors,
                commitSha: repSha,
                shaMatchesHead: Boolean(repSha && repSha === head),
                benchmarkMsPerFrame: rep.benchmarkMsPerFrame
            };
        } catch (e) {
            aeReport = { exists: true, parseError: e.message };
        }
    }

    return {
        repoRoot: REPO_ROOT,
        branch,
        head,
        dirtyCount: dirty.length,
        dirtyFiles: dirty.slice(0, 20),
        gates: {
            cssSynced: cssOk,
            controllerContractsSynced: contractsOk,
            phosphorIconsOk: phosphor.missing.length === 0,
            phosphorBundledCount: phosphor.bundledCount,
            phosphorMissing: phosphor.missing
        },
        aeReport
    };
}

function handleLookupController(args) {
    const domain = (args && args.domain) || 'all';
    const query = String((args && args.query) || '').trim().toLowerCase();
    const domains = domain === 'all' ? ['typewriter', 'box', 'motion'] : [domain];
    const matches = [];

    for (const d of domains) {
        const file = path.join(REPO_ROOT, 'config', 'controllers', `${d}.json`);
        if (!fs.existsSync(file)) continue;
        const json = JSON.parse(fs.readFileSync(file, 'utf8'));
        const ctrls = json.controllers;
        const entries = Array.isArray(ctrls)
            ? ctrls.map((c) => [c.name || '', c])
            : (ctrls && typeof ctrls === 'object' ? Object.entries(ctrls) : []);
        for (const [name, spec] of entries) {
            const record = Object.assign({ domain: d, name }, spec);
            const hay = JSON.stringify(record).toLowerCase();
            if (!query || hay.includes(query)) {
                matches.push(record);
            }
        }
    }
    return { domain, query: query || '*', count: matches.length, controllers: matches };
}

function handleListPhosphorIcons(args) {
    const filter = String((args && args.filter) || '').trim().toLowerCase();
    const report = scanUsedIcons();
    const icons = filter
        ? report.bundledIcons.filter((ic) => ic.toLowerCase().includes(filter))
        : report.bundledIcons;
    return {
        bundledCount: report.bundledCount,
        usedCount: report.usedCount,
        missing: report.missing,
        filter: filter || '*',
        matchedCount: icons.length,
        icons
    };
}

function handleRunSmoke(args) {
    const target = String((args && args.target) || 'all').trim().toLowerCase();
    if (!target || target === 'all') {
        const res = safeExec(process.execPath, [path.join(REPO_ROOT, 'tools', 'run-smoke.js')], 45000);
        const lines = (res.stdout + '\n' + res.stderr).trim().split(/\r?\n/);
        return {
            ok: res.status === 0,
            exitCode: res.status,
            summary: lines.slice(-25).join('\n')
        };
    }

    const smokeDir = path.join(REPO_ROOT, 'tools', 'smoke');
    const files = fs.readdirSync(smokeDir).filter((f) => f.endsWith('.js'));
    const matched = files.filter((f) => f.toLowerCase().includes(target));
    if (matched.length === 0) {
        return { ok: false, error: `No smoke script matching "${target}". Available: ${files.join(', ')}` };
    }
    const runs = matched.map((f) => {
        const res = safeExec(process.execPath, [path.join(smokeDir, f)], 20000);
        return {
            script: `tools/smoke/${f}`,
            ok: res.status === 0,
            exitCode: res.status,
            output: (res.stdout + '\n' + res.stderr).trim().slice(-3000)
        };
    });
    return { ok: runs.every((r) => r.ok), runs };
}

function handleRunUiE2e() {
    const res = safeExec(process.execPath, [path.join(REPO_ROOT, 'tools', 'ui-e2e', 'chrome-e2e-audit.js')], 60000);
    const lines = (res.stdout + '\n' + res.stderr).trim().split(/\r?\n/);
    return {
        ok: res.status === 0,
        exitCode: res.status,
        summary: lines.slice(-30).join('\n')
    };
}

function dispatchTool(name, args) {
    switch (name) {
        case 'textoro_project_health':
            return handleProjectHealth();
        case 'textoro_lookup_controller':
            return handleLookupController(args || {});
        case 'textoro_trace_property':
            if (!args || !args.query) throw new Error('Missing required argument: query');
            return traceProperty(args.query);
        case 'textoro_list_phosphor_icons':
            return handleListPhosphorIcons(args || {});
        case 'textoro_eval_expression':
            if (!args || !args.expressionPath) throw new Error('Missing required argument: expressionPath');
            return evalExpression(args.expressionPath, args);
        case 'textoro_run_smoke':
            return handleRunSmoke(args || {});
        case 'textoro_run_ui_e2e':
            return handleRunUiE2e();
        default:
            throw new Error(`Unknown tool: ${name}`);
    }
}

function sendJson(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
}

function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const { id, method, params } = msg;

    // Notifications have no id and expect no response
    if (id === undefined || id === null) return;

    try {
        if (method === 'initialize') {
            return sendJson({
                jsonrpc: '2.0',
                id,
                result: {
                    protocolVersion: (params && params.protocolVersion) || '2024-11-05',
                    capabilities: { tools: {} },
                    serverInfo: SERVER_INFO
                }
            });
        }
        if (method === 'ping') {
            return sendJson({ jsonrpc: '2.0', id, result: {} });
        }
        if (method === 'tools/list') {
            return sendJson({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
        }
        if (method === 'tools/call') {
            const toolName = params && params.name;
            const toolArgs = (params && params.arguments) || {};
            try {
                const data = dispatchTool(toolName, toolArgs);
                return sendJson({
                    jsonrpc: '2.0',
                    id,
                    result: {
                        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
                        isError: data && data.ok === false
                    }
                });
            } catch (toolErr) {
                return sendJson({
                    jsonrpc: '2.0',
                    id,
                    result: {
                        content: [{ type: 'text', text: 'Error: ' + toolErr.message }],
                        isError: true
                    }
                });
            }
        }

        return sendJson({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${method}` }
        });
    } catch (err) {
        return sendJson({
            jsonrpc: '2.0',
            id,
            error: { code: -32603, message: err.message }
        });
    }
}

function startServer() {
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
            handleMessage(JSON.parse(trimmed));
        } catch (err) {
            process.stderr.write('[textoro-studio MCP] Invalid JSON input: ' + err.message + '\n');
        }
    });
    process.stderr.write('[textoro-studio MCP] Ready on stdio (7 tools registered).\n');
}

if (require.main === module) {
    startServer();
}

module.exports = { TOOLS, dispatchTool, startServer };
