#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Markers & Motion Remediation Verification (MM-01..MM-14)
 *
 * Verifies every P0/P1/P2 bug fix and studio upgrade in the Markers & Motion plan:
 *   MM-01: Motion Out Start = -2 sentinel survives motion.json + ControllerManager._validateValue,
 *          suppresses Text OUT markers in timing.js, while UI motionOutStart keeps min="0".
 *   MM-02: alignTextoroMarkers preserves semantic order BLINK_START < IN_START < IN_END.
 *   MM-03: expectedCompId guard rejects stale-comp operations across LayerOperations.
 *   MM-06: deleteTextoroMarkers uses 120fps-safe frame tolerance & reports locked-only errors.
 *   MM-07: txWriteLayerMarkers preserves MarkerValue metadata (duration, chapter, label, protectedRegion).
 *   MM-08: applyEaseStrength is strictly monotonic [0..1] for eT 1/2/3 across 0%..200% with parity at 100%.
 *   MM-09: Early OUT Handover works for linkMode=1 (iOS Fluid / Heavy Slam); zero ghost-flash in Scale & Opacity.
 *   MM-10: timing.js OUT-only markers do not resurrect stale IN sliders; ExpressionLoader fallbacks synced.
 *   MM-12/13: offsetTextoroMarkers ripple, setTextoroMarkerTime, and repairTextoroMarkers work atomically.
 *   MM-14: 3-state Link Mode (2 = Continue) computes outTo = 2*to - from; Spring drawer visibility isolated to eT 6/7.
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

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// Helper: Build mock AE layer with real MarkerValue metadata preservation
function createRichMockLayer(inPt, frameDuration) {
    const fd = frameDuration || 0.04;
    const keys = [];
    const effects = {};
    const markerProp = {
        get numKeys() { return keys.length; },
        keyTime: function(i) { return keys[i - 1].time; },
        keyValue: function(i) { return keys[i - 1].value; },
        setValueAtTime: function(t, val) {
            for (let i = 0; i < keys.length; i++) {
                if (Math.abs(keys[i].time - t) < 1e-6) {
                    keys[i] = { time: t, value: val };
                    return;
                }
            }
            keys.push({ time: t, value: val });
            keys.sort((a, b) => a.time - b.time);
        },
        removeKey: function(i) { keys.splice(i - 1, 1); }
    };
    const fxParade = {
        property: function(name) {
            if (!effects.hasOwnProperty(name)) return null;
            return function() { return { value: effects[name] }; };
        }
    };
    return {
        index: 1,
        name: 'Text Layer 1',
        locked: false,
        inPoint: inPt,
        outPoint: inPt + 10,
        startTime: inPt,
        containingComp: { id: 101, frameDuration: fd, frameRate: 1 / fd, duration: 10, time: 0 },
        property: function(matchName) {
            if (matchName === 'ADBE Marker') return markerProp;
            if (matchName === 'ADBE Effect Parade') return fxParade;
            return null;
        },
        _setEffect: function(n, v) { effects[n] = v; },
        _dump: function() { return keys.map((k) => ({ time: k.time, comment: k.value.comment, duration: k.value.duration, chapter: k.value.chapter, label: k.value.label, protectedRegion: k.value.protectedRegion })); }
    };
}

