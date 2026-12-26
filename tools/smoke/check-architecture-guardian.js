#!/usr/bin/env node
/**
 * TEXTORO Architecture Guardian — Automated Repository & Hook Integrity Audit
 * Enforces TEXTORO's directory topology, verified AE API invariants, single-source-of-truth
 * contracts (TextDocument, Physics, Controllers, Timing), retired dead-file bans,
 * and live behavioral self-testing of the `.agents/hooks/guardian-pre-tool.js` hook.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        console.log('  PASS: ' + msg);
    }
}

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function walkFiles(dir, relBase = '') {
    let out = [];
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) out = out.concat(walkFiles(abs, rel));
        else out.push({ abs, rel });
    }
    return out;
}

function stripComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

console.log('[SMOKE][guardian] Auditing TEXTORO Architecture Guardian & Methodology Invariants...');

// 1. Authorized Repository Root Topology
const ALLOWED_ROOT_DIRS = new Set(['.git', '.github', '.githooks', '.agents', 'assets', 'config', 'css', 'CSXS', 'dist', 'docs', 'host', 'js', 'tools']);
const ALLOWED_ROOT_FILES = new Set(['index.html', 'README.md', 'README.ar.md', 'CONTRIBUTING.md', 'LICENSE', 'AGENTS.md', '.gitignore', '.gitattributes', '.debug']);
const unexpectedRoot = [];
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.isDirectory()) {
        if (!ALLOWED_ROOT_DIRS.has(entry.name)) unexpectedRoot.push(entry.name + '/');
    } else {
        if (!ALLOWED_ROOT_FILES.has(entry.name)) unexpectedRoot.push(entry.name);
    }
}
assert(unexpectedRoot.length === 0, 'Topology: Zero unauthorized root files/directories (' + (unexpectedRoot.join(', ') || 'clean') + ')');

// 2. Host Root Topology (only host/index.jsx + host/AGENTS.md + modules/ + expressions/)
const unexpectedHost = [];
for (const entry of fs.readdirSync(path.join(ROOT, 'host'), { withFileTypes: true })) {
    if (entry.isDirectory()) {
        if (!new Set(['modules', 'expressions']).has(entry.name)) unexpectedHost.push('host/' + entry.name + '/');
    } else {
        if (!new Set(['index.jsx', 'AGENTS.md']).has(entry.name)) unexpectedHost.push('host/' + entry.name);
    }
}
assert(unexpectedHost.length === 0, 'Topology: host/ strictly partitioned into index.jsx, AGENTS.md, modules/, expressions/');

// 3. Retired Dead Files Must Not Resurface
const RETIRED_FILES = [
    'config/defaults.json',
    'config/expressions/_registry.json',
    'host/expressions/physics/spring.js',
    'assets/icon.png',
    'js/core/ErrorHandler.js',
    'js/legacy/aliases.js',
    'host/expressions/typewriter/v1.0/sourceText.js',
    'host/expressions/typewriter/v1.3/sourceText.js'
];
for (const rel of RETIRED_FILES) {
    assert(!fs.existsSync(path.join(ROOT, rel)), 'Retired dead artifact absent: ' + rel);
}

// 4. Zero Banned / Non-Existent AE APIs Across Entire Host & Expressions Tree
const hostFiles = walkFiles(path.join(ROOT, 'host'), 'host').filter((f) => /\.(jsx?|js)$/i.test(f.rel));
const bannedHits = [];
for (const f of hostFiles) {
    const src = stripComments(fs.readFileSync(f.abs, 'utf8'));
    if (/\bDirection\.(RIGHT_TO_LEFT|LEFT_TO_RIGHT)\b/.test(src)) bannedHits.push(f.rel + ' :: Direction.RIGHT_TO_LEFT');
    if (/ADBE Text Range Smoothness/.test(src)) bannedHits.push(f.rel + ' :: ADBE Text Range Smoothness');
    if (/ADBE Text Range Amount/.test(src)) bannedHits.push(f.rel + ' :: ADBE Text Range Amount');
    if (/content\s*\(\s*["']Rect["']\s*\)/.test(src)) bannedHits.push(f.rel + ' :: content("Rect")');
    if (/\bsetMotionGraphicsTemplateControllerName\b/.test(src)) bannedHits.push(f.rel + ' :: setMotionGraphicsTemplateControllerName');
    if (f.rel.startsWith('host/expressions/') && /\bthisLayer\.threeDLayer\b/.test(src)) bannedHits.push(f.rel + ' :: thisLayer.threeDLayer');
    if (f.rel.startsWith('host/modules/') && /['"][^'"]*thisLayer\.threeDLayer[^'"]*['"]/.test(src)) bannedHits.push(f.rel + ' :: expression string thisLayer.threeDLayer');
}
assert(bannedHits.length === 0, 'AE API Contract: Zero banned/hallucinated AE APIs in host/ (' + (bannedHits.join('; ') || '0 found') + ')');

// 5. Single Source of Truth Contracts (TextDocument, Physics, Box Comment Isolation)
const utilsSrc = readText('host/modules/Utilities.jsx');
const twSrc = readText('host/modules/TypewriterManager.jsx');
const inspSrc = readText('host/modules/InspectorManager.jsx');
const preSrc = readText('host/modules/PresetManager.jsx');
const boxSrc = readText('host/modules/BoxManager.jsx');
const indexHtml = readText('index.html');
const presetsPanelSrc = readText('js/panels/PresetsPanel.js');

assert(utilsSrc.includes('function enforceTextDocumentProperties('), 'Text Contract: Utilities.jsx owns canonical enforceTextDocumentProperties()');
assert(twSrc.includes('enforceTextDocumentProperties(') && inspSrc.includes('enforceTextDocumentProperties(') && preSrc.includes('enforceTextDocumentProperties('),
    'Text Contract: TypewriterManager, InspectorManager & PresetManager all delegate to enforceTextDocumentProperties()');

// Ensure no ad-hoc TextDocument direction / composerEngine mutations outside Utilities.jsx & MultiLinesManager.jsx copy
const adHocDirHits = [];
for (const f of hostFiles) {
    if (f.rel === 'host/modules/Utilities.jsx' || f.rel === 'host/modules/MultiLinesManager.jsx') continue;
    const src = stripComments(fs.readFileSync(f.abs, 'utf8'));
    if (/\bParagraphDirection\b|\bComposerEngine\b|\b[A-Za-z0-9_]*doc[A-Za-z0-9_]*\.direction\s*=(?!=)/i.test(src)) {
        adHocDirHits.push(f.rel);
    }
}
assert(adHocDirHits.length === 0, 'Text Contract: Zero ad-hoc TextDocument direction/composerEngine writes outside Utilities.jsx/MultiLinesManager.jsx (' + (adHocDirHits.join(', ') || '0 found') + ')');

assert(!/\.comment\s*=/.test(stripComments(boxSrc)), 'Box Isolation: BoxManager.jsx never overwrites layer.comment');
assert(indexHtml.includes('host/expressions/shared/easing.js') && presetsPanelSrc.includes('window.solveSpring') && !fs.existsSync(path.join(ROOT, 'js', 'ui', 'PhysicsVisualizer.js')),
    'Physics Contract: index.html loads canonical shared/easing.js consumed directly by PresetsPanel.js (retired PhysicsVisualizer.js absent)');

// 6. Guardian & AI DevKit v2.0 Customization Artifacts Presence & JSON Validity
const guardianFiles = [
    'AGENTS.md',
    'host/AGENTS.md',
    'host/expressions/AGENTS.md',
    'js/AGENTS.md',
    'config/AGENTS.md',
    '.agents/hooks.json',
    '.agents/hooks/session-health.js',
    '.agents/hooks/guardian-pre-tool.js',
    '.agents/hooks/guardian-command.js',
    '.agents/hooks/post-edit-autopilot.js',
    '.agents/hooks/verify-before-stop.js',
    '.agents/skills/textoro-guardian/SKILL.md',
    '.agents/skills/textoro-guardian/references/ae-verified-apis.md',
    '.agents/skills/textoro-feature-scaffold/SKILL.md',
    '.agents/skills/textoro-feature-scaffold/scripts/trace-property.js',
    '.agents/skills/textoro-ae-lab/SKILL.md',
    '.agents/skills/textoro-ae-lab/scripts/eval-expression-vm.js',
    '.agents/skills/textoro-ae-lab/scripts/run-ae-probe.ps1',
    '.agents/skills/textoro-ae-lab/references/ae-quirks-encyclopedia.md',
    '.agents/skills/textoro-ui-studio/SKILL.md',
    '.agents/skills/textoro-preset-mogrt/SKILL.md',
    '.agents/skills/textoro-release-commander/SKILL.md',
    '.agents/skills/textoro-release-commander/scripts/bump-version.js',
    '.agents/plugins/textoro-studio/plugin.json',
    '.agents/plugins/textoro-studio/mcp_config.json',
    '.agents/plugins/textoro-studio/server/textoro-mcp-server.js',
    'tools/ui-e2e/chrome-e2e-audit.js',
    'tools/smoke/check-phosphor-icons.js'
];
for (const gf of guardianFiles) {
    assert(fs.existsSync(path.join(ROOT, gf)), 'DevKit v2.0 asset exists: ' + gf);
}
// Validate YAML frontmatter on all 6 skills
for (const sk of ['textoro-guardian', 'textoro-feature-scaffold', 'textoro-ae-lab', 'textoro-ui-studio', 'textoro-preset-mogrt', 'textoro-release-commander']) {
    const md = readText(`.agents/skills/${sk}/SKILL.md`);
    assert(/^---\r?\n[\s\S]*?\bname:\s*[a-z0-9-]+\r?\n[\s\S]*?\bdescription:/m.test(md), `Skill frontmatter valid: ${sk}`);
}
let hooksParsed = null;
try {
    hooksParsed = JSON.parse(readText('.agents/hooks.json'));
} catch (_eH) {}
const gHook = hooksParsed && hooksParsed['textoro-architecture-guardian'];
assert(
    gHook && gHook.enabled === true &&
    Array.isArray(gHook.SessionStart) && gHook.SessionStart.length >= 1 &&
    Array.isArray(gHook.PreToolUse) && gHook.PreToolUse.length >= 2 &&
    Array.isArray(gHook.PostToolUse) && gHook.PostToolUse.length >= 1 &&
    Array.isArray(gHook.Stop) && gHook.Stop.length >= 1,
    'Guardian .agents/hooks.json is valid and registers all 4 lifecycle events (SessionStart, PreToolUse, PostToolUse, Stop)'
);

// 7. Behavioral Self-Test of Real-Time Lifecycle Hooks (Negative & Positive Fixtures)
function runHookScript(scriptName, payloadObj) {
    const res = cp.spawnSync(process.execPath, [path.join(ROOT, '.agents', 'hooks', scriptName)], {
        input: JSON.stringify(payloadObj || {}),
        encoding: 'utf8',
        cwd: path.join(ROOT, '.agents')
    });
    if (res.status !== 0) return { error: 'exit=' + res.status + ' stderr=' + res.stderr };
    return JSON.parse(res.stdout.trim());
}

function runHook(toolName, relPath, content) {
    const absPath = path.isAbsolute(relPath) ? relPath : path.join(ROOT, relPath);
    const args = toolName === 'write_file' ? { Path: absPath, Content: content } : { Path: absPath, Replacement: content };
    return runHookScript('guardian-pre-tool.js', { toolCall: { id: 'test', name: toolName, args } });
}

const negativeCases = [
    { label: 'deny direct css/style.css edit', tool: 'edit_file', rel: 'css/style.css', text: '.foo { color: red; }' },
    { label: 'deny dead Direction.RIGHT_TO_LEFT', tool: 'edit_file', rel: 'host/modules/TypewriterManager.jsx', text: 'doc.direction = Direction.RIGHT_TO_LEFT;' },
    { label: 'deny dead ADBE Text Range Smoothness', tool: 'edit_file', rel: 'host/modules/Utilities.jsx', text: 'adv.property("ADBE Text Range Smoothness").setValue(0);' },
    { label: 'deny dead ADBE Text Range Amount', tool: 'edit_file', rel: 'host/modules/TypewriterManager.jsx', text: 'adv.property("ADBE Text Range Amount").expression = "100";' },
    { label: 'deny dead content("Rect")', tool: 'edit_file', rel: 'host/modules/BoxManager.jsx', text: 'content("Rect").content("Path").size' },
    { label: 'deny ES6 const/arrow in ExtendScript', tool: 'edit_file', rel: 'host/modules/BoxManager.jsx', text: 'const fn = (x) => x + 1;' },
    { label: 'deny thisLayer.threeDLayer in expression', tool: 'edit_file', rel: 'host/expressions/box/v1.0/position.js', text: 'if (thisLayer.threeDLayer) { value; }' },
    { label: 'deny layer.comment write in BoxManager', tool: 'edit_file', rel: 'host/modules/BoxManager.jsx', text: 'shapeLayer.comment = "hack";' },
    { label: 'deny recreating retired spring.js', tool: 'write_file', rel: 'host/expressions/physics/spring.js', text: 'function solveSpring() {}' },
    { label: 'deny unauthorized root script', tool: 'write_file', rel: 'random-helper.js', text: 'console.log(1);' },
    { label: 'deny DEBUG: true in Config.js', tool: 'edit_file', rel: 'js/core/Config.js', text: 'DEBUG: true' },
    { label: 'deny fps = Math.round(...) in TimeUtils', tool: 'edit_file', rel: 'js/time/TimeUtils.js', text: 'fps = Math.round(rawFps);' },
    { label: 'deny template literal backtick in ExtendScript', tool: 'edit_file', rel: 'host/modules/Utilities.jsx', text: 'var s = `hello ${x}`;' },
    { label: 'deny trailing comma in ExtendScript', tool: 'edit_file', rel: 'host/modules/BoxManager.jsx', text: 'var cfg = { a: 1, };' },
    { label: 'deny hardcoded var GAP = 0.04 in MotionManager', tool: 'edit_file', rel: 'host/modules/MotionManager.jsx', text: 'var GAP = 0.04;' },
    { label: 'deny banned setMotionGraphicsTemplateControllerName in MogrtManager', tool: 'edit_file', rel: 'host/modules/MogrtManager.jsx', text: 'comp.setMotionGraphicsTemplateControllerName("x");' },
    { label: 'deny bare textProp.valueAtTime(t, true) cursor leak', tool: 'edit_file', rel: 'host/modules/InspectorManager.jsx', text: 'var d = textProp.valueAtTime(0, true);' },
    { label: 'deny unbundled Phosphor icon in index.html', tool: 'edit_file', rel: 'index.html', text: '<i class="ph-bold ph-unicorn-not-bundled"></i>' },
    { label: 'deny tautological assert(true) in smoke test', tool: 'edit_file', rel: 'tools/smoke/check-audit-fixes.js', text: 'assert(true, "fake pass");' },
    { label: 'deny editing forbidden Documents\\TEXTORO copy', tool: 'edit_file', rel: 'C:\\Users\\User\\Documents\\TEXTORO\\host\\modules\\BoxManager.jsx', text: 'var x = 1;' }
];
for (const tc of negativeCases) {
    const out = runHook(tc.tool, tc.rel, tc.text);
    assert(out && out.decision === 'deny' && typeof out.reason === 'string' && out.reason.length > 10,
        'PreToolUse file negative test (' + tc.label + ') -> ' + (out ? out.decision : 'err'));
}

const positiveCases = [
    { label: 'allow valid ES3 host edit with ParagraphDirection', tool: 'edit_file', rel: 'host/modules/Utilities.jsx', text: 'doc.direction = ParagraphDirection.DIRECTION_RIGHT_TO_LEFT;' },
    { label: 'allow modular CSS edit in css/src/', tool: 'edit_file', rel: 'css/src/03-panels/panel-type.css', text: '.panel-type { gap: 6px; }' },
    { label: 'allow bundled Phosphor ph-play-pause in index.html', tool: 'edit_file', rel: 'index.html', text: '<i class="ph-bold ph-play-pause"></i>' },
    { label: 'allow scoped host/AGENTS.md edit', tool: 'edit_file', rel: 'host/AGENTS.md', text: '# Host rules' },
    { label: 'allow smoke test edit mentioning banned tokens', tool: 'edit_file', rel: 'tools/smoke/check-text-color-enforcement.js', text: 'assert(!src.includes("Direction.RIGHT_TO_LEFT"), "banned check");' }
];
for (const pc of positiveCases) {
    const out = runHook(pc.tool, pc.rel, pc.text);
    assert(out && out.decision === 'allow', 'PreToolUse file positive test (' + pc.label + ') -> ' + (out ? out.decision : 'err'));
}

// 7b. Behavioral Self-Test of Command Guard, SessionStart, PostToolUse & Stop Hooks
const cmdDenyDocs = runHookScript('guardian-command.js', { toolCall: { name: 'run_command', args: { CommandLine: 'Set-Location C:\\Users\\User\\Documents\\TEXTORO; git status' } } });
const cmdAskForce = runHookScript('guardian-command.js', { toolCall: { name: 'run_command', args: { CommandLine: 'git push --force origin main' } } });
const cmdAllowSmoke = runHookScript('guardian-command.js', { toolCall: { name: 'run_command', args: { CommandLine: 'node tools/run-smoke.js' } } });
assert(cmdDenyDocs && cmdDenyDocs.decision === 'deny', 'Command Guard denies Documents\\TEXTORO commands');
assert(cmdAskForce && cmdAskForce.decision === 'ask', 'Command Guard requires confirmation for git push --force');
assert(cmdAllowSmoke && cmdAllowSmoke.decision === 'allow', 'Command Guard allows safe smoke command');

const sessOut = runHookScript('session-health.js', { hookEventName: 'SessionStart', conversationId: 'test' });
const sessMsg = sessOut && sessOut.injectSteps && sessOut.injectSteps[0] && sessOut.injectSteps[0].systemMessage && sessOut.injectSteps[0].systemMessage.systemMessage;
assert(typeof sessMsg === 'string' && sessMsg.includes('TEXTORO DevKit v2.0') && sessMsg.includes('AE Report:'),
    'SessionStart hook injects valid camelCase systemMessage with live workspace health');

const postOut = runHookScript('post-edit-autopilot.js', { toolCall: { name: 'edit_file', args: { Path: path.join(ROOT, 'index.html') } } });
assert(postOut && !postOut.overwriteResult, 'PostToolUse AutoPilot passes cleanly on current index.html (0 duplicate IDs)');

const stopLoopGuard = runHookScript('verify-before-stop.js', { continuationActive: true, terminationReason: 'NO_TOOL_CALL' });
const stopCancelGuard = runHookScript('verify-before-stop.js', { continuationActive: false, terminationReason: 'USER_CANCELED' });
assert(stopLoopGuard && stopLoopGuard.decision === 'allow' && stopCancelGuard && stopCancelGuard.decision === 'allow',
    'Stop hook loop-guard respects continuationActive=true and USER_CANCELED');

// 8. Behavioral Self-Test of Zero-Dependency Local MCP Server (via exact mcp_config.json command)
const mcpCfg = JSON.parse(readText('.agents/plugins/textoro-studio/mcp_config.json'));
const mcpSpec = mcpCfg && mcpCfg.mcpServers && mcpCfg.mcpServers['textoro-studio'];
assert(mcpSpec && mcpSpec.command === 'node' && Array.isArray(mcpSpec.args), 'MCP plugin mcp_config.json defines textoro-studio stdio server');

const mcpRequests = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'textoro_lookup_controller', arguments: { query: 'Blink In Hold', domain: 'typewriter' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'textoro_trace_property', arguments: { query: 'Blink In Hold' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'textoro_list_phosphor_icons', arguments: { filter: 'play-pause' } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'textoro_eval_expression', arguments: { expressionPath: 'host/expressions/cursor/v1.0/blink.js', time: 4.0, effects: { 'Blink In Hold': 0 } } } }
];
const mcpRun = cp.spawnSync(process.execPath, mcpSpec.args, {
    cwd: path.join(ROOT, '.agents', 'plugins', 'textoro-studio'),
    env: Object.assign({}, process.env, { PLUGIN_ROOT: path.join(ROOT, '.agents', 'plugins', 'textoro-studio') }),
    input: mcpRequests.map((r) => JSON.stringify(r)).join('\n') + '\n',
    encoding: 'utf8',
    timeout: 10000
});
const mcpResponses = String(mcpRun.stdout || '').trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
assert(mcpRun.status === 0 && mcpResponses.length === 6, `MCP stdio server answered all 6 JSON-RPC requests cleanly (got ${mcpResponses.length})`);
const rInit = mcpResponses.find((r) => r.id === 1);
const rList = mcpResponses.find((r) => r.id === 2);
const rCtrl = mcpResponses.find((r) => r.id === 3);
const rTrace = mcpResponses.find((r) => r.id === 4);
const rIcons = mcpResponses.find((r) => r.id === 5);
const rEval = mcpResponses.find((r) => r.id === 6);
assert(rInit && rInit.result && rInit.result.serverInfo && rInit.result.serverInfo.name === 'textoro-studio', 'MCP initialize handshake returns textoro-studio');
assert(rList && rList.result && Array.isArray(rList.result.tools) && rList.result.tools.length === 7, 'MCP tools/list exposes all 7 studio tools');
const ctrlData = rCtrl && rCtrl.result && JSON.parse(rCtrl.result.content[0].text);
const traceData = rTrace && rTrace.result && JSON.parse(rTrace.result.content[0].text);
const iconData = rIcons && rIcons.result && JSON.parse(rIcons.result.content[0].text);
const evalData = rEval && rEval.result && JSON.parse(rEval.result.content[0].text);
assert(ctrlData && ctrlData.count >= 1, 'MCP textoro_lookup_controller resolves "Blink In Hold" from SSOT registry');
assert(traceData && Array.isArray(traceData.layers) && traceData.layers.filter((l) => l.wired).length >= 7, 'MCP textoro_trace_property maps "Blink In Hold" across 7+ architectural layers');
assert(iconData && iconData.bundledCount >= 120 && iconData.missing.length === 0 && iconData.icons.includes('ph-play-pause'), 'MCP textoro_list_phosphor_icons validates bundled Phosphor-Bold subset');
assert(evalData && evalData.result === 0, 'MCP textoro_eval_expression evaluates blink.js(t=4.0, BlinkInHold=0) === 0');

// 9. Behavioral Dry-Run Test of Release Commander Atomic Version Bumper
const bumpDry = cp.spawnSync(process.execPath, [path.join(ROOT, '.agents', 'skills', 'textoro-release-commander', 'scripts', 'bump-version.js'), '9.9.9', '--dry-run'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 8000
});
assert(bumpDry.status === 0 && bumpDry.stdout.includes('12/12 files would change to 9.9.9'), 'Release Commander bump-version.js --dry-run matches all 12 target files');

if (fails > 0) {
    console.error('[SMOKE][guardian] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][guardian] ALL ARCHITECTURE GUARDIAN CHECKS PASSED.');
