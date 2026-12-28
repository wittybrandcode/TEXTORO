#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Text Color Enforcement & Edge Cases
 *
 * Verifies:
 * 1. Utilities.jsx provides shared syncTextColorAnimator used by both
 *    TypewriterManager.jsx and InspectorManager.jsx (no duplicate animator builders).
 * 2. syncTextColorAnimator safely checks applyFill before reading fillColor,
 *    re-enables doc.applyFill = true when disabled (e.g. stroke-only text),
 *    repairs/moves existing Color Control animators rather than skipping them,
 *    defaults show = 0 when Show Cursor is absent, clears show when Type Blur > 0,
 *    and strips /[\r\n]/g before calculating Range Selector percentages.
 * 3. Utilities.addColor normalizes 0-255 RGB arrays instead of clamping > 1 to 1,
 *    and handles keyframed color properties safely.
 * 4. Built-in type/compound/templates presets that define textColor apply it
 *    in PresetManager._applyTypePreset & PresetsPanel.applyTypewriterStyles,
 *    while explicit applyTextColor: false continues to skip forcing text color.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readJson(rel) {
    return JSON.parse(readText(rel));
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

console.log('[SMOKE][text-color] Checking Text Color enforcement across host & presets...');

const utils = readText('host/modules/Utilities.jsx');
const twMgr = readText('host/modules/TypewriterManager.jsx');
const inspMgr = readText('host/modules/InspectorManager.jsx');
const presetMgr = readText('host/modules/PresetManager.jsx');
const presetsPanel = readText('js/panels/PresetsPanel.js');

// 1. Canonical helper usage
assert(
    utils.includes('function syncTextColorAnimator('),
    'Utilities.jsx defines shared syncTextColorAnimator helper'
);
assert(
    twMgr.includes('syncTextColorAnimator(textLayer, animators, fx, textColor)'),
    'TypewriterManager._applyTextColorAnimator delegates to syncTextColorAnimator'
);
assert(
    inspMgr.includes('syncTextColorAnimator(textLayer, animators, fx, textColor)'),
    'InspectorManager._ensureTextColorAnimator delegates to syncTextColorAnimator'
);

// 2. syncTextColorAnimator invariants
const syncMatch = utils.match(/function syncTextColorAnimator[\s\S]*?\n\}/);
assert(Boolean(syncMatch), 'Extracted syncTextColorAnimator body');
if (syncMatch) {
    const fn = syncMatch[0];
    assert(fn.includes('doc.applyFill === false') && fn.includes('editDoc.applyFill = true'), 'syncTextColorAnimator guards/enables doc.applyFill for stroke-only text');
    assert(fn.includes('animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");'), 'syncTextColorAnimator re-fetches animators from textLayer after addColor/setValue (prevents Object is invalid)');
    assert(fn.includes('moveTo(animators.numProperties)'), 'syncTextColorAnimator moves existing Color Control animator to top evaluation priority (bottom of stack)');
    assert(fn.includes('ADBE Text Range Units') && fn.includes('ADBE Text Percent Offset'), 'syncTextColorAnimator resets Range Selector units/mode/offset');
    assert(fn.includes('var hasTw = 0;') && fn.includes('var show = 0; if (hasTw == 1)'), 'Selector guards cursor exclusion with hasTw and defaults show = 0');
    assert(fn.includes('effect("Type Blur")') && fn.includes('if (blur > 0) show = 0;'), 'Selector disables cursor exclusion when Type Blur > 0');
    assert(fn.includes('.replace(/[\\\\r\\\\n\\\\u0003]/g, "")') && fn.includes('_aeCnt'), 'Selector strips \\r, \\n, \\u0003 and counts Unicode code points via _aeCnt before computing len');
    assert(fn.includes('effect("Text Color")(1);'), 'Color Control fill expression binds to effect("Text Color")(1)');
    assert(
        fn.indexOf('property("ADBE Text Range Units")') < fn.indexOf('property("ADBE Text Percent Offset")'),
        'syncTextColorAnimator sets ADBE Text Range Units BEFORE accessing ADBE Text Percent Offset'
    );
}