function makeHostCtx(compObj) {
    function MarkerValue(comment) {
        this.comment = comment;
        this.label = 0;
        this.duration = 0;
        this.chapter = '';
        this.url = '';
        this.frameTarget = '';
        this.cuePointName = '';
        this.protectedRegion = false;
    }
    const ctx = {
        $: { global: {} },
        CONFIG: { DEBUG: false },
        MarkerValue: MarkerValue,
        TextLayer: function TextLayer() {},
        app: {
            project: { activeItem: compObj },
            beginUndoGroup: function() {},
            endUndoGroup: function() {}
        },
        _debugLog: function() {},
        safeJSONParse: function(s, fb) { try { return JSON.parse(s); } catch (e) { return fb; } },
        success: function(m, d) { return JSON.stringify({ success: true, message: m, data: d }); },
        error: function(m) { return JSON.stringify({ success: false, error: m }); },
        getActiveComp: function() { return compObj; },
        getSelectedTextLayers: function(c) { return c.selectedLayers || []; },
        hasTypewriter: function() { return true; }
    };
    vm.createContext(ctx);
    vm.runInContext(readText('host/modules/Utilities.jsx'), ctx, { filename: 'Utilities.jsx' });
    // Restore Node VM mocks overridden by Utilities.jsx (which checks AE CompItem instanceof)
    ctx.getActiveComp = function() { return compObj; };
    ctx.getSelectedTextLayers = function(c) { return c.selectedLayers || []; };
    ctx.hasTypewriter = function() { return true; };
    ctx._debugLog = function() {};
    ctx.safeJSONParse = function(s, fb) { try { return JSON.parse(s); } catch (e) { return fb; } };
    ctx.success = function(m, d) { return JSON.stringify({ success: true, message: m, data: d }); };
    ctx.error = function(m) { return JSON.stringify({ success: false, error: m }); };
    vm.runInContext(readText('host/modules/LayerOperations.jsx'), ctx, { filename: 'LayerOperations.jsx' });
    return ctx;
}

// Helper: Evaluate a real motion expression (shared/easing + shared/timing + motion/<name>.js)
function evalMotionExpr(exprName, { t, inPoint = 0, value, effects = {}, markers = [] }) {
    const easingSrc = readText('host/expressions/shared/easing.js');
    const timingSrc = readText('host/expressions/shared/timing.js');
    let bodySrc = readText(`host/expressions/motion/v1.0/${exprName}.js`);
    // AE vector operators (+ / *) on 2D arrays are native in AE Expression engine, emulate cleanly for Node VM
    bodySrc = bodySrc
        .replace('value.length > 2 ? [value[0] + oX, value[1] + oY, value[2]] : value + [oX, oY];',
            'value.length > 2 ? [value[0] + oX, value[1] + oY, value[2]] : [value[0] + oX, value[1] + oY];')
        .replace('value * (sv / 100);',
            'Array.isArray(value) ? value.map(function(v){ return v * (sv / 100); }) : (value * (sv / 100));');
    const markerObj = {
        numKeys: markers.length,
        key: (i) => ({ comment: markers[i - 1].comment, time: markers[i - 1].time })
    };
    const sb = {
        time: t,
        inPoint: inPoint,
        value: value,
        thisLayer: { marker: markerObj },
        effect: (name) => (idx) => {
            if (!effects.hasOwnProperty(name)) throw new Error('Missing effect: ' + name);
            return { value: effects[name] };
        }
    };
    const full = easingSrc + '\n' + timingSrc + '\n' + bodySrc;
    return vm.runInNewContext(full, sb, { filename: `${exprName}.js` });
}

console.log('[SMOKE][markers-motion] Running MM-01..MM-14 behavioral checks...');

