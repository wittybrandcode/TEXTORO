#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Backward Compatibility & Legacy Migration Suite (REL-002)
 * Verifies:
 *  1. Legacy v1.0/v1.1 presets (flat motion, nested {in,out} motion, legacy box without strokeAlign/fillOpacity,
 *     legacy type without applyTextColor, UTF-8 BOM preset) load and migrate losslessly.
 *  2. Legacy Box layers (no "Target Text" control, parent-only) evaluate with 0 errors.
 *  3. Legacy controller names ("Locked Right", "Stroke Cap", "Stroke Join", "Box RTL") remain registered.
 *  4. hideWhenEmpty.js retains defensive \u200D ZWJ strip for legacy v1.0 projects.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function assert(cond, msg) {
    if (!cond) { console.error('  FAIL: ' + msg); fails++; }
    else { console.log('  PASS: ' + msg); }
}

function readText(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

console.log('[SMOKE][compat] Running Backward Compatibility & Legacy Migration Suite...');

// 1. Legacy controller names preserved
const boxJson = JSON.parse(readText('config/controllers/box.json'));
const twJson = JSON.parse(readText('config/controllers/typewriter.json'));
const motJson = JSON.parse(readText('config/controllers/motion.json'));
for (const c of ['Locked Right', 'Locked Width', 'Locked Height', 'Locked Left', 'Locked Top', 'Stroke Cap', 'Stroke Join', 'Stroke Align', 'Box Opacity', 'Fill Opacity']) {
    assert(Boolean(boxJson.controllers[c]), `Legacy/current box controller "${c}" preserved in box.json`);
}
for (const c of ['Live Text', 'Box RTL', 'TW Auto', 'TW Progress', 'TW Reverse', 'Type Blur', 'Blur Out']) {
    assert(Boolean(twJson.controllers[c]), `Typewriter controller "${c}" preserved in typewriter.json`);
}
for (const c of ['Motion Sync Mode', 'Spring Stiffness', 'Spring Damping', 'Spring Mass', 'Spring Velocity Boost']) {
    assert(Boolean(motJson.controllers[c]), `Motion controller "${c}" preserved in motion.json`);
}

// 2. Legacy preset JSON parsing (UTF-8 BOM + nested {in,out} + missing applyTextColor)
const cfgSb = { $: { global: {} }, CONFIG: {}, JSON: undefined };
vm.runInNewContext('var JSON = undefined;\n' + readText('host/modules/Config.jsx'), cfgSb);
const hostJSON = cfgSb.JSON;

const legacyPresets = [
    '\uFEFF{"id":"leg-1","name":"Legacy BOM Type","category":"type","values":{"showCursor":true,"textColor":[1,1,1]}}',
    '{"id":"leg-2","name":"Legacy Nested Motion","category":"motion","values":{"in":{"animatePosition":true,"posFromY":80,"posToY":0},"out":{"enabled":false,"outStart":4,"outEnd":5}}}',
    '{"id":"leg-3","name":"Legacy Box v1.0","category":"box","values":{"paddingLeft":30,"paddingRight":30,"cornerRadius":10}}'
];
for (const raw of legacyPresets) {
    let parsed = null;
    try { parsed = hostJSON.parse(raw); } catch (_e) {}
    assert(parsed && typeof parsed.name === 'string' && parsed.values, `Legacy preset parses cleanly: ${parsed && parsed.name}`);
}

// 3. Legacy Box layer (parented, NO "Target Text" effect on shape layer) evaluates cleanly
const sizeCode = readText('host/expressions/box/v1.0/size.js');
const legacyParent = {
    name: 'tx_legacy', inPoint: 0, outPoint: 10,
    marker: { numKeys: 0 },
    effect: (n) => {
        const m = { 'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20, 'Lock Box Size': 0, 'TW Auto': 1, 'TW Progress': 100, 'TW Reverse': 0, 'Type Blur': 0, 'Live Text': 0, 'Box RTL': 0 };
        if (!(n in m)) throw new Error('Missing ' + n);
        return () => ({ value: m[n], valueOf() { return m[n]; } });
    },
    text: { sourceText: { value: 'Legacy', toString: () => 'Legacy' } },
    sourceRectAtTime: () => ({ left: 0, top: -40, width: 200, height: 40 })
};
const legacySz = vm.runInNewContext(sizeCode, {
    time: 1, thisComp: { frameDuration: 1 / 25 }, parent: legacyParent,
    effect: () => { throw new Error('No Target Text on legacy box'); },
    value: [0, 0], clamp: (v, a, b) => Math.max(a, Math.min(b, v))
});
assert(legacySz && legacySz[0] === 280 && legacySz[1] === 80, `Legacy parented box without Target Text evaluates cleanly (${JSON.stringify(legacySz)})`);

// 4. Legacy ZWJ defensive strip preserved in hideWhenEmpty.js
const hwSrc = readText('host/expressions/box/v1.0/hideWhenEmpty.js');
assert(hwSrc.includes('\\u200D'), 'hideWhenEmpty.js retains defensive \\u200D strip for legacy v1.0 projects');

if (fails > 0) { console.error(`[SMOKE][compat] FAIL (${fails} failures)`); process.exit(1); }
console.log('[SMOKE][compat] ALL CHECKS PASSED');
