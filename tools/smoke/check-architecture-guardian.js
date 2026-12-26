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
const ALLOWED_ROOT_FILES = new Set(['index.html', 'README.md', 'README.ar.md', 'AGENTS.md', '.gitignore', '.gitattributes', '.debug']);
const unexpectedRoot = [];
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.isDirectory()) {
        if (!ALLOWED_ROOT_DIRS.has(entry.name)) unexpectedRoot.push(entry.name + '/');
    } else {
        if (!ALLOWED_ROOT_FILES.has(entry.name)) unexpectedRoot.push(entry.name);
    }
}
assert(unexpectedRoot.length === 0, 'Topology: Zero unauthorized root files/directories (' + (unexpectedRoot.join(', ') || 'clean') + ')');

// 2. Host Root Topology (only host/index.jsx + modules/ + expressions/)
const unexpectedHost = [];
for (const entry of fs.readdirSync(path.join(ROOT, 'host'), { withFileTypes: true })) {
    if (entry.isDirectory()) {
        if (!new Set(['modules', 'expressions']).has(entry.name)) unexpectedHost.push('host/' + entry.name + '/');
    } else {
        if (entry.name !== 'index.jsx') unexpectedHost.push('host/' + entry.name);
    }
}
assert(unexpectedHost.length === 0, 'Topology: host/ strictly partitioned into index.jsx, modules/, expressions/');

// 3. Retired Dead Files Must Not Resurface
const RETIRED_FILES = [
    'config/defaults.json',
    'config/expressions/_registry.json',
    'host/expressions/physics/spring.js'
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
const physVisSrc = readText('js/ui/PhysicsVisualizer.js');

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
assert(indexHtml.includes('host/expressions/shared/easing.js') && physVisSrc.includes('solveSpring'),
    'Physics Contract: index.html loads canonical shared/easing.js consumed directly by PhysicsVisualizer.js');

// 6. Guardian Customization Artifacts Presence & JSON Validity
const guardianFiles = [
    'AGENTS.md',
    '.agents/hooks.json',
    '.agents/hooks/guardian-pre-tool.js',
    '.agents/skills/textoro-guardian/SKILL.md'
];
for (const gf of guardianFiles) {
    assert(fs.existsSync(path.join(ROOT, gf)), 'Guardian asset exists: ' + gf);
}
let hooksParsed = null;
try {
    hooksParsed = JSON.parse(readText('.agents/hooks.json'));
} catch (_eH) {}
assert(
    hooksParsed && hooksParsed['textoro-architecture-guardian'] && hooksParsed['textoro-architecture-guardian'].enabled === true &&
    Array.isArray(hooksParsed['textoro-architecture-guardian'].PreToolUse),
    'Guardian .agents/hooks.json is valid and registers PreToolUse hook'
);

// 7. Behavioral Self-Test of Real-Time PreToolUse Hook (Negative & Positive Fixtures)
function runHook(toolName, relPath, content) {
    const absPath = path.join(ROOT, relPath);
    const args = toolName === 'write_file' ? { Path: absPath, Content: content } : { Path: absPath, Replacement: content };
    const input = JSON.stringify({ toolCall: { id: 'test', name: toolName, args } });
    const res = cp.spawnSync(process.execPath, [path.join(ROOT, '.agents', 'hooks', 'guardian-pre-tool.js')], {
        input,
        encoding: 'utf8',
        cwd: path.join(ROOT, '.agents')
    });
    if (res.status !== 0) return { error: 'exit=' + res.status + ' stderr=' + res.stderr };
    return JSON.parse(res.stdout.trim());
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
    { label: 'deny banned setMotionGraphicsTemplateControllerName in MogrtManager', tool: 'edit_file', rel: 'host/modules/MogrtManager.jsx', text: 'comp.setMotionGraphicsTemplateControllerName("x");' }
];
for (const tc of negativeCases) {
    const out = runHook(tc.tool, tc.rel, tc.text);
    assert(out && out.decision === 'deny' && typeof out.reason === 'string' && out.reason.length > 10,
        'Hook negative test (' + tc.label + ') -> ' + (out ? out.decision : 'err'));
}

const positiveCases = [
    { label: 'allow valid ES3 host edit with ParagraphDirection', tool: 'edit_file', rel: 'host/modules/Utilities.jsx', text: 'doc.direction = ParagraphDirection.DIRECTION_RIGHT_TO_LEFT;' },
    { label: 'allow modular CSS edit in css/src/', tool: 'edit_file', rel: 'css/src/03-panels/panel-type.css', text: '.panel-type { gap: 6px; }' },
    { label: 'allow smoke test edit mentioning banned tokens', tool: 'edit_file', rel: 'tools/smoke/check-text-color-enforcement.js', text: 'assert(!src.includes("Direction.RIGHT_TO_LEFT"));' }
];
for (const pc of positiveCases) {
    const out = runHook(pc.tool, pc.rel, pc.text);
    assert(out && out.decision === 'allow', 'Hook positive test (' + pc.label + ') -> ' + (out ? out.decision : 'err'));
}

if (fails > 0) {
    console.error('[SMOKE][guardian] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][guardian] ALL ARCHITECTURE GUARDIAN CHECKS PASSED.');