// 2a. AE-faithful runtime test: hidden ADBE Text Fill Color property MUST be unhidden via addProperty()
(function testHiddenFillColorRuntime() {
    const sandbox = {
        $: { writeln: function() {} },
        CONFIG: { DEBUG: false },
        txIsArray: function(v) { return Array.isArray(v); }
    };
    vm.createContext(sandbox);
    vm.runInContext(utils, sandbox);

    function makeMockProp(name, opts) {
        opts = opts || {};
        let hidden = !!opts.hidden;
        let val = opts.value !== undefined ? opts.value : 0;
        let expr = '';
        let exprEnabled = false;
        return {
            name: name,
            numKeys: 0,
            get _hidden() { return hidden; },
            _unhide: function() { hidden = false; },
            get value() { return val; },
            setValue: function(v) {
                if (hidden) throw new Error('After Effects error: Can not "setValue" with this property, because the property or a parent property is hidden.');
                val = v;
            },
            get expression() { return expr; },
            set expression(e) {
                if (hidden) throw new Error('After Effects error: Can not \u201cset expression\u201d with this property, because the property or a parent property is hidden.');
                expr = e;
                exprEnabled = true;
            },
            get expressionEnabled() { return exprEnabled; },
            set expressionEnabled(b) { exprEnabled = !!b; }
        };
    }

    function makeTextLayer() {
        const effects = [];
        const animators = [];
        const doc = { text: 'Hello', applyFill: true, fillColor: [1, 1, 1] };
        const textDocProp = {
            numKeys: 0,
            get value() { return doc; },
            setValue: function(d) { Object.assign(doc, d); }
        };

        const fxGroup = {
            get numProperties() { return effects.length; },
            property: function(idxOrName) {
                if (typeof idxOrName === 'number') return effects[idxOrName - 1] || null;
                return effects.find(e => e.name === idxOrName) || null;
            },
            addProperty: function(matchName) {
                const p1 = makeMockProp('Value', { value: [1, 1, 1, 1] });
                const eff = {
                    matchName: matchName,
                    name: matchName,
                    property: function(i) { return i === 1 ? p1 : null; }
                };
                effects.push(eff);
                return eff;
            }
        };

        function makeAnimator() {
            const unitsProp = makeMockProp('Units', { value: 2 }); // Start in Index mode (hidden percent props!)
            const pctStart = makeMockProp('Start', { value: 0 });
            const pctEnd = makeMockProp('End', { value: 100 });
            const pctOff = makeMockProp('Offset', { value: 0 });
            const adv = {
                property: function(n) {
                    if (n === 'ADBE Text Range Units') return unitsProp;
                    if (n === 'ADBE Text Range Type2') return makeMockProp('Based On', { value: 1 });
                    if (n === 'ADBE Text Selector Mode') return makeMockProp('Mode', { value: 1 });
                    if (n === 'ADBE Text Selector Max Amount') return makeMockProp('Amount', { value: 100 });
                    if (n === 'ADBE Text Selector Smoothness') return makeMockProp('Smoothness', { value: 100 });
                    return null;
                }
            };
            const selector = {
                property: function(n) {
                    if (n === 'ADBE Text Range Advanced') return adv;
                    if (n === 'ADBE Text Percent Start') return pctStart;
                    if (n === 'ADBE Text Percent End') return pctEnd;
                    if (n === 'ADBE Text Percent Offset') {
                        if (unitsProp.value !== 1) {
                            return makeMockProp('OffsetHidden', { hidden: true });
                        }
                        return pctOff;
                    }
                    return null;
                }
            };
            // AE quirk: ADBE Text Fill Color EXISTS on animProps immediately as a HIDDEN property!
            const fillColorProp = makeMockProp('Fill Color', { hidden: true, value: [1, 0, 0, 1] });
            const animProps = {
                canAddProperty: function(m) { return m === 'ADBE Text Fill Color' ? fillColorProp._hidden : false; },
                property: function(m) { return m === 'ADBE Text Fill Color' ? fillColorProp : null; },
                addProperty: function(m) {
                    if (m === 'ADBE Text Fill Color') {
                        fillColorProp._unhide();
                        return fillColorProp;
                    }
                    return null;
                }
            };
            const selectorsGroup = {
                numProperties: 1,
                property: function(i) { return i === 1 ? selector : null; },
                addProperty: function() { return selector; }
            };
            const anim = {
                name: 'Animator 1',
                moveTo: function() {},
                property: function(m) {
                    if (m === 'ADBE Text Selectors') return selectorsGroup;
                    if (m === 'ADBE Text Animator Properties') return animProps;
                    return null;
                },
                _fillColorProp: fillColorProp,
                _unitsProp: unitsProp
            };
            return anim;
        }

        const animatorsGroup = {
            get numProperties() { return animators.length; },
            property: function(idxOrName) {
                if (typeof idxOrName === 'number') return animators[idxOrName - 1] || null;
                return animators.find(a => a.name === idxOrName) || null;
            },
            addProperty: function(m) {
                if (m === 'ADBE Text Animator') {
                    const a = makeAnimator();
                    animators.push(a);
                    return a;
                }
                return null;
            }
        };

        const textLayer = {
            containingComp: { time: 0 },
            property: function(m) {
                if (m === 'ADBE Effect Parade') return fxGroup;
                if (m === 'ADBE Text Properties') {
                    return {
                        property: function(sub) {
                            if (sub === 'ADBE Text Document') return textDocProp;
                            if (sub === 'ADBE Text Animators') return animatorsGroup;
                            return null;
                        }
                    };
                }
                return null;
            }
        };
        return { textLayer, fxGroup, animatorsGroup, animators };
    }

    const mock = makeTextLayer();
    let runErr = null;
    try {
        // 1st call: brand-new Color Control animator with hidden Fill Color & Units=Index(2)
        sandbox.syncTextColorAnimator(mock.textLayer, mock.animatorsGroup, mock.fxGroup, '#ef4444');
        // 2nd call: updating existing visible Color Control animator
        sandbox.syncTextColorAnimator(mock.textLayer, mock.animatorsGroup, mock.fxGroup, [0.1, 0.8, 0.2]);
    } catch (e) {
        runErr = e;
    }
    assert(!runErr, 'syncTextColorAnimator succeeds on AE-faithful hidden Fill Color mock (new + update)' + (runErr ? ': ' + runErr.message : ''));
    if (!runErr) {
        assert(mock.animators.length === 1, 'syncTextColorAnimator reuses single Color Control animator');
        assert(mock.animators[0]._fillColorProp._hidden === false, 'Fill Color property was unhidden via addProperty');
        assert(mock.animators[0]._fillColorProp.expression === 'effect("Text Color")(1);', 'Fill Color expression bound cleanly to effect("Text Color")(1)');
        assert(mock.animators[0]._unitsProp.value === 1, 'Range Selector Units switched to Percentage (1)');
    }
})();

