#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Proactive Audit Behavioral Fixes
 *
 * Tests with live mock AE / Host evaluation:
 * 1. MotionManager._mapOptsToControllerNames preserves explicit zero values
 *    (easingType=0, easingStrength=0, scaleFrom=0, inEnd=0).
 * 2. applyMotionPreset / applyMotionPresetMulti / applyTypewriterMulti avoid
 *    falsy `||` traps on 0 values.
 * 3. Motion expressions honor Motion Easing Strength in standard modes (eT 0..5),
 *    shared/easing.js preserves Spring Damping = 0, and shared/timing.js disables
 *    phantom OUT phase when syncMode == 1 on No-Out marker layers.
 * 4. Cursor range/rangeEnd & Blur range expressions strip \r\n on multiline text
 *    and cursor range defaults show = 0 when Show Cursor control is missing.
 * 5. InspectorManager recreates Cursor Blink when re-enabled after Type Blur,
 *    syncs setOriginalText on customText edits, and guards timing marker GAP.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

let fails = 0;
function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        console.log('  PASS: ' + msg);
    }
}

console.log('[SMOKE][audit-fixes] Running behavioral & contract checks...');

const motionMgr = readText('host/modules/MotionManager.jsx');
const multiMgr = readText('host/modules/MultiLinesManager.jsx');
const inspMgr = readText('host/modules/InspectorManager.jsx');
const ctrlMgr = readText('host/modules/ControllerManager.jsx');
const easingExpr = readText('host/expressions/shared/easing.js');
const timingExpr = readText('host/expressions/shared/timing.js');
const posExpr = readText('host/expressions/motion/v1.0/position.js');
const scaleExpr = readText('host/expressions/motion/v1.0/scale.js');
const rotExpr = readText('host/expressions/motion/v1.0/rotation.js');
const opExpr = readText('host/expressions/motion/v1.0/opacity.js');
const curRangeExpr = readText('host/expressions/cursor/v1.0/range.js');
const curRangeEndExpr = readText('host/expressions/cursor/v1.0/rangeEnd.js');
const blurRangeStartExpr = readText('host/expressions/typewriter/v1.4/blurRangeStart.js');

// 1. Evaluate _mapOptsToControllerNames & _toFiniteNumber from MotionManager.jsx
const toFinMatch = motionMgr.match(/function _toFiniteNumber[\s\S]*?\n\}/);
const mapOptsMatch = motionMgr.match(/function _mapOptsToControllerNames[\s\S]*?\n\}/);
assert(Boolean(toFinMatch && mapOptsMatch), 'Extracted _toFiniteNumber and _mapOptsToControllerNames');
if (toFinMatch && mapOptsMatch) {
    const fn = new Function(toFinMatch[0] + '\n' + mapOptsMatch[0] + '\nreturn _mapOptsToControllerNames;');
    const mapFn = fn();
    const mapped = mapFn({
        inStart: 0,
        inEnd: 0,
        scaleFrom: 0,
        scaleTo: 0,
        easingType: 0,
        easingStrength: 0,
        springDamping: 0
    });
    assert(mapped['Motion In End'] === 0, '_mapOptsToControllerNames preserves inEnd = 0');
    assert(mapped['Scale From'] === 0, '_mapOptsToControllerNames preserves scaleFrom = 0');
    assert(mapped['Scale To'] === 0, '_mapOptsToControllerNames preserves scaleTo = 0');
    assert(mapped['Motion Easing Type'] === 0, '_mapOptsToControllerNames preserves easingType = 0 (Linear)');
    assert(mapped['Motion Easing Strength'] === 0, '_mapOptsToControllerNames preserves easingStrength = 0');
    assert(mapped['Spring Damping'] === 0, '_mapOptsToControllerNames preserves springDamping = 0');
}

