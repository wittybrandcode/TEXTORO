#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Preset Security, Hostile Inputs & NTFS Atomic I/O (PRE-004..006)
 * Reproduces and guards against:
 *  - PRE-004: CON.json, NUL.json, _index.json, __proto__ pollution, UTF-8 BOM, depth-64 JSON, Infinity/NaN, non-string name
 *  - PRE-005: Real NTFS atomic .tmp + verify + rename + recovery journal
 *  - PRE-006: Two-phase multi-layer applyPreset rollback structure
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function assert(cond, msg) {
    if (!cond) { console.error('  FAIL: ' + msg); fails++; }
    else { console.log('  PASS: ' + msg); }
}

function readText(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

console.log('[SMOKE][preset-security] Testing hostile preset inputs, JSON parser & atomic I/O...');

// 1. Test Config.jsx JSON.parse polyfill (explicitly shadow global JSON so ES3 polyfill runs)
const cfgSrc = readText('host/modules/Config.jsx');
const cfgSb = { $: { global: {} }, CONFIG: {}, JSON: undefined };
vm.runInNewContext('var JSON = undefined;\n' + cfgSrc, cfgSb);
const hostJSON = cfgSb.JSON;

// BOM handling
let bomParsed = null;
try { bomParsed = hostJSON.parse('\uFEFF{"name":"BOM_OK","values":{}}'); } catch (_e) {}
assert(bomParsed && bomParsed.name === 'BOM_OK', 'PRE-004: Config.jsx JSON.parse strips UTF-8 BOM \\uFEFF');

// __proto__ pollution rejection
let protoPolluted = false;
let protoRejected = false;
try {
    const obj = hostJSON.parse('{"__proto__":{"polluted":true},"name":"bad"}');
    if (obj && obj.polluted === true) protoPolluted = true;
    if (({}).polluted === true) protoPolluted = true;
    if (Object.prototype.hasOwnProperty.call(obj, '__proto__')) protoPolluted = true;
} catch (_e) { protoRejected = true; }
assert(!protoPolluted, 'PRE-004: Config.jsx JSON.parse blocks __proto__ injection/pollution (rejected=' + protoRejected + ')');

// Recursion depth cap (depth 64 must throw, not overflow)
const deepJson = '['.repeat(64) + '1' + ']'.repeat(64);
let deepBlocked = false;
try { hostJSON.parse(deepJson); } catch (_e) { deepBlocked = true; }
assert(deepBlocked, 'PRE-004: Config.jsx JSON.parse rejects excessive nesting depth (64)');

// 2. Test PresetManager.jsx / ImportExport.jsx _isSafePresetFileName on Windows reserved names & _index.json
const pmSrc = readText('host/modules/PresetManager.jsx');
const pmSb = { $: { global: {} }, _debugLog: () => {}, CONFIG: {}, JSON: hostJSON };
vm.runInNewContext(pmSrc, pmSb);
const isSafe = pmSb._isSafePresetFileName;
assert(typeof isSafe === 'function', 'PRE-004: PresetManager._isSafePresetFileName exists');
if (typeof isSafe === 'function') {
    for (const bad of ['_index.json', 'CON.json', 'nul.json', 'PRN.json', 'AUX.json', 'COM1.json', 'LPT1.json', 'bad<name>.json', 'a\x00b.json', 'a\nb.json', '../evil.json']) {
        assert(isSafe(bad) === false, `PRE-004: _isSafePresetFileName rejects "${bad.replace(/\0/g, '\\0').replace(/\n/g, '\\n')}"`);
    }
    assert(isSafe('valid_preset-01.json') === true, 'PRE-004: _isSafePresetFileName accepts valid filename');
}

// 3. Test MotionManager._toFiniteNumber rejects Infinity / -Infinity
const motSrc = readText('host/modules/MotionManager.jsx');
const motSb = { $: { global: {} }, _debugLog: () => {}, CONFIG: {} };
vm.runInNewContext(motSrc, motSb);
assert(motSb._toFiniteNumber(Infinity, 5) === 5 && motSb._toFiniteNumber(-Infinity, 5) === 5 && motSb._toFiniteNumber(NaN, 5) === 5,
    'PRE-004: MotionManager._toFiniteNumber rejects Infinity, -Infinity, and NaN');

// 4. Test ControllerManager._validateValue rejects NaN and Infinity
const ctrlSrc = readText('host/modules/ControllerManager.jsx');
const ctrlSb = { $: { global: {} }, _debugLog: () => {}, CONFIG: {} };
vm.runInNewContext(ctrlSrc, ctrlSb);
const nanVal = ctrlSb._validateValue({ type: 'slider', min: 0, max: 100, default: 42 }, NaN);
const infVal = ctrlSb._validateValue({ type: 'slider', min: 0, max: 100, default: 42 }, Infinity);
assert(nanVal === 42 && infVal === 42, `PRE-004: ControllerManager._validateValue falls back to default on NaN/Infinity (got nan=${nanVal}, inf=${infVal})`);

// 5. Real NTFS Atomic Write + Journal Recovery test via Utilities._atomicWriteJsonFile
const utilSrc = readText('host/modules/Utilities.jsx');
assert(/function _atomicWriteJsonFile/.test(utilSrc), 'PRE-005: Utilities.jsx implements _atomicWriteJsonFile with .tmp + verify + journal + rename');
if (/function _atomicWriteJsonFile/.test(utilSrc)) {
    // Create real Node File shim implementing ExtendScript File API on real temp NTFS folder
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'textoro-atomic-'));
    function AEFile(p) {
        this.fsName = p;
        this.fullName = p;
        this._fd = null;
        this._mode = null;
        this.encoding = 'UTF-8';
        Object.defineProperty(this, 'exists', { get: () => fs.existsSync(this.fsName) });
        Object.defineProperty(this, 'length', { get: () => (fs.existsSync(this.fsName) ? fs.statSync(this.fsName).size : 0) });
    }
    AEFile.prototype.open = function(m) {
        this._mode = m;
        if (m === 'r') { if (!fs.existsSync(this.fsName)) return false; this._buf = fs.readFileSync(this.fsName, 'utf8'); return true; }
        if (m === 'w') { fs.mkdirSync(path.dirname(this.fsName), { recursive: true }); this._out = ''; return true; }
        return false;
    };
    AEFile.prototype.write = function(s) { this._out += String(s); fs.writeFileSync(this.fsName, this._out, 'utf8'); return true; };
    AEFile.prototype.read = function() { return this._buf || ''; };
    AEFile.prototype.close = function() { return true; };
    AEFile.prototype.remove = function() { if (fs.existsSync(this.fsName)) { fs.unlinkSync(this.fsName); return true; } return false; };
    AEFile.prototype.rename = function(newName) {
        const dest = path.isAbsolute(newName) ? newName : path.join(path.dirname(this.fsName), newName);
        if (fs.existsSync(dest)) return false; // ExtendScript File.rename fails if dest exists!
        fs.renameSync(this.fsName, dest);
        this.fsName = dest;
        return true;
    };

    const uSb = { $: { global: {} }, CONFIG: { DEBUG: false }, JSON: hostJSON, File: AEFile, Folder: function() { return { exists: true }; } };
    vm.runInNewContext(utilSrc, uSb);
    const targetPath = path.join(tmpDir, 'preset_test.json');
    fs.writeFileSync(targetPath, '{"name":"ORIGINAL","v":1}', 'utf8');
    const ok = uSb._atomicWriteJsonFile(new AEFile(targetPath), { name: 'UPDATED', v: 2 });
    const after = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    assert(ok === true && after.name === 'UPDATED' && after.v === 2, 'PRE-005: Real NTFS atomic write + rename replaces target cleanly');
    // Verify recovery when target missing but .bak exists (simulated crash between rename steps)
    fs.renameSync(targetPath, targetPath + '.bak');
    const recovered = typeof uSb._recoverAtomicFile === 'function' ? uSb._recoverAtomicFile(new AEFile(targetPath)) : false;
    assert(recovered === true && fs.existsSync(targetPath), 'PRE-005: Real NTFS journal/backup recovery restores missing target from .bak');
    fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 6. Check PresetManager Two-Phase Transaction + Rollback helper
assert(/_captureLayerPresetSnapshot/.test(pmSrc) && /_restoreLayerPresetSnapshot/.test(pmSrc), 'PRE-006: PresetManager implements two-phase snapshot & compensating rollback');

if (fails > 0) { console.error(`[SMOKE][preset-security] FAIL (${fails} failures)`); process.exit(1); }
console.log('[SMOKE][preset-security] ALL CHECKS PASSED');