// 2c. Regression checks for live AE audit fixes
const twPanel = readText('js/panels/TypewriterPanel.js');
const inspPanel = readText('js/panels/InspectorPanel.js');
const boxMgr = readText('host/modules/BoxManager.jsx');
const boxPanel = readText('js/panels/BoxPanel.js');
const subBar = readText('js/ui/SubBar.js');
const multiMgr = readText('host/modules/MultiLinesManager.jsx');
const layerOps = readText('host/modules/LayerOperations.jsx');

assert(!boxMgr.includes('.property("Path")') && boxMgr.includes('property("ADBE Vector Shape")'), 'BoxManager uses locale-safe ADBE Vector Shape instead of .property("Path")');
assert(boxMgr.includes('if (opts.parentToText !== false)') && boxMgr.includes('shapeLayer.transform.position.setValue'), 'BoxManager guards parented transform reset with opts.parentToText !== false');
assert(!utils.includes('pointCtrl.property("Point")') && utils.includes('pointCtrl.property(1).setValue(point)'), 'Utilities.addPoint uses locale-safe property(1)');
for (const [label, src] of [['TypewriterManager', twMgr], ['LayerOperations', layerOps], ['MultiLinesManager', multiMgr], ['PresetManager', presetMgr]]) {
    assert(!src.includes('.property("Position")'), label + ' uses locale-safe ADBE Position instead of .property("Position")');
}
assert(
    twMgr.indexOf('_removeTypewriter(textLayer);') < twMgr.indexOf('if (_hasCustomText(opts))'),
    'TypewriterManager removes old Typewriter BEFORE applying opts.customText (prevents Live Text == 0 clobber)'
);
assert(
    inspMgr.includes('currently4Corners') && inspMgr.includes('_removeBox(layerRef, compRef)') && inspMgr.includes('_createBox(layerRef, compRef, mergedBox)'),
    'InspectorManager._writeBoxValues live-converts Simple <-> 4-Corners Box cleanly'
);
assert(
    inspMgr.includes('bProps.canAddProperty("ADBE Text Blur")'),
    'InspectorManager safely unhides ADBE Text Blur via canAddProperty/addProperty'
);
assert(
    inspPanel.includes("cornerRadius: 'inspCorner'") &&
    inspPanel.includes("animatePosition: 'inspMotionPosEnable'") &&
    inspPanel.includes("animateScale: 'inspMotionScaleEnable'") &&
    inspPanel.includes("animateRotation: 'inspMotionRotEnable'") &&
    inspPanel.includes("animateOpacity: 'inspMotionOpacityEnable'"),
    'InspectorPanel INSPECTOR_FIELD_IDS maps cornerRadius and animate* motion keys accurately'
);
assert(
    twPanel.includes('[TypewriterPanel] live update failed:') && boxPanel.includes('[BoxPanel] live update failed:'),
    'TypewriterPanel and BoxPanel surface live update host errors to StatusBar'
);
assert(
    !subBar.includes('renderTable(') && /chk1\.dispatchEvent\(new Event\('change'/.test(subBar),
    'SubBar marker filter buttons dispatch change events instead of calling non-existent renderTable()'
);

// 2b. TypewriterPanel & InspectorPanel live Text Color controls
const html = readText('index.html');
assert(twMgr.includes('animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");'), 'TypewriterManager._applyTypewriter re-fetches animators after controller creation');
assert(inspMgr.includes('if (isTWLayer)') && inspMgr.includes('var freshFx = targetLayer.property("ADBE Effect Parade");'), 'InspectorManager._writeTypewriterValues skips TW-only controls on non-TW layers and re-fetches fx');
assert(twPanel.includes('_forceColorApply'), 'TypewriterPanel.update forces explicit color modal changes even on matching hex');
assert(inspPanel.includes('_forceChangedIds') && inspPanel.includes('inspStandaloneTextColor'), 'InspectorPanel forces explicit color modal changes and supports standalone text color');
assert(html.includes('id="inspStandaloneTextColor"'), 'index.html provides inspStandaloneTextColor for non-TW layers in Control tab');

// 3. addColor normalization & keyframes
const addColorMatch = utils.match(/function addColor\([\s\S]*?\n\}/);
assert(Boolean(addColorMatch), 'Extracted addColor body');
if (addColorMatch) {
    const fn = addColorMatch[0];
    assert(fn.includes('if (r > 1 || g > 1 || b > 1)'), 'addColor normalizes 0-255 RGB arrays before clamping');
    assert(fn.includes('cProp.numKeys > 0') && fn.includes('cProp.setValueAtTime'), 'addColor supports keyframed color controls');
}

// 4. Built-in presets textColor semantics (ADR-007: strict opt-in applyTextColor === true protects user text color)
const applyTypeMatch = presetMgr.match(/function _applyTypePreset[\s\S]*?\n\}/);
assert(Boolean(applyTypeMatch), 'Extracted _applyTypePreset body');
if (applyTypeMatch) {
    const fn = applyTypeMatch[0];
    assert(
        fn.includes('values.applyTextColor === true'),
        '_applyTypePreset requires explicit opt-in applyTextColor === true to protect user text color'
    );
}

const previewStyleMatch = presetsPanel.match(/function applyTypewriterStyles[\s\S]*?\n    \}/);
assert(Boolean(previewStyleMatch), 'Extracted applyTypewriterStyles body');
if (previewStyleMatch) {
    assert(
        previewStyleMatch[0].includes('typeVals.applyTextColor === true && typeVals.textColor'),
        'PresetsPanel.applyTypewriterStyles strictly requires applyTextColor === true for 100% WYSIWYG parity with AE'
    );
}

