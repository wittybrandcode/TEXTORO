#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Box Performance (sourceRectAtTime Reduction) & OUT Type Blur Settle
 *
 * Verifies:
 * 1. box/v1.0/{size,position,path4corners}.js perform <= 1 sourceRectAtTime() call in locked,
 *    steady-hold, plain (no markers), and empty states.
 * 2. OUT Type Blur Settle works cleanly in typewriter/v1.4/blur{Amount,RangeStart,RangeEnd}.js
 *    when Blur Out == 1 (or absent), and disables cleanly when Blur Out == 0.
 * 3. Box OUT bEff stays synchronized with Blur Amount during OUT delete phase.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');

let fails = 0;
function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        console.log('  PASS: ' + msg);
    }
}

function evalExpr(code, globals) {
    const sandbox = Object.assign({
        Math, String, Number, Array, Object,
        clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
        createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed }),
        value: [0, 0]
    }, globals);
    return vm.runInNewContext(code, sandbox);
}

const sizeCode = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/size.js'), 'utf8');
const posCode = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/position.js'), 'utf8');
const pathCode = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/path4corners.js'), 'utf8');

const blurAmtCode = fs.readFileSync(path.join(ROOT, 'host/expressions/typewriter/v1.4/blurAmount.js'), 'utf8');
const blurStartCode = fs.readFileSync(path.join(ROOT, 'host/expressions/typewriter/v1.4/blurRangeStart.js'), 'utf8');
const blurEndCode = fs.readFileSync(path.join(ROOT, 'host/expressions/typewriter/v1.4/blurRangeEnd.js'), 'utf8');

function makeParentMock(opts) {
    let rectCalls = 0;
    const markers = opts.markers || [];
    const markerObj = {
        numKeys: markers.length,
        key: (i) => ({ comment: markers[i - 1].c, time: markers[i - 1].t })
    };
    const parent = {
        name: 'TextLayer',
        inPoint: opts.inPoint || 0,
        marker: markerObj,
        text: {
            sourceText: Object.assign(String(opts.liveText || 'Hello World'), {
                valueAtTime: () => String(opts.fullText || 'Hello World')
            })
        },
        effect: (name) => (idx) => {
            const valMap = Object.assign({
                'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
                'Lock Box Size': 0, 'Type Blur': 0, 'TW Auto': 1, 'Blur Out': 1,
                'Box RTL': 0, 'TW Progress': 100,
                'Corner TL': 10, 'Corner TR': 10, 'Corner BR': 10, 'Corner BL': 10
            }, opts.effects || {});
            const v = valMap[name] !== undefined ? valMap[name] : 0;
            return {
                value: v,
                valueAtTime: (t) => (opts.effectAtTime ? opts.effectAtTime(name, t, v) : v)
            };
        },
        sourceRectAtTime: (t) => {
            rectCalls++;
            if (opts.onRect) return opts.onRect(t);
            return { left: 100, top: -40, width: 300, height: 50 };
        }
    };
    return { parent, getCalls: () => rectCalls };
}

console.log('[SMOKE][box-blur] Testing Box sourceRectAtTime call counts...');

const twMarkers = [
    { c: 'TW_TEXT:Hello World', t: 0 },
    { c: 'IN_START', t: 1 },
    { c: 'IN_END', t: 3 },
    { c: 'OUT_START', t: 6 },
    { c: 'OUT_END', t: 8 }
];

// 1. Hold phase -> single sourceRectAtTime call
for (const [label, code] of [['size', sizeCode], ['position', posCode], ['path4corners', pathCode]]) {
    const m = makeParentMock({ markers: twMarkers, effects: { 'Type Blur': 20 } });
    evalExpr(code, { parent: m.parent, time: 4.5 });
    assert(m.getCalls() === 1, `${label}.js makes 1 sourceRectAtTime call during hold (got ${m.getCalls()})`);
}

// 2. Lock Box Size ON -> single sourceRectAtTime call
for (const [label, code] of [['size', sizeCode], ['position', posCode], ['path4corners', pathCode]]) {
    const m = makeParentMock({ markers: twMarkers, effects: { 'Lock Box Size': 1 } });
    evalExpr(code, { parent: m.parent, time: 1.5 });
    assert(m.getCalls() === 1, `${label}.js makes 1 sourceRectAtTime call when Lock Box Size == 1 (got ${m.getCalls()})`);
}

// 3. Plain Box (no markers) -> single sourceRectAtTime call
for (const [label, code] of [['size', sizeCode], ['position', posCode], ['path4corners', pathCode]]) {
    const m = makeParentMock({ markers: [] });
    evalExpr(code, { parent: m.parent, time: 2.0 });
    assert(m.getCalls() === 1, `${label}.js makes 1 sourceRectAtTime call with no markers (got ${m.getCalls()})`);
}

// 4. Empty frame before IN_START -> single sourceRectAtTime call
for (const [label, code] of [['size', sizeCode], ['position', posCode], ['path4corners', pathCode]]) {
    const m = makeParentMock({
        markers: twMarkers,
        onRect: (t) => (t < 1 ? { left: 0, top: 0, width: 0, height: 0 } : { left: 100, top: -40, width: 300, height: 50 })
    });
    evalExpr(code, { parent: m.parent, time: 0.5 });
    assert(m.getCalls() === 1, `${label}.js makes 1 sourceRectAtTime call when frame empty (got ${m.getCalls()})`);
}