// 2. No falsy `||` zero-clobbering in presets or multi-line apply
assert(!motionMgr.includes('v.scaleFrom ||'), 'applyMotionPreset avoids falsy v.scaleFrom || 100');
assert(!motionMgr.includes('v.easingType ||'), 'applyMotionPreset avoids falsy v.easingType || 1');
assert(!motionMgr.includes('v.easingStrength ||'), 'applyMotionPreset avoids falsy v.easingStrength || 100');
assert(!multiMgr.includes('opts.stagger || 0.5'), 'MultiLinesManager.applyTypewriterMulti avoids falsy stagger || 0.5');
assert(!multiMgr.includes('opts.inEnd || 2'), 'MultiLinesManager.applyTypewriterMulti avoids falsy inEnd || 2');

// 3. Evaluate all 4 Motion expressions built via real ControllerManager.buildMotionExpression()
const ctrlSb = {
    $: { global: {} },
    _debugLog: () => {},
    CONFIG: {}
};
vm.runInNewContext(ctrlMgr, ctrlSb);
ctrlSb.loadSharedExpression = (name) => name === 'easing' ? easingExpr : (name === 'timing' ? timingExpr : '');
ctrlSb.loadMotionExpression = (type) => readText('host/expressions/motion/v1.0/' + type + '.js');

function runMotionExpr(exprTypeOrCode, env) {
    let assembled = exprTypeOrCode;
    if (/^(position|scale|rotation|opacity)$/.test(exprTypeOrCode)) {
        assembled = ctrlSb.buildMotionExpression(exprTypeOrCode, ['easing', 'timing']);
    } else {
        assembled = easingExpr + '\n' + timingExpr + '\n' + exprTypeOrCode;
    }
    // Bridge AE vector-operator overloading (`Array + [oX, oY]`, `Array * scalar`) to plain V8 JS
    assembled = assembled
        .replace(/value\.length > 2 \? \[value\[0\] \+ oX, value\[1\] \+ oY, value\[2\]\] : value \+ \[oX, oY\];/, 'Array.isArray(value) ? [value[0] + oX, value[1] + oY] : value + oX;')
        .replace(/value \* \(sv \/ 100\);/, 'Array.isArray(value) ? [value[0] * (sv / 100), value[1] * (sv / 100)] : value * (sv / 100);');
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const effect = (name) => {
        if (!(name in env.effects)) throw new Error('missing ' + name);
        const v = env.effects[name];
        const prop = { value: v, valueOf: () => v };
        return () => prop;
    };
    const thisLayer = {
        marker: {
            numKeys: env.markers.length,
            key: (idx) => env.markers[idx - 1]
        }
    };
    return vm.runInNewContext(assembled, {
        Math, Number, String, Array,
        effect, thisLayer,
        inPoint: env.inPoint || 0,
        time: env.time,
        value: env.value,
        clamp
    });
}