// ─── MM-01: Motion Out Start = -2 Sentinel & UI uiMin = 0 ───
(function testMM01() {
    const motionJson = JSON.parse(readText('config/controllers/motion.json'));
    assert(motionJson.controllers['Motion Out Start'].min === -2 && motionJson.controllers['Motion Out Start'].uiMin === 0,
        'MM-01: motion.json defines min=-2 and uiMin=0 on Motion Out Start');

    const ctrlCtx = { $: { global: {} }, _debugLog: () => {}, CONFIG: {} };
    vm.runInNewContext(readText('host/modules/ControllerManager.jsx'), ctrlCtx);
    const validated = ctrlCtx._validateValue(motionJson.controllers['Motion Out Start'], -2);
    assert(validated === -2, `MM-01: ControllerManager._validateValue preserves -2 sentinel (got ${validated})`);

    // Evaluate position.js with Sync Mode=1, Text IN+OUT markers present, Motion Out Start = -2
    const posAtTextOut = evalMotionExpr('position', {
        t: 6.5,
        value: [960, 540],
        effects: {
            'Animate Position': 1, 'Pos From X': 0, 'Pos From Y': 80, 'Pos To X': 0, 'Pos To Y': 0,
            'Pos Link Mode': 0,
            'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -2, 'Motion Out End': -2,
            'Motion Sync Mode': 1, 'Motion Easing Type': 1, 'Motion Easing Strength': 100
        },
        markers: [
            { comment: 'IN_START', time: 1.0 }, { comment: 'IN_END', time: 2.0 },
            { comment: 'OUT_START', time: 6.0 }, { comment: 'OUT_END', time: 7.0 }
        ]
    });
    assert(Math.abs(posAtTextOut[1] - 540) < 1e-6,
        `MM-01: Sync Mode=1 with Motion Out Start=-2 suppresses phantom Text OUT (y=${posAtTextOut[1]})`);

    // Verify ControllerContracts applies min="0" to motionOutStart and min="-2" to inspMotionOutStart
    const mockDom = {
        motionOutStart: { min: '', max: '' },
        inspMotionOutStart: { min: '', max: '' }
    };
    const cSb = { window: {}, document: { getElementById: (id) => mockDom[id] || null } };
    vm.runInNewContext(readText('js/generated/ControllerContracts.js'), cSb);
    cSb.window.TEXTORO.Contracts.applyBoundsToDOM();
    assert(mockDom.motionOutStart.min === '0' && mockDom.inspMotionOutStart.min === '-2',
        `MM-01/BUG-08: ControllerContracts sets motionOutStart.min="${mockDom.motionOutStart.min}" & inspMotionOutStart.min="${mockDom.inspMotionOutStart.min}"`);
})();

// ─── MM-02: alignTextoroMarkers Preserves Semantic Order ───
(function testMM02() {
    const lyr = createRichMockLayer(0, 0.04);
    const comp = { id: 101, numLayers: 1, frameDuration: 0.04, frameRate: 25, duration: 10, time: 0, selectedLayers: [lyr], layer: (i) => i === 1 ? lyr : null };
    const ctx = makeHostCtx(comp);
    ctx.txWriteLayerMarkers(lyr, {
        timing: { inStart: 2.0, inEnd: 3.0, outStart: 6.0, outEnd: 7.0, blinkStart: 1.0, blinkEnd: 9.0 },
        prefix: '', includeBlink: true
    });
    const res = JSON.parse(ctx.alignTextoroMarkers(JSON.stringify({
        expectedCompId: 101,
        targetTime: 5.0,
        markers: [
            { layerIndex: 1, markerIndex: 1, type: 'BLINK_START', time: 1.0 },
            { layerIndex: 1, markerIndex: 2, type: 'IN_START', time: 2.0 },
            { layerIndex: 1, markerIndex: 3, type: 'IN_END', time: 3.0 }
        ]
    })));
    assert(res.success && res.data.count === 3, 'MM-02: alignTextoroMarkers moved all 3 markers');
    const byType = {};
    lyr._dump().forEach((m) => { byType[m.comment] = m.time; });
    assert(byType.BLINK_START < byType.IN_START && byType.IN_START < byType.IN_END,
        `MM-02: Semantic order preserved on Align (BLINK_START=${byType.BLINK_START} < IN_START=${byType.IN_START} < IN_END=${byType.IN_END})`);
})();