// 5. Box OUT Type Blur bEff compensation keeps width stable
(function testBoxOutCompensation() {
    const blur = 20;
    const mOut = makeParentMock({
        markers: twMarkers,
        effects: { 'Type Blur': blur, 'Blur Out': 1 },
        onRect: (t) => (t === 3 ? { left: 0, top: -40, width: 300, height: 50 } : { left: -blur, top: -40 - blur, width: 200 + 2 * blur, height: 50 + 2 * blur })
    });
    const sz = evalExpr(sizeCode, { parent: mOut.parent, time: 6.5 });
    // Expected width: 200 + padding (40 + 40) = 280, height: 50 + 20 + 20 = 90
    assert(Math.abs(sz[0] - 280) < 0.01 && Math.abs(sz[1] - 90) < 0.01, `size.js cancels OUT bEff expansion ([${sz[0]}, ${sz[1]}])`);
})();

// 6. Manual mode (TW Auto == 0) with missing IN_END uses Locked Height/Top/Width fallback
(function testManualMissingInEndFallback() {
    const mMan = makeParentMock({
        markers: [{ c: 'TW_TEXT:Hello World', t: 0 }], // no IN_END
        effects: {
            'TW Auto': 0,
            'TW Progress': 40,
            'Locked Width': 300,
            'Locked Height': 60,
            'Locked Left': 100,
            'Locked Top': -50
        },
        onRect: () => ({ left: 100, top: -25, width: 120, height: 22 }) // short lowercase characters
    });
    const sz = evalExpr(sizeCode, { parent: mMan.parent, time: 1.0 });
    assert(mMan.getCalls() === 1, `size.js manual mode fallback uses 1 sourceRectAtTime call (got ${mMan.getCalls()})`);
    const pos = evalExpr(posCode, { parent: mMan.parent, time: 1.0 });
    assert(mMan.getCalls() === 2, `position.js manual mode fallback uses 1 sourceRectAtTime call (total got ${mMan.getCalls()})`);
    // width follows live 120 + 80 padding = 200; height uses stable Locked Height 60 + 40 padding = 100
    assert(sz[0] === 200 && sz[1] === 100, `manual mode without IN_END preserves Locked Height (sz=[${sz[0]}, ${sz[1]}])`);
    // cy should be Locked Top (-50) + Locked Height/2 (30) + (20-20)/2 = -20
    assert(pos[1] === -20, `position.js stabilizes vertical center using Locked Top/Height (cy=${pos[1]})`);
})();

// 7. Frame-1 proportional growth across Left+BoxRTL, Center, and Right-aligned RTL (regression for full-width jump bug)
(function testProportionalGrowthAllAlignments() {
    // 7a: Left-aligned LTR text with accidental Box RTL == 1
    const mLeftRtl = makeParentMock({
        markers: twMarkers,
        effects: { 'Box RTL': 1 },
        onRect: (t) => (t === 3 ? { left: 0, top: -65, width: 900, height: 80 } : { left: 0, top: -65, width: 70, height: 80 })
    });
    const szLeft = evalExpr(sizeCode, { parent: mLeftRtl.parent, time: 1.1 });
    const posLeft = evalExpr(posCode, { parent: mLeftRtl.parent, time: 1.1 });
    const pathLeft = evalExpr(pathCode, { parent: mLeftRtl.parent, time: 1.1 });
    assert(szLeft[0] === 150 && posLeft[0] === 35, `Left+BoxRTL=1 grows from live width (70+80=150, cx=35; got w=${szLeft[0]}, cx=${posLeft[0]})`);
    assert(Math.abs((pathLeft.pts[1][0] + pathLeft.pts[0][0]) / 2 - 35) < 0.01, `path4corners centers around live left box on Left+BoxRTL=1`);

    // 7b: Center-aligned text expands symmetrically from center
    const mCenter = makeParentMock({
        markers: twMarkers,
        effects: { 'Box RTL': 0 },
        onRect: (t) => (t === 3 ? { left: -450, top: -65, width: 900, height: 80 } : { left: -35, top: -65, width: 70, height: 80 })
    });
    const szCenter = evalExpr(sizeCode, { parent: mCenter.parent, time: 1.1 });
    const posCenter = evalExpr(posCode, { parent: mCenter.parent, time: 1.1 });
    assert(szCenter[0] === 150 && posCenter[0] === 0, `Center-aligned expands symmetrically (w=${szCenter[0]}, cx=${posCenter[0]})`);

    // 7c: Right-aligned RTL text grows leftward from right anchor (left = -70..0)
    const mRightRtl = makeParentMock({
        markers: twMarkers,
        effects: { 'Box RTL': 1 },
        onRect: (t) => (t === 3 ? { left: -900, top: -65, width: 900, height: 80 } : { left: -70, top: -65, width: 70, height: 80 })
    });
    const szRight = evalExpr(sizeCode, { parent: mRightRtl.parent, time: 1.1 });
    const posRight = evalExpr(posCode, { parent: mRightRtl.parent, time: 1.1 });
    assert(szRight[0] === 150 && posRight[0] === -35, `Right-aligned RTL grows leftward from live width (w=${szRight[0]}, cx=${posRight[0]})`);
})();

// 8. TW Reverse == 1 stabilizes height via IN_START rather than empty IN_END
(function testReverseSamplesInStart() {
    const mRev = makeParentMock({
        markers: twMarkers,
        effects: { 'TW Reverse': 1 },
        onRect: (t) => {
            if (t === 1) return { left: 0, top: -60, width: 600, height: 80 }; // IN_START has full text
            if (t === 3) return { left: 0, top: 0, width: 0, height: 0 };       // IN_END is empty in Reverse
            return { left: 0, top: -25, width: 120, height: 22 };               // live lowercase
        }
    });
    const szRev = evalExpr(sizeCode, { parent: mRev.parent, time: 2.5 });
    assert(szRev[0] === 200 && szRev[1] === 120, `TW Reverse uses IN_START height 80+40=120 & live width 200 (got [${szRev[0]}, ${szRev[1]}])`);
})();