// Verify type presets protect user textColor (applyTextColor: false) while all compound & templates opt in (applyTextColor: true) with strict Emerald/White palette
function _isBrandColor(rgb) {
    if (!Array.isArray(rgb) || rgb.length < 3) return false;
    const isWhite = Math.abs(rgb[0] - 1) < 0.01 && Math.abs(rgb[1] - 1) < 0.01 && Math.abs(rgb[2] - 1) < 0.01;
    const isEmerald = Math.abs(rgb[0] - 0.0627) < 0.01 && Math.abs(rgb[1] - 0.7255) < 0.01 && Math.abs(rgb[2] - 0.5059) < 0.01;
    return isWhite || isEmerald;
}
for (const file of fs.readdirSync(path.join(ROOT, 'config', 'presets', 'type')).filter(f => f.endsWith('.json'))) {
    const rel = 'config/presets/type/' + file;
    const data = readJson(rel);
    assert(data.values && data.values.applyTextColor === false, rel + ' protects user text color with applyTextColor: false');
}
for (const dir of ['compound', 'templates']) {
    const files = fs.readdirSync(path.join(ROOT, 'config', 'presets', dir)).filter(f => f.endsWith('.json'));
    assert(files.length >= 8, `config/presets/${dir}/ has enriched >= 8 presets (found ${files.length})`);
    for (const file of files) {
        const rel = `config/presets/${dir}/${file}`;
        const data = readJson(rel);
        const tVals = data.values && data.values.type;
        const bVals = data.values && data.values.box;
        assert(tVals && Array.isArray(tVals.textColor) && tVals.applyTextColor === true && _isBrandColor(tVals.textColor),
            rel + ' opts in with applyTextColor: true & TEXTORO Emerald/White textColor');
        assert(bVals && _isBrandColor(bVals.fillColor) && _isBrandColor(bVals.strokeColor),
            rel + ' uses strict TEXTORO Emerald/White box palette');
    }
}
for (const file of fs.readdirSync(path.join(ROOT, 'config', 'presets', 'box')).filter(f => f.endsWith('.json'))) {
    const rel = 'config/presets/box/' + file;
    const data = readJson(rel);
    assert(data.values && _isBrandColor(data.values.fillColor) && _isBrandColor(data.values.strokeColor),
        rel + ' uses strict TEXTORO Emerald/White box palette');
}

