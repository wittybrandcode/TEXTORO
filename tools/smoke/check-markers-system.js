'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var assert = require('assert');

var ROOT = path.resolve(__dirname, '..', '..');

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createFakeLayer(inPointVal) {
    var keys = [];

    function sortKeys() {
        keys.sort(function(a, b) { return a.time - b.time; });
    }

    var markerProp = {
        get numKeys() { return keys.length; },
        keyTime: function(idx) { return keys[idx - 1].time; },
        keyValue: function(idx) { return keys[idx - 1].val; },
        setValueAtTime: function(t, val) {
            for (var i = 0; i < keys.length; i++) {
                if (Math.abs(keys[i].time - t) < 0.0001) {
                    keys[i].val = val;
                    return;
                }
            }
            keys.push({ time: t, val: val });
            sortKeys();
        },
        removeKey: function(idx) {
            keys.splice(idx - 1, 1);
        }
    };

    var effects = {};
    var fxParade = {
        get numProperties() { return Object.keys(effects).length; },
        property: function(key) {
            if (typeof key === 'number') {
                var k = Object.keys(effects)[key - 1];
                return k ? effects[k] : null;
            }
            return effects[key] || null;
        }
    };

    return {
        inPoint: (inPointVal !== undefined) ? inPointVal : 0,
        outPoint: ((inPointVal !== undefined) ? inPointVal : 0) + 10,
        _setEffectSlider: function(name, value) {
            effects[name] = {
                name: name,
                property: function() { return { value: value }; }
            };
        },
        _dumpMarkers: function() {
            return keys.map(function(k) {
                return { time: k.time, comment: k.val.comment, label: k.val.label };
            });
        },
        property: function(name) {
            if (name === 'ADBE Marker') return markerProp;
            if (name === 'ADBE Effect Parade') return fxParade;
            return null;
        }
    };
}

function createUtilitiesContext() {
    function MarkerValue(comment) {
        this.comment = comment;
        this.label = 0;
    }
    var ctx = {
        MarkerValue: MarkerValue,
        CONFIG: { DEBUG: false },
        $: { writeln: function() {} },
        app: { project: null },
        TextLayer: function() {}
    };
    vm.createContext(ctx);
    vm.runInContext(readText('host/modules/Utilities.jsx'), ctx, { filename: 'Utilities.jsx' });
    return ctx;
}