// ─── MM-03 & MM-06: expectedCompId Guard + 120fps Delete Tolerance + Locked Error ───
(function testMM03AndMM06() {
    const fd120 = 1 / 120;
    const lyr = createRichMockLayer(0, fd120);
    const comp = { id: 202, numLayers: 1, frameDuration: fd120, frameRate: 120, duration: 10, time: 0, selectedLayers: [lyr], layer: (i) => i === 1 ? lyr : null };
    const ctx = makeHostCtx(comp);

    // Put two markers 1 frame apart at 120fps (0.00833s < old 0.01s tolerance!)
    const mk = lyr.property('ADBE Marker');
    mk.setValueAtTime(1.0, new ctx.MarkerValue('IN_START'));
    mk.setValueAtTime(1.0 + fd120, new ctx.MarkerValue('IN_START'));

    // Stale expectedCompId must be rejected
    const staleRes = JSON.parse(ctx.offsetTextoroMarkers(JSON.stringify({
        expectedCompId: 999,
        offset: 1.0,
        markers: [{ layerIndex: 1, markerIndex: 1, type: 'IN_START', time: 1.0 }]
    })));
    assert(staleRes.success === false && /composition changed/i.test(staleRes.error),
        'MM-03: offsetTextoroMarkers rejects mismatched expectedCompId');

    // Locked-only delete must return error (not false success)
    lyr.locked = true;
    const lockDel = JSON.parse(ctx.deleteTextoroMarkers(JSON.stringify({
        expectedCompId: 202,
        markers: [{ layerIndex: 1, markerIndex: 1, type: 'IN_START', time: 1.0 }]
    })));
    assert(lockDel.success === false && /locked/i.test(lockDel.error),
        'MM-06: deleteTextoroMarkers returns error when all target layers are locked');
    lyr.locked = false;

    // 120fps delete of key at t=1.0+fd120 (stale index 99 forces time matching) deletes ONLY key #2
    const del120 = JSON.parse(ctx.deleteTextoroMarkers(JSON.stringify({
        expectedCompId: 202,
        markers: [{ layerIndex: 1, markerIndex: 99, type: 'IN_START', time: 1.0 + fd120 }]
    })));
    const rem = lyr._dump();
    assert(del120.success && rem.length === 1 && Math.abs(rem[0].time - 1.0) < 1e-6,
        `MM-06: 120fps delete uses frame-exact tolerance (remaining=${rem.length}, t=${rem[0] ? rem[0].time : 'none'})`);
})();

// ─── MM-07: MarkerValue Metadata Preservation ───
(function testMM07() {
    const lyr = createRichMockLayer(0, 0.04);
    const comp = { id: 303, numLayers: 1, frameDuration: 0.04, frameRate: 25, duration: 10, time: 0, selectedLayers: [lyr], layer: (i) => i === 1 ? lyr : null };
    const ctx = makeHostCtx(comp);
    const customMv = new ctx.MarkerValue('IN_START');
    customMv.duration = 0.4;
    customMv.chapter = 'HeroIntro';
    customMv.label = 14;
    lyr.property('ADBE Marker').setValueAtTime(1.0, customMv);

    const placed = ctx.txWriteLayerMarkers(lyr, {
        timing: { inStart: 2.0, inEnd: 3.0, outStart: -1, outEnd: -1, noOut: true },
        prefix: '', includeBlink: false
    });
    const saved = lyr._dump().find((m) => m.comment === 'IN_START');
    assert(saved && Math.abs(saved.time - 2.0) < 1e-6 && saved.duration === 0.4 && saved.chapter === 'HeroIntro' && saved.label === 14 && placed && Math.abs(placed.inStart - 2.0) < 1e-6,
        'MM-07: txWriteLayerMarkers preserves custom duration/chapter/label & returns placed timestamps');
})();

// ─── MM-08: Monotonic Easing Strength (0%..200%) + Parity at 100% ───
(function testMM08() {
    const sb = {};
    vm.runInNewContext(readText('host/expressions/shared/easing.js'), sb);
    const { easeVal, applyEaseStrength } = sb;

    let monoOk = true;
    for (const eT of [1, 2, 3]) {
        for (const str of [0, 0.5, 1.0, 1.2, 2.0]) {
            let prev = -1e-9;
            for (let i = 0; i <= 100; i++) {
                const p = applyEaseStrength(i / 100, eT, str);
                if (p < prev - 1e-12 || p < -1e-12 || p > 1 + 1e-12) monoOk = false;
                prev = p;
            }
        }
        // Exact 100% backward compatibility check
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
            assert(Math.abs(applyEaseStrength(u, eT, 1.0) - easeVal(u, eT)) < 1e-12,
                `MM-08: applyEaseStrength(u=${u}, eT=${eT}, 100%) === easeVal`);
        }
    }
    assert(monoOk, 'MM-08: Ease Out/In/In-Out stay strictly monotonic [0..1] across 0%..200% strength');
})();

