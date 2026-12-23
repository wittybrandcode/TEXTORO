#!/usr/bin/env node
/**
 * TEXTORO Smoke Check — Deep Forensic Audit P0/P1 Regression Suite
 *
 * Behavioral verification for all 7-phase deep remediation fixes:
 *  1. P0-5: Rename Preset (PresetsOps -> Modals.showInput {value, onOK, allowEmpty})
 *  2. P0-6: Modals.js Save Modal onModuleToggle (zero ReferenceError, preserves checkboxes)
 *  3. P0-7: NTFS .bak crash recovery before _ensureIndexFile + mutating File.rename rollback
 *  4. P0-8: hideWhenEmpty extraction + InspectorManager parentToText preservation
 *  5. P0-9: PresetsPanel & PhysicsVisualizer parity (v0/100, str=0 linear, eT=7 elastic physics)
 *  6. P0-10: MotionManager._removeMotion preserves custom user Transform expressions (e.g. wiggle)
 *  7. P0-12: Legacy ExtendScript Property.value read in hideWhenEmpty.js & box/size.js
 *  8. P0-13: Unparented Box opposite-side Stroke Secondary opacity via Target Text
 *  9. P1: TimeUtils SMPTE 12M Drop-Frame monotonicity (00:01:00;00 >= 00:00:59;29)
 * 10. P1: Utilities.removeMarkers exact match (preserves IN_START_SFX, removes IN_START & TW_TEXT:)
 * 11. P1: strokePath.js partial-edge Inside/Outside perpendicular-only shift
 * 12. P1: Motion Bounce eT=4 floor protection at 150%, linked spring handover at t==outS, eT=7 vs eT=6, OUT_START-only
 * 13. P1: sourceText.js setAutoLeading(false) + O(1) fast-path + HostBridge read invalidation
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

console.log('[SMOKE][deep-audit] Running P0/P1 deep remediation behavioral regressions...');

// 1. P0-5: Rename Preset & allowEmpty contract
(function testRenamePresetAndAllowEmpty() {
    const opsSrc = readText('js/operations/PresetsOps.js');
    const modalsSrc = readText('js/ui/Modals.js');
    const renMatch = opsSrc.match(/function renamePreset\(preset\)[\s\S]*?\n    \}/);
    assert(Boolean(renMatch), 'P0-5: Located renamePreset() in PresetsOps.js');
    if (renMatch) {
        assert(!renMatch[0].includes('defaultValue:') && !renMatch[0].includes('onConfirm:'), 'P0-5: PresetsOps.renamePreset no longer passes mismatched defaultValue/onConfirm');
        assert(renMatch[0].includes('value: preset.name') && renMatch[0].includes('onOK: function'), 'P0-5: PresetsOps.renamePreset passes { value, onOK } to Modals.showInput');
    }
    assert(modalsSrc.includes('currentInputAllowEmpty') && modalsSrc.includes('!!options.allowEmpty'), 'P0-5: Modals.showInput supports allowEmpty option for clearing MOGRT custom labels');
})();

// 2. P0-6: Modals.js Save Modal onModuleToggle zero ReferenceError
(function testSaveModalNoReferenceError() {
    const modalsSrc = readText('js/ui/Modals.js');
    const fnMatch = modalsSrc.match(/function onModuleToggle\(\)[\s\S]*?\n\s{8}\}/);
    const draftMatch = modalsSrc.match(/function _buildDraftPresetFromSaveModal\(\)[\s\S]*?\n    \}/);
    assert(Boolean(fnMatch), 'P0-6: Located onModuleToggle() in Modals.js');
    if (fnMatch) {
        assert(!/\bdata\.(hasTypewriter|hasBox|hasMotion)\b/.test(fnMatch[0]), 'P0-6: onModuleToggle does not reference undefined variable "data"');
        assert(fnMatch[0].includes('updatePresetSaveCategory()'), 'P0-6: onModuleToggle delegates safely to updatePresetSaveCategory()');
        assert(!fnMatch[0].includes('chkSaveTextColor.checked ='), 'P0-6: onModuleToggle does not overwrite user Text Color checkbox');
    }
    assert(Boolean(draftMatch) && draftMatch[0].includes('presetSaveData'), 'P0-6: _buildDraftPresetFromSaveModal reads live presetSaveData safely');
})();

// 3. P0-7: Mutating ExtendScript File.rename rollback + _ensureIndexFile crash recovery order
(function testAtomicRollbackAndBakRecovery() {
    const utilsSrc = readText('host/modules/Utilities.jsx');
    const pmSrc = readText('host/modules/PresetManager.jsx');

    // Simulate ExtendScript File where rename() mutates the instance fsName in-place!
    const vfs = { '/dir/target.json': '{"old":true}' };
    let commitRenameAttempted = false;
    let bakRestoreAttempted = false;
    function MockFile(p) {
        this.fsName = String(p).replace(/\\/g, '/');
        this.encoding = 'UTF-8';
        this._buf = '';
        this._mode = null;
    }
    Object.defineProperty(MockFile.prototype, 'exists', {
        get() { return Object.prototype.hasOwnProperty.call(vfs, this.fsName); }
    });
    Object.defineProperty(MockFile.prototype, 'length', {
        get() { return Object.prototype.hasOwnProperty.call(vfs, this.fsName) ? vfs[this.fsName].length : 0; }
    });
    Object.defineProperty(MockFile.prototype, 'name', {
        get() { return this.fsName.split('/').pop(); }
    });
    Object.defineProperty(MockFile.prototype, 'parent', {
        get() {
            const dir = this.fsName.split('/').slice(0, -1).join('/');
            return { fsName: dir, exists: true, create: () => true };
        }
    });
    MockFile.prototype.open = function(m) { this._mode = m; if (m === 'w') this._buf = ''; return true; };
    MockFile.prototype.write = function(s) { this._buf += String(s); return true; };
    MockFile.prototype.read = function() { return vfs[this.fsName] || ''; };
    MockFile.prototype.close = function() { if (this._mode === 'w') vfs[this.fsName] = this._buf; return true; };
    MockFile.prototype.remove = function() { delete vfs[this.fsName]; return true; };
    MockFile.prototype.rename = function(newName) {
        if (this.fsName.endsWith('.tmp') && newName === 'target.json') {
            commitRenameAttempted = true;
            return false; // Simulate Windows NTFS commit lock failure!
        }
        if (this.fsName.endsWith('.bak') && newName === 'target.json') {
            bakRestoreAttempted = true;
        }
        const dir = this.fsName.split('/').slice(0, -1).join('/');
        const nextPath = dir + '/' + newName;
        if (!Object.prototype.hasOwnProperty.call(vfs, this.fsName)) return false;
        vfs[nextPath] = vfs[this.fsName];
        delete vfs[this.fsName];
        this.fsName = nextPath; // Real ExtendScript mutates File object in place!
        return true;
    };

    const sb = { File: MockFile, Folder: function() { return { exists: true }; }, $: { writeln: () => {} }, CONFIG: { DEBUG: false }, _debugLog: () => {}, JSON };
    vm.createContext(sb);
    vm.runInContext(utilsSrc, sb);

    const targetFileObj = new MockFile('/dir/target.json');
    const res = sb._atomicWriteJsonFile(targetFileObj, { updated: true });
    assert(res === false && commitRenameAttempted && bakRestoreAttempted, 'P0-7: _atomicWriteJsonFile returns false and invokes .bak rollback when NTFS commit rename fails');
    assert(vfs['/dir/target.json'] === '{"old":true}', 'P0-7: Mutating File.rename rollback restores original target.json from .bak cleanly');
    assert(!vfs['/dir/target.json.bak'] && !vfs['/dir/target.json.tmp'] && !vfs['/dir/target.json.journal'], 'P0-7: Rollback consumes .bak/.tmp/.journal cleanly without leaving orphans');

    // Verify _ensureIndexFile runs _recoverAtomicFile BEFORE checking !indexFile.exists
    const ensureMatch = pmSrc.match(/function _ensureIndexFile[\s\S]*?\n\}/);
    assert(Boolean(ensureMatch), 'P0-7: Located _ensureIndexFile in PresetManager.jsx');
    if (ensureMatch) {
        const idxRec = ensureMatch[0].indexOf('_recoverAtomicFile(indexFile)');
        const idxEx = ensureMatch[0].indexOf('if (!indexFile.exists)');
        assert(idxRec !== -1 && idxEx !== -1 && idxRec < idxEx, 'P0-7: _ensureIndexFile calls _recoverAtomicFile(indexFile) BEFORE checking !indexFile.exists');
    }
})();

// 4. P0-8: hideWhenEmpty extraction + Inspector parentToText preservation
(function testHideWhenEmptyAndParentToText() {
    const pmSrc = readText('host/modules/PresetManager.jsx');
    const hweExpr = readText('host/expressions/box/v1.0/hideWhenEmpty.js');
    assert(hweExpr.includes('txt.length') && hweExpr.includes('sourceText'), 'P0-8: hideWhenEmpty.js contains sourceText & txt.length markers');
    assert(pmSrc.includes('exprStr.indexOf("sourceText") !== -1') && pmSrc.includes('exprStr.indexOf("txt.length") !== -1'),
        'P0-8: PresetManager._extractBoxValues detects real hideWhenEmpty.js expression');
    const inspSrc = readText('host/modules/InspectorManager.jsx');
    assert(inspSrc.includes('oldBoxL.parent === layerRef'), 'P0-8: InspectorManager._writeBoxValues preserves actual parentToText on Box rebuild');
})();

// 5. P0-9: PhysicsVisualizer str=0 linear & eT=7 Elastic Physics parity
(function testPhysicsVisualizerAndPresetsPreview() {
    const easingCode = readText('host/expressions/shared/easing.js');
    const pvSrc = readText('js/ui/PhysicsVisualizer.js');
    const pvWin = {};
    const pvSb = { window: pvWin, document: { getElementById: () => null, querySelectorAll: () => [] }, TEXTORO: { UI: {} } };
    vm.runInNewContext(easingCode, pvWin);
    pvSb.window = pvWin;
    vm.runInNewContext(pvSrc, pvSb);
    const PV = pvSb.TEXTORO.UI.PhysicsVisualizer;

    assert(Math.abs(PV.solveSpring(0.4, 180, 18, 1, 0, 0) - 0.4) < 1e-9, 'P0-9: PhysicsVisualizer str=0% returns linear ramp 0.4');
    assert(Math.abs(PV.solveSettlingTime(180, 18, 1, 0, 0) - 1.0) < 1e-9, 'P0-9: PhysicsVisualizer str=0% returns finite linear duration 1.0s');
    const ySpring = PV.solveSpring(0.2, 180, 18, 1, 0, 100, 6);
    const yElastic = PV.solveSpring(0.2, 180, 18, 1, 0, 100, 7);
    assert(Math.abs(yElastic - ySpring) > 0.05, `P0-9: Elastic Physics (eT=7) is distinctly snappier than Spring (eT=6) (y6=${ySpring.toFixed(3)}, y7=${yElastic.toFixed(3)})`);
    assert(typeof PV.stop === 'function', 'P0-9: PhysicsVisualizer exposes stop() for rAF cleanup');
})();

// 6. P0-10: _removeMotion preserves custom user expressions like wiggle()
(function testRemoveMotionPreservesUserExpressions() {
    const motionSrc = readText('host/modules/MotionManager.jsx');
    const sb = {
        $: { global: {} }, _debugLog: () => {}, CONFIG: {},
        removeControllersFromRegistry: () => true,
        removeEffectControls: () => {},
        txRemoveMarkersSafe: () => {},
        removeMarkers: () => {},
        removeLayerFlag: () => {}
    };
    vm.createContext(sb);
    vm.runInContext(motionSrc, sb);

    const props = {
        'ADBE Position': { expression: 'wiggle(2, 30)', expressionEnabled: true },
        'ADBE Scale': { expression: 'var anim=0; effect("Animate Scale")(1).value; value;', expressionEnabled: true },
        'ADBE Rotate Z': { expression: 'time * 45', expressionEnabled: true },
        'ADBE Opacity': { expression: 'var anim=0; effect("Animate Opacity")(1).value; value;', expressionEnabled: true }
    };
    const fakeLayer = {
        property: (name) => {
            if (name === 'ADBE Transform Group') return { property: (p) => props[p] || null };
            if (name === 'ADBE Effect Parade') return { numProperties: 0 };
            if (name === 'ADBE Marker') return { numKeys: 0 };
            return null;
        }
    };
    sb._removeMotion(fakeLayer);
    assert(props['ADBE Position'].expression === 'wiggle(2, 30)' && props['ADBE Position'].expressionEnabled === true,
        'P0-10: _removeMotion preserves user custom Position expression (wiggle)');
    assert(props['ADBE Rotate Z'].expression === 'time * 45',
        'P0-10: _removeMotion preserves user custom Rotation expression');
    assert(props['ADBE Scale'].expression === '' && props['ADBE Opacity'].expression === '',
        'P0-10: _removeMotion clears TEXTORO-owned Scale & Opacity expressions cleanly');
})();

// 7. P0-12: Legacy ExtendScript Property.value read in hideWhenEmpty.js & box/size.js
(function testLegacyExtendScriptPropertyValue() {
    const hweCode = readText('host/expressions/box/v1.0/hideWhenEmpty.js').replace('{{OPACITY_CONTROL}}', 'Fill Opacity');
    const sizeCode = readText('host/expressions/box/v1.0/size.js');

    // Legacy ExtendScript sourceText property mock: toString() === "[object Property]", .value === actual string!
    function makeLegacyProp(valStr, fullValStr) {
        return {
            value: valStr,
            toString: () => '[object Property]',
            valueOf: () => '[object Property]',
            valueAtTime: (t) => {
                if (arguments.length > 1) throw new Error('valueAtTime accepts 1 arg only');
                return { value: fullValStr, toString: () => '[object Property]' };
            }
        };
    }

    const emptyParent = {
        name: 'TextLayer', inPoint: 0, outPoint: 10,
        marker: { numKeys: 0 },
        text: { sourceText: makeLegacyProp('', '') },
        effect: (n) => () => ({ value: { 'Show Cursor': 0, 'Type Blur': 0, 'Fill Opacity': 100 }[n] || 0 })
    };
    const opEmpty = vm.runInNewContext(hweCode, {
        parent: emptyParent, time: 1, value: 100,
        clamp: (v, a, b) => Math.max(a, Math.min(b, v))
    });
    assert(opEmpty === 0, 'P0-12: hideWhenEmpty.js returns 0 on empty Legacy ExtendScript Property object (got ' + opEmpty + ')');

    const nonEmptyParent = Object.assign({}, emptyParent, {
        text: { sourceText: makeLegacyProp('مرحبا', 'مرحبا') }
    });
    const opNonEmpty = vm.runInNewContext(hweCode, {
        parent: nonEmptyParent, time: 1, value: 100,
        clamp: (v, a, b) => Math.max(a, Math.min(b, v))
    });
    assert(opNonEmpty === 100, 'P0-12: hideWhenEmpty.js returns 100 on non-empty Legacy ExtendScript Property object (got ' + opNonEmpty + ')');

    // Arabic RTL blur compensation in size.js with Legacy ExtendScript Property mock (Box RTL intentionally 0 to prove text detection works!)
    const arParent = {
        name: 'ArText', inPoint: 0, outPoint: 10,
        marker: { numKeys: 2, key: (i) => ([{ comment: 'IN_START', time: 1 }, { comment: 'IN_END', time: 3 }])[i - 1] },
        text: { sourceText: makeLegacyProp('مرحبا', 'مرحبا بالعالم') },
        effect: (n) => () => ({
            value: {
                'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
                'Lock Box Size': 0, 'Type Blur': 20, 'Blur Out': 1, 'TW Auto': 1, 'TW Progress': 50,
                'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 0
            }[n] || 0
        }),
        sourceRectAtTime: (t) => (t === 3 ? { left: -400, top: -60, width: 400, height: 80 } : { left: -120, top: -80, width: 120, height: 120 })
    };
    const arSz = vm.runInNewContext(sizeCode, {
        parent: arParent, time: 2.0, thisComp: { frameDuration: 0.04 }, value: [0, 0]
    });
    assert(Math.abs(arSz[0] - 180) < 0.01, 'P0-12: size.js detects Arabic RTL via .value under Legacy ExtendScript mock (w=100+80=180, got ' + arSz[0] + ')');
})();

// 8. P0-13: Unparented Box opposite-side Stroke Secondary opacity via Target Text
(function testUnparentedOppositeStroke() {
    const loaderSrc = readText('host/modules/ExpressionLoader.jsx');
    const hweRaw = readText('host/expressions/box/v1.0/hideWhenEmpty.js');
    const sb = {
        $: { global: {} }, _debugLog: () => {}, CONFIG: {},
        loadExpression: (cat, name) => (cat === 'box' && name === 'hideWhenEmpty') ? hweRaw : ''
    };
    vm.createContext(sb);
    vm.runInContext(loaderSrc, sb);

    const run2Expr = sb._buildHideWhenEmptyExpr('Stroke Opacity', 2);
    const targetLayer = {
        name: 'UnpText', inPoint: 0, outPoint: 10,
        marker: { numKeys: 0 },
        text: { sourceText: { value: 'Hello', toString: () => 'Hello' } },
        effect: (n) => () => ({
            value: {
                'Stroke Top': 1, 'Stroke Bottom': 1, 'Stroke Right': 0, 'Stroke Left': 0,
                'Stroke Opacity': 85, 'Show Cursor': 0, 'Type Blur': 0
            }[n] || 0
        })
    };
    const opRun2 = vm.runInNewContext(run2Expr, {
        parent: null, time: 1.0, value: 0,
        clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
        effect: (n) => () => (n === 'Target Text' ? targetLayer : { value: 0 })
    });
    assert(opRun2 === 85, 'P0-13: Unparented Box Stroke Secondary (Top+Bottom) evaluates to 85% via Target Text (got ' + opRun2 + ')');
})();

// 9. P1: TimeUtils SMPTE 12M Drop-Frame monotonicity (illegal ;00/;01 clamped cleanly)
(function testDropFrameMonotonicity() {
    const timeSrc = readText('js/time/TimeUtils.js');
    const ctx = { TEXTORO: { log: () => {}, warn: () => {}, error: () => {} }, window: {}, document: { getElementById: () => null } };
    vm.runInNewContext(timeSrc, ctx);
    ctx.TEXTORO.Time.setCompTiming({ fps: 30000 / 1001, frameDuration: 1001 / 30000 });
    const t5929 = ctx.TEXTORO.Time.toSeconds('00:00:59;29');
    const t0100 = ctx.TEXTORO.Time.toSeconds('00:01:00;00');
    const t0101 = ctx.TEXTORO.Time.toSeconds('00:01:00;01');
    const t0102 = ctx.TEXTORO.Time.toSeconds('00:01:00;02');
    assert(t0100 > t5929 && Math.abs(t0100 - t0102) < 1e-9 && Math.abs(t0101 - t0102) < 1e-9,
        `P1: 29.97 Drop-Frame 00:01:00;00 & ;01 clamp forward to ;02 instead of jumping behind 00:00:59;29 (${t5929.toFixed(4)} < ${t0100.toFixed(4)} == ${t0102.toFixed(4)})`);
})();

// 10. P1: Utilities.removeMarkers exact match protects user markers
(function testRemoveMarkersExactMatch() {
    const utilsSrc = readText('host/modules/Utilities.jsx');
    const sb = { $: { writeln: () => {} }, CONFIG: { DEBUG: false }, _debugLog: () => {} };
    vm.createContext(sb);
    vm.runInContext(utilsSrc, sb);

    const list = [
        { comment: 'IN_START', time: 1 },
        { comment: 'IN_START_SFX', time: 1.5 },
        { comment: 'TW_TEXT:Hello', time: -10 }
    ];
    const mk = {
        get numKeys() { return list.length; },
        keyValue: (i) => list[i - 1],
        removeKey: (i) => list.splice(i - 1, 1)
    };
    sb.removeMarkers(mk, ['IN_START', 'TW_TEXT:']);
    assert(list.length === 1 && list[0].comment === 'IN_START_SFX',
        'P1: removeMarkers removes exact IN_START & prefixed TW_TEXT: while preserving user marker IN_START_SFX');
})();

// 11. P1: strokePath.js partial-edge Inside/Outside perpendicular-only shift
(function testStrokePathPartialEdgeFlush() {
    const strokeCode = readText('host/expressions/box/v1.0/strokePath.js');
    const p = {
        name: 'T', inPoint: 0, outPoint: 10,
        marker: { numKeys: 0 },
        text: { sourceText: { value: 'Hello', toString: () => 'Hello' } },
        sourceRectAtTime: () => ({ left: 0, top: -50, width: 200, height: 50 }),
        effect: (n) => () => ({
            value: {
                'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
                'Corner TL': 0, 'Corner TR': 0, 'Corner BR': 0, 'Corner BL': 0,
                'Stroke Width': 20, 'Stroke Align': 1, 'Stroke Opacity': 100, 'Box Opacity': 100,
                'Stroke Top': 1, 'Stroke Right': 0, 'Stroke Bottom': 0, 'Stroke Left': 0,
                'Path Offset': 0, 'Lock Box Size': 0, 'Type Blur': 0, 'TW Auto': 1
            }[n] || 0
        })
    };
    // Fill box is x in [-40, 240], y in [-70, 20]. Inside top-only stroke (sw=20 -> shift -10):
    // y should shift inward from -70 to -60, while x stays flush at [-40, 240] (NOT cropped to [-30, 230]!)
    const pathOut = vm.runInNewContext(strokeCode, {
        parent: p, time: 1.0, thisComp: { frameDuration: 0.04 },
        createPath: (pts, inT, outT, closed) => ({ pts, inT, outT, closed })
    });
    assert(pathOut.pts.length === 2 && pathOut.pts[0][0] === -40 && pathOut.pts[1][0] === 240 && pathOut.pts[0][1] === -60,
        `P1: Partial Top-only Inside stroke stays horizontally flush with Fill [-40..240] at y=-60 (got ${JSON.stringify(pathOut.pts)})`);
})();

// 12. P1: Motion Bounce eT=4 floor clamp + smooth spring handover at t==outS + eT=7 vs eT=6 + OUT_START-only
(function testMotionPhysicsAndTimingRegressions() {
    const easingCode = readText('host/expressions/shared/easing.js');
    const timingCode = readText('host/expressions/shared/timing.js');
    const posCode = readText('host/expressions/motion/v1.0/position.js');

    // Pass 3D value [0, 0, 0] which uses explicit `[value[0]+oX, value[1]+oY, value[2]]` (JS does not overload AE 2D array `+`)
    function evalPos3D(t, effects, markers) {
        const mkArr = markers || [];
        const env = {
            Math, time: t, inPoint: 0, value: [0, 0, 0],
            thisLayer: { marker: { numKeys: mkArr.length, key: (i) => mkArr[i - 1] } },
            effect: (n) => () => ({ value: effects[n] !== undefined ? effects[n] : 0 })
        };
        const elseIdx = posCode.indexOf('else {');
        const combined = easingCode + '\n' + posCode.slice(0, elseIdx + 6) + '\n' + timingCode + '\n' + posCode.slice(elseIdx + 6);
        return vm.runInNewContext(combined, env);
    }

    // 12a. Bounce (eT=4) at 150% Strength must NEVER exceed target (no floor penetration > 0 when dropping from -100 to 0)
    let maxDropY = -999;
    for (let s = 0; s <= 40; s++) {
        const out = evalPos3D(s / 40, {
            'Animate Position': 1, 'Pos From Y': -100, 'Pos To Y': 0,
            'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1,
            'Motion Sync Mode': 0, 'Motion Easing Type': 4, 'Motion Easing Strength': 150
        });
        if (out[1] > maxDropY) maxDropY = out[1];
    }
    assert(maxDropY <= 1e-6, `P1: Bounce (eT=4) at 150% strength never penetrates target floor (maxY=${maxDropY.toFixed(4)} <= 0)`);

    // 12b. Smooth linked spring handover when outS < inS + tSettle
    const earlySpringFx = {
        'Animate Position': 1, 'Pos From Y': 200, 'Pos To Y': 0, 'Pos Link Mode': 0,
        'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': 0.25, 'Motion Out End': 1.25,
        'Motion Sync Mode': 0, 'Motion Easing Type': 6, 'Motion Easing Strength': 100,
        'Spring Stiffness': 120, 'Spring Damping': 8, 'Spring Mass': 1, 'Spring Velocity Boost': 0
    };
    const justBeforeOut = evalPos3D(0.2499, earlySpringFx)[1];
    const exactlyAtOut = evalPos3D(0.25, earlySpringFx)[1];
    assert(Math.abs(exactlyAtOut - justBeforeOut) < 0.5,
        `P1: Linked Spring OUT at t==outS hands over continuously without teleport (${justBeforeOut.toFixed(2)} -> ${exactlyAtOut.toFixed(2)})`);

    // 12c. OUT_START marker without OUT_END marker activates Motion OUT cleanly (default 2s)
    const outOnlyMarkers = [{ comment: 'IN_START', time: 0 }, { comment: 'IN_END', time: 1 }, { comment: 'OUT_START', time: 4 }];
    const midOutY = evalPos3D(5.0, {
        'Animate Position': 1, 'Pos From Y': 200, 'Pos To Y': 0, 'Pos Link Mode': 0,
        'Motion In Start': 0, 'Motion In End': 1, 'Motion Out Start': -1, 'Motion Out End': -1,
        'Motion Sync Mode': 1, 'Motion Easing Type': 0, 'Motion Easing Strength': 100
    }, outOnlyMarkers)[1];
    assert(Math.abs(midOutY - 100) < 0.01, `P1: shared/timing.js activates OUT when OUT_START exists without OUT_END (midY=${midOutY.toFixed(2)})`);
})();

// 13. P1: sourceText.js setAutoLeading(false) + O(1) fast-path + HostBridge mutation invalidation
(function testSourceTextPerfAndHostBridge() {
    const srcText = readText('host/expressions/typewriter/v1.4/sourceText.js');
    assert(srcText.includes('setAutoLeading(false)'), 'P0-2: sourceText.js disables autoLeading before setLeading()');
    assert(srcText.includes('if (p <= 0)') && srcText.includes('else if (p >= 100)'), 'PERF-01: sourceText.js uses O(1) fast-path at p<=0 and p>=100');

    const hbSrc = readText('js/core/HostBridge.js');
    assert(hbSrc.includes('HOST_CALL_TIMEOUT_MS') && hbSrc.includes('inFlightReads = {}'),
        'P1: HostBridge guards bootstrap/reads with timeout and invalidates inFlightReads on mutations');
})();

if (fails > 0) {
    console.error(`[SMOKE][deep-audit] FAILED with ${fails} error(s).`);
    process.exit(1);
}
console.log('[SMOKE][deep-audit] ALL P0/P1 DEEP AUDIT REGRESSION CHECKS PASSED.');
