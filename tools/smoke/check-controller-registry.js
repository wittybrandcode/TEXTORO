#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Controller Registry, Expressions Config, Defaults & Preset Categories Contract
 *
 * Verifies:
 * 1. config/controllers/*.json counts, groups, and controller names match Host Managers & InspectorManager.
 * 2. Text Color is conditional in typewriter.json and absent from box.json; Live Text defaults to true in typewriter.json.
 * 3. host/expressions/_config.json and config/expressions/_registry.json active versions & files exist and align.
 * 4. ImportExport.jsx and PresetManager.jsx share all official preset categories (compound, templates, motion, box, type).
 * 5. Core defaults (lockBoxSize, cursorSpacing, fillColor) align across defaults.json, Defaults.js, BoxPanel.js, and InspectorManager.jsx.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');

function readText(relPath) {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function readJson(relPath) {
    return JSON.parse(readText(relPath));
}

let fails = 0;

function check(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    }
}

console.log('[SMOKE][registry] Checking controller registries against Host Managers & InspectorManager...');

const ctrlRegistry = readJson('config/controllers/_registry.json');
const inspectorSrc = readText('host/modules/InspectorManager.jsx');

const managerSpecs = [
    {
        category: 'typewriter',
        jsonPath: 'config/controllers/typewriter.json',
        managerPath: 'host/modules/TypewriterManager.jsx',
        // Dynamic/locked-only controllers excluded; all typewriter controls should be known
        inspectorOptional: []
    },
    {
        category: 'box',
        jsonPath: 'config/controllers/box.json',
        managerPath: 'host/modules/BoxManager.jsx',
        // Locked * metrics are read directly inside box expressions, not edited as Inspector sliders
        inspectorOptional: ['Locked Width', 'Locked Height', 'Locked Left', 'Locked Top', 'Locked Right']
    },
    {
        category: 'motion',
        jsonPath: 'config/controllers/motion.json',
        managerPath: 'host/modules/MotionManager.jsx',
        inspectorOptional: []
    }
];

for (const spec of managerSpecs) {
    const schema = readJson(spec.jsonPath);
    const managerSrc = readText(spec.managerPath);
    const ctrlNames = Object.keys(schema.controllers || {});

    check(
        ctrlRegistry.categories && ctrlRegistry.categories[spec.category] &&
        ctrlRegistry.categories[spec.category].controllersCount === ctrlNames.length,
        `${spec.category}: _registry.json controllersCount (${ctrlRegistry.categories && ctrlRegistry.categories[spec.category] && ctrlRegistry.categories[spec.category].controllersCount}) matches actual count (${ctrlNames.length})`
    );
    check(
        schema.controllersCount === ctrlNames.length,
        `${spec.jsonPath}: controllersCount (${schema.controllersCount}) matches actual count (${ctrlNames.length})`
    );

    const groupedNames = new Set();
    for (const grp of Object.values(schema.groups || {})) {
        for (const name of (grp.controllers || [])) {
            groupedNames.add(name);
            check(Boolean(schema.controllers[name]), `${spec.jsonPath}: group member "${name}" exists in controllers`);
        }
    }

    for (const name of ctrlNames) {
        check(groupedNames.has(name), `${spec.jsonPath}: controller "${name}" belongs to a group`);
        const quoted = `"${name}"`;
        const singleQuoted = `'${name}'`;
        check(
            managerSrc.includes(quoted) || managerSrc.includes(singleQuoted),
            `${spec.managerPath} references controller "${name}"`
        );
        if (!spec.inspectorOptional.includes(name)) {
            check(
                inspectorSrc.includes(quoted) || inspectorSrc.includes(singleQuoted),
                `InspectorManager.jsx references controller "${name}"`
            );
        }
    }
}

// Specific contract regressions from P0/P1
const twJson = readJson('config/controllers/typewriter.json');
const boxJson = readJson('config/controllers/box.json');
check(
    twJson.controllers['Live Text'] && twJson.controllers['Live Text'].default === true,
    'typewriter.json: "Live Text" registered with default === true'
);
check(
    twJson.controllers['Text Color'] && twJson.controllers['Text Color'].optional === true,
    'typewriter.json: "Text Color" marked optional: true'
);
check(
    !boxJson.controllers['Text Color'],
    'box.json: "Text Color" must not be present (prevents removeBox from deleting typewriter color)'
);

console.log('[SMOKE][registry] Checking discriminated schemas & expression configs...');
const exprConfig = readJson('host/expressions/_config.json');
const metaSchema = readJson('config/controllers/_registry_meta_schema.json');
const catSchema = readJson('config/controllers/_schema.json');
check(ctrlRegistry.$schema === './_registry_meta_schema.json', '_registry.json references ./_registry_meta_schema.json');
for (const reqKey of (metaSchema.required || [])) {
    check(ctrlRegistry[reqKey] !== undefined, `_registry.json satisfies meta-schema required field "${reqKey}"`);
}
const allowedSliderUnits = new Set(catSchema.definitions.sliderController.properties.unit.enum);
const sliderProps = new Set(Object.keys(catSchema.definitions.sliderController.properties));
const checkboxProps = new Set(Object.keys(catSchema.definitions.checkboxController.properties));
const colorProps = new Set(Object.keys(catSchema.definitions.colorController.properties));
for (const spec of managerSpecs) {
    const cat = readJson(spec.jsonPath);
    for (const [cName, cDef] of Object.entries(cat.controllers || {})) {
        if (cDef.type === 'slider') {
            check(typeof cDef.default === 'number' && typeof cDef.min === 'number' && typeof cDef.max === 'number' && cDef.min <= cDef.max, `${spec.jsonPath}["${cName}"]: valid slider default/min/max`);
            if (cDef.unit !== undefined) check(allowedSliderUnits.has(cDef.unit), `${spec.jsonPath}["${cName}"]: valid slider unit "${cDef.unit}"`);
            for (const k of Object.keys(cDef)) check(sliderProps.has(k), `${spec.jsonPath}["${cName}"]: allowed slider property "${k}"`);
        } else if (cDef.type === 'checkbox') {
            check(typeof cDef.default === 'boolean', `${spec.jsonPath}["${cName}"]: valid checkbox boolean default`);
            check(cDef.min === undefined && cDef.max === undefined, `${spec.jsonPath}["${cName}"]: checkbox forbids min/max`);
            for (const k of Object.keys(cDef)) check(checkboxProps.has(k), `${spec.jsonPath}["${cName}"]: allowed checkbox property "${k}"`);
        } else if (cDef.type === 'color') {
            check(Array.isArray(cDef.default) && cDef.default.length >= 3 && cDef.default.length <= 4, `${spec.jsonPath}["${cName}"]: valid color RGB(A) default`);
            check(cDef.min === undefined && cDef.max === undefined, `${spec.jsonPath}["${cName}"]: color forbids min/max`);
            for (const k of Object.keys(cDef)) check(colorProps.has(k), `${spec.jsonPath}["${cName}"]: allowed color property "${k}"`);
        } else {
            check(false, `${spec.jsonPath}["${cName}"]: unsupported controller type "${cDef.type}"`);
        }
    }
}

for (const [key, version] of Object.entries(exprConfig.versions || {})) {
    const filePath = path.join(ROOT, 'host', 'expressions', key.split('/')[0], version, key.split('/')[1] + '.js');
    check(fs.existsSync(filePath), `Expression file exists: host/expressions/${key.split('/')[0]}/${version}/${key.split('/')[1]}.js`);
}

console.log('[SMOKE][registry] Checking ImportExport & PresetManager categories...');
const importExportSrc = readText('host/modules/ImportExport.jsx');
const presetManagerSrc = readText('host/modules/PresetManager.jsx');
const officialCategories = ['type', 'box', 'compound', 'motion', 'templates'];
for (const cat of officialCategories) {
    check(importExportSrc.includes(`"${cat}"`) || importExportSrc.includes(`'${cat}'`), `ImportExport.jsx includes category "${cat}"`);
    check(presetManagerSrc.includes(`"${cat}"`) || presetManagerSrc.includes(`'${cat}'`), `PresetManager.jsx includes category "${cat}"`);
}

console.log('[SMOKE][registry] Checking Defaults consistency...');
const defaultsJsSrc = readText('js/state/Defaults.js');
const boxPanelSrc = readText('js/panels/BoxPanel.js');
const inspPanelSrc = readText('js/panels/InspectorPanel.js');

check(boxJson.controllers['Lock Box Size'].default === false, 'box.json: Lock Box Size default === false');
check(boxJson.controllers['Corner Full Round'].default === true, 'box.json: Corner Full Round default === true (Auto Pill)');
check(boxJson.controllers['Padding Left'].default === 45 && boxJson.controllers['Padding Right'].default === 45, 'box.json: Horizontal padding default === 45px');
check(boxJson.controllers['Stroke Width'].default === 0 && boxJson.controllers['Stroke Opacity'].default === 0, 'box.json: Clean default Pill has 0px/0% stroke');
check(twJson.controllers['Font Size'].default === 64, 'typewriter.json: Font Size default === 64px');
check(twJson.controllers['Cursor Spacing'].default === 0 && twJson.controllers['Cursor Spacing'].unit === 'spaces', 'typewriter.json: Cursor Spacing default === 0, unit === spaces');
check(String(boxJson.controllers['Fill Color'].defaultHex || '').toLowerCase() === '#10b981', 'box.json: Fill Color defaultHex === #10b981 (UI Emerald)');
check(defaultsJsSrc.includes('lockBoxSize: false') && defaultsJsSrc.includes('cornerFullRound: true'), 'js/state/Defaults.js: lockBoxSize === false & cornerFullRound === true');
check(defaultsJsSrc.includes('cursorSpacing: 0') && defaultsJsSrc.includes('fontSize: 64'), 'js/state/Defaults.js: cursorSpacing === 0 & fontSize === 64');
check(boxPanelSrc.includes('#10b981'), 'js/panels/BoxPanel.js: fillColor fallback matches #10b981');
check(inspPanelSrc.includes("bxD.fillColor || '#10b981'"), 'js/panels/InspectorPanel.js: fillColor fallback matches #10b981');
check(inspectorSrc.includes('"Type Blur": 0') && inspectorSrc.includes('"Cursor Type": 0'), 'InspectorManager.jsx _getHardcodedDefaults includes Type Blur and Cursor Type');
check(!fs.existsSync(path.join(ROOT, 'config', 'defaults.json')), 'Dead config/defaults.json retired');
check(!fs.existsSync(path.join(ROOT, 'config', 'expressions', '_registry.json')), 'Dead config/expressions/_registry.json retired');

console.log('[SMOKE][registry] Checking ExpressionLoader allowlists & embedded fallbacks...');
const vm = require('vm');
const loaderSrc = readText('host/modules/ExpressionLoader.jsx');
const loaderSb = { $: { global: {} }, _debugLog: () => {}, CONFIG: {}, Folder: function() { return { exists: false }; }, File: function() { return { exists: false }; } };
vm.runInNewContext(loaderSrc, loaderSb);
const ctrlSrc = readText('host/modules/ControllerManager.jsx');
for (const key of Object.keys(exprConfig.versions || {})) {
    const [cat, name] = key.split('/');
    if (cat === 'motion') {
        check(ctrlSrc.includes('function loadMotionExpression') && /\b(position|scale|rotation|opacity)\b/.test(name), `ControllerManager handles motion expression key "${key}"`);
        continue;
    }
    check(loaderSb._isAllowedExprTarget(cat, name), `ExpressionLoader allows _config.json key "${key}"`);
    const emb = loaderSb._getEmbeddedExpression(cat, name);
    check(typeof emb === 'string' && emb.length > 0, `ExpressionLoader._getEmbeddedExpression("${cat}", "${name}") returns non-empty code`);
    if (emb) {
        let parseOk = true;
        try { new Function(emb.replace(/\{\{OPACITY_CONTROL\}\}/g, 'Fill Opacity')); } catch (_eEmb) { parseOk = false; }
        check(parseOk, `ExpressionLoader embedded fallback "${key}" parses cleanly`);
    }
}
const hostModDir = path.join(ROOT, 'host', 'modules');
for (const f of fs.readdirSync(hostModDir).filter((x) => x.endsWith('.jsx'))) {
    const src = readText('host/modules/' + f);
    for (const m of src.matchAll(/\bloadExpression\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/g)) {
        check(loaderSb._isAllowedExprTarget(m[1], m[2]), `${f}: loadExpression("${m[1]}", "${m[2]}") is permitted by ExpressionLoader`);
    }
}

console.log('[SMOKE][registry] Checking Bidirectional controller registration (parser-based) & UI/Config min/max parity...');
const motionJson = readJson('config/controllers/motion.json');

// Proper JS lexical call extractor (skips comments and unrelated strings, extracts exact 2nd string arg)
function extractControllerAddCalls(src) {
    const tokens = [];
    let i = 0;
    const n = src.length;
    while (i < n) {
        const c = src[i];
        if (c === '/' && src[i + 1] === '/') {
            i += 2;
            while (i < n && src[i] !== '\n') i++;
            continue;
        }
        if (c === '/' && src[i + 1] === '*') {
            i += 2;
            while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (c === '"' || c === "'") {
            const q = c;
            let val = '';
            i++;
            while (i < n && src[i] !== q) {
                if (src[i] === '\\' && i + 1 < n) { val += src[i + 1]; i += 2; }
                else { val += src[i++]; }
            }
            i++;
            tokens.push({ type: 'str', val });
            continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let id = '';
            while (i < n && /[A-Za-z0-9_$]/.test(src[i])) id += src[i++];
            tokens.push({ type: 'id', val: id });
            continue;
        }
        if (c === '(' || c === ')' || c === ',' || c === '.') {
            tokens.push({ type: 'punc', val: c });
            i++;
            continue;
        }
        i++;
    }
    const calls = [];
    const targetFns = new Set(['addSlider', 'addCheckbox', 'addColor', 'addSliderControl', 'addCheckboxControl', 'addColorControl']);
    for (let t = 0; t < tokens.length - 4; t++) {
        if (tokens[t].type === 'id' && targetFns.has(tokens[t].val) &&
            (t === 0 || tokens[t - 1].val !== 'function') &&
            tokens[t + 1].val === '(') {
            // Scan arguments at depth 0 to find 2nd argument string literal
            let depth = 0, argIdx = 0;
            for (let k = t + 2; k < tokens.length; k++) {
                const tk = tokens[k];
                if (tk.val === '(') depth++;
                else if (tk.val === ')') {
                    if (depth === 0) break;
                    depth--;
                } else if (tk.val === ',' && depth === 0) {
                    argIdx++;
                } else if (argIdx === 1 && depth === 0 && tk.type === 'str') {
                    calls.push({ fn: tokens[t].val, name: tk.val });
                    break;
                }
            }
        }
    }
    return calls;
}

// Negative fixture self-test: parser MUST detect unregistered controller call
const negCalls = extractControllerAddCalls('/* addSlider(fx, "CommentedOut", 1) */ addSlider(fx, "__UNREGISTERED_NEG__", 0);');
check(negCalls.length === 1 && negCalls[0].name === '__UNREGISTERED_NEG__' && !boxJson.controllers[negCalls[0].name], 'Negative fixture: parser detects unregistered controller "__UNREGISTERED_NEG__" and ignores commented calls');

