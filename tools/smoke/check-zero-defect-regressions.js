#!/usr/bin/env node
/**
 * TEXTORO Smoke Check — Zero-Defect Refinement Behavioral Regression Suite
 *
 * Verifies core P0/P1 Zero-Defect fixes in isolated Node VM contexts:
 *  - TW-01: blink.js honors BLINK_END under No Out + Blink In Hold=1, and BLINK_START in Reverse
 *  - TW-02: enforceTextDocumentProperties updates keyframed Source Text in-place (0 phantom keyframes)
 *           and readPreExpressionTextDoc handles locked layers without throwing
 *  - TW-04/05/06: sourceText.js Cursor Spacing empty guard, Word Mode \u0003, G==1 midpoint, setTracking(0)
 *  - BOX-02/03/04: strokePath.js Partial-Edge Inside Pill concentric cap (0 Miter ears, smooth 100->101),
 *                  path4corners.js merged 6-pt Pill & 4-pt Circle
 *  - BOX-05/06: size.js/position.js Lock Box Size on Plain Text (!hasTWCtrl) & Center-aligned Type Blur
 *  - MOT-01/02: timing.js authoritative deleted markers (inS=1e9), IN-only outS=-2 sentinel,
 *               opacity.js multiplicative base opacity
 *  - MRK-01/TIME-01: LayerOperations.jsx 120fps tolerance & grouped staggerTextoroMarkers order preservation
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function readText(relPath) {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        console.log('  PASS: ' + msg);
    }
}

console.log('[SMOKE][zero-defect] Running Zero-Defect Refinement behavioral regressions...');

// 1. TW-01: blink.js respects BLINK_END under No Out + Blink In Hold=1 & BLINK_START under TW Reverse
(function testBlinkBounds() {
    const blinkSrc = readText('host/expressions/cursor/v1.0/blink.js');
    function evalBlink(t, effects, markers) {
        const ctx = vm.createContext({
            time: t,
            inPoint: 0,
            thisLayer: {
                marker: {
                    numKeys: markers.length,
                    key: (i) => markers[i - 1]
                }
            },
            effect: (name) => () => ({ value: (name in effects) ? effects[name] : 0 }),
            Math
        });
        return vm.runInContext(blinkSrc, ctx);
    }

    const noOutMarkers = [
        { comment: 'BLINK_START', time: 1 },
        { comment: 'IN_START', time: 2 },
        { comment: 'IN_END', time: 3 },
        { comment: 'BLINK_END', time: 10 }
    ];
    const effHoldOn = { 'Show Cursor': 1, 'Type Blur': 0, 'Blink Speed': 2, 'Blink In Hold': 1, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0 };
    const beforeBlink = evalBlink(0.5, effHoldOn, noOutMarkers);
    const afterBlinkEnd = evalBlink(10.5, effHoldOn, noOutMarkers);
    assert(beforeBlink === 0, 'TW-01: blink.js hides cursor before BLINK_START (t=0.5 -> ' + beforeBlink + ')');
    assert(afterBlinkEnd === 0, 'TW-01: blink.js stops cursor after BLINK_END under No Out + Blink In Hold=1 (t=10.5 -> ' + afterBlinkEnd + ')');

    const effRev = Object.assign({}, effHoldOn, { 'TW Reverse': 1 });
    const revBeforeBlink = evalBlink(0.5, effRev, noOutMarkers);
    const revAfterBlinkEnd = evalBlink(10.5, effRev, noOutMarkers);
    assert(revBeforeBlink === 0 && revAfterBlinkEnd === 0,
        'TW-01: blink.js honors BLINK_START & BLINK_END in TW Reverse mode (' + revBeforeBlink + ', ' + revAfterBlinkEnd + ')');
})();

// 2. TW-02: Keyframed Source Text in-place update + locked layer readPreExpressionTextDoc
(function testKeyframedAndLockedTextDoc() {
    const cfgSrc = readText('host/modules/Config.jsx');
    const utilSrc = readText('host/modules/Utilities.jsx');
    const ctx = vm.createContext({
        $: { global: {}, fileName: '/ext/host/modules/Utilities.jsx', writeln: function() {} },
        Math, Number, String, Array, Object, Boolean, RegExp, Date, Error, parseInt, parseFloat, isNaN, isFinite
    });
    vm.runInContext(cfgSrc + '\n' + utilSrc, ctx);

    const keys = [
        { time: 1.0, doc: { text: 'Key One', fontSize: 40 } },
        { time: 4.0, doc: { text: 'Key Two', fontSize: 50 } }
    ];
    let setValueAtTimeCalled = 0;
    const kfProp = {
        numKeys: 2,
        expressionEnabled: true,
        keyTime: (i) => keys[i - 1].time,
        keyValue: (i) => Object.assign({}, keys[i - 1].doc),
        valueAtTime: () => Object.assign({}, keys[0].doc),
        setValueAtKey: (i, d) => { keys[i - 1].doc = Object.assign({}, d); },
        setValueAtTime: () => { setValueAtTimeCalled++; keys.push({ time: 2.5, doc: {} }); kfProp.numKeys = keys.length; }
    };
    const kfLayer = {
        locked: false,
        containingComp: { time: 2.5 },
        property: () => ({ property: () => kfProp })
    };
    ctx.enforceTextDocumentProperties(kfLayer, { applyTypography: true, typography: { fontSize: 72 }, applyTextColor: false });
    assert(kfProp.numKeys === 2 && setValueAtTimeCalled === 0 && keys[0].doc.fontSize === 72 && keys[1].doc.fontSize === 72,
        'TW-02: enforceTextDocumentProperties updates keyframed Source Text in-place (numKeys=' + kfProp.numKeys + ', phantomCalls=' + setValueAtTimeCalled + ')');

    // Locked layer readPreExpressionTextDoc fallback does not throw
    const lockedProp = {
        get expressionEnabled() { return true; },
        set expressionEnabled(_) { throw new Error('Layer is locked'); },
        valueAtTime: () => ({ text: 'LockedTitle|', fontSize: 55 })
    };
    const readDoc = ctx.readPreExpressionTextDoc(lockedProp, 2.0);
    assert(readDoc && readDoc.text === 'LockedTitle|' && readDoc.fontSize === 55,
        'TW-02: readPreExpressionTextDoc gracefully reads locked layer without throwing');
})();

// 3. TW-04 / TW-05 / TW-06: sourceText.js Cursor Spacing empty guard, Word Mode \u0003, G==1 midpoint, setTracking(0)
(function testSourceTextFixes() {
    const srcExpr = readText('host/expressions/typewriter/v1.4/sourceText.js');
    function evalSource(rawText, p, extraEff) {
        let trackedVal = '__UNSET__';
        const effs = Object.assign({
            'TW Auto': 0, 'TW Progress': p, 'TW Reverse': 0, 'Word Mode': 0,
            'Random Speed': 0, 'Show Cursor': 1, 'Cursor Before Text': 0, 'Cursor Type': 0,
            'Cursor Spacing': 0, 'Live Text': 1, 'Font Size': 0, 'Line Spacing': 0,
            'Easing Type': 0, 'Easing Strength': 100
        }, extraEff || {});
        const styleObj = {
            setFontSize: function() { return this; },
            setTracking: function(v) { trackedVal = v; return this; },
            setAutoLeading: function() { return this; },
            setLeading: function() { return this; },
            setText: function(t) { return { __styledText: t }; }
        };
        const ctx = vm.createContext({
            time: 2, inPoint: 0,
            value: rawText,
            text: { sourceText: { value: rawText } },
            thisLayer: { marker: { numKeys: 0 } },
            effect: (name) => {
                if (!(name in effs)) throw new Error('missing ' + name);
                return () => ({ value: effs[name] });
            },
            style: styleObj,
            clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
            linear: (t, t1, t2, v1, v2) => {
                if (t <= t1) return v1;
                if (t >= t2) return v2;
                return v1 + ((t - t1) / (t2 - t1)) * (v2 - v1);
            },
            Math
        });
        const out = vm.runInContext(srcExpr, ctx);
        const textOut = (out && typeof out === 'object' && '__styledText' in out) ? out.__styledText : out;
        return { textOut, trackedVal };
    }

    const emptySp = evalSource('Hello', 0, { 'Cursor Spacing': 3, 'Show Cursor': 1 });
    assert(emptySp.textOut === '|', 'TW-04: Cursor Spacing > 0 does not prepend phantom spaces when visibleText is empty (got "' + emptySp.textOut + '")');

    const softWord = evalSource('One\u0003Two', 55, { 'Word Mode': 1, 'Show Cursor': 0 });
    assert(softWord.textOut === 'One\u0003' || softWord.textOut === 'One',
        'TW-05: Word Mode splits on \\u0003 soft line break cleanly (got ' + JSON.stringify(softWord.textOut) + ')');

    const singleG25 = evalSource('A', 25, { 'Show Cursor': 0 });
    const singleG50 = evalSource('A', 50, { 'Show Cursor': 0 });
    assert(singleG25.textOut === '' && singleG50.textOut === 'A',
        'TW-05: Single-grapheme text reveals cleanly at p=50% midpoint (25%="' + singleG25.textOut + '", 50%="' + singleG50.textOut + '")');

    const trackZero = evalSource('Hello', 100, { 'Show Cursor': 0, 'Tracking': 0 });
    assert(trackZero.trackedVal === 0,
        'TW-06: Tracking effect at 0 invokes style.setTracking(0) cleanly (got ' + trackZero.trackedVal + ')');
})();

// 4. BOX-02 / BOX-03 / BOX-04: strokePath.js Partial-Edge Inside Pill & path4corners.js vertex merge
(function testBoxPillAndStroke() {
    const path4cSrc = readText('host/expressions/box/v1.0/path4corners.js');
    const strokeSrc = readText('host/expressions/box/v1.0/strokePath.js');

    function runPath(code, rect, extraEff) {
        let cap = null;
        const effs = Object.assign({
            'Padding Left': 0, 'Padding Right': 0, 'Padding Top': 0, 'Padding Bottom': 0,
            'Corner Full Round': 1, 'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0,
            'Stroke Width': 10, 'Stroke Opacity': 100, 'Box Opacity': 100,
            'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 1, 'Stroke Left': 1,
            'Stroke Align': 0, 'Path Offset': 0, 'Lock Box Size': 0, 'TW Auto': 1, 'TW Progress': 100, 'Type Blur': 0
        }, extraEff || {});
        const ctx = vm.createContext({
            hasParent: true,
            parent: {
                name: 'T', inPoint: 0, outPoint: 10,
                marker: { numKeys: 0 },
                effect: (n) => () => ({ value: (n in effs) ? effs[n] : 0 }),
                sourceRectAtTime: () => rect
            },
            thisComp: { frameDuration: 0.04 },
            time: 2,
            createPath: (pts, inT, outT, closed) => { cap = { pts, inT, outT, closed }; return cap; },
            Math
        });
        vm.runInContext(code, ctx);
        return cap;
    }

    const pill6 = runPath(path4cSrc, { left: 0, top: 0, width: 300, height: 100 });
    const circle4 = runPath(path4cSrc, { left: 0, top: 0, width: 100, height: 100 });
    assert(pill6 && pill6.pts.length === 6 && pill6.closed === true,
        'BOX-03: path4corners.js merges coincident Pill vertices into clean 6-pt path (got ' + (pill6 && pill6.pts.length) + ')');
    assert(circle4 && circle4.pts.length === 4 && circle4.closed === true,
        'BOX-03: path4corners.js merges coincident Circle vertices into clean 4-pt path (got ' + (circle4 && circle4.pts.length) + ')');

    const insidePillPartial = runPath(strokeSrc, { left: 0, top: 0, width: 300, height: 100 }, {
        'Stroke Align': 1, 'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 0, 'Stroke Left': 0
    });
    const allFinite = insidePillPartial && insidePillPartial.pts.every((p) => isFinite(p[0]) && isFinite(p[1]));
    assert(insidePillPartial && !insidePillPartial.closed && insidePillPartial.pts.length >= 3 && allFinite,
        'BOX-02: Partial-Edge Inside Pill (Top+Right) produces clean concentric open path (pts=' + (insidePillPartial && insidePillPartial.pts.length) + ')');

    // Continuity test: 100x100 Circle vs 101x100 Pill under Top+Right Inside Stroke (no 70.7px->1px jump!)
    const s100 = runPath(strokeSrc, { left: 0, top: 0, width: 100, height: 100 }, {
        'Stroke Align': 1, 'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 0, 'Stroke Left': 0
    });
    const s101 = runPath(strokeSrc, { left: 0, top: 0, width: 101, height: 100 }, {
        'Stroke Align': 1, 'Stroke Top': 1, 'Stroke Right': 1, 'Stroke Bottom': 0, 'Stroke Left': 0
    });
    const maxDx = Math.abs(s101.pts[0][0] - s100.pts[0][0]);
    const maxDy = Math.abs(s101.pts[0][1] - s100.pts[0][1]);
    assert(maxDx < 3.0 && maxDy < 3.0,
        'BOX-02/04: Partial-Edge Inside Pill transition 100x100 -> 101x100 is continuous (dx=' + maxDx.toFixed(2) + ', dy=' + maxDy.toFixed(2) + ')');
})();

// 5. BOX-05 & BOX-06: Plain Text Lock Box Size + Center-aligned Type Blur
(function testBoxLockAndCenteredBlur() {
    const sizeSrc = readText('host/expressions/box/v1.0/size.js');
    const posSrc = readText('host/expressions/box/v1.0/position.js');

    // Plain text layer (NO TW Auto effect) with Lock Box Size == 1
    const plainEffs = {
        'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
        'Lock Box Size': 1, 'Locked Width': 250, 'Locked Height': 70, 'Locked Left': 10, 'Locked Top': -50
    };
    const plainCtx = vm.createContext({
        hasParent: true,
        parent: {
            name: 'PlainText', inPoint: 0, outPoint: 10,
            marker: { numKeys: 0 },
            effect: (n) => {
                if (!(n in plainEffs)) throw new Error('missing ' + n);
                return () => ({ value: plainEffs[n] });
            },
            sourceRectAtTime: () => ({ left: 0, top: -60, width: 500, height: 80 })
        },
        thisComp: { frameDuration: 0.04 },
        time: 2, Math
    });
    const lockedSz = vm.runInContext(sizeSrc, plainCtx);
    assert(lockedSz[0] === 330 && lockedSz[1] === 110,
        'BOX-05: Lock Box Size works on Plain Text layers without Typewriter (got [' + lockedSz.join(',') + '])');

    // Center-aligned Type Blur char 1: full=[-100..100], live=[-35..35] with tb=25 -> crisp width=20, box width=100, cx=0
    const cenEffs = {
        'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
        'Lock Box Size': 0, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0, 'Type Blur': 25, 'Blur Out': 1, 'Word Mode': 0, 'Box RTL': 0
    };
    const cenMks = [{ comment: 'IN_START', time: 1 }, { comment: 'IN_END', time: 3 }, { comment: 'TW_TEXT:Hello World', time: -10 }];
    const makeCenCtx = () => vm.createContext({
        hasParent: true,
        parent: {
            name: 'CenText', inPoint: 0, outPoint: 10,
            text: { sourceText: { value: 'H' } },
            marker: { numKeys: cenMks.length, key: (i) => cenMks[i - 1] },
            effect: (n) => () => ({ value: (n in cenEffs) ? cenEffs[n] : 0 }),
            sourceRectAtTime: (t) => (t >= 3 ? { left: -100, top: -60, width: 200, height: 80 } : { left: -35, top: -85, width: 70, height: 130 })
        },
        thisComp: { frameDuration: 0.04 },
        time: 1.5, Math
    });
    const cenSz = vm.runInContext(sizeSrc, makeCenCtx());
    const cenPos = vm.runInContext(posSrc, makeCenCtx());
    assert(Math.abs(cenSz[0] - 100) < 0.01 && Math.abs(cenPos[0] - 0) < 0.01,
        'BOX-06: Center-aligned Type Blur symmetrically removes both halo sides (w=' + cenSz[0] + ', cx=' + cenPos[0] + ')');
})();

// 6. MOT-01 & MOT-02: Authoritative deleted markers, IN-only -2 sentinel, Multiplicative Opacity
(function testMotionTimingAndOpacity() {
    const easingSrc = readText('host/expressions/shared/easing.js');
    const timingSrc = readText('host/expressions/shared/timing.js');
    const posSrc = readText('host/expressions/motion/v1.0/position.js');
    const opSrc = readText('host/expressions/motion/v1.0/opacity.js');

    function evalMotion(exprSrc, t, val, effs, markers) {
        const ctx = vm.createContext({
            time: t, inPoint: 0, value: val,
            thisLayer: { marker: { numKeys: markers.length, key: (i) => markers[i - 1] } },
            effect: (n) => () => ({ value: (n in effs) ? effs[n] : 0 }),
            Math
        });
        return vm.runInContext(easingSrc + '\n' + timingSrc + '\n' + exprSrc, ctx);
    }

    // Deleted markers under syncMode == 2 -> no stale slider resurrection (3D value uses pure JS array addition)
    const delPos = evalMotion(posSrc, 0.4, [100, 200, 0], {
        'Motion Sync Mode': 2, 'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': -1, 'Motion Out End': -1,
        'Animate Position': 1, 'Pos From X': -300, 'Pos From Y': 0, 'Pos To X': 0, 'Pos To Y': 0,
        'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, []);
    const delPosLater = evalMotion(posSrc, 5.0, [100, 200, 0], {
        'Motion Sync Mode': 2, 'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': -1, 'Motion Out End': -1,
        'Animate Position': 1, 'Pos From X': -300, 'Pos From Y': 0, 'Pos To X': 0, 'Pos To Y': 0,
        'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, []);
    assert(Math.abs(delPos[0] - (-200)) < 0.01 && Math.abs(delPos[0] - delPosLater[0]) < 1e-6,
        'MOT-01: Deleted M_* markers do not resurrect stale 0..0.8s slider animation (t=0.4 x=' + delPos[0] + ', t=5.0 x=' + delPosLater[0] + ')');

    // IN-only synced preset sentinel (syncMode=1, Motion Out Start=-2) ignores OUT markers while tracking IN markers
    const mksWithOut = [
        { comment: 'IN_START', time: 1 }, { comment: 'IN_END', time: 2 },
        { comment: 'OUT_START', time: 5 }, { comment: 'OUT_END', time: 6 }
    ];
    const sentinelIn = evalMotion(posSrc, 1.5, [0, 0, 0], {
        'Motion Sync Mode': 1, 'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': -2, 'Motion Out End': -1,
        'Animate Position': 1, 'Pos From X': 100, 'Pos From Y': 0, 'Pos To X': 0, 'Pos To Y': 0,
        'Pos Link Mode': 0, 'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, mksWithOut);
    const sentinelOut = evalMotion(posSrc, 5.5, [0, 0, 0], {
        'Motion Sync Mode': 1, 'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': -2, 'Motion Out End': -1,
        'Animate Position': 1, 'Pos From X': 100, 'Pos From Y': 0, 'Pos To X': 0, 'Pos To Y': 0,
        'Pos Link Mode': 0, 'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, mksWithOut);
    assert(Math.abs(sentinelIn[0] - 50) < 0.01 && Math.abs(sentinelOut[0] - 0) < 0.01,
        'MOT-01: syncMode=1 with Motion Out Start=-2 tracks IN markers (x=50) and blocks phantom OUT (x=' + sentinelOut[0] + ')');

    // MOT-02: Multiplicative Opacity (base value=50%, animated ov=50% -> 25%)
    const multOp = evalMotion(opSrc, 0.5, 50, {
        'Motion Sync Mode': 0, 'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1,
        'Animate Opacity': 1, 'Opacity From': 0, 'Opacity To': 100,
        'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, []);
    assert(Math.abs(multOp - 25) < 0.01,
        'MOT-02: motion/v1.0/opacity.js multiplies base layer opacity 50% * 50% = 25% (got ' + multOp + ')');
})();

// 7. MRK-01 / TIME-01: 120fps tolerance & grouped staggerTextoroMarkers order preservation
(function testMarkers120FpsAndGroupedStagger() {
    const cfgSrc = readText('host/modules/Config.jsx');
    const utilSrc = readText('host/modules/Utilities.jsx');
    const layerOpsSrc = readText('host/modules/LayerOperations.jsx');

    function makeMockMarkerProp(initial) {
        const list = initial.map((x) => ({ time: x.time, val: { comment: x.comment, label: x.label || 0 } }));
        list.sort((a, b) => a.time - b.time);
        return {
            get numKeys() { return list.length; },
            keyTime: (i) => list[i - 1].time,
            keyValue: (i) => list[i - 1].val,
            removeKey: (i) => { list.splice(i - 1, 1); },
            setValueAtTime: (t, mv) => {
                const idx = list.findIndex((k) => Math.abs(k.time - t) < 1e-6);
                if (idx >= 0) list[idx] = { time: t, val: mv };
                else list.push({ time: t, val: mv });
                list.sort((a, b) => a.time - b.time);
            },
            _dump: () => list.map((k) => ({ comment: k.val.comment, time: Number(k.time.toFixed(5)) }))
        };
    }

    const fd120 = 1 / 120;
    const mkL1 = makeMockMarkerProp([{ comment: 'IN_START', time: 1.0 }, { comment: 'IN_END', time: 2.0 }]);
    const mkL2 = makeMockMarkerProp([{ comment: 'IN_START', time: 1.0 }, { comment: 'IN_END', time: 2.0 }]);
    function MockCompItem() {}
    function MockTextLayer() {}
    const l1 = Object.assign(new MockTextLayer(), { index: 1, name: 'L1', locked: false, containingComp: null, property: () => mkL1 });
    const l2 = Object.assign(new MockTextLayer(), { index: 2, name: 'L2', locked: false, containingComp: null, property: () => mkL2 });
    const comp = Object.assign(new MockCompItem(), {
        frameDuration: fd120, frameRate: 120, numLayers: 2,
        layer: (idx) => (idx === 1 ? l1 : l2)
    });
    l1.containingComp = comp;
    l2.containingComp = comp;

    const ctx = vm.createContext({
        $: { global: {}, fileName: '/ext/host/modules/LayerOperations.jsx', writeln: function() {} },
        app: {
            project: { activeItem: comp },
            beginUndoGroup: () => {}, endUndoGroup: () => {}
        },
        CompItem: MockCompItem,
        TextLayer: MockTextLayer,
        MarkerValue: function(c) { this.comment = c; this.label = 0; },
        Math, Number, String, Array, Object, Boolean, RegExp, Date, Error, parseInt, parseFloat, isNaN, isFinite, JSON
    });
    vm.runInContext(cfgSrc + '\n' + utilSrc + '\n' + layerOpsSrc, ctx);

    // 1-frame move at 120fps (+8.333ms) MUST move cleanly without old 20ms tolerance swallowing it
    const moveRes = JSON.parse(ctx.offsetTextoroMarkers(JSON.stringify({
        offset: fd120,
        markers: [{ layerIndex: 1, time: 1.0, type: 'IN_START' }]
    })));
    const movedInS = mkL1._dump().find((k) => k.comment === 'IN_START');
    assert(moveRes.success && movedInS && Math.abs(movedInS.time - (1.0 + fd120)) < 1e-4,
        'TIME-01: 1-frame marker move at 120fps (+8.33ms) succeeds cleanly (got t=' + (movedInS && movedInS.time) + ')');

    // Grouped stagger across 2 layers (4 cues) preserves internal IN_START < IN_END on both layers!
    const stagRes = JSON.parse(ctx.staggerTextoroMarkers(JSON.stringify({
        delay: 0.5,
        markers: [
            { layerIndex: 1, time: movedInS.time, type: 'IN_START' },
            { layerIndex: 1, time: 2.0, type: 'IN_END' },
            { layerIndex: 2, time: 1.0, type: 'IN_START' },
            { layerIndex: 2, time: 2.0, type: 'IN_END' }
        ]
    })));
    const d1 = mkL1._dump();
    const d2 = mkL2._dump();
    const l1S = d1.find((k) => k.comment === 'IN_START').time;
    const l1E = d1.find((k) => k.comment === 'IN_END').time;
    const l2S = d2.find((k) => k.comment === 'IN_START').time;
    const l2E = d2.find((k) => k.comment === 'IN_END').time;
    assert(stagRes.success && l1E > l1S && l2E > l2S && Math.abs((l2S - l1S) - 0.5) < 0.02 && Math.abs((l2E - l1E) - 0.5) < 0.02,
        'MRK-01: staggerTextoroMarkers groups by layerIndex preserving IN_START < IN_END (L1=' + l1S + '..' + l1E + ', L2=' + l2S + '..' + l2E + ')');
})();

if (fails > 0) {
    console.error('[SMOKE][zero-defect] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][zero-defect] ALL ZERO-DEFECT REGRESSIONS PASSED.');