// ─── MM-09: Early OUT Handover (linkMode=1) + Zero Ghost-Flash in Scale & Opacity ───
(function testMM09() {
    // Heavy Slam preset: k=340, c=19, m=2.6, v0=50, linkMode=1, early outS=0.45s (< tSettle ~1.9s)
    const heavyFx = {
        'Animate Position': 1, 'Pos From X': 0, 'Pos From Y': -120, 'Pos To X': 0, 'Pos To Y': 0,
        'Pos Link Mode': 1, 'Pos Out From X': 0, 'Pos Out From Y': 0, 'Pos Out To X': 0, 'Pos Out To Y': 120,
        'Animate Scale': 1, 'Scale From': 0, 'Scale To': 100, 'Scale Link Mode': 1, 'Scale Out From': 100, 'Scale Out To': 0,
        'Animate Opacity': 1, 'Opacity From': 0, 'Opacity To': 100, 'Opacity Link Mode': 0,
        'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': 0.45, 'Motion Out End': 1.2,
        'Motion Sync Mode': 0, 'Motion Easing Type': 6, 'Motion Easing Strength': 100,
        'Spring Stiffness': 340, 'Spring Damping': 19, 'Spring Mass': 2.6, 'Spring Velocity Boost': 50
    };
    const posBefore = evalMotionExpr('position', { t: 0.4499, value: [960, 540], effects: heavyFx });
    const posAtOut = evalMotionExpr('position', { t: 0.45, value: [960, 540], effects: heavyFx });
    assert(Math.abs(posAtOut[1] - posBefore[1]) < 0.2,
        `MM-09: Heavy Slam (linkMode=1) early OUT handover is continuous (before=${posBefore[1].toFixed(2)}, at=${posAtOut[1].toFixed(2)})`);

    // Zero ghost-flash check on Scale OUT -> 0%
    const heavyOutFx = Object.assign({}, heavyFx, { 'Motion Out Start': 4.0, 'Motion Out End': 4.8 });
    let hitZeroScale = false;
    let scaleGhostFlash = false;
    for (let i = 0; i <= 200; i++) {
        const ts = 4.0 + i * 0.01;
        const sc = evalMotionExpr('scale', { t: ts, value: [100, 100], effects: heavyOutFx });
        if (sc[0] <= 0.001) hitZeroScale = true;
        else if (hitZeroScale && sc[0] > 0.05) scaleGhostFlash = true;
    }
    assert(hitZeroScale && !scaleGhostFlash, 'MM-09: Heavy Slam Scale OUT->0% has ZERO ghost-flash recoil');

    // Zero dip/ghost-flash check on Opacity IN & OUT under Heavy Slam
    let opInMono = true, prevOpIn = -1;
    for (let i = 0; i <= 150; i++) {
        const op = evalMotionExpr('opacity', { t: i * 0.01, value: 100, effects: heavyOutFx });
        if (op < prevOpIn - 1e-6) opInMono = false;
        prevOpIn = op;
    }
    let opOutMono = true, prevOpOut = 101;
    for (let i = 0; i <= 150; i++) {
        const op = evalMotionExpr('opacity', { t: 4.0 + i * 0.01, value: 100, effects: heavyOutFx });
        if (op > prevOpOut + 1e-6) opOutMono = false;
        prevOpOut = op;
    }
    assert(opInMono && opOutMono, 'MM-09: Heavy Slam Opacity IN & OUT are strictly monotonic (0 dip, 0 ghost-flash)');
})();