// Verify buildMotionExpression output across all 4 channels (active + inactive)
const builtScaleActive = runMotionExpr('scale', {
    time: 0.5, value: [100, 100], markers: [],
    effects: { 'Animate Scale': 1, 'Scale From': 0, 'Scale To': 100, 'Scale Link Mode': 0, 'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1, 'Motion Sync Mode': 0, 'Motion Easing Type': 1, 'Motion Easing Strength': 100 }
});
assert(Array.isArray(builtScaleActive) && Math.abs(builtScaleActive[0] - 75) < 1e-6, 'buildMotionExpression("scale") evaluates Ease Out midpoint == 75 (' + builtScaleActive + ')');
const builtRotActive = runMotionExpr('rotation', {
    time: 0.5, value: 10, markers: [],
    effects: { 'Animate Rotation': 1, 'Rot From': 0, 'Rot To': 90, 'Rot Link Mode': 0, 'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1, 'Motion Sync Mode': 0, 'Motion Easing Type': 0, 'Motion Easing Strength': 100 }
});
assert(Math.abs(builtRotActive - 55) < 1e-6, 'buildMotionExpression("rotation") evaluates Linear midpoint + base == 55 (' + builtRotActive + ')');
const builtOpActive = runMotionExpr('opacity', {
    time: 0.5, value: 100, markers: [],
    effects: { 'Animate Opacity': 1, 'Opacity From': 0, 'Opacity To': 100, 'Opacity Link Mode': 0, 'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1, 'Motion Sync Mode': 0, 'Motion Easing Type': 0, 'Motion Easing Strength': 100 }
});
assert(Math.abs(builtOpActive - 50) < 1e-6, 'buildMotionExpression("opacity") evaluates Linear midpoint == 50 (' + builtOpActive + ')');
const builtPosActive = runMotionExpr('position', {
    time: 0.5, value: [100, 200], markers: [],
    effects: { 'Animate Position': 1, 'Pos From X': 0, 'Pos From Y': 100, 'Pos To X': 40, 'Pos To Y': 0, 'Pos Link Mode': 0, 'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1, 'Motion Sync Mode': 0, 'Motion Easing Type': 0, 'Motion Easing Strength': 100 }
});
assert(Math.abs(builtPosActive[0] - 120) < 1e-6 && Math.abs(builtPosActive[1] - 250) < 1e-6, 'buildMotionExpression("position") evaluates Linear offset cleanly (' + builtPosActive + ')');
const builtScaleOff = runMotionExpr('scale', { time: 0.5, value: [120, 120], markers: [], effects: { 'Animate Scale': 0 } });
assert(builtScaleOff[0] === 120, 'buildMotionExpression("scale") returns base value cleanly when Animate Scale == 0');

const easeMidDefault = runMotionExpr(posExpr, {
    time: 0.5,
    value: [0, 0],
    markers: [],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 0,
        'Pos To X': 100, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': -1, 'Motion Out End': -1,
        'Motion Sync Mode': 0,
        'Motion Easing Type': 1,
        'Motion Easing Strength': 100
    }
});
assert(Math.abs(easeMidDefault[0] - 75) < 1e-6, 'Ease Out midpoint at 100% strength == 75 (' + easeMidDefault[0] + ')');

const easeMidZeroStr = runMotionExpr(posExpr, {
    time: 0.5,
    value: [0, 0],
    markers: [],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 0,
        'Pos To X': 100, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': -1, 'Motion Out End': -1,
        'Motion Sync Mode': 0,
        'Motion Easing Type': 1,
        'Motion Easing Strength': 0
    }
});
assert(Math.abs(easeMidZeroStr[0] - 50) < 1e-6, 'Ease Out midpoint at 0% strength blends to linear 50 (' + easeMidZeroStr[0] + ')');

const easeMidOverStr = runMotionExpr(posExpr, {
    time: 0.5,
    value: [0, 0],
    markers: [],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 0,
        'Pos To X': 100, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': -1, 'Motion Out End': -1,
        'Motion Sync Mode': 0,
        'Motion Easing Type': 1,
        'Motion Easing Strength': 120
    }
});
var expected120Mid = 100 * (1 - Math.pow(0.5, 2.2));
assert(Math.abs(easeMidOverStr[0] - expected120Mid) < 1e-6, 'Ease Out midpoint at 120% strength scales monotonically via power 2.2 to ' + expected120Mid.toFixed(3) + ' (' + easeMidOverStr[0] + ')');

// Verify all 4 motion expressions + fallback V2 expressions include Motion Easing Strength in non-physics branch
assert(scaleExpr.includes('Motion Easing Strength') && rotExpr.includes('Motion Easing Strength') && opExpr.includes('Motion Easing Strength'),
    'scale/rotation/opacity expressions all evaluate Motion Easing Strength');
assert(motionMgr.includes('var eStr=1;try{eStr=effect("Motion Easing Strength")(1).value/100;}'),
    'MotionManager V2 inline fallback expressions also honor Motion Easing Strength');

// Verify No-Out marker sync disables phantom Motion Out
const syncNoOutPos = runMotionExpr(posExpr, {
    time: 4.5,
    value: [0, 0],
    markers: [
        { comment: 'IN_START', time: 0 },
        { comment: 'IN_END', time: 1 }
    ],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 200,
        'Pos To X': 0, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': 4, 'Motion Out End': 4.6,
        'Motion Sync Mode': 1,
        'Motion Easing Type': 1,
        'Motion Easing Strength': 100
    }
});
assert(Math.abs(syncNoOutPos[1] - 0) < 1e-6, 'syncMode == 1 without OUT markers prevents phantom OUT motion (' + syncNoOutPos[1] + ')');
assert(ctrlMgr.includes('hasOut=(outE>=outS)') && ctrlMgr.includes('else{outS=-1;outE=-1;hasOut=false;}') && ctrlMgr.includes('explicitOutDisabled'), 'ControllerManager.getTimingSyncCode includes authoritative boolean hasOut No-Out marker guard');