// 9. sourceText.js skips cursor spacing when Show Cursor == 0 and preserves newlines in Word Mode
(function testSourceTextSpacingAndMultilineWordMode() {
    const srcTextCode = fs.readFileSync(path.join(ROOT, 'host/expressions/typewriter/v1.4/sourceText.js'), 'utf8');
    function evalSource(opts) {
        const markers = [
            { c: 'TW_TEXT:' + opts.text, t: 0 },
            { c: 'IN_START', t: 1 },
            { c: 'IN_END', t: 3 }
        ];
        return evalExpr(srcTextCode, {
            time: opts.time,
            inPoint: 0,
            value: opts.text,
            thisLayer: {
                marker: {
                    numKeys: markers.length,
                    key: (i) => ({ comment: markers[i - 1].c, time: markers[i - 1].t })
                }
            },
            effect: (name) => () => {
                const map = Object.assign({
                    'TW Progress': 100, 'TW Auto': 1, 'TW Reverse': 0, 'Random Speed': 0,
                    'Show Cursor': 0, 'Type Blur': 0, 'Cursor Before Text': 0, 'Cursor Type': 0,
                    'Cursor Spacing': 3, 'Word Mode': 0, 'Box RTL': 0, 'Live Text': 0,
                    'Easing Type': 0, 'Easing Strength': 100
                }, opts.effects || {});
                const val = map[name] !== undefined ? map[name] : 0;
                return { value: val, valueOf: () => val };
            }
        });
    }
    const noCursorTxt = evalSource({ text: 'Hello', time: 2.0, effects: { 'Show Cursor': 0, 'Cursor Spacing': 3 } });
    assert(noCursorTxt === 'He', `sourceText at 50% without cursor reveals exact "He" with zero phantom spacing (got ${JSON.stringify(noCursorTxt)})`);
    const blurNoSpaceTxt = evalSource({ text: 'Hello', time: 2.0, effects: { 'Show Cursor': 1, 'Type Blur': 15, 'Cursor Spacing': 3 } });
    assert(blurNoSpaceTxt === 'He', `sourceText with Type Blur > 0 & Cursor Spacing == 3 reveals exact "He" (got ${JSON.stringify(blurNoSpaceTxt)})`);
    const multiWordTxt = evalSource({ text: 'One\rTwo Three Four', time: 2.0, effects: { 'Word Mode': 1, 'Show Cursor': 0 } });
    assert(multiWordTxt === 'One\rTwo', `Multiline Word Mode at 50% reveals "One\\rTwo" preserving newline (got ${JSON.stringify(multiWordTxt)})`);
    const arPartialTxt = evalSource({ text: 'الثور', time: 2.2, effects: { 'Show Cursor': 0, 'Box RTL': 1 } });
    assert(arPartialTxt === 'الث' && arPartialTxt.indexOf('\u200D') === -1, `Arabic partial text does not inject U+200D ZWJ fallback-font trigger (got ${JSON.stringify(arPartialTxt)})`);
})();

// 10. Multi-char custom cursor selector covers full cursor length + BoxManager checks
(function testCustomCursorAndBoxManagerGuards() {
    const rangeStartCode = fs.readFileSync(path.join(ROOT, 'host/expressions/cursor/v1.0/range.js'), 'utf8');
    const rangeEndCode = fs.readFileSync(path.join(ROOT, 'host/expressions/cursor/v1.0/rangeEnd.js'), 'utf8');
    const markers = [{ c: 'CURSOR_CHAR:>>', t: 0.001 }];
    const envAfter = {
        thisLayer: { marker: { numKeys: 1, key: (i) => ({ comment: markers[i - 1].c, time: markers[i - 1].t }) } },
        text: { sourceText: 'Hello>>' },
        effect: (name) => (idx) => ({ value: { 'Show Cursor': 1, 'Type Blur': 0, 'Cursor Before Text': 0, 'Cursor Type': -1 }[name] })
    };
    const stAfter = evalExpr(rangeStartCode, envAfter);
    assert(Math.abs(stAfter - (5 / 7) * 100) < 0.01, `range.js selects full 2-char custom cursor at end (start=${stAfter.toFixed(2)})`);
    const envBefore = Object.assign({}, envAfter, {
        text: { sourceText: '>>Hello' },
        effect: (name) => (idx) => ({ value: { 'Show Cursor': 1, 'Type Blur': 0, 'Cursor Before Text': 1, 'Cursor Type': -1 }[name] })
    });
    const endBefore = evalExpr(rangeEndCode, envBefore);
    assert(Math.abs(endBefore - (2 / 7) * 100) < 0.01, `rangeEnd.js selects full 2-char custom cursor at start (end=${endBefore.toFixed(2)})`);

    const boxMgrSrc = fs.readFileSync(path.join(ROOT, 'host/modules/BoxManager.jsx'), 'utf8');
    assert(!/textLayer\.duration\b/.test(boxMgrSrc), 'BoxManager.jsx does not reference nonexistent textLayer.duration');
    assert(boxMgrSrc.includes('parent.transform.opacity'), 'BoxManager.jsx syncs shapeLayer transform opacity with parent textLayer');
})();

console.log('[SMOKE][box-blur] Testing Type Blur IN/OUT Settle and Blur Out toggle...');

function makeTextEnv(t, blurVal, blurOutVal) {
    const markers = [
        { c: 'IN_START', t: 1 },
        { c: 'IN_END', t: 3 },
        { c: 'OUT_START', t: 6 },
        { c: 'OUT_END', t: 8 }
    ];
    return {
        time: t,
        inPoint: 0,
        thisLayer: {
            marker: {
                numKeys: markers.length,
                key: (i) => ({ comment: markers[i - 1].c, time: markers[i - 1].t })
            }
        },
        text: { sourceText: 'Hello World' },
        effect: (name) => {
            if (name === 'Blur Out' && blurOutVal === undefined) {
                throw new Error('Missing Blur Out');
            }
            const map = { 'Type Blur': blurVal, 'TW Auto': 1, 'TW Progress': 50, 'Blur Out': blurOutVal };
            return (idx) => ({ value: map[name] });
        }
    };
}

