#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Strict Preset Module Isolation
 *
 * Verifies:
 * 1. _extractBoxValues in PresetManager.jsx never extracts applyTextColor or textColor.
 * 2. _applyBoxPreset strips applyTextColor & textColor before invoking _createBox.
 * 3. onlyModule === "box" never calls _ensureOptionalTypewriterForBox in PresetManager.jsx,
 *    and PresetsPanel.applyModule always passes withTypewriter: false.
 * 4. BoxManager._createBox / _removeBox never inject or delete Text Color / Color Control.
 * 5. _removeTypewriter protects Live Text edits when Live Text == 1.
 * 6. _applyMotionPreset respects preset syncMode rather than forcing syncMode = 1 unconditionally.
 * 7. PresetsPanel preview applyBoxStyles does not color preview text.
 */
'use strict';

const fs = require('fs');
const path = require('path');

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

console.log('[SMOKE][preset-isolation] Checking Box/Type/Motion preset module isolation...');

const presetMgr = readText('host/modules/PresetManager.jsx');
const boxMgr = readText('host/modules/BoxManager.jsx');
const twMgr = readText('host/modules/TypewriterManager.jsx');
const presetsPanel = readText('js/panels/PresetsPanel.js');

// 1. _extractBoxValues must not leak applyTextColor/textColor
const extractBoxMatch = presetMgr.match(/function _extractBoxValues[\s\S]*?\n\}/);
assert(Boolean(extractBoxMatch), 'Found _extractBoxValues in PresetManager.jsx');
if (extractBoxMatch) {
    assert(
        !extractBoxMatch[0].includes('applyTextColor') && !extractBoxMatch[0].includes('textColor'),
        '_extractBoxValues does not extract applyTextColor or textColor'
    );
}

// 2. _applyBoxPreset sanitizes applyTextColor/textColor
const applyBoxMatch = presetMgr.match(/function _applyBoxPreset[\s\S]*?\n\}/);
assert(Boolean(applyBoxMatch), 'Found _applyBoxPreset in PresetManager.jsx');
if (applyBoxMatch) {
    assert(
        applyBoxMatch[0].includes('applyTextColor') && applyBoxMatch[0].includes('cleanBoxVals'),
        '_applyBoxPreset creates cleanBoxVals excluding applyTextColor and textColor'
    );
}

// 3. onlyModule === "box" never invokes _ensureOptionalTypewriterForBox
const onlyModuleBoxMatch = presetMgr.match(/else if \(onlyModule === "box"\)[\s\S]*?else if \(onlyModule === "motion"\)/);
assert(Boolean(onlyModuleBoxMatch), 'Found onlyModule === "box" branch in PresetManager.jsx');
if (onlyModuleBoxMatch) {
    assert(
        !onlyModuleBoxMatch[0].includes('_ensureOptionalTypewriterForBox'),
        'onlyModule === "box" does not attach optional Typewriter'
    );
}

const applyModMatch = presetsPanel.match(/function applyModule\(preset, moduleType\)[\s\S]*?\n    \}/);
assert(Boolean(applyModMatch), 'Found applyModule in PresetsPanel.js');
if (applyModMatch) {
    assert(
        applyModMatch[0].includes('withTypewriter: false'),
        'PresetsPanel.applyModule sets withTypewriter: false'
    );
}

// 4. BoxManager never creates or deletes Text Color / Color Control
assert(!boxMgr.includes('opts.applyTextColor'), 'BoxManager._createBox never injects Text Color');
assert(!boxMgr.includes('removeAnimatorsByName(animators, ["Color Control"])'), 'BoxManager._removeBox never deletes Color Control animator');

// 5. _removeTypewriter preserves Live Text edits
const removeTwMatch = twMgr.match(/function _removeTypewriter\(textLayer\)[\s\S]*?expressionEnabled = false;[\s\S]*?\}/);
assert(Boolean(removeTwMatch), 'Found _removeTypewriter pre-restore block in TypewriterManager.jsx');
if (removeTwMatch) {
    assert(
        removeTwMatch[0].includes('isLiveMode') && removeTwMatch[0].includes('!isLiveMode'),
        '_removeTypewriter checks Live Text mode before overwriting text document'
    );
}

// 6. _applyMotionPreset respects syncMode instead of forcing 1
const applyMotionMatch = presetMgr.match(/function _applyMotionPreset\(layer, values[^)]*\)[\s\S]*?\n\}/);
assert(Boolean(applyMotionMatch), 'Found _applyMotionPreset in PresetManager.jsx');
if (applyMotionMatch) {
    assert(
        !applyMotionMatch[0].includes('values.syncMode = 1'),
        '_applyMotionPreset does not unconditionally force values.syncMode = 1'
    );
    assert(
        applyMotionMatch[0].includes('if (wantSync'),
        '_applyMotionPreset only calls _ensureLayerMarkers when wantSync is true'
    );
}

// 7. PresetsPanel preview applyBoxStyles does not color textEl
const boxStylesMatch = presetsPanel.match(/function applyBoxStyles\(el, vals, textEl\)[\s\S]*?\n    \}/);
assert(Boolean(boxStylesMatch), 'Found applyBoxStyles in PresetsPanel.js');
if (boxStylesMatch) {
    assert(
        !boxStylesMatch[0].includes('textEl.style'),
        'PresetsPanel.applyBoxStyles never modifies preview text color'
    );
}

if (fails > 0) {
    console.error(`[SMOKE][preset-isolation] FAILED - ${fails} check(s) failed.`);
    process.exit(1);
}
console.log('[SMOKE][preset-isolation] PASS - all preset module isolation checks passed.');