// Verify negative-time OUT markers (trimmed layer before t=0) still run OUT motion via hasOut boolean
const syncNegOutPos = runMotionExpr(posExpr, {
    time: -0.5,
    value: [0, 0],
    markers: [
        { comment: 'IN_START', time: -3 },
        { comment: 'IN_END', time: -2 },
        { comment: 'OUT_START', time: -1 },
        { comment: 'OUT_END', time: 0 }
    ],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 200,
        'Pos To X': 0, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': 4, 'Motion Out End': 5,
        'Motion Sync Mode': 1,
        'Motion Easing Type': 0,
        'Motion Easing Strength': 100
    }
});
assert(Math.abs(syncNegOutPos[1] - 100) < 1e-6, 'H-11 negative-time OUT markers activate OUT motion cleanly (' + syncNegOutPos[1] + ')');

// Verify solveSpring(t, 180, 0, 1, 0) actually uses c=0 (undamped cos wave -> value at pi/w0 is ~2.0, not damped)
const springSandbox = {};
new Function('sb', easingExpr + '\nsb.solveSpring = solveSpring;')(springSandbox);
const tHalfPeriod = Math.PI / Math.sqrt(180);
const valUndamped = springSandbox.solveSpring(tHalfPeriod, 180, 0, 1, 0);
assert(Math.abs(valUndamped - 2.0) < 1e-6, 'solveSpring honors explicit damping c=0 (peak = 2.0, got ' + valUndamped.toFixed(6) + ')');
const valZeroK = springSandbox.solveSpring(tHalfPeriod, 0, 10, 0, 0);
assert(Number.isFinite(valZeroK) && valZeroK >= 0 && valZeroK < 0.01, 'H-13 solveSpring honors explicit k=0, m=0 without falsy fallback to k=180/m=1 (got ' + valZeroK + ')');

// 4. Cursor range / rangeEnd & Blur multiline checks
function evalSelectorExpr(code, opts) {
    const effect = (name) => {
        if (!(name in opts.effects)) throw new Error('missing ' + name);
        const v = opts.effects[name];
        const prop = { value: v, valueOf: () => v };
        return () => prop;
    };
    const text = { sourceText: opts.sourceText };
    const vm = require('vm');
    return vm.runInNewContext(code, { effect, text, time: opts.time || 0, inPoint: 0, thisLayer: opts.thisLayer || { marker: { numKeys: 0 } } });
}

const rMissingShow = evalSelectorExpr(curRangeExpr, { effects: {}, sourceText: 'Hello' });
const rEndMissingShow = evalSelectorExpr(curRangeEndExpr, { effects: {}, sourceText: 'Hello' });
assert(rMissingShow === 0 && rEndMissingShow === 0, 'Cursor range returns 0..0 when Show Cursor control is absent');