// 5. Systematic TextDocument Property Enforcement (ParagraphDirection, ComposerEngine, Justification, FillColor, Smoothness=0)
const mlMgr = readText('host/modules/MultiLinesManager.jsx');
assert(utils.includes('function enforceTextDocumentProperties('), 'Utilities.jsx defines canonical enforceTextDocumentProperties');
assert(utils.includes('ParagraphDirection.DIRECTION_RIGHT_TO_LEFT') && utils.includes('ParagraphDirection.DIRECTION_LEFT_TO_RIGHT'), 'enforceTextDocumentProperties uses real AE ParagraphDirection enum (not dead Direction enum)');
assert(utils.includes('ComposerEngine.UNIVERSAL_TYPE_ENGINE'), 'enforceTextDocumentProperties enforces ComposerEngine.UNIVERSAL_TYPE_ENGINE for Arabic/RTL');
assert(!twMgr.includes('Direction.RIGHT_TO_LEFT'), 'TypewriterManager.jsx removed dead non-existent Direction.RIGHT_TO_LEFT check');
assert(twMgr.includes('enforceTextDocumentProperties('), 'TypewriterManager.jsx delegates to enforceTextDocumentProperties');
assert(inspMgr.includes('enforceTextDocumentProperties('), 'InspectorManager.jsx delegates direction/text updates to enforceTextDocumentProperties');
assert(presetMgr.includes('enforceTextDocumentProperties('), 'PresetManager.jsx delegates new-layer creation to enforceTextDocumentProperties');
assert(utils.includes('ADBE Text Selector Smoothness') && syncMatch && syncMatch[0].includes('ADBE Text Selector Smoothness'), 'syncTextColorAnimator sets ADBE Text Selector Smoothness = 0 to prevent color bleed at cursor edge');
assert(utils.includes('ADBE Text Selector Max Amount') && twMgr.includes('ADBE Text Selector Max Amount'), 'TypewriterManager & Utilities use real AE matchName ADBE Text Selector Max Amount');
assert(mlMgr.includes('newDoc.direction = textDoc.direction') && mlMgr.includes('newDoc.composerEngine = textDoc.composerEngine'), 'MultiLinesManager.splitTextToLayers preserves direction & composerEngine');
assert(/id="chkTextColor"\s+checked/.test(html), 'index.html enables chkTextColor by default so visible Text Color swatch enforces out of the box');
assert(twPanel.includes('_forceDirectionApply'), 'TypewriterPanel supports live direction enforcement on plain & Typewriter layers');

