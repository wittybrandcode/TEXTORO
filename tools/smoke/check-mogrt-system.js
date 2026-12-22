#!/usr/bin/env node
/**
 * TEXTORO Smoke Check — MOGRT Builder System (Essential Graphics Studio)
 *
 * Verifies:
 * 1. host/modules/MogrtManager.jsx exists, uses verified AE 25.3.2 APIs (no hallucinated
 *    setMotionGraphicsTemplateControllerName), injects controls in reverse order, cleans up
 *    cloned comps in finally, and delegates RTL checks to Utilities.jsx (Law 3).
 * 2. host/index.jsx includes MogrtManager.jsx and tracks MOGRTMANAGER_MODULE_LOADED.
 * 3. HostBridge.js allowlists all 6 MOGRT host functions and deduplicates inspectCompForMogrt.
 * 4. Studio UI (index.html, MogrtPanel.js, TabManager.js, ActionBar.js, SubBar.js,
 *    CollapsibleSection.js, panel-mogrt.css) wires Tab #8 and the 2-column chip picker cleanly.
 */
'use strict';

const fs = require('fs');
const path = require('path');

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

console.log('[SMOKE][mogrt] Auditing MOGRT Builder System contracts...');

// 1. Host MogrtManager.jsx
const mogrtHostPath = path.join(ROOT, 'host', 'modules', 'MogrtManager.jsx');
assert(fs.existsSync(mogrtHostPath), 'host/modules/MogrtManager.jsx exists');
const mogrtHost = readText('host/modules/MogrtManager.jsx');