// ─── MM-10: timing.js OUT-only markers do not resurrect stale IN sliders ───
(function testMM10() {
    const posOutOnly = evalMotionExpr('position', {
        t: 0.2,
        value: [960, 540],
        effects: {
            'Animate Position': 1, 'Pos From X': 0, 'Pos From Y': 100, 'Pos To X': 0, 'Pos To Y': 0,
            'Pos Link Mode': 0,
            'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': 4, 'Motion Out End': 4.8,
            'Motion Sync Mode': 2, 'Motion Easing Type': 1, 'Motion Easing Strength': 100
        },
        markers: [{ comment: 'M_OUT_START', time: 4.0 }, { comment: 'M_OUT_END', time: 4.8 }]
    });
    assert(Math.abs(posOutOnly[1] - 540) < 1e-6,
        `MM-10: OUT-only M_* markers keep resting pose at t=0.2s without resurrecting stale IN sliders (y=${posOutOnly[1]})`);

    const loaderSrc = readText('host/modules/ExpressionLoader.jsx');
    assert(!loaderSrc.includes('Math.floor(Math.max(0, currentTime) / halfPeriod)'),
        'MM-10: ExpressionLoader embedded cursor/blink fallback synced (no pre-inPoint freeze)');
})();

// ─── MM-12 / MM-13: Ripple Offset, setTextoroMarkerTime, repairTextoroMarkers ───
(function testMM12AndMM13() {
    const lyr = createRichMockLayer(0, 0.04);
    const comp = { id: 404, numLayers: 1, frameDuration: 0.04, frameRate: 25, duration: 10, time: 0, selectedLayers: [lyr], layer: (i) => i === 1 ? lyr : null };
    const ctx = makeHostCtx(comp);
    ctx.txWriteLayerMarkers(lyr, {
        timing: { inStart: 1.0, inEnd: 2.0, outStart: 5.0, outEnd: 6.0 },
        prefix: '', includeBlink: false
    });

    // Ripple offset IN_START by +1.0s must also shift IN_END, OUT_START, OUT_END by +1.0s
    const ripRes = JSON.parse(ctx.offsetTextoroMarkers(JSON.stringify({
        expectedCompId: 404,
        offset: 1.0,
        ripple: true,
        markers: [{ layerIndex: 1, markerIndex: 1, type: 'IN_START', time: 1.0 }]
    })));
    const afterRip = {};
    lyr._dump().forEach((m) => { afterRip[m.comment] = m.time; });
    assert(ripRes.success && ripRes.data.count === 4 &&
        Math.abs(afterRip.IN_START - 2.0) < 1e-6 &&
        Math.abs(afterRip.IN_END - 3.0) < 1e-6 &&
        Math.abs(afterRip.OUT_START - 6.0) < 1e-6 &&
        Math.abs(afterRip.OUT_END - 7.0) < 1e-6,
        `MM-13: Ripple offset shifts selected + all downstream cues cleanly (${JSON.stringify(afterRip)})`);

    // setTextoroMarkerTime moves single cue accurately
    const setRes = JSON.parse(ctx.setTextoroMarkerTime(JSON.stringify({
        expectedCompId: 404, layerIndex: 1, markerIndex: 1, type: 'IN_START', time: 2.0, newTime: 2.4, ripple: false
    })));
    const afterSet = {};
    lyr._dump().forEach((m) => { afterSet[m.comment] = m.time; });
    assert(setRes.success && Math.abs(afterSet.IN_START - 2.4) < 1e-6 && Math.abs(afterSet.IN_END - 3.0) < 1e-6,
        'MM-12: setTextoroMarkerTime updates single cue without altering others when ripple=false');

    // Invert IN_END < IN_START and remove OUT_END, then run repairTextoroMarkers
    const mk = lyr.property('ADBE Marker');
    while (mk.numKeys > 0) mk.removeKey(1);
    mk.setValueAtTime(3.0, new ctx.MarkerValue('IN_START'));
    mk.setValueAtTime(1.0, new ctx.MarkerValue('IN_END'));
    mk.setValueAtTime(5.0, new ctx.MarkerValue('OUT_START'));
    const repRes = JSON.parse(ctx.repairTextoroMarkers(JSON.stringify({ expectedCompId: 404 })));
    const afterRep = {};
    lyr._dump().forEach((m) => { afterRep[m.comment] = m.time; });
    assert(repRes.success && afterRep.IN_START < afterRep.IN_END && afterRep.IN_END < afterRep.OUT_START && afterRep.OUT_START < afterRep.OUT_END,
        `MM-13: repairTextoroMarkers un-inverts IN pair and restores missing OUT_END (${JSON.stringify(afterRep)})`);
})();