const multilineStart = evalSelectorExpr(curRangeExpr, {
    effects: { 'Show Cursor': 1, 'Type Blur': 0, 'Cursor Before Text': 0 },
    sourceText: 'Hello\r\nWorld|'
});
const multilineEnd = evalSelectorExpr(curRangeEndExpr, {
    effects: { 'Show Cursor': 1, 'Type Blur': 0, 'Cursor Before Text': 0 },
    sourceText: 'Hello\r\nWorld|'
});
// "HelloWorld|" has 11 chars -> cursor is last 1 char -> start = 10/11 * 100, end = 100
assert(Math.abs(multilineStart - (10 / 11) * 100) < 1e-6 && multilineEnd === 100,
    'Cursor range strips \\r\\n on multiline text (start=' + multilineStart.toFixed(4) + ')');

assert(blurRangeStartExpr.includes('.replace(/[\\r\\n\\u0003]/g, "")') && blurRangeStartExpr.includes('_aeCharCount'), 'blurRangeStart strips \\r\\n\\u0003 and counts Unicode code points on multiline text');

// 5. InspectorManager recovery & safety checks
assert(inspMgr.includes('_createCursorAnimator(aBlink)'), 'InspectorManager recreates Cursor Blink animator when cursor is re-enabled after Blur');
assert(inspMgr.includes('setOriginalText(layer, tw.customText)'), 'InspectorManager syncs Layer Comment via setOriginalText when customText updates');
assert(inspMgr.includes('txGetCompFrameStep('), 'InspectorManager._updateTypewriterTimingMarkers enforces comp-frame GAP separation');

// 6. Arabic / RTL text creation & stale synced txtInput guard
const twPanel = readText('js/panels/TypewriterPanel.js');
const twMgr = readText('host/modules/TypewriterManager.jsx');
assert(
    twPanel.includes('_txtInputFromSync') &&
    twPanel.includes('DEFAULT_RTL_TEXT') &&
    twPanel.includes("txtInput.dir = (dir === 'rtl') ? 'rtl' : 'ltr'"),
    'TypewriterPanel clears stale synced txtInput on deselection/direction switch and syncs RTL dir'
);
assert(
    twMgr.includes('return (opts.direction == "rtl") ? rtlDefault : ltrDefault;'),
    'TypewriterManager._getDefaultText creates Arabic default text when direction == rtl and customText is null'
);

// 7. Deep Forensic Audit Regression Suite (Phases 1-4)
console.log('[SMOKE][audit-fixes] Running forensic audit regression checks...');