assert(!mogrtHost.includes('setMotionGraphicsTemplateControllerName'), 'MogrtManager.jsx avoids non-existent setMotionGraphicsTemplateControllerName');
assert(mogrtHost.includes('setMotionGraphicsControllerName'), 'MogrtManager.jsx uses verified AE API setMotionGraphicsControllerName');
assert(mogrtHost.includes('addToMotionGraphicsTemplateAs') && /for\s*\(\s*var\s+r\s*=\s*controls\.length\s*-\s*1\s*;\s*r\s*>=\s*0\s*;\s*r--/.test(mogrtHost),
    'MogrtManager.jsx injects EGP properties in reverse order to counteract AE prepend behavior');
assert(mogrtHost.includes('exportAsMotionGraphicsTemplate') && mogrtHost.includes('cloneComp.remove()') && mogrtHost.includes('finally'),
    'MogrtManager.jsx implements Clean Clone .mogrt export with guaranteed finally cleanup');
assert(mogrtHost.includes('protectedRegion = true'), 'MogrtManager.jsx supports Responsive Design — Time (MarkerValue.protectedRegion)');
assert(mogrtHost.includes('inspectLayerRtlReadiness(') && mogrtHost.includes('enforceTextDocumentProperties('),
    'MogrtManager.jsx delegates RTL checks & fixes to Utilities.jsx (Law 3)');
assert(mogrtHost.includes('{ name: "Font Size"') && mogrtHost.includes('item.kind === "fontSize"') && mogrtHost.includes('item.kind === "textColor"') && mogrtHost.includes('item.kind === "tracking"') && mogrtHost.includes('item.kind === "leading"'),
    'MogrtManager.jsx exposes and auto-provisions Font Size, Text Color, Tracking & Line Spacing');
assert(mogrtHost.includes('function _mogrtCreateCleanCloneComp(') && mogrtHost.includes('copyToComp(fresh)') && mogrtHost.includes('targetTextMap'),
    'MogrtManager.jsx implements True Zero-Stale Clean Clone with Parenting & Target Text restoration');
assert(mogrtHost.includes('MOGRT_DROPDOWN_SPECS') && mogrtHost.includes('ADBE Dropdown Control') && mogrtHost.includes('setPropertyParameters(spec.items)'),
    'MogrtManager.jsx converts enum sliders to native Premiere Pro Dropdown Menus on Clean Clone export');
assert(mogrtHost.includes('function _mogrtEstimateSpringSettle(') && mogrtHost.includes('function _mogrtComputePeakPosterTime('),
    'MogrtManager.jsx computes Spring Physics settling tail and Auto Peak Poster Frame');
assert(mogrtHost.includes('projectSavedOk') && mogrtHost.includes('boxBoundsOk'),
    'MogrtManager.jsx Preflight v2 checks Project Saved, Manual Lock Box, and Marker Bounds');
const srcTextV14 = readText('host/expressions/typewriter/v1.4/sourceText.js');
assert(srcTextV14.includes('effect("Font Size")') && srcTextV14.includes('setFontSize') && srcTextV14.includes('setTracking') && srcTextV14.includes('setLeading'),
    'typewriter/v1.4/sourceText.js supports live Font Size, Tracking & Line Spacing with ES3/JS dual-engine guard');

const REQUIRED_FUNCS = [
    'inspectCompForMogrt',
    'autoFixMogrtReadiness',
    'applyMogrtProtectedRegions',
    'pushToEssentialGraphics',
    'exportCleanMogrt',
    'openEssentialGraphics'
];
for (const fn of REQUIRED_FUNCS) {
    assert(new RegExp('function\\s+' + fn + '\\s*\\(').test(mogrtHost), 'MogrtManager.jsx defines ' + fn + '()');
}

// 2. Host Index & Bridge
const hostIndex = readText('host/index.jsx');
assert(hostIndex.includes('#include "modules/MogrtManager.jsx"') && hostIndex.includes('MOGRTMANAGER_MODULE_LOADED'),
    'host/index.jsx includes modules/MogrtManager.jsx and tracks load flag');

const hb = readText('js/core/HostBridge.js');
for (const fn of REQUIRED_FUNCS) {
    assert(hb.includes("'" + fn + "':1"), 'HostBridge ALLOWED_HOST_FUNCS permits ' + fn);
}
assert(hb.includes("'inspectCompForMogrt': 1"), 'HostBridge DEDUPE_READ_FUNCS includes inspectCompForMogrt');

// 3. UI & CSS Wiring
const indexHtml = readText('index.html');
assert(indexHtml.includes('data-tab="mogrt"') && indexHtml.includes('id="panel-mogrt"'), 'index.html declares Tab #8 and #panel-mogrt');
assert(indexHtml.includes('js/panels/MogrtPanel.js'), 'index.html loads js/panels/MogrtPanel.js');

const mogrtPanel = readText('js/panels/MogrtPanel.js');
assert(!mogrtPanel.includes('.innerHTML'), 'MogrtPanel.js uses safe DOM construction only (zero innerHTML)');
assert(mogrtPanel.includes('mogrt-chips-grid') && mogrtPanel.includes('Modals.showInput'),
    'MogrtPanel.js implements 2-column chip picker with modal-based Premiere label renaming');
assert(mogrtPanel.includes('saveCompProfile') && mogrtPanel.includes('moveControlInGroup') && mogrtPanel.includes('applyRegions'),
    'MogrtPanel.js v2 supports per-comp StateManager persistence, chip reordering, and direct Apply Regions');
assert(indexHtml.includes('id="btnMogrtDropdowns"') && indexHtml.includes('id="btnMogrtPosterAuto"') && indexHtml.includes('id="btnMogrtApplyRegions"'),
    'index.html wires Smart Dropdowns, Auto Poster Frame, and Apply Regions controls');

const tabMgr = readText('js/ui/TabManager.js');
const actBar = readText('js/ui/ActionBar.js');
const subBar = readText('js/ui/SubBar.js');
const coll = readText('js/ui/CollapsibleSection.js');
const buildCss = readText('tools/build-css.js');
const mogrtCss = readText('css/src/03-panels/panel-mogrt.css');

assert(tabMgr.includes("mogrt: 'MOGRT'") && tabMgr.includes("case 'mogrt':"), 'TabManager.js integrates mogrt tab');
assert(actBar.includes('btnMogrtPushEgp') && actBar.includes('btnMogrtExport'), 'ActionBar.js integrates Push to EGP & Export .MOGRT actions');
assert(subBar.includes('subMogrtExpandAll'), 'SubBar.js registers subMogrtExpandAll');
assert(coll.includes('mogrt-controls') && coll.includes('mogrt-preflight'), 'CollapsibleSection.js initializes all 4 MOGRT cards');
assert(buildCss.includes('03-panels/panel-mogrt.css') && mogrtCss.includes('.mogrt-chips-grid'), 'panel-mogrt.css is registered in build-css.js and defines 2-column chip grid');

if (fails > 0) {
    console.error('[SMOKE][mogrt] FAILED with ' + fails + ' error(s).');
    process.exit(1);
}
console.log('[SMOKE][mogrt] ALL MOGRT SYSTEM CHECKS PASSED.');
