#!/usr/bin/env node
/**
 * TEXTORO - Controller Contracts SSOT Codegen
 * Reads config/controllers/{typewriter,box,motion}.json and generates
 * js/generated/ControllerContracts.js so UI numeric bounds & defaults
 * stay 100% synchronized with the Host Controller Registry.
 *
 * Usage:
 *   node tools/gen-contracts.js          # Generate js/generated/ControllerContracts.js
 *   node tools/gen-contracts.js --check  # Verify generated file is up to date (CI gate)
 * @version 1.1.0
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CTRL_DIR = path.join(ROOT, 'config', 'controllers');
const OUT_FILE = path.join(ROOT, 'js', 'generated', 'ControllerContracts.js');

const CATEGORIES = ['typewriter', 'box', 'motion'];

// Canonical mapping from UI HTML input IDs -> [category, controllerName] (100% live DOM verified)
const INPUT_BINDINGS = {
    // Typewriter Tab
    numFontSize: ['typewriter', 'Font Size'],
    numCursorSpacing: ['typewriter', 'Cursor Spacing'],
    numBlinkSpeed: ['typewriter', 'Blink Speed'],
    rangeRandom: ['typewriter', 'Random Speed'],
    rangeTypeBlur: ['typewriter', 'Type Blur'],
    numEasingStrength: ['typewriter', 'Easing Strength'],
    // Box Tab
    numPadL: ['box', 'Padding Left'],
    numPadR: ['box', 'Padding Right'],
    numPadT: ['box', 'Padding Top'],
    numPadB: ['box', 'Padding Bottom'],
    numCorner: ['box', 'Corner Radius'],
    numCornerTL: ['box', 'Corner TL'],
    numCornerTR: ['box', 'Corner TR'],
    numCornerBR: ['box', 'Corner BR'],
    numCornerBL: ['box', 'Corner BL'],
    numStrokeW: ['box', 'Stroke Width'],
    rangeStrokeOp: ['box', 'Stroke Opacity'],
    numStrokeOp: ['box', 'Stroke Opacity'],
    numStrokeDash: ['box', 'Stroke Dash'],
    numStrokeGap: ['box', 'Stroke Gap'],
    rangeBoxOp: ['box', 'Box Opacity'],
    numBoxOp: ['box', 'Box Opacity'],
    rangeFillOp: ['box', 'Fill Opacity'],
    numFillOp: ['box', 'Fill Opacity'],
    numTrimStart: ['box', 'Trim Start'],
    numTrimEnd: ['box', 'Trim End'],
    numTrimOffset: ['box', 'Trim Offset'],
    numPathOffset: ['box', 'Path Offset'],
    // Inspector Tab — Typewriter & Box
    inspFontSize: ['typewriter', 'Font Size'],
    inspStandaloneFontSize: ['typewriter', 'Font Size'],
    inspTwProgress: ['typewriter', 'TW Progress'],
    inspCursorSpacing: ['typewriter', 'Cursor Spacing'],
    inspBlinkSpeed: ['typewriter', 'Blink Speed'],
    inspRandomSpeed: ['typewriter', 'Random Speed'],
    inspTypeBlur: ['typewriter', 'Type Blur'],
    inspEasingStrength: ['typewriter', 'Easing Strength'],
    inspPadL: ['box', 'Padding Left'],
    inspPadR: ['box', 'Padding Right'],
    inspPadT: ['box', 'Padding Top'],
    inspPadB: ['box', 'Padding Bottom'],
    inspCorner: ['box', 'Corner Radius'],
    inspCornerTL: ['box', 'Corner TL'],
    inspCornerTR: ['box', 'Corner TR'],
    inspCornerBR: ['box', 'Corner BR'],
    inspCornerBL: ['box', 'Corner BL'],
    inspStrokeW: ['box', 'Stroke Width'],
    rangeInspStrokeOp: ['box', 'Stroke Opacity'],
    inspStrokeOp: ['box', 'Stroke Opacity'],
    inspStrokeDash: ['box', 'Stroke Dash'],
    inspStrokeGap: ['box', 'Stroke Gap'],
    rangeInspBoxOp: ['box', 'Box Opacity'],
    inspBoxOp: ['box', 'Box Opacity'],
    rangeInspFillOp: ['box', 'Fill Opacity'],
    inspFillOp: ['box', 'Fill Opacity'],
    // Inspector Tab — Motion
    inspMotionInStart: ['motion', 'Motion In Start'],
    inspMotionInEnd: ['motion', 'Motion In End'],
    inspMotionOutStart: ['motion', 'Motion Out Start'],
    inspMotionOutEnd: ['motion', 'Motion Out End'],
    inspMotionPosFromX: ['motion', 'Pos From X'],
    inspMotionPosFromY: ['motion', 'Pos From Y'],
    inspMotionPosToX: ['motion', 'Pos To X'],
    inspMotionPosToY: ['motion', 'Pos To Y'],
    inspMotionPosOutFromX: ['motion', 'Pos Out From X'],
    inspMotionPosOutFromY: ['motion', 'Pos Out From Y'],
    inspMotionPosOutToX: ['motion', 'Pos Out To X'],
    inspMotionPosOutToY: ['motion', 'Pos Out To Y'],
    inspMotionScaleFrom: ['motion', 'Scale From'],
    inspMotionScaleTo: ['motion', 'Scale To'],
    inspMotionScaleOutFrom: ['motion', 'Scale Out From'],
    inspMotionScaleOutTo: ['motion', 'Scale Out To'],
    inspMotionRotFrom: ['motion', 'Rot From'],
    inspMotionRotTo: ['motion', 'Rot To'],
    inspMotionRotOutFrom: ['motion', 'Rot Out From'],
    inspMotionRotOutTo: ['motion', 'Rot Out To'],
    inspMotionOpacityFrom: ['motion', 'Opacity From'],
    inspMotionOpacityTo: ['motion', 'Opacity To'],
    inspMotionOpacityOutFrom: ['motion', 'Opacity Out From'],
    inspMotionOpacityOutTo: ['motion', 'Opacity Out To'],
    inspMotionEasingStrength: ['motion', 'Motion Easing Strength'],
    inspSpringStiffness: ['motion', 'Spring Stiffness'],
    inspSpringDamping: ['motion', 'Spring Damping'],
    inspSpringMass: ['motion', 'Spring Mass'],
    inspSpringVelocityBoost: ['motion', 'Spring Velocity Boost'],
    // Motion Tab
    motionInStart: ['motion', 'Motion In Start'],
    motionInEnd: ['motion', 'Motion In End'],
    motionOutStart: ['motion', 'Motion Out Start'],
    motionOutEnd: ['motion', 'Motion Out End'],
    motionPosFromX: ['motion', 'Pos From X'],
    motionPosFromY: ['motion', 'Pos From Y'],
    motionPosToX: ['motion', 'Pos To X'],
    motionPosToY: ['motion', 'Pos To Y'],
    motionPosOutFromX: ['motion', 'Pos Out From X'],
    motionPosOutFromY: ['motion', 'Pos Out From Y'],
    motionPosOutToX: ['motion', 'Pos Out To X'],
    motionPosOutToY: ['motion', 'Pos Out To Y'],
    motionScaleFrom: ['motion', 'Scale From'],
    motionScaleTo: ['motion', 'Scale To'],
    motionScaleOutFrom: ['motion', 'Scale Out From'],
    motionScaleOutTo: ['motion', 'Scale Out To'],
    motionRotFrom: ['motion', 'Rot From'],
    motionRotTo: ['motion', 'Rot To'],
    motionRotOutFrom: ['motion', 'Rot Out From'],
    motionRotOutTo: ['motion', 'Rot Out To'],
    motionOpacityFrom: ['motion', 'Opacity From'],
    motionOpacityTo: ['motion', 'Opacity To'],
    motionOpacityOutFrom: ['motion', 'Opacity Out From'],
    motionOpacityOutTo: ['motion', 'Opacity Out To'],
    motionEasingStrength: ['motion', 'Motion Easing Strength'],
    motionSpringStiffness: ['motion', 'Spring Stiffness'],
    motionSpringDamping: ['motion', 'Spring Damping'],
    motionSpringMass: ['motion', 'Spring Mass'],
    motionSpringVelocityBoost: ['motion', 'Spring Velocity Boost']
};

function generateSource() {
    const contracts = {};
    for (const cat of CATEGORIES) {
        const filePath = path.join(CTRL_DIR, `${cat}.json`);
        if (!fs.existsSync(filePath)) {
            console.error(`[GEN-CONTRACTS] ERROR: Missing controller spec ${filePath}`);
            process.exit(1);
        }
        const spec = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const outCat = {};
        const names = Object.keys(spec.controllers || {}).sort();
        for (const name of names) {
            const c = spec.controllers[name];
            const entry = { type: c.type, default: c.default };
            if (typeof c.min === 'number') entry.min = c.min;
            if (typeof c.uiMin === 'number') entry.uiMin = c.uiMin;
            if (typeof c.max === 'number') entry.max = c.max;
            if (typeof c.unit === 'string') entry.unit = c.unit;
            outCat[name] = entry;
        }
        contracts[cat] = outCat;
    }

    // Validate every INPUT_BINDINGS reference against registry
    for (const [id, [cat, ctrlName]] of Object.entries(INPUT_BINDINGS)) {
        if (!contracts[cat] || !contracts[cat][ctrlName]) {
            console.error(`[GEN-CONTRACTS] ERROR: Binding #${id} references unknown controller ${cat}/${ctrlName}`);
            process.exit(1);
        }
    }

    const lines = [
        '/**',
        ' * TEXTORO - Auto-Generated Controller Contracts (SSOT)',
        ' * Generated by tools/gen-contracts.js from config/controllers/*.json',
        ' * DO NOT EDIT MANUALLY. Re-run: node tools/gen-contracts.js',
        ' */',
        '',
        '(function(global) {',
        "    'use strict';",
        '    global.TEXTORO = global.TEXTORO || {};',
        '',
        '    var CONTROLLERS = ' + JSON.stringify(contracts, null, 4) + ';',
        '',
        '    var INPUT_BINDINGS = ' + JSON.stringify(INPUT_BINDINGS, null, 4) + ';',
        '',
        '    function getSpec(category, name) {',
        '        return (CONTROLLERS[category] && CONTROLLERS[category][name]) || null;',
        '    }',
        '',
        '    function applyBoundsToDOM() {',
        "        if (typeof document === 'undefined') return 0;",
        '        var applied = 0;',
        '        var ids = Object.keys(INPUT_BINDINGS);',
        '        for (var i = 0; i < ids.length; i++) {',
        '            var id = ids[i];',
        '            var el = document.getElementById(id);',
        '            if (!el) continue;',
        '            var pair = INPUT_BINDINGS[id];',
        '            var spec = getSpec(pair[0], pair[1]);',
        '            if (!spec) continue;',
        "            var effectiveMin = (typeof spec.uiMin === 'number' && id.indexOf('insp') !== 0) ? spec.uiMin : spec.min;",
        "            if (typeof effectiveMin === 'number') el.min = String(effectiveMin);",
        "            if (typeof spec.max === 'number') el.max = String(spec.max);",
        '            applied++;',
        '        }',
        '        return applied;',
        '    }',
        '',
        '    global.TEXTORO.Contracts = {',
        '        CONTROLLERS: CONTROLLERS,',
        '        INPUT_BINDINGS: INPUT_BINDINGS,',
        '        getSpec: getSpec,',
        '        applyBoundsToDOM: applyBoundsToDOM',
        '    };',
        '})(typeof window !== "undefined" ? window : globalThis);',
        ''
    ];
    return lines.join('\n');
}

function main() {
    const generated = generateSource();
    if (process.argv.includes('--check')) {
        if (!fs.existsSync(OUT_FILE)) {
            console.error(`[GEN-CONTRACTS] FAIL: ${OUT_FILE} missing. Run: node tools/gen-contracts.js`);
            process.exit(1);
        }
        const existing = fs.readFileSync(OUT_FILE, 'utf8');
        if (existing !== generated) {
            console.error('[GEN-CONTRACTS] FAIL: js/generated/ControllerContracts.js is stale. Run: node tools/gen-contracts.js');
            process.exit(1);
        }
        console.log(`[GEN-CONTRACTS] CHECK PASS: ${Object.keys(INPUT_BINDINGS).length} UI input bindings synced with 3 controller registries.`);
        return;
    }

    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, generated, 'utf8');
    console.log(`[GEN-CONTRACTS] Generated ${OUT_FILE} (${Object.keys(INPUT_BINDINGS).length} UI bindings synced).`);
}

main();