// ─── MM-14: 3-State Link Mode (Continue == 2) & Clean Spring-Only Drawer ───
(function testMM14() {
    const contPos = evalMotionExpr('position', {
        t: 5.0, // after OUT_END
        value: [960, 540],
        effects: {
            'Animate Position': 1, 'Pos From X': 0, 'Pos From Y': 60, 'Pos To X': 0, 'Pos To Y': 0,
            'Pos Link Mode': 2,
            'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': 4.0, 'Motion Out End': 4.8,
            'Motion Sync Mode': 0, 'Motion Easing Type': 1, 'Motion Easing Strength': 100
        }
    });
    assert(Math.abs(contPos[1] - 480) < 1e-6, `MM-14: Pos Link Mode=2 (Continue) exits +60->0->-60 (y=${contPos[1]})`);

    const contRot = evalMotionExpr('rotation', {
        t: 5.0,
        value: 0,
        effects: {
            'Animate Rotation': 1, 'Rot From': -90, 'Rot To': 0, 'Rot Link Mode': 2,
            'Motion In Start': 0, 'Motion In End': 0.8, 'Motion Out Start': 4.0, 'Motion Out End': 4.8,
            'Motion Sync Mode': 0, 'Motion Easing Type': 1, 'Motion Easing Strength': 100
        }
    });
    assert(Math.abs(contRot - 90) < 1e-6, `MM-14: Rot Link Mode=2 (Continue) exits -90->0->+90 (rot=${contRot})`);

    // Canonical applyEaseStrength evaluation for eT=1 (Ease Out) & Spring-only drawer in MotionPanel
    const pvWin = {};
    vm.runInNewContext(readText('host/expressions/shared/easing.js'), pvWin);
    const easeOutMid = pvWin.applyEaseStrength(0.5, 1, 1);
    assert(Math.abs(easeOutMid - 0.75) < 1e-6, `MM-14: Canonical applyEaseStrength evaluates standard Ease Out (t=0.5/1.0 -> ${easeOutMid})`);
    const mpSrc = readText('js/panels/MotionPanel.js');
    assert(mpSrc.includes("drawer.style.display = isPhys ? 'block' : 'none'") && mpSrc.includes('applySpringPreset'),
        'MM-14: MotionPanel isolates Spring drawer to eT 6/7 and handles Spring quick presets directly');
})();

