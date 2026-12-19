#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Box Geometry & Stroke Contract (BOX-001..008)
 * Reproduces and guards against:
 *  - BOX-001: Broken content("Rect").content("Path").size Inside Stroke Width clamp
 *  - BOX-002: Parenting transform reset for scale/rotation/anchor/3D orientation
 *  - BOX-003: Unparented mode (parentToText === false) via "Target Text" Layer Control
 *  - BOX-004: strokePath sequential Offset -> Align math, negative Path Offset collapse, Pill partial edges
 *  - BOX-005: 4-Corners proportional radius clamping & 4-vertex sharp corner emission
 *  - BOX-006: Narrow glyph (".", w=0.8px) collapse & hideWhenEmpty 1-instance cursor strip ("||")
 *  - BOX-007: Locked + Manual mode TW Progress check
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

function makeMarkers(arr) {
    return {
        numKeys: arr.length,
        key(i) { return { time: arr[i - 1].t, comment: arr[i - 1].c, value: { comment: arr[i - 1].c } }; }
    };
}

function makeEffects(map) {
    return function(name) {
        if (!(name in map)) throw new Error('Missing effect: ' + name);
        const val = map[name];
        return function() {
            const cur = typeof val === 'function' ? val(0) : val;
            return { value: cur, valueOf() { return cur; }, valueAtTime(t) { return typeof val === 'function' ? val(t) : val; } };
        };
    };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const linear = (t, a, b, c, d) => (b === a ? (t < a ? c : d) : c + (d - c) * clamp((t - a) / (b - a), 0, 1));

function evalExpr(rel, ctx, xform) {
    let code = readText(rel);
    if (xform) code = xform(code);
    return vm.runInNewContext(code, ctx);
}

console.log('[SMOKE][box-geometry] Verifying Box Geometry & Stroke contracts...');

// BOX-001: No dead content("Rect") path in BoxManager.jsx
const bmSrc = readText('host/modules/BoxManager.jsx');
assert(!/content\(["']Rect["']\)/.test(bmSrc), 'BOX-001: BoxManager.jsx has zero dead content("Rect") references');

// BOX-002: Parenting resets anchorPoint, scale, rotation, and 3D orientation/x/y/zRotation
assert(/transform\.scale\.setValue/.test(bmSrc) && /transform\.anchorPoint\.setValue/.test(bmSrc), 'BOX-002: BoxManager.jsx resets scale and anchorPoint on parenting');
assert(/transform\.orientation\.setValue/.test(bmSrc) || /transform\.zRotation\.setValue/.test(bmSrc), 'BOX-002: BoxManager.jsx resets 3D rotation/orientation on parenting');

// BOX-003: Unparented Box uses "Target Text" Layer Control (not layer.comment)
assert(/Target Text/.test(bmSrc) && !/TX_TARGET:/.test(bmSrc), 'BOX-003: Unparented Box uses ADBE Layer Control "Target Text" (never layer.comment)');
const targetLayer = {
    name: 'tx_target', inPoint: 0, outPoint: 10,
    marker: makeMarkers([]),
    effect: makeEffects({
        'Padding Left': 20, 'Padding Right': 20, 'Padding Top': 10, 'Padding Bottom': 10,
        'Lock Box Size': 1, 'Locked Width': 100, 'Locked Height': 40, 'Locked Left': 0, 'Locked Top': -40,
        'Type Blur': 0, 'Blur Out': 0, 'TW Auto': 0, 'TW Progress': 100, 'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 0,
        'Fill Opacity': 85, 'Show Cursor': 0
    }),
    text: { sourceText: { value: 'Hello', toString: () => 'Hello', valueAtTime: () => 'Hello' } },
    sourceRectAtTime: () => ({ left: 0, top: -40, width: 100, height: 40 })
};
const unpSize = evalExpr('host/expressions/box/v1.0/size.js', {
    time: 1, thisComp: { frameDuration: 1 / 24 }, hasParent: false, parent: null,
    effect: makeEffects({ 'Target Text': targetLayer }), value: [999, 999], clamp, linear
});
assert(Array.isArray(unpSize) && Math.abs(unpSize[0] - 140) < 0.01 && Math.abs(unpSize[1] - 60) < 0.01, `BOX-003: Unparented size.js resolves via Target Text (${JSON.stringify(unpSize)} === [140, 60])`);

// BOX-004a: Sequential Offset -> Align when pathOff=-10, sw=20, align=Outside (+10) -> effOff=0
const baseBoxEff = (overrides) => makeEffects(Object.assign({
    'Padding Left': 0, 'Padding Right': 0, 'Padding Top': 0, 'Padding Bottom': 0,
    'Lock Box Size': 1, 'Locked Width': 100, 'Locked Height': 60, 'Locked Left': 0, 'Locked Top': 0,
    'Type Blur': 0, 'Blur Out': 0, 'TW Auto': 0, 'TW Progress': 100, 'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 0,
    'Corner Radius': 5, 'Corner TL': 5, 'Corner TR': 5, 'Corner BR': 5, 'Corner BL': 5,
    'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 1, 'Stroke Left': 1,
    'Stroke Width': 20, 'Stroke Align': 2, 'Path Offset': -10
}, overrides));

const spCancel = evalExpr('host/expressions/box/v1.0/strokePath.js', {
    time: 0, thisComp: { frameDuration: 1 / 24 }, hasParent: true,
    parent: { name: 'tx_s', inPoint: 0, outPoint: 10, marker: makeMarkers([]), effect: baseBoxEff({}), text: { sourceText: { value: 'A', toString: () => 'A', valueAtTime: () => 'A' } }, sourceRectAtTime: () => ({ left: 0, top: 0, width: 100, height: 60 }) },
    createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }), clamp, linear
}, (c) => c.replace(/\{\{STROKE_RUN\}\}/g, '1'));
// After pathOff=-10 on r=5, Fill becomes sharp (r1=0). Outside align on sharp Fill keeps r2=0 -> pts[0] at [0,0], NOT [5,0]!
assert(spCancel && spCancel.pts && Math.abs(spCancel.pts[0][0] - 0) < 0.01 && Math.abs(spCancel.pts[0][1] - 0) < 0.01, `BOX-004: Sequential Offset(-10) + Outside(+10) yields sharp corner [0,0] matching Fill (got ${JSON.stringify(spCancel.pts[0])})`);

// BOX-004b: Inside Stroke Width clamping inside strokePath.js (sw=120 on 100x60 box -> sw_eff=60 -> alignShift=-30)
const spInsideClamp = evalExpr('host/expressions/box/v1.0/strokePath.js', {
    time: 0, thisComp: { frameDuration: 1 / 24 }, hasParent: true,
    parent: { name: 'tx_s', inPoint: 0, outPoint: 10, marker: makeMarkers([]), effect: baseBoxEff({ 'Stroke Width': 120, 'Stroke Align': 1, 'Path Offset': 0, 'Corner Radius': 0, 'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0 }), text: { sourceText: { value: 'A', toString: () => 'A', valueAtTime: () => 'A' } }, sourceRectAtTime: () => ({ left: 0, top: 0, width: 100, height: 60 }) },
    createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }), clamp, linear
}, (c) => c.replace(/\{\{STROKE_RUN\}\}/g, '1'));
assert(spInsideClamp && spInsideClamp.pts && Math.abs(spInsideClamp.pts[0][0] - 30) < 0.01 && Math.abs(spInsideClamp.pts[0][1] - 30) < 0.01, `BOX-001/004: Inside stroke sw=120 on 100x60 clamps shift to 30 (got pt0=${JSON.stringify(spInsideClamp.pts[0])})`);

// BOX-004c: Pill single-edge (100x100, r=50, Top-only) must NOT collapse to zero-length point
const spPill = evalExpr('host/expressions/box/v1.0/strokePath.js', {
    time: 0, thisComp: { frameDuration: 1 / 24 }, hasParent: true,
    parent: { name: 'tx_p', inPoint: 0, outPoint: 10, marker: makeMarkers([]), effect: baseBoxEff({ 'Locked Width': 100, 'Locked Height': 100, 'Corner Radius': 50, 'Corner TL': 50, 'Corner TR': 50, 'Corner BR': 50, 'Corner BL': 50, 'Stroke Top': 1, 'Stroke Right': 0, 'Stroke Bottom': 0, 'Stroke Left': 0, 'Stroke Width': 4, 'Stroke Align': 0, 'Path Offset': 0 }), text: { sourceText: { value: 'A', toString: () => 'A', valueAtTime: () => 'A' } }, sourceRectAtTime: () => ({ left: 0, top: 0, width: 100, height: 100 }) },
    createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }), clamp, linear
}, (c) => c.replace(/\{\{STROKE_RUN\}\}/g, '1'));
const pillSpanX = spPill && spPill.pts && spPill.pts.length >= 2 ? Math.abs(spPill.pts[spPill.pts.length - 1][0] - spPill.pts[0][0]) : 0;
assert(pillSpanX > 10, `BOX-004: Pill single-edge Top stroke has non-zero span (spanX=${pillSpanX.toFixed(2)}px)`);

// BOX-005: 4-Corners proportional clamping (200x100, rTL=80, others=0 -> rTL stays 80, NOT clamped to 50) + sharp r=0 emits 4 vertices
const p4Asym = evalExpr('host/expressions/box/v1.0/path4corners.js', {
    time: 0, thisComp: { frameDuration: 1 / 24 }, hasParent: true,
    parent: { name: 'tx_4', inPoint: 0, outPoint: 10, marker: makeMarkers([]), effect: baseBoxEff({ 'Locked Width': 200, 'Locked Height': 100, 'Corner TL': 80, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0 }), text: { sourceText: { value: 'A', toString: () => 'A', valueAtTime: () => 'A' } }, sourceRectAtTime: () => ({ left: 0, top: 0, width: 200, height: 100 }) },
    createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }), clamp, linear
});
assert(p4Asym && Math.abs(p4Asym.pts[0][0] - 80) < 0.01, `BOX-005: 4-Corners asymmetric rTL=80 on 200x100 preserved (got pt0.x=${p4Asym && p4Asym.pts[0][0]})`);
const p4Sharp = evalExpr('host/expressions/box/v1.0/path4corners.js', {
    time: 0, thisComp: { frameDuration: 1 / 24 }, hasParent: true,
    parent: { name: 'tx_4', inPoint: 0, outPoint: 10, marker: makeMarkers([]), effect: baseBoxEff({ 'Locked Width': 200, 'Locked Height': 100, 'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0 }), text: { sourceText: { value: 'A', toString: () => 'A', valueAtTime: () => 'A' } }, sourceRectAtTime: () => ({ left: 0, top: 0, width: 200, height: 100 }) },
    createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }), clamp, linear
});
assert(p4Sharp && p4Sharp.pts.length === 4, `BOX-005: Sharp 4-Corners (r=0) emits 4 clean vertices (got ${p4Sharp && p4Sharp.pts.length})`);

// BOX-006a: Narrow glyph "." (w=0.8px, h=10px) must keep full typographic height (60 + 40 = 100) and non-zero width (0.8 + 80 = 80.8)
const narrowParent = {
    name: 'tx_n', inPoint: 0, outPoint: 10,
    marker: makeMarkers([{ t: 2, c: 'IN_START' }, { t: 3, c: 'IN_END' }]),
    effect: makeEffects({
        'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
        'Lock Box Size': 0, 'Locked Width': 0, 'Locked Height': 0, 'Locked Left': 0, 'Locked Top': 0,
        'Type Blur': 0, 'Blur Out': 0, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 0,
        'Fill Opacity': 100, 'Show Cursor': 1, 'Cursor Type': 0, 'Cursor Before Text': 0
    }),
    text: { sourceText: { value: '.', toString: () => '.', valueAtTime: () => '.' } },
    sourceRectAtTime(t) { return t >= 3 ? { left: 0, top: -50, width: 200, height: 60 } : { left: 0, top: -10, width: 0.8, height: 10 }; }
};
const narrowSize = evalExpr('host/expressions/box/v1.0/size.js', {
    time: 2.04, thisComp: { frameDuration: 1 / 24 }, hasParent: true, parent: narrowParent, value: [100, 100], clamp, linear
});
assert(narrowSize && Math.abs(narrowSize[0] - 80.8) < 0.05 && Math.abs(narrowSize[1] - 100) < 0.05, `BOX-006: Narrow glyph "." keeps width 80.8 & full height 100 (got ${JSON.stringify(narrowSize)})`);

// BOX-006b: hideWhenEmpty("||") with Show Cursor=1 ("|") must remain visible (100%)
const barParent = Object.assign({}, narrowParent, {
    text: { sourceText: { value: '||', toString: () => '||', valueAtTime: () => '||' } }
});
const barOp = evalExpr('host/expressions/box/v1.0/hideWhenEmpty.js', {
    time: 2.5, hasParent: true, parent: barParent, value: 100, clamp
}, (c) => c.replace(/\{\{OPACITY_CONTROL\}\}/g, 'Fill Opacity').replace(/\{\{STROKE_RUN\}\}/g, '0'));
assert(barOp === 100, `BOX-006: hideWhenEmpty("||") with "|" cursor stays visible (got ${barOp}%)`);
// Verify hideWhenEmpty("|") (ONLY cursor, empty real text) hides (0%)
const onlyBarParent = Object.assign({}, narrowParent, {
    text: { sourceText: { value: '|', toString: () => '|', valueAtTime: () => '|' } }
});
const onlyBarOp = evalExpr('host/expressions/box/v1.0/hideWhenEmpty.js', {
    time: 2.5, hasParent: true, parent: onlyBarParent, value: 100, clamp
}, (c) => c.replace(/\{\{OPACITY_CONTROL\}\}/g, 'Fill Opacity').replace(/\{\{STROKE_RUN\}\}/g, '0'));
assert(onlyBarOp === 0, `BOX-006: hideWhenEmpty("|") with "|" cursor hides (got ${onlyBarOp}%)`);

// BOX-007: Locked + Manual (isLocked=1, auto=0, LockedWidth=0, TW Progress=0) must NOT treat empty sampleFullT as clean full
const lockManParent = {
    name: 'tx_lm', inPoint: 0, outPoint: 10,
    marker: makeMarkers([{ t: 2, c: 'IN_START' }, { t: 3, c: 'IN_END' }]),
    effect: makeEffects({
        'Padding Left': 0, 'Padding Right': 0, 'Padding Top': 0, 'Padding Bottom': 0,
        'Lock Box Size': 1, 'Locked Width': 0, 'Locked Height': 0, 'Locked Left': 0, 'Locked Top': 0,
        'Type Blur': 0, 'Blur Out': 0, 'TW Auto': 0, 'TW Progress': (t) => (t >= 3 ? 0 : 50), 'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 0
    }),
    text: { sourceText: { value: 'Hi', toString: () => 'Hi', valueAtTime: () => 'Hi' } },
    sourceRectAtTime(t) { return t >= 3 ? { left: 0, top: -10, width: 6, height: 10 } : { left: 0, top: -40, width: 120, height: 40 }; }
};
const lmSize = evalExpr('host/expressions/box/v1.0/size.js', {
    time: 2.5, thisComp: { frameDuration: 1 / 24 }, hasParent: true, parent: lockManParent, value: [0, 0], clamp, linear
});
assert(lmSize && Math.abs(lmSize[0] - 120) < 0.05, `BOX-007: Locked+Manual checks TW Progress at sampleFullT (got width=${lmSize && lmSize[0]}, expected 120 not 6)`);

if (fails > 0) { console.error(`[SMOKE][box-geometry] FAIL (${fails} failures)`); process.exit(1); }
console.log('[SMOKE][box-geometry] ALL CHECKS PASSED');