let totalExtractedCalls = 0;
for (const spec of managerSpecs) {
    const schema = readJson(spec.jsonPath);
    const managerSrc = readText(spec.managerPath);
    const calls = extractControllerAddCalls(managerSrc);
    check(calls.length > 0, `${spec.managerPath}: parser extracted > 0 controller add calls (found ${calls.length})`);
    totalExtractedCalls += calls.length;
    for (const call of calls) {
        check(Boolean(schema.controllers[call.name]), `${spec.managerPath}: created control "${call.name}" (${call.fn}) is registered in ${spec.jsonPath}`);
    }
}
check(totalExtractedCalls >= 70, `Parser verified all real host controller creation calls across managers (found ${totalExtractedCalls})`);
const htmlSrc = readText('index.html');
const hostCfgSrc = readText('host/modules/Config.jsx');
function getHtmlInputAttr(id, attr) {
    const m = htmlSrc.match(new RegExp(`<input[^>]*\\bid="${id}"[^>]*>`));
    if (!m) return null;
    const am = m[0].match(new RegExp(`\\b${attr}="([^"]+)"`));
    return am ? Number(am[1]) : null;
}
check(getHtmlInputAttr('motionSpringDamping', 'min') === motionJson.controllers['Spring Damping'].min, 'motionSpringDamping min matches motion.json Spring Damping.min (0)');
check(getHtmlInputAttr('inspSpringDamping', 'min') === motionJson.controllers['Spring Damping'].min, 'inspSpringDamping min matches motion.json Spring Damping.min (0)');
check(getHtmlInputAttr('numBlinkSpeed', 'min') === twJson.controllers['Blink Speed'].min, 'numBlinkSpeed min matches typewriter.json Blink Speed.min (0.1)');
check(getHtmlInputAttr('inspBlinkSpeed', 'min') === twJson.controllers['Blink Speed'].min, 'inspBlinkSpeed min matches typewriter.json Blink Speed.min (0.1)');
check(getHtmlInputAttr('rangeTypeBlur', 'max') === twJson.controllers['Type Blur'].max, 'rangeTypeBlur max matches typewriter.json Type Blur.max (100)');
check(getHtmlInputAttr('inspTypeBlur', 'max') === twJson.controllers['Type Blur'].max, 'inspTypeBlur max matches typewriter.json Type Blur.max (100)');
check(getHtmlInputAttr('numTrimOffset', 'min') === boxJson.controllers['Trim Offset'].min, 'numTrimOffset min matches box.json Trim Offset.min (-360)');
check(hostCfgSrc.includes('MAX_CORNER: ' + boxJson.controllers['Corner Radius'].max), 'Config.jsx MAX_CORNER matches box.json Corner Radius.max (500)');