// IN settle (last 0.15s -> at t=2.925, timeLeft=0.075, factor=0.5 => 10)
const bInSettle = evalExpr(blurAmtCode, makeTextEnv(2.925, 20, 1));
assert(Math.abs(bInSettle[0] - 10) < 0.01, `blurAmount ramps down during IN settle (${bInSettle[0]})`);

// Hold -> [0, 0] and range 0
const bHold = evalExpr(blurAmtCode, makeTextEnv(4.5, 20, 1));
const sHold = evalExpr(blurStartCode, makeTextEnv(4.5, 20, 1));
assert(bHold[0] === 0 && sHold === 0, `blur inactive in hold (amt=${bHold[0]}, start=${sHold})`);

// OUT settle ramp-up (at t=6.075, elapsed=0.075, outSettle=0.15 => factor=0.5 => 10)
const bOutRamp = evalExpr(blurAmtCode, makeTextEnv(6.075, 20, 1));
const sOutRamp = evalExpr(blurStartCode, makeTextEnv(6.075, 20, 1));
const eOutRamp = evalExpr(blurEndCode, makeTextEnv(6.075, 20, 1));
assert(Math.abs(bOutRamp[0] - 10) < 0.01, `blurAmount ramps up smoothly during OUT settle (${bOutRamp[0]})`);
assert(sOutRamp > 0 && sOutRamp < 100 && eOutRamp === 100, `OUT blur range selects trailing 3 chars (${sOutRamp.toFixed(1)}..${eOutRamp})`);

// OUT steady (t=6.5 -> full 20)
const bOutFull = evalExpr(blurAmtCode, makeTextEnv(6.5, 20, 1));
assert(bOutFull[0] === 20, `blurAmount reaches full strength during OUT deletion (${bOutFull[0]})`);

// Blur Out == 0 disables OUT blur cleanly
const bOutOff = evalExpr(blurAmtCode, makeTextEnv(6.5, 20, 0));
const eOutOff = evalExpr(blurEndCode, makeTextEnv(6.5, 20, 0));
assert(bOutOff[0] === 0 && eOutOff === 0, `Blur Out == 0 disables OUT blur (amt=${bOutOff[0]}, end=${eOutOff})`);

// Missing Blur Out control backwards compatibility defaults to enabled (1)
const bOutLegacy = evalExpr(blurAmtCode, makeTextEnv(6.5, 20, undefined));
assert(bOutLegacy[0] === 20, `Missing Blur Out control defaults to enabled (${bOutLegacy[0]})`);

// 11. Directional blur settle prevents end-of-typing self-growth jump across RTL, LTR, and Center alignments
(function testBlurSettleZeroJump() {
    const markers = [
        { c: 'TW_TEXT:أطلق النص أطلق الثور', t: 0 },
        { c: 'IN_START', t: 2 },
        { c: 'IN_END', t: 3 },
        { c: 'OUT_START', t: 6 },
        { c: 'OUT_END', t: 7 }
    ];
    const tb = 25;
    const bAt = (t) => {
        if (t >= 3) return 0;
        const left = 3 - t;
        return left < 0.15 ? tb * (left / 0.15) : tb;
    };

    // 11a. RTL Arabic: right anchor stays 0 (unblurred); only left typing head expands by bEff
    const rtlMock = makeParentMock({
        markers,
        liveText: 'أطلق النص أطلق الثور',
        fullText: 'أطلق النص أطلق الثور',
        effects: { 'Type Blur': tb, 'Box RTL': 1 },
        onRect: (t) => {
            const b = bAt(t);
            return { left: -600 - b, top: -60 - b, width: 600 + b, height: 80 + 2 * b };
        }
    });
    const szRtl285 = evalExpr(sizeCode, { parent: rtlMock.parent, time: 2.85 });
    const posRtl285 = evalExpr(posCode, { parent: rtlMock.parent, time: 2.85 });
    const pathRtl285 = evalExpr(pathCode, { parent: rtlMock.parent, time: 2.85 });
    const szRtl2925 = evalExpr(sizeCode, { parent: rtlMock.parent, time: 2.925 });
    const posRtl2925 = evalExpr(posCode, { parent: rtlMock.parent, time: 2.925 });
    const szRtl300 = evalExpr(sizeCode, { parent: rtlMock.parent, time: 3.0 });
    const posRtl300 = evalExpr(posCode, { parent: rtlMock.parent, time: 3.0 });
    assert(
        Math.abs(szRtl285[0] - 680) < 0.01 && Math.abs(szRtl2925[0] - 680) < 0.01 && Math.abs(szRtl300[0] - 680) < 0.01,
        `RTL settle keeps width fixed at 680 (${szRtl285[0].toFixed(2)} -> ${szRtl2925[0].toFixed(2)} -> ${szRtl300[0].toFixed(2)})`
    );
    assert(
        Math.abs(posRtl285[0] - (-300)) < 0.01 && Math.abs(posRtl2925[0] - (-300)) < 0.01 && Math.abs(posRtl300[0] - (-300)) < 0.01,
        `RTL settle keeps cx fixed at -300 (${posRtl285[0].toFixed(2)} -> ${posRtl2925[0].toFixed(2)} -> ${posRtl300[0].toFixed(2)})`
    );
    assert(
        Math.abs((pathRtl285.pts[1][0] - pathRtl285.pts[0][0]) - (680 - 20)) < 0.01,
        `RTL path4corners width matches settled 680 width without 25px jump`
    );

    // 11b. LTR English with accidental Box RTL == 1: left stays 0; only right typing head expands by bEff
    const ltrMarkers = [
        { c: 'TW_TEXT:Unleash the Text', t: 0 },
        { c: 'IN_START', t: 2 },
        { c: 'IN_END', t: 3 },
        { c: 'OUT_START', t: 6 },
        { c: 'OUT_END', t: 7 }
    ];
    const ltrMock = makeParentMock({
        markers: ltrMarkers,
        liveText: 'Unleash the Text',
        fullText: 'Unleash the Text',
        effects: { 'Type Blur': tb, 'Box RTL': 1 },
        onRect: (t) => {
            const b = bAt(t);
            return { left: 0, top: -60 - b, width: 600 + b, height: 80 + 2 * b };
        }
    });
    const szLtr285 = evalExpr(sizeCode, { parent: ltrMock.parent, time: 2.85 });
    const posLtr285 = evalExpr(posCode, { parent: ltrMock.parent, time: 2.85 });
    const szLtr2925 = evalExpr(sizeCode, { parent: ltrMock.parent, time: 2.925 });
    const posLtr2925 = evalExpr(posCode, { parent: ltrMock.parent, time: 2.925 });
    const szLtr300 = evalExpr(sizeCode, { parent: ltrMock.parent, time: 3.0 });
    const posLtr300 = evalExpr(posCode, { parent: ltrMock.parent, time: 3.0 });
    assert(
        Math.abs(szLtr285[0] - 680) < 0.01 && Math.abs(szLtr2925[0] - 680) < 0.01 && Math.abs(szLtr300[0] - 680) < 0.01,
        `LTR settle with accidental BoxRTL=1 keeps width fixed at 680 (${szLtr285[0].toFixed(2)} -> ${szLtr300[0].toFixed(2)})`
    );
    assert(
        Math.abs(posLtr285[0] - 300) < 0.01 && Math.abs(posLtr2925[0] - 300) < 0.01 && Math.abs(posLtr300[0] - 300) < 0.01,
        `LTR settle keeps cx fixed at 300 (${posLtr285[0].toFixed(2)} -> ${posLtr300[0].toFixed(2)})`
    );

    // 11c. Center-aligned Arabic RTL: fullL = -300, fullR = 300; only left typing head expands by bEff
    const centerRtlMock = makeParentMock({
        markers,
        liveText: 'أطلق النص أطلق الثور',
        fullText: 'أطلق النص أطلق الثور',
        effects: { 'Type Blur': tb, 'Box RTL': 1 },
        onRect: (t) => {
            const b = bAt(t);
            return { left: -300 - b, top: -60 - b, width: 600 + b, height: 80 + 2 * b };
        }
    });
    const szCen285 = evalExpr(sizeCode, { parent: centerRtlMock.parent, time: 2.85 });
    const posCen285 = evalExpr(posCode, { parent: centerRtlMock.parent, time: 2.85 });
    const szCen300 = evalExpr(sizeCode, { parent: centerRtlMock.parent, time: 3.0 });
    const posCen300 = evalExpr(posCode, { parent: centerRtlMock.parent, time: 3.0 });
    assert(
        Math.abs(szCen285[0] - 680) < 0.01 && Math.abs(szCen300[0] - 680) < 0.01 &&
        Math.abs(posCen285[0]) < 0.01 && Math.abs(posCen300[0]) < 0.01,
        `Center-aligned RTL keeps width=680 and cx=0 across settle (${szCen285[0]} -> ${szCen300[0]}, cx=${posCen285[0]} -> ${posCen300[0]})`
    );
})();