// 7a. Zero localized .property("Marker") or invalid ExtendScript markers.key(i) in host/modules/*.jsx
const hostModDir = path.join(ROOT, 'host', 'modules');
const hostModFiles = fs.readdirSync(hostModDir).filter((f) => f.endsWith('.jsx'));
const badMarkerProp = [];
const badMarkersKey = [];
for (const mf of hostModFiles) {
    const src = fs.readFileSync(path.join(hostModDir, mf), 'utf8');
    if (/\.property\(\s*["']Marker["']\s*\)/.test(src)) badMarkerProp.push(mf);
    if (/\bmarkers\.key\s*\(/.test(src)) badMarkersKey.push(mf);
}
assert(badMarkerProp.length === 0, 'Zero localized .property("Marker") calls in host/modules/*.jsx (' + badMarkerProp.join(', ') + ')');
assert(badMarkersKey.length === 0, 'Zero invalid ExtendScript markers.key() calls in host/modules/*.jsx (' + badMarkersKey.join(', ') + ')');

// 7b. Utilities.jsx _TBM / _M ID System
const utilsJsx = readText('host/modules/Utilities.jsx');
const idSandbox = {};
const parseFnSrc = utilsJsx.match(/function parseLayerName\([\s\S]*?\n\}/);
const buildFnSrc = utilsJsx.match(/function buildLayerName\([\s\S]*?\n\}/);
assert(Boolean(parseFnSrc && buildFnSrc), 'Extracted parseLayerName & buildLayerName from Utilities.jsx');
if (parseFnSrc && buildFnSrc) {
    new Function('sb', parseFnSrc[0] + '\n' + buildFnSrc[0] + '\nsb.parse=parseLayerName;sb.build=buildLayerName;')(idSandbox);
    const parsedTBM = idSandbox.parse('tx_abc123_TBM');
    assert(parsedTBM && parsedTBM.baseId === 'tx_abc123' && parsedTBM.hasT && parsedTBM.hasB && parsedTBM.hasM,
        'parseLayerName parses _TBM flag cleanly');
    const parsedM = idSandbox.parse('tx_abc123_M');
    assert(parsedM && parsedM.baseId === 'tx_abc123' && !parsedM.hasT && !parsedM.hasB && parsedM.hasM,
        'parseLayerName parses _M flag cleanly');
    assert(idSandbox.build('tx_abc123', true, true, true) === 'tx_abc123_TBM',
        'buildLayerName constructs _TBM cleanly');
}

// 7c. TimeUtils decimal seconds parsing
const timeUtilsSrc = readText('js/time/TimeUtils.js');
const timeCtx = {
    TEXTORO: { log: () => {}, warn: () => {}, error: () => {} },
    window: {},
    document: {
        getElementById: (id) => ({ value: timeCtx._vals[id] || '' }),
        querySelectorAll: () => []
    },
    _vals: { tDec: '0.5', tDec2: '2.5', tSF: '1:10', tInt: '3' }
};
vm.runInNewContext(timeUtilsSrc, timeCtx);
timeCtx.TEXTORO.Time.setFPS(25);
assert(Math.abs(timeCtx.TEXTORO.Time.getInputSeconds('tDec') - 0.5) < 1e-6, 'TimeUtils.getInputSeconds("0.5") == 0.5s');
assert(Math.abs(timeCtx.TEXTORO.Time.getInputSeconds('tDec2') - 2.5) < 1e-6, 'TimeUtils.getInputSeconds("2.5") == 2.5s');
assert(Math.abs(timeCtx.TEXTORO.Time.getInputSeconds('tSF') - 1.4) < 1e-6, 'TimeUtils.getInputSeconds("1:10") at 25fps == 1.4s');
assert(Math.abs(timeCtx.TEXTORO.Time.getInputSeconds('tInt') - 3.0) < 1e-6, 'TimeUtils.getInputSeconds("3") == 3.0s');

// 7d. Overdamped solveSettlingTime (no premature snap teleport)
const settlingSandbox = {};
new Function('sb', easingExpr + '\nsb.solveSettlingTime = solveSettlingTime;')(settlingSandbox);
const tSettleOverdamped = settlingSandbox.solveSettlingTime(50, 100, 1);
assert(tSettleOverdamped >= 9.9, 'Overdamped solveSettlingTime(50,100,1) uses slow root r1 (>= 9.9s, got ' + tSettleOverdamped.toFixed(3) + 's)');

// 7e. Motion outE < outS guard (no phantom jump when OUT end < OUT start)
const invalidOutPos = runMotionExpr(posExpr, {
    time: 5.0,
    value: [0, 0],
    markers: [],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 200,
        'Pos To X': 0, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': 4, 'Motion Out End': 2,
        'Motion Sync Mode': 0,
        'Motion Easing Type': 1,
        'Motion Easing Strength': 100
    }
});
assert(Math.abs(invalidOutPos[1] - 0) < 1e-6, 'Motion position guards outE >= outS (does not teleport to OUT end, got ' + invalidOutPos[1] + ')');

// 7f. Box negative inPoint & manual mode fallback + Typewriter Live Text & monotonic Random Speed
const sizeExpr = readText('host/expressions/box/v1.0/size.js');
const srcText14 = readText('host/expressions/typewriter/v1.4/sourceText.js');
const blinkExpr = readText('host/expressions/cursor/v1.0/blink.js');
assert(sizeExpr.includes('hasInStart') && sizeExpr.includes('hasInEnd'), 'box/size.js uses boolean marker flags for negative inPoint');
assert(srcText14.includes('__doc.text') && srcText14.includes('hasOutStart'), 'typewriter/v1.4/sourceText.js fixes Live Text object and negative inPoint');

// Evaluate blink.js in manual mode (TW Auto == 0) across two half-periods (FPS-independent)
const blinkOn = vm.runInNewContext(blinkExpr, {
    time: 0.1,
    inPoint: 0,
    thisLayer: { marker: { numKeys: 0 } },
    effect: (n) => () => {
        const v = { 'Show Cursor': 1, 'Type Blur': 0, 'Blink Speed': 2, 'Blink In Hold': 0, 'TW Auto': 0, 'TW Progress': 50 }[n] || 0;
        return { value: v, valueOf: () => v };
    }
});
const blinkOff = vm.runInNewContext(blinkExpr, {
    time: 0.3,
    inPoint: 0,
    thisLayer: { marker: { numKeys: 0 } },
    effect: (n) => () => {
        const v = { 'Show Cursor': 1, 'Type Blur': 0, 'Blink Speed': 2, 'Blink In Hold': 0, 'TW Auto': 0, 'TW Progress': 50 }[n] || 0;
        return { value: v, valueOf: () => v };
    }
});
assert(blinkOn === 100 && blinkOff === 0, 'cursor/blink.js blinks in manual mode (TW Auto == 0) with time-based half-period');

const aeClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const aeLinear = (t, tMin, tMax, v1, v2) => {
    if (tMax === tMin) return v2;
    const f = aeClamp((t - tMin) / (tMax - tMin), 0, 1);
    return v1 + (v2 - v1) * f;
};

// Evaluate Live Text object + monotonic Random Speed
const liveDocOut = vm.runInNewContext(srcText14, {
    time: 2.5,
    inPoint: 0,
    clamp: aeClamp,
    linear: aeLinear,
    value: { text: 'Hello Live', toString: () => '[object Object]' },
    thisLayer: { marker: { numKeys: 2, key: (i) => ([{ comment: 'IN_START', time: 0 }, { comment: 'IN_END', time: 2 }])[i - 1] } },
    effect: (n) => () => {
        const v = { 'TW Auto': 1, 'Live Text': 1, 'Show Cursor': 0, 'Easing Type': 0, 'Easing Strength': 100 }[n] || 0;
        return { value: v, valueOf: () => v };
    }
});
assert(liveDocOut === 'Hello Live', 'sourceText.js Live Text returns actual text string, never "undefined" (got ' + JSON.stringify(liveDocOut) + ')');

let prevLen = -1;
let monotonic = true;
for (let step = 0; step <= 20; step++) {
    const tSample = step * 0.1;
    const outStr = vm.runInNewContext(srcText14, {
        time: tSample,
        inPoint: 0,
        index: 1,
        clamp: aeClamp,
        linear: aeLinear,
        value: 'Monotonic Random Speed Test String',
        thisLayer: { marker: { numKeys: 3, key: (i) => ([{ comment: 'TW_TEXT:Monotonic Random Speed Test String', time: -10 }, { comment: 'IN_START', time: 0 }, { comment: 'IN_END', time: 2 }])[i - 1] } },
        effect: (n) => () => {
            const v = { 'TW Auto': 1, 'Live Text': 0, 'Show Cursor': 0, 'Random Speed': 100, 'Easing Type': 0, 'Easing Strength': 100 }[n] || 0;
            return { value: v, valueOf: () => v };
        }
    });
    if (outStr.length < prevLen) { monotonic = false; break; }
    prevLen = outStr.length;
}
assert(monotonic && prevLen === 'Monotonic Random Speed Test String'.length, 'sourceText.js Random Speed is strictly monotonic during IN');

// 7g. Client & CSS & BoxManager contract regressions
const settingsJs = readText('js/panels/SettingsPanel.js');
const presetsJs = readText('js/panels/PresetsPanel.js');
const inspJs = readText('js/panels/InspectorPanel.js');
const boxMgrJsx = readText('host/modules/BoxManager.jsx');
const ctrlCss = readText('css/src/03-panels/panel-control.css');
const presetsCss = readText('css/src/03-panels/panel-presets.css');
const modalsCss = readText('css/src/02-components/modals.css');
assert(settingsJs.includes("run('setPresetsPathSetting'"), 'SettingsPanel.browsePresetsFolder persists selected path via setPresetsPathSetting');
assert(presetsJs.includes("norm === 'compound' || norm === 'templates'"), 'PresetsPanel.setFilter handles compound/templates cleanly without emptying list');
assert(!inspJs.includes('use4Corners: getChecked'), 'InspectorPanel does not send use4Corners in live box diffs');
assert(!boxMgrJsx.includes('* 360 / 100'), 'BoxManager uses Trim Offset directly in degrees');
assert(ctrlCss.includes('.inspector-motion-tab.active') && !ctrlCss.includes('.inspector-motion-tab, .soga-motion-tab.active'), 'panel-control.css fixes broken .inspector-motion-tab.active selector');
assert(presetsCss.includes('flex: 1 1 auto !important;') && presetsCss.includes('width: auto !important;'), 'panel-presets.css prevents #presetsWithTypewriterBtn clipping');
assert(modalsCss.includes('max-height: calc(100vh - 24px)') && modalsCss.includes('overflow-y: auto'), 'modals.css makes tall modals scrollable within small panels');

// 8. Production-hardening P0-P2 regressions
const elasticOpEnv = {
    Math,
    time: 0.25,
    inPoint: 0,
    value: 100,
    thisLayer: { marker: { numKeys: 0 } },
    effect: (name) => () => {
        const m = {
            'Animate Opacity': 1, 'Opacity From': 0, 'Opacity To': 100,
            'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1,
            'Motion Sync Mode': 0, 'Motion Easing Type': 5, 'Motion Easing Strength': 150
        };
        const v = m[name] !== undefined ? m[name] : 0;
        return { value: v, valueOf: () => v };
    }
};
const elasticOp = vm.runInNewContext([easingExpr, timingExpr, opExpr].join('\n'), elasticOpEnv);
assert(typeof elasticOp === 'number' && elasticOp >= 0 && elasticOp <= 100, 'opacity.js clamps Elastic / Strength > 100% strictly within [0, 100] (got ' + elasticOp + ')');

const physInvalidOutPos = runMotionExpr(posExpr, {
    time: 5.0,
    value: [0, 0],
    markers: [],
    effects: {
        'Animate Position': 1,
        'Pos From X': 0, 'Pos From Y': 200,
        'Pos To X': 0, 'Pos To Y': 0,
        'Motion In Start': 0, 'Motion In End': 1,
        'Motion Out Start': 4, 'Motion Out End': 2,
        'Motion Sync Mode': 0,
        'Motion Easing Type': 6,
        'Motion Easing Strength': 100,
        'Spring Stiffness': 180, 'Spring Damping': 18, 'Spring Mass': 1, 'Spring Velocity Boost': 0
    }
});
assert(Math.abs(physInvalidOutPos[1] - 0) < 1e-6, 'Physics mode guards outE >= outS against phantom OUT (got ' + physInvalidOutPos[1] + ')');

const numSpinnersJs = readText('js/ui/NumberSpinners.js');
const cfgJs = readText('js/core/Config.js');
assert(inspJs.includes("'outEnable'"), "InspectorPanel pruneToChangedOnly metaKeys includes 'outEnable'");
assert(numSpinnersJs.includes('input.disabled || input.readOnly'), 'NumberSpinners guards disabled/readOnly inputs across buttons/scrubbing');
assert(cfgJs.includes('TEXTORO.warn = function'), 'js/core/Config.js defines TEXTORO.warn');
assert(ctrlMgr.includes('if (!mainExpr) return "";'), 'ControllerManager.buildMotionExpression returns "" cleanly when mainExpr is missing');

if (fails > 0) {
    console.error('[SMOKE][audit-fixes] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][audit-fixes] ALL PASSED.');