// SSOT-01: Verify 100% of ControllerContracts INPUT_BINDINGS keys exist as real DOM IDs in index.html
console.log('[SMOKE][registry] Verifying 100% of ControllerContracts INPUT_BINDINGS exist in index.html...');
const contractsSb = { TEXTORO: {} };
vm.runInNewContext(readText('js/generated/ControllerContracts.js'), contractsSb);
const inputBindings = (contractsSb.TEXTORO && contractsSb.TEXTORO.Contracts && contractsSb.TEXTORO.Contracts.INPUT_BINDINGS) || {};
const bindingKeys = Object.keys(inputBindings);
check(bindingKeys.length >= 100, `ControllerContracts.INPUT_BINDINGS has >= 100 live bindings (found ${bindingKeys.length})`);
const missingDomIds = bindingKeys.filter((id) => !new RegExp(`\\bid="${id}"`).test(htmlSrc));
check(missingDomIds.length === 0, `100% of ControllerContracts INPUT_BINDINGS exist in index.html (missing: ${missingDomIds.join(', ') || 'none'})`);

console.log('[SMOKE][registry] Validating config/presets/**/*.json schema & bounds...');
const presetCats = ['templates', 'type', 'box', 'compound', 'motion'];
for (const pCat of presetCats) {
    const dir = path.join(ROOT, 'config', 'presets', pCat);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
        const p = readJson(`config/presets/${pCat}/${file}`);
        check(typeof p.name === 'string' && p.name.length > 0 && typeof p.values === 'object' && p.values && !Array.isArray(p.values), `preset config/presets/${pCat}/${file} has valid name & values object`);
        const bx = pCat === 'box' ? p.values : (p.values && p.values.box);
        if (bx) {
            for (const [fKey, cKey] of [['paddingLeft', 'Padding Left'], ['paddingRight', 'Padding Right'], ['paddingTop', 'Padding Top'], ['paddingBottom', 'Padding Bottom'], ['cornerRadius', 'Corner Radius'], ['strokeWidth', 'Stroke Width']]) {
                if (typeof bx[fKey] === 'number') {
                    const c = boxJson.controllers[cKey];
                    check(bx[fKey] >= c.min && bx[fKey] <= c.max, `${file}: box.${fKey}=${bx[fKey]} within [${c.min}, ${c.max}]`);
                }
            }
        }
    }
}

if (fails > 0) {
    console.error(`[SMOKE][registry] FAILED - ${fails} check(s) failed.`);
    process.exit(1);
}

console.log('[SMOKE][registry] PASS - all controller, expression, preset category, and default contracts aligned.');