// 6. Deep Bug-Hunt Regression Guards (RTL Logical-Start LEFT_JUSTIFY, RTL Cursor, Locked Guards, UI Polish)
const mlPanel = readText('js/panels/MultiLinesPanel.js');
const motMgr = readText('host/modules/MotionManager.jsx');
const presetsCssSrc = readText('css/src/03-panels/panel-presets.css');
const markersCssSrc = readText('css/src/03-panels/panel-markers.css');
assert(!utils.includes('doc.justification = isRTL ? ParagraphJustification.RIGHT_JUSTIFY'), 'Utilities.jsx enforces AE Universal Type Engine logical-start LEFT_JUSTIFY (not inverted RIGHT_JUSTIFY) under RTL');
assert(!twPanel.includes("cursorBeforeCheckbox.checked = (dir === 'rtl')") && !mlPanel.includes("cursorBeforeCheckbox.checked = (dir === 'rtl')"), 'TypewriterPanel & MultiLinesPanel do not auto-force cursorBefore=true on RTL switch');
assert(twMgr.includes('if (textLayer && textLayer.locked)') && motMgr.includes('if (layer.locked) return error("Selected text layer is locked")') && inspMgr.includes('if (layer.locked) return error("Selected text layer is locked")') && mlMgr.includes('if (sourceLayer.locked) return error("Selected text layer is locked")'), 'All mutating Host modules enforce clean locked-layer guards');
assert(!/\.presets-search-clear\s*\{[^}]*display:\s*inline-flex\s*!important/.test(presetsCssSrc), 'panel-presets.css does not force .presets-search-clear visible with !important');
assert(markersCssSrc.includes('appearance: none !important') && markersCssSrc.includes('text-overflow: clip !important'), 'panel-markers.css styles dark studio table checkboxes without ellipsis clipping');
assert(!html.includes('November 2026'), 'index.html About card does not contain stale hardcoded date');

if (fails > 0) {
    console.error('[SMOKE][text-color] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][text-color] ALL PASSED.');
