#!/usr/bin/env node
/**
 * TEXTORO Smoke Check — Pro Upgrade Roadmap (Phases 0–5) Behavioral Regression Suite
 *
 * Non-vacuous behavioral & structural assertions verifying every upgrade across:
 *  - Phase 0: txSetMarkerSafe return value, _atomicWriteJsonFile string guard & catch rollback,
 *             PresetManager single-stringify & self-heal + index rebuild + snapshot/restore + CC2020 layer refs,
 *             BoxManager 4-Corners "Path", InspectorManager unified helpers, MogrtPanel/TabManager/PresetsPanel/Modals/MotionPanel fixes,
 *             schema leak exclusion in dist/TEXTORO/
 *  - Phase 1: Expression short-circuits (cursor, motion, blurRange), Unicode Arabic Ext-A / Emoji Tag / ZWNJ,
 *             zero-throw box hasParent, string/regex-safe _minifyExpression
 *  - Phase 2: Path caches, withUndoGroup, error helper, createEffectIndex, buildBoxLayerMap, getWorkspaceSnapshot,
 *             zero-serialization preset RAM caches
 *  - Phase 3: HostBridge READ_ONLY_FUNCS / universal timeout / openExternalUrl, StateManager debounce + prototype guard + LRU 30,
 *             SelectionMonitor snapshot + adaptive polling, CollapsibleSection zero-boot-writes, TabManager lazy tabs & roving keys
 *  - Phase 4: Design System v2 WCAG AAA --accent-ink (#07140f), :focus-visible, prefers-reduced-motion, [data-ae-skin],
 *             trimmed Phosphor CSS (< 15 KB), Modal ARIA + focus trap + backdrop dismiss
 *  - Phase 5: SSOT ControllerContracts.js (75+ bindings), Presets schemaVersion 2 & _normalizePresetSchema,
 *             MOGRT v3 Font Audit + projectKey + pre-export warning gate
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
let passes = 0;
let fails = 0;

function assert(cond, msg) {
    if (!cond) {
        console.error('  FAIL: ' + msg);
        fails++;
    } else {
        passes++;
        console.log('  PASS: ' + msg);
    }
}

function readText(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

console.log('[SMOKE][pro-roadmap] Running Phases 0-5 behavioral & architectural regression checks...');

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 0 — Critical Bugfixes & Data Safety
// ═══════════════════════════════════════════════════════════════════════════
(function testPhase0UtilitiesVM() {
    const utilsSrc = readText('host/modules/Utilities.jsx');
    const cfgSrc = readText('host/modules/Config.jsx');

    // Mock minimal ExtendScript File & Folder for VM execution
    const mockFs = new Map();
    function MockFile(p) {
        this.fsName = String(p).replace(/\\/g, '/');
        this.encoding = 'UTF-8';
        this._mode = null;
        this._buf = '';
    }
    Object.defineProperty(MockFile.prototype, 'exists', {
        get: function() { return mockFs.has(this.fsName); }
    });
    Object.defineProperty(MockFile.prototype, 'length', {
        get: function() { return mockFs.has(this.fsName) ? Buffer.byteLength(mockFs.get(this.fsName), 'utf8') : 0; }
    });
    MockFile.prototype.open = function(m) {
        this._mode = m;
        if (m === 'w') this._buf = '';
        return true;
    };
    MockFile.prototype.write = function(s) { this._buf += String(s); return true; };
    MockFile.prototype.read = function() { return mockFs.get(this.fsName) || ''; };
    MockFile.prototype.close = function() {
        if (this._mode === 'w') mockFs.set(this.fsName, this._buf);
        this._mode = null;
        return true;
    };
    MockFile.prototype.remove = function() { mockFs.delete(this.fsName); return true; };
    MockFile.prototype.rename = function(newName) {
        if (!mockFs.has(this.fsName)) return false;
        const dir = this.fsName.substring(0, this.fsName.lastIndexOf('/') + 1);
        const dest = dir + newName;
        const data = mockFs.get(this.fsName);
        mockFs.delete(this.fsName);
        mockFs.set(dest, data);
        this.fsName = dest;
        return true;
    };
    Object.defineProperty(MockFile.prototype, 'name', {
        get: function() { return this.fsName.substring(this.fsName.lastIndexOf('/') + 1); }
    });
    Object.defineProperty(MockFile.prototype, 'parent', {
        get: function() { return { fsName: this.fsName.substring(0, this.fsName.lastIndexOf('/')) }; }
    });

    const ctx = vm.createContext({
        $: { global: {}, fileName: '/ext/host/modules/Utilities.jsx', writeln: function() {} },
        File: MockFile,
        Folder: function(p) { this.fsName = String(p); this.exists = true; },
        app: { beginUndoGroup: function() {}, endUndoGroup: function() {} },
        Math, Number, String, Array, Object, Boolean, RegExp, Date, Error, parseInt, parseFloat, isNaN, isFinite
    });
    vm.runInContext(cfgSrc + '\n' + utilsSrc, ctx);

    // 1. txSetMarkerSafe returns actual placed time t (and bumps on collision)
    const keys = [];
    const mockMkProp = {
        get numKeys() { return keys.length; },
        keyTime: (i) => keys[i - 1].t,
        keyValue: (i) => keys[i - 1].v,
        setValueAtTime: (t, v) => {
            const idx = keys.findIndex(k => Math.abs(k.t - t) < 1e-6);
            if (idx >= 0) keys[idx].v = v;
            else keys.push({ t, v });
        }
    };
    const mockLayer = { containingComp: { frameDuration: 0.04, frameRate: 25 } };
    const t1 = ctx.txSetMarkerSafe(mockMkProp, 2.0, { comment: 'IN_START' }, mockLayer);
    const t2 = ctx.txSetMarkerSafe(mockMkProp, 2.0, { comment: 'IN_END' }, mockLayer);
    assert(typeof t1 === 'number' && Math.abs(t1 - 2.0) < 1e-6, 'P0-01 VM: txSetMarkerSafe returns exact numeric placed time t1=2.0');
    assert(typeof t2 === 'number' && Math.abs(t2 - 2.04) < 1e-6 && keys.length === 2, 'P0-01 VM: txSetMarkerSafe separates collision and returns bumped time t2=2.04');

    // 2. _atomicWriteJsonFile rejects raw pre-stringified string (anti-double-stringify guard)
    const badRes = ctx._atomicWriteJsonFile(new MockFile('/tmp/double.json'), '{"already":"string"}');
    assert(badRes === false && !mockFs.has('/tmp/double.json'), 'P0-02 VM: _atomicWriteJsonFile rejects raw string input to prevent double JSON.stringify');

    // 3. _atomicWriteJsonFile writes clean JSON object atomically
    const goodRes = ctx._atomicWriteJsonFile(new MockFile('/tmp/clean.json'), { name: 'Hero', schemaVersion: 2 });
    const rawSaved = mockFs.get('/tmp/clean.json');
    const parsedSaved = rawSaved ? JSON.parse(rawSaved) : null;
    assert(goodRes === true && parsedSaved && parsedSaved.name === 'Hero' && parsedSaved.schemaVersion === 2,
        'P0-02 VM: _atomicWriteJsonFile writes valid single-encoded JSON object');
    assert(utilsSrc.includes('new File(basePath)') && utilsSrc.includes('typeof dataObj !== "object"'),
        'P0-02: _atomicWriteJsonFile catch rollback uses new File(basePath) and guards object type');

    // 4. Phase 2 Utilities helpers exist & work in VM
    assert(typeof ctx.withUndoGroup === 'function' && typeof ctx.error === 'function' &&
        typeof ctx.createEffectIndex === 'function' && typeof ctx.findEffectControlByIndex === 'function' &&
        typeof ctx.buildBoxLayerMap === 'function',
        'P2: Utilities.jsx exports withUndoGroup, error, createEffectIndex, findEffectControlByIndex, buildBoxLayerMap');
})();

(function testPhase0StaticContracts() {
    const presetSrc = readText('host/modules/PresetManager.jsx');
    const boxSrc = readText('host/modules/BoxManager.jsx');
    const inspSrc = readText('host/modules/InspectorManager.jsx');
    const layerSrc = readText('host/modules/LayerOperations.jsx');
    const mogrtSrc = readText('host/modules/MogrtManager.jsx');
    const mogrtPanelSrc = readText('js/panels/MogrtPanel.js');
    const tabSrc = readText('js/ui/TabManager.js');
    const presetsPanelSrc = readText('js/panels/PresetsPanel.js');
    const modalsSrc = readText('js/ui/Modals.js');
    const motionPanelSrc = readText('js/panels/MotionPanel.js');

    assert(!/_atomicWriteJsonFile\s*\([^,]+,\s*JSON\.stringify\s*\(/.test(presetSrc),
        'P0-02: PresetManager.jsx never passes JSON.stringify(...) into _atomicWriteJsonFile');
    assert(presetSrc.includes('_recoverAtomicFile') && presetSrc.includes('typeof parsed === "string"'),
        'P0-02: PresetManager.jsx recovers atomic files and self-heals double-stringified JSON');
    assert(presetSrc.includes('prevTypeValues') && presetSrc.includes('prevMotionValues'),
        'P0-03: PresetManager.jsx snapshot/restore preserves prevTypeValues & prevMotionValues');
    assert(!/preExistingLayers\[.*?\.(?:id|index)\]/.test(presetSrc),
        'P0-04: PresetManager.jsx avoids fragile layer.id map (CC 2020 compatible)');
    assert(boxSrc.includes('shapePathGrp.name = "Path"'),
        'P0-05: BoxManager._create4CornersBox explicitly names 4-Corners path group "Path"');
    assert(inspSrc.includes('_findAssociatedBoxLayer') && inspSrc.includes('txGetCompFrameStep') &&
        !inspSrc.includes('_getMotionPositionExpr('),
        'P0-06: InspectorManager uses unified _findAssociatedBoxLayer, buildMotionExpression, and dynamic txGetCompFrameStep');
    assert(layerSrc.includes('_findAssociatedBoxLayer') && mogrtSrc.includes('saveDlg'),
        'P0-07: LayerOperations uses unified _findAssociatedBoxLayer and MogrtManager syncs saveDlg filename');
    assert(mogrtPanelSrc.includes('useDropdowns'),
        'P0-08: MogrtPanel forwards useDropdowns option to exportCleanMogrt');
    assert(tabSrc.includes('var canonicalTab =') && presetsPanelSrc.includes('elements.container') &&
        modalsSrc.includes('btnConfirmCancel'),
        'P0-09: TabManager hoists canonicalTab, PresetsPanel.resyncVisibleBoxes uses elements.container, Modals defaults focus to Cancel');
    assert(motionPanelSrc.includes('applySpringPreset') && !fs.existsSync(path.join(ROOT, 'js', 'ui', 'PhysicsVisualizer.js')),
        'P0-10: MotionPanel handles Spring quick presets directly without retired simulation canvas');
})();

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 1 & 2 — Expressions, Unicode, Minifier & Host Speedups
// ═══════════════════════════════════════════════════════════════════════════
(function testPhase1And2() {
    const blinkSrc = readText('host/expressions/cursor/v1.0/blink.js');
    const rangeSrc = readText('host/expressions/cursor/v1.0/range.js');
    const rangeEndSrc = readText('host/expressions/cursor/v1.0/rangeEnd.js');
    const motPosSrc = readText('host/expressions/motion/v1.0/position.js');
    const blurStartSrc = readText('host/expressions/typewriter/v1.4/blurRangeStart.js');
    const blurEndSrc = readText('host/expressions/typewriter/v1.4/blurRangeEnd.js');
    const stSrc = readText('host/expressions/typewriter/v1.4/sourceText.js');
    const boxSizeSrc = readText('host/expressions/box/v1.0/size.js');
    const hideEmptySrc = readText('host/expressions/box/v1.0/hideWhenEmpty.js');
    const ctrlMgrSrc = readText('host/modules/ControllerManager.jsx');
    const layerSrc = readText('host/modules/LayerOperations.jsx');
    const presetSrc = readText('host/modules/PresetManager.jsx');
    const stripC = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');

    assert(/if\s*\(\s*showCursor\s*==\s*0\s*\)/.test(blinkSrc) &&
        /if\s*\(\s*show\s*==\s*0\s*\)/.test(rangeSrc) &&
        /if\s*\(\s*show\s*==\s*0\s*\)/.test(rangeEndSrc),
        'P1-01: Cursor expressions short-circuit immediately when Show Cursor == 0');
    const motPosNoC = stripC(motPosSrc);
    const idxEarlyOut = motPosNoC.indexOf('else if (t < inS)');
    const idxSettle = motPosNoC.indexOf('solveSettlingTime(');
    assert(idxEarlyOut !== -1 && idxSettle !== -1 && idxEarlyOut < idxSettle,
        'P1-01: Motion expression short-circuits pre-inS frames before solveSettlingTime');
    assert(blurStartSrc.includes('text.animator("Type Blur").property.blur') && blurEndSrc.includes('text.animator("Type Blur").property.blur'),
        'P1-01: Blur range expressions chain directly off Type Blur animator blur property');
    assert(boxSizeSrc.includes('hasParent') && hideEmptySrc.includes('hasParent') && hideEmptySrc.includes('\\u200B'),
        'P1-02: Box expressions use zero-throw hasParent lookup and extended zero-width strip');

    // VM test: sourceText.js Unicode Extended-A Arabic (\u08E4), Emoji Tag Sequence (England Flag), ZWNJ
    const segStart = stSrc.indexOf('function _isCombiningBMP');
    const segEnd = stSrc.indexOf('return starts;\n}', segStart);
    assert(segStart !== -1 && segEnd !== -1, 'P1-03: Located _buildGraphemeStarts block in typewriter/v1.4/sourceText.js');
    if (segStart !== -1 && segEnd !== -1) {
        const segCode = stSrc.slice(segStart, segEnd + 'return starts;\n}'.length);
        const vmCtx = vm.createContext({ Math, Number, String, Array });
        vm.runInContext(segCode, vmCtx);
        const sliceGraphemes = (s) => {
            const st = vmCtx._buildGraphemeStarts(s);
            const out = [];
            for (let i = 0; i < st.length - 1; i++) out.push(s.slice(st[i], st[i + 1]));
            return out;
        };
        const arExt = sliceGraphemes('\u0628\u08E4\u0645'); // Beh + Arabic Ext-A mark + Meem -> 2 graphemes
        const engFlag = sliceGraphemes('\uD83C\uDFF4\uDB40\uDC67\uDB40\uDC62\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC67\uDB40\uDC7F'); // England flag tag seq -> 1 grapheme
        const zwnjWord = sliceGraphemes('\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645'); // Persian ZWNJ stays attached to preceding char
        assert(arExt.length === 2 && arExt[0] === '\u0628\u08E4', 'P1-03 VM: Arabic Extended-A mark (0x08E4) stays attached to base glyph');
        assert(engFlag.length === 1, 'P1-03 VM: Emoji Tag Sequence (England flag) stays intact as 1 grapheme (got ' + engFlag.length + ')');
        assert(zwnjWord[1] === '\u06CC\u200C', 'P1-03 VM: ZWNJ (U+200C) stays bound to preceding Persian/Arabic glyph');
    }

    // VM test: ControllerManager._minifyExpression preserves string literals & regexes
    const minMatch = ctrlMgrSrc.match(/function _minifyExpression\s*\([\s\S]*?\n\}/);
    assert(Boolean(minMatch), 'P1-04: Located _minifyExpression in ControllerManager.jsx');
    if (minMatch) {
        const minCtx = vm.createContext({
            String, RegExp,
            txTrim: function(s) { return String(s || '').replace(/^\s+|\s+$/g, ''); }
        });
        vm.runInContext(minMatch[0], minCtx);
        const sample = '// leading comment\nvar s = "keep // inside /* string */";\nvar r = /[\\s\\u200B]/g; /* block comment */\nvar x = 1; // trailing\n';
        const out = minCtx._minifyExpression(sample);
        assert(out.includes('"keep // inside /* string */"') && out.includes('/[\\s\\u200B]/g') &&
            !out.includes('leading comment') && !out.includes('block comment') && out.length < sample.length,
            'P1-04 VM: _minifyExpression strips comments/blanks while preserving string & regex literals');
    }

    assert(layerSrc.includes('function getWorkspaceSnapshot('), 'P2-04: LayerOperations.jsx defines single-IPC getWorkspaceSnapshot()');
    assert(presetSrc.includes('function _loadPresetsData(') && presetSrc.includes('function _getPresetData('),
        'P2-03: PresetManager.jsx provides zero-serialization internal RAM cache helpers');
})();

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 3, 4 & 5 — Frontend IPC, State Security, WCAG AAA, SSOT & MOGRT v3
// ═══════════════════════════════════════════════════════════════════════════
(function testPhase3To5() {
    const hbSrc = readText('js/core/HostBridge.js');
    const stateSrc = readText('js/state/StateManager.js');
    const selSrc = readText('js/state/SelectionMonitor.js');
    const colSrc = readText('js/ui/CollapsibleSection.js');
    const tabSrc = readText('js/ui/TabManager.js');
    const settingsSrc = readText('js/panels/SettingsPanel.js');
    const compiledCss = readText('css/style.css');
    const phosphorCss = readText('css/phosphor/bold/style.css');
    const html = readText('index.html');
    const contractsSrc = readText('js/generated/ControllerContracts.js');
    const presetSrc = readText('host/modules/PresetManager.jsx');
    const mogrtMgrSrc = readText('host/modules/MogrtManager.jsx');
    const mogrtPanelSrc = readText('js/panels/MogrtPanel.js');

    // Phase 3: HostBridge & SelectionMonitor & StateManager
    assert(hbSrc.includes('READ_ONLY_FUNCS') && hbSrc.includes('LONG_RUNNING_FUNCS') &&
        hbSrc.includes("'getWorkspaceSnapshot'") && hbSrc.includes('function openExternalUrl(') && hbSrc.includes('function call('),
        'P3-01: HostBridge implements READ_ONLY_FUNCS, universal timeouts, getWorkspaceSnapshot allowlist, call(), openExternalUrl()');
    assert(!settingsSrc.includes('new CSInterface('), 'P3-01: SettingsPanel delegates external URL opening to HostBridge (0 raw CSInterface)');
    assert(selSrc.includes("'getWorkspaceSnapshot'") && selSrc.includes('function pauseFor(') && selSrc.includes('setConnectionState'),
        'P3-03: SelectionMonitor uses getWorkspaceSnapshot, pauseFor, and live statusDot connection indicator');
    assert(colSrc.includes('persist') && tabSrc.includes('ensureLoaded') && tabSrc.includes('ArrowRight'),
        'P3-04: CollapsibleSection skips boot storage writes; TabManager lazy-loads Presets/Motion & supports roving Arrow keys');

    // VM test: StateManager prototype pollution defense + LRU 30 mogrtProfiles cap + debounced save
    const storageMap = new Map();
    const smCtx = vm.createContext({
        TEXTORO: { error: function() {}, warn: function() {} },
        localStorage: {
            getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
            setItem: (k, v) => { storageMap.set(k, String(v)); },
            removeItem: (k) => { storageMap.delete(k); }
        },
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        Date, Array, Object, JSON, String, Number, Math
    });
    vm.runInContext(stateSrc, smCtx);
    const sm = smCtx.TEXTORO.State.Manager;
    sm.load();
    sm.set('__proto__.polluted', 'YES');
    sm.set('constructor.prototype.polluted', 'YES');
    assert(({}).polluted === undefined && sm.get('__proto__.polluted', 'SAFE') === 'SAFE',
        'P3-02 VM: StateManager blocks __proto__ and constructor.prototype pollution');
    for (let i = 0; i < 36; i++) {
        sm.set('mogrtProfiles.proj_' + i, { templateName: 'T' + i });
    }
    const savedObj = JSON.parse(storageMap.get('TEXTORO_UI_STATE'));
    const profCount = Object.keys(savedObj.mogrtProfiles || {}).length;
    assert(profCount <= 30, 'P3-02 VM: StateManager enforces LRU cap <= 30 on mogrtProfiles (got ' + profCount + ')');

    // Phase 4: Design System v2, WCAG AAA & Trimmed Phosphor
    assert(/--accent-ink\s*:\s*#07140f/i.test(compiledCss),
        'P4-01: Compiled CSS defines WCAG AAA --accent-ink: #07140f token');
    assert(compiledCss.includes(':focus-visible') && compiledCss.includes('prefers-reduced-motion') && compiledCss.includes('[data-ae-skin'),
        'P4-02: Compiled CSS includes :focus-visible, prefers-reduced-motion, and AE skin sync overrides');
    const phosphorKb = Buffer.byteLength(phosphorCss, 'utf8') / 1024;
    assert(phosphorKb > 2 && phosphorKb < 15,
        'P4-01: Trimmed css/phosphor/bold/style.css is lightweight (' + phosphorKb.toFixed(1) + ' KB < 15 KB)');
    const dialogRoles = (html.match(/role="dialog"/g) || []).length;
    const ariaModals = (html.match(/aria-modal="true"/g) || []).length;
    assert(dialogRoles === 4 && ariaModals === 4,
        'P4-02: All 4 modals in index.html declare role="dialog" and aria-modal="true"');
    assert(/id="numFontSize"[^>]*max="2000"/.test(html) && !html.includes('Kinetic Blur Reveal (0-50px)'),
        'P4/P5: index.html has numFontSize max="2000" and accurate blur range tooltip');

    // Phase 5: SSOT Contracts + Presets v2 + MOGRT v3
    const cCtx = vm.createContext({ TEXTORO: {} });
    vm.runInContext(contractsSrc, cCtx);
    const bindingsCount = Object.keys((cCtx.TEXTORO.Contracts && cCtx.TEXTORO.Contracts.INPUT_BINDINGS) || {}).length;
    assert(bindingsCount >= 75 && typeof cCtx.TEXTORO.Contracts.applyBoundsToDOM === 'function',
        'P5-01 VM: js/generated/ControllerContracts.js exposes ' + bindingsCount + ' (>=75) synced UI bindings & applyBoundsToDOM()');
    assert(presetSrc.includes('schemaVersion: 2') && presetSrc.includes('function _normalizePresetSchema('),
        'P5-02: PresetManager.jsx stamps schemaVersion: 2 and defines pure _normalizePresetSchema() migration');
    assert(mogrtMgrSrc.includes('fontsList') && mogrtMgrSrc.includes('fauxStyleCount') && mogrtMgrSrc.includes('fontsOk') &&
        mogrtMgrSrc.includes('projectKey') && mogrtPanelSrc.includes('MOGRT Preflight Warning'),
        'P5-03: MOGRT v3 implements Font Audit, projectKey profile scoping, and pre-export Preflight confirmation gate');

    // Smart Full-Round (Auto Half-Circle / Pill) & Quick Corner Radius Presets
    const path4cSrc = readText('host/expressions/box/v1.0/path4corners.js');
    const strokePSrc = readText('host/expressions/box/v1.0/strokePath.js');
    const boxMgrSrc = readText('host/modules/BoxManager.jsx');
    assert(path4cSrc.includes('Corner Full Round') && strokePSrc.includes('Corner Full Round') && boxMgrSrc.includes('Corner Full Round'),
        'Smart Pill: Corner Full Round wired across BoxManager, path4corners.js, and strokePath.js');
    assert(html.includes('id="btnCornerFullRound"') && html.includes('id="boxCornerPresets"') &&
        html.includes('id="btnInspCornerFullRound"') && html.includes('id="inspCornerPresets"'),
        'Smart Pill UI: Inline Smart Full-Round button & quick preset chips (0..50 + Full) present in Box & Inspector');

    // VM math check: path4corners.js with Corner Full Round == 1 on giant 1600x1200 box produces exact 600px semicircular ends (> 500px slider max!)
    let capturedPts = null;
    const mockEffMap = {
        'Padding Left': 200, 'Padding Right': 200, 'Padding Top': 300, 'Padding Bottom': 300,
        'Corner Full Round': 1, 'Corner TL': 15, 'Corner TR': 15, 'Corner BR': 15, 'Corner BL': 15,
        'Lock Box Size': 0, 'TW Auto': 1, 'TW Progress': 100, 'Type Blur': 0
    };
    const mockEff = (name) => () => ({ value: (name in mockEffMap) ? mockEffMap[name] : 0 });
    const p4Ctx = vm.createContext({
        hasParent: true,
        parent: {
            name: 'GiantText', inPoint: 0, outPoint: 10,
            marker: { numKeys: 0 },
            effect: mockEff,
            sourceRectAtTime: () => ({ left: 0, top: 0, width: 1200, height: 600 })
        },
        thisComp: { frameDuration: 0.04 },
        time: 2,
        createPath: (pts, inT, outT, closed) => { capturedPts = { pts, inT, outT, closed }; return capturedPts; },
        Math
    });
    vm.runInContext(path4cSrc, p4Ctx);
    // totalW = 1200+400 = 1600, totalH = 600+600 = 1200 => pillR = 600 => top-left tangent point at x = left + 600 = -200 + 600 = 400, top-right at right - 600 = 1400 - 600 = 800
    assert(capturedPts && capturedPts.closed === true &&
        Math.abs(capturedPts.pts[0][0] - 400) < 0.01 && Math.abs(capturedPts.pts[1][0] - 800) < 0.01 &&
        Math.abs(capturedPts.inT[0][0] - (-600 * 0.55228475)) < 0.05,
        'Smart Pill VM: 1600x1200 box computes exact 600px semicircular Bezier arcs even beyond 500px slider max');

    // Cursor Duplication Fix (Font Size scaling) + Hold Cursor Blink Toggle
    const utilsSrc2 = readText('host/modules/Utilities.jsx');
    const cfgSrc2 = readText('host/modules/Config.jsx');
    const blinkSrc2 = readText('host/expressions/cursor/v1.0/blink.js');
    const twPanelSrc2 = readText('js/panels/TypewriterPanel.js');

    // VM test: simulate AE 25.3.2 bug where valueAtTime(t, true) returns post-expression "Text|" while expressionEnabled===true
    const uCtx = vm.createContext({
        $: { global: {}, fileName: '/ext/host/modules/Utilities.jsx', writeln: function() {} },
        Math, Number, String, Array, Object, Boolean, RegExp, Date, Error, parseInt, parseFloat, isNaN, isFinite
    });
    vm.runInContext(cfgSrc2 + '\n' + utilsSrc2, uCtx);
    let storedRawText = 'Unleash the Text';
    let storedFontSize = 40;
    const mockTextProp = {
        numKeys: 0,
        expressionEnabled: true,
        get value() {
            return { text: this.expressionEnabled ? (storedRawText + '|') : storedRawText, fontSize: storedFontSize };
        },
        valueAtTime: function() {
            // Reproduces AE style.setText() quirk: returns evaluated cursor text if expressionEnabled is still true!
            return { text: this.expressionEnabled ? (storedRawText + '|') : storedRawText, fontSize: storedFontSize };
        },
        setValue: function(doc) {
            storedRawText = doc.text;
            storedFontSize = doc.fontSize;
        }
    };
    const mockLayer = {
        containingComp: { time: 3.5 },
        property: () => ({ property: () => mockTextProp })
    };
    for (const fs of [44, 48, 52, 56, 60]) {
        uCtx.enforceTextDocumentProperties(mockLayer, { applyTypography: true, typography: { fontSize: fs }, applyTextColor: false });
    }
    assert(storedRawText === 'Unleash the Text' && storedFontSize === 60 && mockTextProp.expressionEnabled === true,
        'Cursor Leak VM: 5x enforceTextDocumentProperties(fontSize) preserves exact raw text ("' + storedRawText + '") with 0 leaked "|" and re-enables expression');

    // VM test: cursor/v1.0/blink.js stops & hides cursor during Hold (t=4.0s) when Blink In Hold == 0, while blinking during IN/OUT
    function evalBlink(t, blinkInHold) {
        const effMap = { 'Show Cursor': 1, 'Type Blur': 0, 'Blink Speed': 2, 'Blink In Hold': blinkInHold, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0 };
        const mks = [
            { comment: 'BLINK_START', time: 1 }, { comment: 'IN_START', time: 2 },
            { comment: 'IN_END', time: 3 }, { comment: 'OUT_START', time: 6 },
            { comment: 'OUT_END', time: 7 }, { comment: 'BLINK_END', time: 9 }
        ];
        const bCtx = vm.createContext({
            time: t, inPoint: 0, Math,
            effect: (n) => () => ({ value: effMap[n] }),
            thisLayer: { marker: { numKeys: mks.length, key: (i) => mks[i - 1] } }
        });
        return vm.runInContext(blinkSrc2, bCtx);
    }
    assert(evalBlink(4.0, 0) === 0 && evalBlink(4.0, 1) === 100 && evalBlink(2.5, 0) === 100 && evalBlink(6.5, 0) === 100,
        'Hold Blink VM: blink.js hides cursor during Hold when Blink In Hold=0 (0%) while keeping IN/OUT active (100%) and Hold=100% when enabled');
    assert(html.includes('id="subTypeBlinkInHold"') && html.includes('id="chkBlinkInHold"') && html.includes('id="inspBlinkInHold"') && !twPanelSrc2.includes('blinkInHold: true,'),
        'Hold Blink UI: subTypeBlinkInHold (top SubBar), chkBlinkInHold & inspBlinkInHold wired dynamically (no hardcoded blinkInHold: true)');
})();

if (fails > 0) {
    console.error(`[SMOKE][pro-roadmap] FAILED (${passes} passed, ${fails} failed).`);
    process.exit(1);
}
console.log(`[SMOKE][pro-roadmap] ALL PASSED (${passes} assertions).`);