// 12. Live Text / font changes in Auto mode with default TW Progress == 0 (Lock Box Size & Hold phase) + hideWhenEmpty fallback
(function testAutoProgressZeroLiveAndHideFallback() {
    const staleLockedEffects = {
        'TW Auto': 1,
        'TW Progress': 0,
        'Lock Box Size': 1,
        'Locked Width': 100,
        'Locked Height': 20,
        'Locked Left': 0,
        'Locked Top': -20
    };
    for (const [label, code] of [['size', sizeCode], ['position', posCode], ['path4corners', pathCode]]) {
        const mLock = makeParentMock({ markers: twMarkers, effects: staleLockedEffects });
        const outVal = evalExpr(code, { parent: mLock.parent, time: 1.5 });
        assert(mLock.getCalls() === 1, `${label}.js Lock Box Size with TW Progress == 0 calls live sourceRectAtTime once (got ${mLock.getCalls()})`);
        if (label === 'size') {
            assert(outVal[0] === 380 && outVal[1] === 90, `size.js Lock Box Size ignores stale Locked Width when Auto == 1 ([${outVal[0]}, ${outVal[1]}])`);
        }
    }

    const holdMock = makeParentMock({
        markers: twMarkers,
        effects: {
            'TW Auto': 1,
            'TW Progress': 0,
            'Lock Box Size': 0,
            'Locked Width': 100,
            'Locked Height': 20,
            'Locked Left': 0,
            'Locked Top': -20
        }
    });
    const szHoldLive = evalExpr(sizeCode, { parent: holdMock.parent, time: 4.5 });
    assert(holdMock.getCalls() === 1 && szHoldLive[0] === 380, `Hold phase with TW Progress == 0 uses live text width 380, no snap to stale Locked Width (${szHoldLive[0]})`);

    const hideCode = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/hideWhenEmpty.js'), 'utf8')
        .replace('{{OPACITY_CONTROL}}', 'Fill Opacity');
    const hideMock = {
        name: 'TextLayer',
        inPoint: 0,
        outPoint: 10,
        marker: { numKeys: 0 },
        text: { sourceText: '|' },
        effect: (n) => () => ({ value: { 'Show Cursor': 1, 'Type Blur': 0, 'Cursor Before Text': 0, 'Cursor Type': -1, 'Fill Opacity': 100 }[n] || 0 })
    };
    const opHide = evalExpr(hideCode, { parent: hideMock, time: 0.5 });
    assert(opHide === 0, `hideWhenEmpty.js strips fallback "|" when Cursor Type == -1 and CURSOR_CHAR: is missing (got ${opHide})`);
})();