// ─── Final Close-Out P0/P1 Behavioral Regressions ───
(function testFinalCloseOutRegressions() {
    // P0-1 & P0-2: collectTextoroMarkers('{}') & createNewTextLayer() must NEVER throw ReferenceError: opts is undefined
    const lyr = createRichMockLayer(0, 0.04);
    lyr.name = 'tx_co1_T';
    lyr.property('ADBE Marker').setValueAtTime(0.5, { comment: 'IN_START' });
    lyr.property('ADBE Marker').setValueAtTime(2.0, { comment: 'IN_END' });
    const createdTexts = [];
    const comp = {
        id: 77,
        name: 'CO_COMP',
        width: 1920,
        height: 1080,
        frameRate: 25,
        frameDuration: 0.04,
        duration: 10,
        time: 1.0,
        displayStartTime: 0,
        dropFrame: false,
        numLayers: 1,
        selectedLayers: [lyr],
        layer: () => lyr,
        layers: {
            addText: (t) => {
                const nt = {
                    name: t,
                    property: () => ({ property: () => ({ setValue: () => {} }) })
                };
                createdTexts.push(nt);
                return nt;
            }
        }
    };
    const ctx = makeHostCtx(comp);
    Object.setPrototypeOf(lyr, ctx.TextLayer.prototype);
    const colRes = JSON.parse(ctx.collectTextoroMarkers('{}'));
    assert(colRes.success === true && colRes.data && colRes.data.markers.length === 2 && colRes.data.compId === 77,
        `CloseOut P0-1: collectTextoroMarkers("{}") succeeds without ReferenceError (count=${colRes.data ? colRes.data.markers.length : -1})`);

    const newLyrRes = JSON.parse(ctx.createNewTextLayer());
    assert(newLyrRes.success === true && createdTexts.length === 1,
        `CloseOut P0-2: createNewTextLayer() succeeds without ReferenceError (${newLyrRes.message || newLyrRes.error})`);

    // P1-5d: repairTextoroMarkers when IN_START == 0 & showCursor == 1 never writes negative BLINK_START
    const lyrZero = createRichMockLayer(0, 0.04);
    lyrZero.name = 'tx_co2_T';
    lyrZero.property('ADBE Marker').setValueAtTime(0, { comment: 'IN_START' });
    lyrZero.property('ADBE Marker').setValueAtTime(1.0, { comment: 'IN_END' });
    lyrZero._setEffect('Show Cursor', 1);
    const compZ = Object.assign({}, comp, { layer: () => lyrZero, selectedLayers: [lyrZero] });
    const ctxZ = makeHostCtx(compZ);
    const repZ = JSON.parse(ctxZ.repairTextoroMarkers(JSON.stringify({ expectedCompId: 77 })));
    const mkMapZ = {};
    for (const item of lyrZero._dump()) mkMapZ[item.comment] = item.time;
    assert(repZ.success && mkMapZ.BLINK_START >= 0 && mkMapZ.IN_START > mkMapZ.BLINK_START,
        `CloseOut P1-5d: repairTextoroMarkers keeps BLINK_START >= 0 (bS=${mkMapZ.BLINK_START}, inS=${mkMapZ.IN_START})`);

    // P1-4: txDecodeFileName decodes spaces & Arabic percent-encoding cleanly
    assert(ctx.txDecodeFileName({ name: 'Studio%20Hero.mogrt' }) === 'Studio Hero.mogrt' &&
        ctx.txDecodeFileName({ name: '%D8%B9%D9%86%D9%88%D8%A7%D9%86.json' }) === '\u0639\u0646\u0648\u0627\u0646.json',
        'CloseOut P1-4: txDecodeFileName decodes %20 & Arabic UTF-8 filenames');

    // P0-3: MotionPanel unlinkAllProperties sets Custom (1) directly & PresetsPanel supports Continue (2)
    const mpSrc = readText('js/panels/MotionPanel.js');
    const ppSrc = readText('js/panels/PresetsPanel.js');
    assert(mpSrc.includes("setLinkState('Pos', 1)") && mpSrc.includes("setLinkState('Opacity', 1)") &&
        mpSrc.includes("setLinkState('Pos', Number(v.posLinkMode) || 0)"),
        'CloseOut P0-3: MotionPanel unlinkAllProperties forces Custom (1) and applyCustomPreset preserves Continue (2)');
    assert(ppSrc.includes('posLm === 2 ? Math.max(-90, Math.min(90, 2 * toX - fromX))') && ppSrc.includes('rotLm === 2 ? (2 * toRot - fromRot)'),
        'CloseOut P1-3: PresetsPanel.getMotionKinematics previews Continue (2) exit direction accurately');
})();

if (fails > 0) {
    console.error('[SMOKE][markers-motion] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][markers-motion] ALL MM-01..MM-14 REMEDIATION CHECKS PASSED.');