function run() {
    var ctx = createUtilitiesContext();

    // 1. txNormalizeTiming monotonicity + Cursor / OUT omission
    var norm1 = ctx.txNormalizeTiming({
        inStart: 1.0,
        inEnd: 0.5,
        outEnable: true,
        outStart: 1.0,
        outEnd: 0.9,
        blinkStart: 0.2,
        blinkEnd: 1.0
    }, true);
    assert(norm1.inEnd > norm1.inStart, 'inEnd must be > inStart');
    assert(norm1.outStart > norm1.inEnd, 'outStart must be > inEnd');
    assert(norm1.outEnd > norm1.outStart, 'outEnd must be > outStart');
    assert.strictEqual(norm1.blinkStart, 0.2, 'blinkStart should be preserved');
    assert(norm1.blinkEnd > norm1.outEnd, 'blinkEnd must be pushed after outEnd');

    var normNoCursorNoOut = ctx.txNormalizeTiming({
        inStart: 2.0,
        inEnd: 3.0,
        outEnable: false,
        blinkStart: 2.5,
        blinkEnd: 5.0
    }, false);
    assert.strictEqual(normNoCursorNoOut.inStart, 2.0, 'inStart must not clamp after blinkStart when cursor disabled');
    assert.strictEqual(normNoCursorNoOut.outStart, -1);
    assert.strictEqual(normNoCursorNoOut.outEnd, -1);

    var noBlinkLayer = createFakeLayer(0);
    ctx.txWriteLayerMarkers(noBlinkLayer, {
        timing: normNoCursorNoOut,
        prefix: '',
        includeBlink: false,
        clearBlink: true
    });
    var noBlinkRead = ctx.txReadLayerMarkers(noBlinkLayer, '');
    assert.strictEqual(noBlinkRead.hasInStart, true);
    assert.strictEqual(noBlinkRead.hasOutStart, false);
    assert.strictEqual(noBlinkRead.hasBlinkStart, false);

    // 2. Negative inPoint (-1.5s) write/read roundtrip & namespace isolation + frame separation
    var layer = createFakeLayer(-1.5);
    ctx.txWriteLayerMarkers(layer, {
        timing: { inStart: 0.5, inEnd: 1.5, outStart: 4.0, outEnd: 5.0, blinkStart: 0, blinkEnd: 6.0 },
        prefix: '',
        includeBlink: true
    });
    ctx.txWriteLayerMarkers(layer, {
        timing: { inStart: 0.0, inEnd: 0.8, outStart: 3.5, outEnd: 4.5 },
        prefix: 'M_',
        includeBlink: false,
        clearBlink: false
    });

    var textMk = ctx.txReadLayerMarkers(layer, '');
    var motionMk = ctx.txReadLayerMarkers(layer, 'M_');

    assert.strictEqual(textMk.hasInStart, true);
    assert.strictEqual(textMk.hasInEnd, true);
    assert.strictEqual(textMk.hasOutStart, true);
    assert.strictEqual(textMk.hasOutEnd, true);
    assert.strictEqual(textMk.hasBlinkStart, true);
    assert.strictEqual(textMk.hasBlinkEnd, true);
    assert(Math.abs(textMk.inStart - 0.5) < 0.001, 'Text IN_START relative time preserved with negative inPoint');
    assert(Math.abs(textMk.absInStart - (-1.0)) < 0.001, 'Text IN_START comp time can be negative');

    assert.strictEqual(motionMk.hasInStart, true);
    assert.strictEqual(motionMk.hasOutEnd, true);
    assert(motionMk.inStart >= 0.03 && motionMk.inStart <= 0.05, 'M_IN_START auto-separated by >= 1 frame when colliding with BLINK_START at t=0 (got ' + motionMk.inStart + ')');

    var dumped = layer._dumpMarkers();
    for (var di = 1; di < dumped.length; di++) {
        assert((dumped[di].time - dumped[di - 1].time) >= 0.03, 'Adjacent markers must stay separated by >= 1 frame');
    }

    // 3. Cross-module deletion safety
    layer._setEffectSlider('Motion In Start', 0);
    layer._setEffectSlider('Motion Sync Mode', 1);
    ctx.txRemoveMarkersSafe(layer, 'text');
    var afterSafeTextRm = ctx.txReadLayerMarkers(layer, '');
    assert.strictEqual(afterSafeTextRm.hasInStart, true, 'IN_START preserved when Motion Sync Mode == 1');
    assert.strictEqual(afterSafeTextRm.hasOutEnd, true, 'OUT_END preserved when Motion Sync Mode == 1');
    assert.strictEqual(afterSafeTextRm.hasBlinkStart, false, 'BLINK_START removed cleanly');
    assert.strictEqual(ctx.txReadLayerMarkers(layer, 'M_').hasInStart, true, 'M_* untouched by text removal');

    layer._setEffectSlider('Motion Sync Mode', 2);
    ctx.txRemoveMarkersSafe(layer, 'motion');
    assert.strictEqual(ctx.txReadLayerMarkers(layer, 'M_').hasAny, false, 'M_* removed when scope is motion');
    assert.strictEqual(ctx.txReadLayerMarkers(layer, '').hasInStart, true, 'IN_START untouched when motion removed');

    ctx.txRemoveMarkersSafe(layer, 'text');
    assert.strictEqual(ctx.txReadLayerMarkers(layer, '').hasInStart, false, 'IN_START deleted when Motion is NOT synced to text');

    // 4. LayerOperations atomic align/stagger frame separation
    var opsCtx = createUtilitiesContext();
    var mockLayer = createFakeLayer(0);
    mockLayer.index = 1;
    mockLayer.containingComp = { frameDuration: 0.04 };
    opsCtx.txWriteLayerMarkers(mockLayer, {
        timing: { inStart: 2.0, inEnd: 3.0, outStart: 6.0, outEnd: 7.0, blinkStart: 1.0, blinkEnd: 10.0 },
        prefix: '',
        includeBlink: true
    });
    opsCtx._debugLog = function() {};
    opsCtx.safeJSONParse = function(s, fb) { try { return JSON.parse(s); } catch (e) { return fb; } };
    opsCtx.success = function(m, d) { return JSON.stringify({ success: true, message: m, data: d }); };
    opsCtx.error = function(m) { return JSON.stringify({ success: false, error: m }); };
    opsCtx.getActiveComp = function() {
        return { numLayers: 1, frameDuration: 0.04, selectedLayers: [mockLayer], layer: function(idx) { return idx === 1 ? mockLayer : null; } };
    };
    opsCtx.app.beginUndoGroup = function() {};
    opsCtx.app.endUndoGroup = function() {};
    vm.runInContext(readText('host/modules/LayerOperations.jsx'), opsCtx, { filename: 'LayerOperations.jsx' });

    var alignRes = JSON.parse(opsCtx.alignTextoroMarkers(JSON.stringify({
        targetTime: 5.0,
        markers: [
            { layerIndex: 1, markerIndex: 1, type: 'BLINK_START', time: 1.0 },
            { layerIndex: 1, markerIndex: 2, type: 'IN_START', time: 2.0 },
            { layerIndex: 1, markerIndex: 3, type: 'IN_END', time: 3.0 }
        ]
    })));
    assert.strictEqual(alignRes.success, true, 'alignTextoroMarkers succeeded');
    assert.strictEqual(alignRes.data.count, 3, 'All 3 aligned markers kept without disappearing');
    var afterAlignDump = mockLayer._dumpMarkers();
    for (var ai = 1; ai < afterAlignDump.length; ai++) {
        assert((afterAlignDump[ai].time - afterAlignDump[ai - 1].time) >= 0.039, 'Aligned markers separated by >= 1 frame');
    }

    // 5. UI Frame-Overlap Guard (TEXTORO.Time.enforceMarkerGap)
    var uiDom = {
        numBlinkStart: { value: '1' },
        numInStart: { value: '2' },
        numInEnd: { value: '2' },
        motionInEnd: { value: '1' }
    };
    var timeCtx = {
        TEXTORO: { log: function() {} },
        document: { getElementById: function(id) { return uiDom[id] || null; } },
        window: {}
    };
    vm.createContext(timeCtx);
    vm.runInContext(readText('js/time/TimeUtils.js'), timeCtx, { filename: 'TimeUtils.js' });
    timeCtx.TEXTORO.Time.setFPS(25);
    assert.strictEqual(timeCtx.TEXTORO.Time.getMinMarkerGap(), 0.04, '25fps min marker gap == 0.04s');

    var uiGap = timeCtx.TEXTORO.Time.enforceMarkerGap([
        { id: 'numBlinkStart', label: 'BLINK_START', value: 1, active: true },
        { id: 'numInStart', label: 'IN_START', value: 2, active: true },
        { id: 'numInEnd', label: 'IN_END', value: 2, active: true }
    ]);
    assert.strictEqual(uiGap.adjusted, true, 'UI guard catches exact same-frame IN_START == IN_END');
    assert.strictEqual(uiDom.numInEnd.value, '2.04', 'UI guard shifts IN_END to 2.04s (+1 frame)');

    var crossGap = timeCtx.TEXTORO.Time.enforceMarkerGap([
        { id: 'motionInEnd', label: 'M_IN_END', value: 1, active: true }
    ], { externalTimes: [1.0, 2.0] });
    assert.strictEqual(crossGap.adjusted, true, 'UI guard prevents Motion cue on same frame as BLINK_START (1.0s)');
    assert.strictEqual(uiDom.motionInEnd.value, '1.04', 'UI guard bumps M_IN_END off occupied frame');

    // 6. Static wiring & non-overlapping defaults
    var motionCfg = JSON.parse(readText('config/controllers/motion.json'));
    assert.deepStrictEqual(motionCfg.controllers['Motion Sync Mode'].values, [0, 1, 2]);

    var indexHtml = readText('index.html');
    function readInputDef(id) {
        var m = indexHtml.match(new RegExp('id="' + id + '"[^>]*value="([^"]+)"'));
        return m ? parseFloat(m[1]) : NaN;
    }
    var twSet = [readInputDef('numBlinkStart'), readInputDef('numInStart'), readInputDef('numInEnd'), readInputDef('numOutStart'), readInputDef('numOutEnd'), readInputDef('numBlinkEnd')];
    var mtSet = [readInputDef('motionInStart'), readInputDef('motionInEnd'), readInputDef('motionOutStart'), readInputDef('motionOutEnd')];
    mtSet.forEach(function(mtVal) {
        twSet.forEach(function(twVal) {
            assert(Math.abs(mtVal - twVal) >= 0.04, 'Default Motion timing (' + mtVal + ') must not overlap Typewriter (' + twVal + ')');
        });
    });

    assert(indexHtml.includes('id="subMarkersFilterMotion"'), 'index.html includes #subMarkersFilterMotion');
    assert(indexHtml.includes('id="inspMotionSyncMode"'), 'index.html includes #inspMotionSyncMode');
    assert(indexHtml.includes('id="subMotionSync"'), 'index.html includes #subMotionSync');
    assert(readText('js/panels/TypewriterPanel.js').includes('enforceMarkerGap'), 'TypewriterPanel wires enforceMarkerGap');
    assert(readText('js/panels/MotionPanel.js').includes('enforceMarkerGap'), 'MotionPanel wires enforceMarkerGap');
    assert(readText('js/panels/InspectorPanel.js').includes('enforceMarkerGap'), 'InspectorPanel wires enforceMarkerGap');
    assert(readText('js/operations/MarkersOps.js').includes('Stagger delay must be at least 1 frame'), 'MarkersOps guards 0-frame stagger');

    // 7. P0/P1 Marker & Sync Regression Tests
    // 7a. MotionManager._getMarkerTiming returns null on blink-only layers and preserves null for absent OUT markers
    var motionMgrSrc = readText('host/modules/MotionManager.jsx');
    var getTimingMatch = motionMgrSrc.match(/function _getMarkerTiming[\s\S]*?\n\}/);
    assert(Boolean(getTimingMatch), 'Found _getMarkerTiming in MotionManager.jsx');
    var blinkOnlyLayer = createFakeLayer(0);
    ctx.txWriteLayerMarkers(blinkOnlyLayer, { timing: { inStart: 1, inEnd: 2, outStart: -1, outEnd: -1, blinkStart: 0.5, blinkEnd: 5 }, prefix: '', includeBlink: true });
    // Keep only BLINK_* markers
    var mkPropB = blinkOnlyLayer.property('ADBE Marker');
    ctx.removeMarkers(mkPropB, ['IN_START', 'IN_END']);
    var gmCtx = createUtilitiesContext();
    gmCtx._debugLog = function() {};
    gmCtx.getActiveComp = function() { return null; };
    vm.runInContext(getTimingMatch[0], gmCtx);
    assert.strictEqual(gmCtx._getMarkerTiming(blinkOnlyLayer, ''), null, '_getMarkerTiming returns null when only BLINK_* exists');

    var inOnlyLayer = createFakeLayer(0);
    ctx.txWriteLayerMarkers(inOnlyLayer, { timing: { inStart: 1, inEnd: 2, outStart: -1, outEnd: -1, noOut: true }, prefix: '', includeBlink: false });
    var inOnlyRes = gmCtx._getMarkerTiming(inOnlyLayer, '');
    assert(inOnlyRes && inOnlyRes.inStart === 1 && inOnlyRes.inEnd === 2 && inOnlyRes.outStart === null && inOnlyRes.outEnd === null, '_getMarkerTiming returns null (not 0) for absent OUT markers');

    // 7b. applyMotionPreset cleans up old motion BEFORE recreating M_* markers
    var applyPresetMotionFn = motionMgrSrc.match(/function applyMotionPreset[\s\S]*?\n\}/);
    assert(Boolean(applyPresetMotionFn), 'Found applyMotionPreset in MotionManager.jsx');
    var idxRemoveM = applyPresetMotionFn[0].indexOf('_removeMotion(layer)');
    var idxEnsureM = applyPresetMotionFn[0].indexOf('_ensureLayerMarkers(');
    var idxLastRemoveM = applyPresetMotionFn[0].lastIndexOf('_removeMotion(layer)');
    assert(idxRemoveM !== -1 && idxEnsureM !== -1 && idxRemoveM < idxEnsureM && idxLastRemoveM === idxRemoveM,
        'applyMotionPreset calls _removeMotion before _ensureLayerMarkers and never wipes newly created M_* markers');

    // 7c. PresetManager._applyMotionPreset preserves syncMode 0, 1, 2 and prefix M_ vs ""
    var presetMgrSrc = readText('host/modules/PresetManager.jsx');
    var applyMotionPresetPM = presetMgrSrc.match(/function _applyMotionPreset\(layer, values[^)]*\)[\s\S]*?\n\}/);
    assert(Boolean(applyMotionPresetPM), 'Found _applyMotionPreset in PresetManager.jsx');
    assert((applyMotionPresetPM[0].includes('rawSync === 2') || applyMotionPresetPM[0].includes('numSync === 2')) && applyMotionPresetPM[0].includes('"M_"'),
        'PresetManager._applyMotionPreset preserves syncMode === 2 and routes prefix "M_"');

    // 7d. txRemoveMarkersSafe(..., "blink") preserves CURSOR_CHAR:, and txSetMarkerSafe preserves unnamed "" markers
    var customCurLayer = createFakeLayer(0);
    ctx.txWriteLayerMarkers(customCurLayer, { timing: { inStart: 1, inEnd: 2, blinkStart: 0.5, blinkEnd: 5, noOut: true }, prefix: '', includeBlink: true });
    var cMarker = new ctx.MarkerValue('CURSOR_CHAR:>>');
    ctx.txSetMarkerSafe(customCurLayer.property('ADBE Marker'), -11, cMarker, customCurLayer);
    ctx.txRemoveMarkersSafe(customCurLayer, 'blink');
    var dumpedBlink = customCurLayer._dumpMarkers();
    assert(dumpedBlink.some(function(k) { return k.comment === 'CURSOR_CHAR:>>'; }), 'txRemoveMarkersSafe("blink") preserves CURSOR_CHAR:');
    assert(!dumpedBlink.some(function(k) { return k.comment === 'BLINK_START'; }), 'txRemoveMarkersSafe("blink") removes BLINK_START');

    var unnamedLayer = createFakeLayer(0);
    var uMk = new ctx.MarkerValue('');
    unnamedLayer.property('ADBE Marker').setValueAtTime(1.0, uMk);
    ctx.txSetMarkerSafe(unnamedLayer.property('ADBE Marker'), 1.0, new ctx.MarkerValue('IN_START'), unnamedLayer);
    var uDump = unnamedLayer._dumpMarkers();
    assert.strictEqual(uDump.length, 2, 'txSetMarkerSafe auto-separates instead of overwriting unnamed "" user marker');

    console.log('[OK] Markers unification + UI frame-overlap guard checks passed.');
}

run();