// 13. Per-side Stroke (strokePath.js) across all 16 geometries & Master Box Opacity
(function testPerSideStrokeAndBoxOpacity() {
    const strokeCode1 = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/strokePath.js'), 'utf8');
    const strokeCode2 = strokeCode1.replace('var runIdx = 1;', 'var runIdx = 2;');

    function evalStroke(run2, fxOverrides) {
        const mock = makeParentMock({
            markers: [],
            effects: Object.assign({
                'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
                'Corner Radius': 15, 'Corner TL': 15, 'Corner TR': 15, 'Corner BR': 15, 'Corner BL': 15,
                'Stroke Width': 2, 'Stroke Opacity': 100, 'Box Opacity': 100, 'Path Offset': 0,
                'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 1, 'Stroke Left': 1
            }, fxOverrides),
            onRect: () => ({ left: 0, top: -50, width: 200, height: 50 })
        });
        return {
            path: evalExpr(run2 ? strokeCode2 : strokeCode1, { parent: mock.parent, time: 1.0 }),
            calls: mock.getCalls()
        };
    }

    // All 4 ON -> Run 1 closed 8-pt loop, Run 2 inactive (0 sourceRect calls)
    const allOn1 = evalStroke(false, {});
    const allOn2 = evalStroke(true, {});
    assert(allOn1.path.closed === true && allOn1.path.pts.length === 8, `strokePath Run 1 draws closed 8-pt loop when all 4 sides enabled (pts=${allOn1.path.pts.length})`);
    assert(allOn2.calls === 0 && allOn2.path.closed === false, `strokePath Run 2 skips sourceRectAtTime when not opposite-pair (calls=${allOn2.calls})`);

    // Single Bottom edge -> open 2-pt horizontal line along bottom
    const bottomOnly = evalStroke(false, { 'Stroke Top': 0, 'Stroke Right': 0, 'Stroke Bottom': 1, 'Stroke Left': 0 });
    assert(bottomOnly.path.closed === false && bottomOnly.path.pts.length === 2, `Bottom-only stroke draws open 2-pt segment`);
    assert(bottomOnly.path.pts[0][1] === 20 && bottomOnly.path.pts[1][1] === 20, `Bottom stroke lies at y = 0 + 20 = 20`);

    // 2 Adjacent edges (Top + Right) -> smooth open path with Bezier arc around TR corner (4 points)
    const topRight = evalStroke(false, { 'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 0, 'Stroke Left': 0 });
    assert(topRight.path.closed === false && topRight.path.pts.length === 4, `Top+Right rounded stroke connects via continuous 4-pt Bezier curve (pts=${topRight.path.pts.length})`);
    assert(topRight.path.outT[1][0] > 0 && topRight.path.inT[2][1] < 0, `Top+Right TR corner preserves circular Bezier tangents`);

    // 2 Adjacent sharp corners (Corner = 0) -> 3 points without duplicates
    const topRightSharp = evalStroke(false, { 'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 0, 'Stroke Left': 0, 'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0 });
    assert(topRightSharp.path.closed === false && topRightSharp.path.pts.length === 3, `Top+Right sharp stroke merges corner into 3 pts without duplicate vertices (pts=${topRightSharp.path.pts.length})`);

    // 2 Opposite edges (Top + Bottom) -> Run 1 draws Top, Run 2 draws Bottom
    const oppTB1 = evalStroke(false, { 'Stroke Top': 1, 'Stroke Right': 0, 'Stroke Bottom': 1, 'Stroke Left': 0 });
    const oppTB2 = evalStroke(true, { 'Stroke Top': 1, 'Stroke Right': 0, 'Stroke Bottom': 1, 'Stroke Left': 0 });
    assert(oppTB1.path.closed === false && oppTB1.path.pts.length === 2 && oppTB1.path.pts[0][1] === -70, `Top+Bottom Run 1 draws Top at y=-70 (got y=${oppTB1.path.pts[0][1]})`);
    assert(oppTB2.path.closed === false && oppTB2.path.pts.length === 2 && oppTB2.path.pts[0][1] === 20, `Top+Bottom Run 2 draws Bottom at y=20 (got y=${oppTB2.path.pts[0][1]})`);

    // Master Box Opacity == 0 early-exits strokePath cleanly with 0 sourceRectAtTime calls
    const boxZero = evalStroke(false, { 'Box Opacity': 0 });
    assert(boxZero.calls === 0, `Box Opacity == 0 skips stroke sourceRectAtTime evaluation (calls=${boxZero.calls})`);

    // Stroke Align: Center (0) vs Inside (1 -> -sw/2) vs Outside (2 -> +sw/2) with sw=10, r=15
    const alignCen = evalStroke(false, { 'Stroke Width': 10, 'Stroke Align': 0 });
    const alignIn = evalStroke(false, { 'Stroke Width': 10, 'Stroke Align': 1 });
    const alignOut = evalStroke(false, { 'Stroke Width': 10, 'Stroke Align': 2 });
    assert(alignCen.path.pts[0][1] === -70 && alignCen.path.pts[2][0] === 240, `Stroke Align Center sits at top=-70, right=240`);
    assert(alignIn.path.pts[0][1] === -65 && alignIn.path.pts[2][0] === 235 && alignIn.path.pts[0][0] === -25, `Stroke Align Inside shifts inward -sw/2 (top=-65, right=235, r=10)`);
    assert(alignOut.path.pts[0][1] === -75 && alignOut.path.pts[2][0] === 245 && alignOut.path.pts[0][0] === -25, `Stroke Align Outside shifts outward +sw/2 (top=-75, right=245, r=20)`);
    const sharpOut = evalStroke(false, { 'Stroke Width': 10, 'Stroke Align': 2, 'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0 });
    assert(sharpOut.path.pts[0][0] === -45 && sharpOut.path.pts[0][1] === -75, `Stroke Align Outside preserves sharp corners r=0 for true Miter/Round/Bevel Join`);

    const boxMgrSrc = fs.readFileSync(path.join(ROOT, 'host/modules/BoxManager.jsx'), 'utf8');
    assert(boxMgrSrc.includes('parent.effect("Box Opacity")(1).value'), 'BoxManager transform.opacity multiplies parent transform by Box Opacity');
    assert(boxMgrSrc.includes('ADBE Vector Stroke Line Cap') && boxMgrSrc.includes('ADBE Vector Stroke Line Join') && boxMgrSrc.includes('syncBoxStrokeStyle'), 'BoxManager applies Line Cap & Line Join with live syncBoxStrokeStyle helper');
    assert(boxMgrSrc.indexOf('_createStrokeRunGroup(rectContents') < boxMgrSrc.indexOf('fillGroup.name = "Fill"'), 'BoxManager places Stroke groups above Fill so Inside & Center strokes render visibly');
    const loaderSrc = fs.readFileSync(path.join(ROOT, 'host/modules/ExpressionLoader.jsx'), 'utf8');
    const loadAllowMatch = loaderSrc.match(/(?:var _ALLOWED_EXPR_NAMES|_allowedNames)\s*=\s*\{([^}]+)\}/);
    assert(!!loadAllowMatch && /\bstrokePath\s*:\s*1\b/.test(loadAllowMatch[1]), 'ExpressionLoader allowlist includes strokePath');
})();

// 14. Box + Type Blur progression stability: chars 1..4 cliff removal, narrow char clamp, trailing space, missing IN_END height & mixed dir
(function testBoxBlurProgressionStability() {
    const strokeCode1 = fs.readFileSync(path.join(ROOT, 'host/expressions/box/v1.0/strokePath.js'), 'utf8');
    const tb = 25;
    const markersLtr = [
        { c: 'TW_TEXT:Hello World', t: 0 },
        { c: 'IN_START', t: 1 },
        { c: 'IN_END', t: 3 }
    ];

    // 14a. Chars 1..5 LTR Left-aligned: no char 1..3 double-subtraction collapse or char 4 +25px cliff jump
    const stepWidths = [22, 42, 52, 62, 82]; // crisp widths for H, He, Hel, Hell, Hello
    const chars = ['H', 'He', 'Hel', 'Hell', 'Hello'];
    const outWidths = [];
    for (let i = 0; i < chars.length; i++) {
        const mAccurate = makeParentMock({
            markers: markersLtr,
            liveText: chars[i],
            fullText: 'Hello World',
            effects: {
                'Type Blur': tb,
                'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 1, 'Stroke Left': 1,
                'Stroke Width': 2, 'Stroke Opacity': 100, 'Box Opacity': 100
            },
            onRect: (t) => (t === 3
                ? { left: 0, top: -60, width: 320, height: 80 }
                : { left: i < 3 ? -tb : 0, top: -60 - tb, width: stepWidths[i] + (i < 3 ? 2 * tb : tb), height: 80 + 2 * tb })
        });
        const sz = evalExpr(sizeCode, { parent: mAccurate.parent, time: 1.5 });
        const pos = evalExpr(posCode, { parent: mAccurate.parent, time: 1.5 });
        const st = evalExpr(strokeCode1, { parent: mAccurate.parent, time: 1.5 });
        outWidths.push(sz[0] - 80);
        assert(Math.abs(pos[0] - stepWidths[i] / 2) < 0.01, `LTR char ${i + 1} (${chars[i]}) keeps anchored cx=${stepWidths[i] / 2} (got ${pos[0]})`);
        assert(Math.abs((st.pts[1][0] - st.pts[0][0]) - (sz[0] - 2 * 10)) < 0.01, `strokePath matches size width on blurred char ${i + 1}`);
    }
    assert(outWidths.every((v, idx) => Math.abs(v - stepWidths[idx]) < 0.01), `LTR widths follow crisp char steps [${stepWidths.join(',')}] smoothly (got [${outWidths.join(',')}])`);

    // 14b. Narrow 1st char "i" (halo smaller than tb -> curR < curL) keeps left anchor fixed instead of sliding backward
    const mNarrow = makeParentMock({
        markers: markersLtr,
        liveText: 'i',
        fullText: 'iii',
        effects: { 'Type Blur': 25 },
        onRect: (t) => (t === 3 ? { left: 0, top: -60, width: 40, height: 80 } : { left: -12, top: -72, width: 30, height: 104 })
    });
    const szNar = evalExpr(sizeCode, { parent: mNarrow.parent, time: 1.5 });
    const posNar = evalExpr(posCode, { parent: mNarrow.parent, time: 1.5 });
    assert(szNar[0] === 80 && posNar[0] === 0, `Narrow 1st char with overshoot blur clamps width=0 at fixed anchor left0=0 (w=${szNar[0]}, cx=${posNar[0]})`);

    // 14c. Trailing spaces ("Hello " and "Hello   ") avoid backward shrink into crisp glyphs
    const mSpace1 = makeParentMock({
        markers: markersLtr,
        liveText: 'Hello ',
        fullText: 'Hello World',
        effects: { 'Type Blur': 25 },
        onRect: (t) => (t === 3 ? { left: 0, top: -60, width: 320, height: 80 } : { left: 0, top: -85, width: 100 + 15, height: 130 })
    });
    const szSpace1 = evalExpr(sizeCode, { parent: mSpace1.parent, time: 1.5 });
    assert(Math.abs(szSpace1[0] - 180) < 0.01, `1 trailing space reduces effHeadBlur to 0.6*bEff so Box stays at crisp "Hello" 100+80=180 (got ${szSpace1[0]})`);

    const mSpace3 = makeParentMock({
        markers: markersLtr,
        liveText: 'Hello   ',
        fullText: 'Hello   World',
        effects: { 'Type Blur': 25 },
        onRect: (t) => (t === 3 ? { left: 0, top: -60, width: 320, height: 80 } : { left: 0, top: -85, width: 100, height: 130 })
    });
    const szSpace3 = evalExpr(sizeCode, { parent: mSpace3.parent, time: 1.5 });
    assert(Math.abs(szSpace3[0] - 180) < 0.01, `3 trailing spaces push crisp ink out of 3-char blur window (effHeadBlur=0, w=180; got ${szSpace3[0]})`);

    // 14d. Missing IN_END with Type Blur > 0 uses compensated curH/curT instead of uncompensated blurred liveRect
    const mNoEnd = makeParentMock({
        markers: [{ c: 'TW_TEXT:Hello', t: 0 }],
        liveText: 'Hello',
        fullText: 'Hello',
        effects: { 'Type Blur': 20, 'TW Auto': 1, 'TW Progress': 50 },
        onRect: () => ({ left: 0, top: -80, width: 120, height: 90 }) // crisp height 50 + 2*20 = 90
    });
    const szNoEnd = evalExpr(sizeCode, { parent: mNoEnd.parent, time: 1.5 });
    const posNoEnd = evalExpr(posCode, { parent: mNoEnd.parent, time: 1.5 });
    assert(szNoEnd[1] === 90 && posNoEnd[1] === -35, `Blurred live fallback without IN_END compensates 2*bEff height & +bEff top (h=${szNoEnd[1]}, cy=${posNoEnd[1]})`);

    // 14e. Mixed-direction full text keeps headIsLeft constant from char 1 onward
    const mixedMarkers = [{ c: 'TW_TEXT:Hi أطلق النص العربي', t: 0 }, { c: 'IN_START', t: 1 }, { c: 'IN_END', t: 3 }];
    const mMixed = makeParentMock({
        markers: mixedMarkers,
        liveText: 'Hi أ', // early frame is Latin-heavy (2 Lat vs 1 Ar), full string is Arabic-dominant
        fullText: 'Hi أطلق النص العربي',
        effects: { 'Type Blur': 20 },
        onRect: (t) => (t === 3 ? { left: -400, top: -60, width: 400, height: 80 } : { left: -60 - 20, top: -80, width: 60 + 20, height: 120 })
    });
    const szMixed = evalExpr(sizeCode, { parent: mMixed.parent, time: 1.2 });
    assert(Math.abs(szMixed[0] - 140) < 0.01, `Mixed text derives stable headIsLeft from full TW_TEXT (w=60+80=140, got ${szMixed[0]})`);

    // 15. Phase 1 fixes: H-09 (manual TW Progress < 100 at IN_END), H-12 (small curH vertical center),
    //     H-14 (multiline settled line 1 unclipped), H-15 (lazy lockedRect fallback when sampleFullT is empty)
    const mManPartial = makeParentMock({
        markers: markersLtr,
        liveText: 'He',
        fullText: 'Hello World',
        effects: { 'TW Auto': 0, 'TW Progress': 40 },
        effectAtTime: (n, t, v) => (n === 'TW Progress' && t === 3 ? 40 : v),
        onRect: () => ({ left: 0, top: -25, width: 50, height: 22 })
    });
    const szManPartial = evalExpr(sizeCode, { parent: mManPartial.parent, time: 1.5 });
    assert(mManPartial.getCalls() === 1 && szManPartial[0] === 130, `H-09 manual mode skips partial IN_END sample and saves call (calls=${mManPartial.getCalls()}, w=${szManPartial[0]})`);

    const mSmallH = makeParentMock({
        markers: [{ c: 'TW_TEXT:.', t: 0 }],
        liveText: '.',
        fullText: '.',
        effects: { 'Type Blur': 20, 'TW Auto': 1, 'TW Progress': 50 },
        onRect: () => ({ left: 0, top: -20, width: 40, height: 30 }) // midY = -20 + 15 = -5, curH < 2*bEff
    });
    const posSmallH = evalExpr(posCode, { parent: mSmallH.parent, time: 1.5 });
    assert(Math.abs(posSmallH[1] - (-5)) < 0.01, `H-12 keeps vertical center midY=-5 even when curH < 2*bEff (got cy=${posSmallH[1]})`);

    const mMulti = makeParentMock({
        markers: markersLtr,
        liveText: 'Hello World\nHi guys',
        fullText: 'Hello World\nHi guys',
        effects: { 'Type Blur': 20 },
        onRect: (t) => (t === 3 ? { left: 0, top: -60, width: 320, height: 120 } : { left: 0, top: -80, width: 320, height: 160 })
    });
    const szMulti = evalExpr(sizeCode, { parent: mMulti.parent, time: 1.5 });
    assert(Math.abs(szMulti[0] - 400) < 0.01, `H-14 multiline sharp earlier line is not clipped inward by effHeadBlur (w=320+80=400, got ${szMulti[0]})`);

    const mLazyLock = makeParentMock({
        markers: markersLtr,
        liveText: 'H',
        fullText: 'Hello',
        effects: { 'Type Blur': 20, 'Locked Width': 200, 'Locked Height': 60, 'Locked Left': 0, 'Locked Top': -50 },
        onRect: (t) => (t === 3 ? { left: 0, top: 0, width: 0, height: 0 } : { left: -20, top: -70, width: 80, height: 100 })
    });
    const szLazy = evalExpr(sizeCode, { parent: mLazyLock.parent, time: 1.2 });
    assert(szLazy[1] === 100, `H-15 uses lazy lockedRect fallback when sampleFullT returns empty (h=60+40=100, got ${szLazy[1]})`);
})();

if (fails > 0) {
    console.error(`[SMOKE][box-blur] FAILED - ${fails} check(s) failed.`);
    process.exit(1);
}
console.log('[SMOKE][box-blur] PASS - all Box rect call reduction and OUT blur checks passed.');
