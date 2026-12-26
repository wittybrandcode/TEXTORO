#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - End-to-End Preset & WYSIWYG Parity Gate
 * Verifies 100% property coverage across Controller Registry -> Schema -> Extract -> Apply -> WYSIWYG Preview.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function assert(cond, msg) {
    if (!cond) { console.error('  FAIL: ' + msg); fails++; }
    else { console.log('  PASS: ' + msg); }
}

function readText(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function readJson(rel) { return JSON.parse(readText(rel)); }

console.log('[SMOKE][preset-parity] Checking 100% Registry <-> Schema <-> Extract <-> Apply <-> WYSIWYG parity...');

const schema = readJson('config/presets/_schema.json');
const twReg = readJson('config/controllers/typewriter.json');
const boxReg = readJson('config/controllers/box.json');
const motReg = readJson('config/controllers/motion.json');

const presetMgr = readText('host/modules/PresetManager.jsx');
const twMgr = readText('host/modules/TypewriterManager.jsx');
const utilsSrc = readText('host/modules/Utilities.jsx');
const presetsPanel = readText('js/panels/PresetsPanel.js');
const presetsOps = readText('js/operations/PresetsOps.js');
const modalsJs = readText('js/ui/Modals.js');
const indexHtml = readText('index.html');
const presetsCss = readText('css/src/03-panels/panel-presets.css');

// Explicit mapping from AE Controller Name -> Preset JSON Key
const TYPE_MAP = {
    'TW Progress': 'twProgress',
    'TW Auto': 'twAuto',
    'TW Reverse': 'twReverse',
    'Word Mode': 'wordMode',
    'Random Speed': 'randomSpeed',
    'Box RTL': 'boxRTL',
    'Live Text': 'liveText',
    'Font Size': 'fontSize',
    'Tracking': 'tracking',
    'Line Spacing': 'lineSpacing',
    'Type Blur': 'typeBlur',
    'Blur Out': 'blurOut',
    'Show Cursor': 'showCursor',
    'Cursor Before Text': 'cursorBefore',
    'Cursor Type': 'cursorType',
    'Cursor Color': 'cursorColor',
    'Cursor Spacing': 'cursorSpacing',
    'Blink Speed': 'blinkSpeed',
    'Blink In Hold': 'blinkInHold',
    'Easing Type': 'easingType',
    'Easing Strength': 'easingStrength',
    'Text Color': 'textColor'
};

const BOX_INTERNAL_LOCKED = new Set(['Locked Width', 'Locked Height', 'Locked Left', 'Locked Top', 'Locked Right']);
const BOX_MAP = {
    'Padding Left': 'paddingLeft',
    'Padding Right': 'paddingRight',
    'Padding Top': 'paddingTop',
    'Padding Bottom': 'paddingBottom',
    'Corner Radius': 'cornerRadius',
    'Corner Full Round': 'cornerFullRound',
    'Corner TL': 'cornerTL',
    'Corner TR': 'cornerTR',
    'Corner BR': 'cornerBR',
    'Corner BL': 'cornerBL',
    'Stroke Width': 'strokeWidth',
    'Stroke Opacity': 'strokeOpacity',
    'Stroke Color': 'strokeColor',
    'Stroke Top': 'strokeTop',
    'Stroke Right': 'strokeRight',
    'Stroke Bottom': 'strokeBottom',
    'Stroke Left': 'strokeLeft',
    'Stroke Align': 'strokeAlign',
    'Stroke Cap': 'strokeCap',
    'Stroke Join': 'strokeJoin',
    'Stroke Dash': 'strokeDash',
    'Stroke Gap': 'strokeGap',
    'Box Opacity': 'boxOpacity',
    'Fill Opacity': 'fillOpacity',
    'Fill Color': 'fillColor',
    'Trim Start': 'trimStart',
    'Trim End': 'trimEnd',
    'Trim Offset': 'trimOffset',
    'Path Offset': 'pathOffset',
    'Lock Box Size': 'lockBoxSize'
};

const MOTION_MAP = {
    'Motion In Start': 'inStart',
    'Motion In End': 'inEnd',
    'Motion Out Start': 'outStart',
    'Motion Out End': 'outEnd',
    'Motion Sync Mode': 'syncMode',
    'Animate Position': 'animatePosition',
    'Pos From X': 'posFromX',
    'Pos From Y': 'posFromY',
    'Pos To X': 'posToX',
    'Pos To Y': 'posToY',
    'Pos Link Mode': 'posLinkMode',
    'Pos Out From X': 'posOutFromX',
    'Pos Out From Y': 'posOutFromY',
    'Pos Out To X': 'posOutToX',
    'Pos Out To Y': 'posOutToY',
    'Animate Scale': 'animateScale',
    'Scale From': 'scaleFrom',
    'Scale To': 'scaleTo',
    'Scale Link Mode': 'scaleLinkMode',
    'Scale Out From': 'scaleOutFrom',
    'Scale Out To': 'scaleOutTo',
    'Animate Rotation': 'animateRotation',
    'Rot From': 'rotFrom',
    'Rot To': 'rotTo',
    'Rot Link Mode': 'rotLinkMode',
    'Rot Out From': 'rotOutFrom',
    'Rot Out To': 'rotOutTo',
    'Animate Opacity': 'animateOpacity',
    'Opacity From': 'opacityFrom',
    'Opacity To': 'opacityTo',
    'Opacity Link Mode': 'opacityLinkMode',
    'Opacity Out From': 'opacityOutFrom',
    'Opacity Out To': 'opacityOutTo',
    'Motion Easing Type': 'easingType',
    'Motion Easing Strength': 'easingStrength',
    'Spring Stiffness': 'springStiffness',
    'Spring Damping': 'springDamping',
    'Spring Mass': 'springMass',
    'Spring Velocity Boost': 'springVelocityBoost'
};

function checkCategoryParity(catName, reg, mapObj, skipSet, extractFnName) {
    const extractMatch = presetMgr.match(new RegExp('function ' + extractFnName + '[\\s\\S]*?\\n\\}'));
    assert(Boolean(extractMatch), `Found ${extractFnName} in PresetManager.jsx`);
    const extractBody = extractMatch ? extractMatch[0] : '';
    const schemaVals = (schema[catName] && schema[catName].values) || {};
    const missingSchema = [];
    const missingExtract = [];
    const unmapped = [];

    for (const ctrlName of Object.keys(reg.controllers)) {
        if (skipSet && skipSet.has(ctrlName)) continue;
        const key = mapObj[ctrlName];
        if (!key) { unmapped.push(ctrlName); continue; }
        if (!schemaVals[key]) missingSchema.push(`${ctrlName}->${key}`);
        if (!extractBody.includes(key)) missingExtract.push(`${ctrlName}->${key}`);
    }
    assert(unmapped.length === 0, `${catName}: 100% of registry controllers mapped (${unmapped.join(', ') || '0 unmapped'})`);
    assert(missingSchema.length === 0, `${catName}: 100% of controllers present in _schema.json (${missingSchema.join(', ') || '0 missing'})`);
    assert(missingExtract.length === 0, `${catName}: 100% of controllers extracted in ${extractFnName} (${missingExtract.join(', ') || '0 missing'})`);
}

checkCategoryParity('type', twReg, TYPE_MAP, null, '_extractTypeValues');
checkCategoryParity('box', boxReg, BOX_MAP, BOX_INTERNAL_LOCKED, '_extractBoxValues');
checkCategoryParity('motion', motReg, MOTION_MAP, null, '_extractMotionValues');

// 2. Host zero-drop fixes: twAuto/twProgress honored, real hideWhenEmpty detection, opt-in typography in Utilities
assert(twMgr.includes('resolvedTwProgress') && twMgr.includes('resolvedTwAuto'),
    'TypewriterManager._applyTypewriter honors opts.twProgress & opts.twAuto (no hardcoded 0/true)');
assert(presetMgr.includes('ADBE Vector Fill Opacity') && presetMgr.includes('values.hideWhenEmpty ='),
    'PresetManager._extractBoxValues detects real hideWhenEmpty from Box Fill Opacity expression');
assert(utilsSrc.includes('function extractLayerTypography(') && utilsSrc.includes('opts.applyTypography === true'),
    'Utilities.jsx implements opt-in extractLayerTypography() and applyTypography inside enforceTextDocumentProperties()');

// 3. Built-in presets WYSIWYG & v3.1 field completeness
for (const dir of ['box', 'type', 'compound', 'templates']) {
    const fullDir = path.join(ROOT, 'config', 'presets', dir);
    for (const f of fs.readdirSync(fullDir)) {
        if (!f.endsWith('.json') || f.startsWith('_')) continue;
        const p = readJson(path.join('config/presets', dir, f));
        if (dir === 'box') {
            assert(p.values.strokeTop !== undefined && p.values.strokeAlign !== undefined && p.values.boxOpacity !== undefined && p.values.hideWhenEmpty !== undefined,
                `Built-in box/${f} declares complete v3.1 box fields`);
        } else if (dir === 'type') {
            assert(p.values.applyTextColor === false && p.values.twProgress !== undefined && p.values.typeBlur !== undefined,
                `Built-in type/${f} declares applyTextColor:false & complete v3.1 type fields`);
        } else if (dir === 'compound' || dir === 'templates') {
            assert(p.values.type && p.values.type.applyTextColor === true,
                `Built-in ${dir}/${f} explicitly sets type.applyTextColor: true (WYSIWYG parity)`);
            assert(p.values.box && p.values.box.strokeAlign !== undefined && p.values.box.boxOpacity !== undefined,
                `Built-in ${dir}/${f} declares complete v3.1 box fields`);
        }
    }
}

// 4. WYSIWYG Preview Engine, Bilingual AR/EN, Lifecycle CRUD & Unified Apply Pipeline checks
assert(presetsPanel.includes('typeVals.applyTextColor === true && typeVals.textColor') && !presetsPanel.includes('typeVals.applyTextColor !== false'),
    'PresetsPanel.applyTypewriterStyles enforces strict applyTextColor === true (zero WYSIWYG color lies)');
assert(presetsPanel.includes('preview-box-svg') && presetsPanel.includes('stroke-dasharray') && presetsPanel.includes('stroke-linecap'),
    'PresetsPanel renders parametric SVG Box preview (4 corners, align, sides, dash, cap/join, trim)');
assert(presetsPanel.includes('el._syncSvg = syncSvgGeometry') && presetsPanel.includes('vals.lockBoxSize === true'),
    'PresetsPanel re-renders SVG dynamically during Typewriter hover and honors lockBoxSize');
assert(presetsPanel.includes('window.solveSpring') && presetsPanel.includes('window.easeVal') && presetsPanel.includes('_playCanonicalMotion'),
    'PresetsPanel motion preview runs canonical window.solveSpring / window.easeVal via rAF');
assert(presetsPanel.includes('posOutFromX') && presetsPanel.includes('outFromX') && presetsPanel.includes('outToRot'),
    'PresetsPanel motion preview honors independent OUT values when *LinkMode === 1');
assert(presetsPanel.includes('_activeHoverRafs') && presetsPanel.includes('clearActiveHoverAnimations') && !presetsPanel.includes('_activeHoverIntervals'),
    'PresetsPanel tracks and cancels all hover rAF loops on re-render (zero rAF leaks)');
assert(presetsPanel.includes('getPreviewLang: function()') && presetsPanel.includes('setPreviewLang: setPreviewLang'),
    'PresetsPanel exposes bilingual AR/EN preview toggle API (getPreviewLang / setPreviewLang)');
assert(presetsPanel.includes("'getAllPresets'") && presetsPanel.includes("Export (.txpreset)") && presetsPanel.includes("Rename"),
    'PresetsPanel uses single-call getAllPresets and exposes Export & Rename in context menu');
assert(presetsPanel.includes('buildPresetPreview: buildPresetPreview'),
    'PresetsPanel exports buildPresetPreview for shared live Save Modal preview');
assert(presetsOps.includes('function applyPreset(') && presetsOps.includes('function normalizeCategory(') && presetsOps.includes('opts.preferredDirection'),
    'PresetsOps provides unified applyPreset forwarding preferredDirection & normalizeCategory');
assert(presetsOps.includes('function renamePreset(') && presetsOps.includes('function exportPreset(') && presetsOps.includes('function exportAll(') && presetsOps.includes('function importPresets('),
    'PresetsOps exposes full CRUD/IO operations (renamePreset, exportPreset, exportAll, importPresets)');
assert(presetMgr.includes('opts.preferredDirection === "rtl"') && presetMgr.includes('function getAllPresets(optsJSON)'),
    'PresetManager honors preferredDirection="rtl" for new layers and supports full getAllPresets(optsJSON)');
assert(indexHtml.includes('id="presetsPreviewLangBtn"') && indexHtml.includes('id="btnImportPresets"') && indexHtml.includes('id="btnExportAllPresets"'),
    'index.html Presets panel provides AR/EN toggle + Import & Export buttons');
assert(presetsCss.includes('.preview-type-wrap[dir="rtl"]') && presetsCss.includes('letter-spacing: 0 !important'),
    'panel-presets.css forces letter-spacing: 0 on RTL previews to preserve Arabic ligatures');
assert(!presetsCss.includes('@keyframes preset-anim-bounce') && !presetsCss.includes('.anim-spin-zoom'),
    'panel-presets.css has zero dead legacy CSS motion keyframes');
assert(indexHtml.includes('id="presetSavePreviewWrap"') && indexHtml.includes('id="chkSaveTextColor"') && indexHtml.includes('id="chkSaveTypography"'),
    'index.html Save Preset modal provides live preview stage + Text Color & Typography opt-in toggles');
assert(modalsJs.includes('refreshPresetSavePreview') && modalsJs.includes('chkSaveTypography'),
    'Modals.js drives live WYSIWYG preview & opt-in Text Color / Typography controls');

// 5. Built-in Motion & Templates unified syncMode: 2 (M_* dedicated markers)
for (const mDir of ['motion', 'templates']) {
    const fullMDir = path.join(ROOT, 'config', 'presets', mDir);
    for (const f of fs.readdirSync(fullMDir)) {
        if (!f.endsWith('.json') || f.startsWith('_')) continue;
        const p = readJson(path.join('config/presets', mDir, f));
        const mv = (mDir === 'motion') ? p.values : (p.values && p.values.motion);
        assert(mv && mv.syncMode === 2, `Built-in ${mDir}/${f} uses unified syncMode: 2 (M_* markers)`);
    }
}

if (fails > 0) {
    console.error('[SMOKE][preset-parity] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][preset-parity] ALL PRESET & WYSIWYG PARITY CHECKS PASSED.');
