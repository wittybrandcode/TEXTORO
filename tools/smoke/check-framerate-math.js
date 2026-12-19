#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Exact Frame-Rate Math & Marker Lattice (TIME-001..004)
 * Reproduces and guards against:
 *  - TIME-001: Math.round(fps) causing +1 frame slip at frame 500 on 23.976 / 29.97 / 59.94 fps
 *  - TIME-002: Centisecond rounding (0.01s) pushing valid adjacent 59.94/29.97 markers off-grid
 *  - TIME-003: Hardcoded GAP=0.04s < 1 frame at 23.976 fps allowing same-frame marker collisions
 *  - TIME-004: Negative inPoint / pre-inPoint cursor blink freeze
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
let fails = 0;

function assert(cond, msg) {
    if (!cond) { console.error('  FAIL: ' + msg); fails++; }
    else { console.log('  PASS: ' + msg); }
}

console.log('[SMOKE][time] Verifying Exact Frame-Rate Mathematics & Marker Lattice...');

// Load TimeUtils.js in clean browser-like sandbox
const sb = { window: {}, TEXTORO: { State: { get: () => null }, log: () => {} } };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'time', 'TimeUtils.js'), 'utf8'), sb);
const T = sb.TEXTORO.Time;

const rates = [
    { name: '23.976', fd: 1001 / 24000, fps: 24000 / 1001 },
    { name: '29.97',  fd: 1001 / 30000, fps: 30000 / 1001 },
    { name: '59.94',  fd: 1001 / 60000, fps: 60000 / 1001 },
    { name: '24',     fd: 1 / 24,       fps: 24 },
    { name: '25',     fd: 1 / 25,       fps: 25 },
    { name: '30',     fd: 1 / 30,       fps: 30 },
    { name: '60',     fd: 1 / 60,       fps: 60 },
    { name: '18.5-nonstd', fd: 1 / 18.5, fps: 18.5 }
];

for (const r of rates) {
    if (typeof T.setCompTiming === 'function') {
        T.setCompTiming({ frameDuration: r.fd, fps: r.fps });
    } else {
        T.setFPS(r.fps);
    }

    // Check frame index accuracy across k in [-100, 0, 1, 500, 1000, 5000]
    let driftOk = true;
    for (const k of [0, 1, 2, 500, 1000, 5000]) {
        const sec = k * r.fd;
        const idx = typeof T.secondsToFrame === 'function' ? T.secondsToFrame(sec) : Math.round(sec * T.getFPS());
        if (idx !== k) driftOk = false;
        const back = typeof T.frameToSeconds === 'function' ? T.frameToSeconds(k) : (k / T.getFPS());
        if (Math.abs(back - sec) > 1e-9) driftOk = false;
    }
    assert(driftOk, `TIME-001: Zero frame drift across k=[0..5000] at ${r.name} fps`);

    // 120 sequential +1 frame nudges must land on exact frame 120
    let cur = 0;
    for (let i = 0; i < 120; i++) {
        cur = typeof T.addFrames === 'function' ? T.addFrames(cur, 1) : (cur + 1 / T.getFPS());
    }
    assert(Math.abs(cur - 120 * r.fd) < 1e-9, `TIME-001: 120x +1 frame nudges exact at ${r.name} fps (err=${Math.abs(cur - 120 * r.fd).toExponential(2)}s)`);

    // Adjacent frames (k=1, k=2) must survive enforceMarkerGap WITHOUT being pushed off-grid!
    const f1 = 1 * r.fd;
    const f2 = 2 * r.fd;
    const inputs = [{ value: f1 }, { value: f2 }];
    if (typeof T.enforceMarkerGap === 'function') {
        T.enforceMarkerGap(inputs);
    }
    assert(Math.abs(Number(inputs[0].value) - f1) < 1e-6 && Math.abs(Number(inputs[1].value) - f2) < 1e-6,
        `TIME-002/003: Adjacent frames k=1,2 stay on-grid after enforceMarkerGap at ${r.name} fps (got [${inputs[0].value}, ${inputs[1].value}] vs [${f1.toFixed(6)}, ${f2.toFixed(6)}])`);

    // Same-frame collision MUST separate by >= 1 frame
    const minGap = typeof T.getMinMarkerGap === 'function' ? T.getMinMarkerGap() : 0;
    assert(minGap >= r.fd - 1e-9, `TIME-003: getMinMarkerGap (${minGap.toFixed(6)}s) >= frameDuration (${r.fd.toFixed(6)}s) at ${r.name} fps`);

    // Bijective s:ff round-trip across positive, negative, and NTSC minute boundaries
    const testFrames = [-500, -30, -1, 0, 1, 23, 24, 29, 30, 59, 60, 1797, 1798, 1799, 1800, 3596, 17982, 18000, 29970, 30000];
    let sffOk = true;
    for (const k of testFrames) {
        const sff = T.fromSeconds(T.frameToSeconds(k));
        const backSec = T.toSeconds(sff);
        const backK = T.secondsToFrame(backSec);
        if (backK !== k) { sffOk = false; break; }
    }
    assert(sffOk, `TIME-005: fromSeconds()/toSeconds() exact bijective frame round-trip across [-500..30000] at ${r.name} fps`);
}

// Detailed NTSC NDF / SMPTE 12M Drop-Frame / addSecond consistency tests
T.setCompTiming({ frameDuration: 1001 / 24000, fps: 24000 / 1001 });
assert(T.fromSeconds(T.frameToSeconds(24)) === '1:00' && T.formatTimecodeNDF(T.frameToSeconds(1440)) === '0:01:00:00',
    'TIME-005: 23.976 NDF boundaries (k=24 -> 1:00, k=1440 -> 0:01:00:00)');
assert(Math.abs(T.toSeconds('1:00') - 1.001) < 1e-9, 'TIME-005: 23.976 NDF toSeconds("1:00") === 1.001s exact');

T.setCompTiming({ frameDuration: 1001 / 30000, fps: 30000 / 1001 });
assert(T.fromSeconds(T.frameToSeconds(30)) === '1:00' && Math.abs(T.toSeconds('1:00') - 1.001) < 1e-9,
    'TIME-005: 29.97 NDF k=30 <-> "1:00" === 1.001s');
assert(T.fromSecondsDropFrame(T.frameToSeconds(1799)) === '0:00:59;29',
    'TIME-005: 29.97 DF k=1799 === 0:00:59;29');
assert(T.fromSecondsDropFrame(T.frameToSeconds(1800)) === '0:01:00;02',
    'TIME-005: 29.97 DF k=1800 === 0:01:00;02 (drops 00,01 at min 1)');
assert(T.fromSecondsDropFrame(T.frameToSeconds(17982)) === '0:10:00;00',
    'TIME-005: 29.97 DF k=17982 === 0:10:00;00 (no drop at min 10)');
assert(T.secondsToFrame(T.toSeconds('0:01:00;02')) === 1800 && T.secondsToFrame(T.toSeconds('0:10:00;00')) === 17982,
    'TIME-005: 29.97 DF toSeconds(";") parses exact frame indices (1800, 17982)');
// addSecond consistency: 600x addSecond(t, 1) MUST equal addSecond("0:00", 600) with zero drift
let stepped600 = '0:00';
for (let si = 0; si < 600; si++) stepped600 = T.addSecond(stepped600, 1);
assert(stepped600 === '600:00' && T.addSecond('0:00', 600) === '600:00',
    `TIME-005: 29.97 addSecond consistency (600x1="${stepped600}", 1x600="${T.addSecond('0:00', 600)}")`);
// Wall-clock 600.0s vs NDF 600:00 (600.6s) explicit distinction
assert(T.secondsToFrame(T.toSeconds('600')) === 17982 && T.fromSeconds(600.0) === '599:12' && T.fromSecondsDropFrame(600.0) === '0:10:00;00',
    'TIME-005: 29.97 wall-clock 600.0s = k=17982 = 599:12 NDF = 0:10:00;00 DF');

T.setCompTiming({ frameDuration: 1001 / 60000, fps: 60000 / 1001 });
assert(T.fromSecondsDropFrame(T.frameToSeconds(3599)) === '0:00:59;59' && T.fromSecondsDropFrame(T.frameToSeconds(3600)) === '0:01:00;04' && T.fromSecondsDropFrame(T.frameToSeconds(35964)) === '0:10:00;00',
    'TIME-005: 59.94 DF k=3599 === 0:00:59;59, k=3600 === 0:01:00;04 (drops 00..03), k=35964 === 0:10:00;00');
assert(T.secondsToFrame(T.toSeconds('0:01:00;04')) === 3600 && T.secondsToFrame(T.toSeconds('0:10:00;00')) === 35964,
    'TIME-005: 59.94 DF toSeconds(";") parses exact frame indices (3600, 35964)');

// Check Host has NO hardcoded GAP = 0.04 or centisecond rounding in InspectorManager
const utilSrc = fs.readFileSync(path.join(ROOT, 'host', 'modules', 'Utilities.jsx'), 'utf8');
const inspSrc = fs.readFileSync(path.join(ROOT, 'host', 'modules', 'InspectorManager.jsx'), 'utf8');
assert(/function txGetCompFrameStep/.test(utilSrc), 'TIME-003: Utilities.jsx exports txGetCompFrameStep(comp)');
assert(!/\bvar\s+GAP\s*=\s*0\.04\b/.test(utilSrc), 'TIME-003: Utilities.jsx removed hardcoded GAP = 0.04 (< 1f at 23.976)');
assert(!/Math\.round\([^)]*\*\s*100\)\s*\/\s*100/.test(inspSrc), 'TIME-002: InspectorManager.jsx removed centisecond rounding on marker timestamps');

// TIME-004: Negative inPoint / pre-inPoint cursor blink must NOT freeze
const blinkCode = fs.readFileSync(path.join(ROOT, 'host', 'expressions', 'cursor', 'v1.0', 'blink.js'), 'utf8');
const mkNeg = { numKeys: 2, key(i) { const a = [{ t: -0.5, c: 'BLINK_START' }, { t: 5, c: 'BLINK_END' }][i - 1]; return { time: a.t, comment: a.c, value: { comment: a.c } }; } };
const efNeg = (name) => () => {
    const m = { 'Show Cursor': 1, 'Type Blur': 0, 'Blink Speed': 2, 'Blink In Hold': 1, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0 };
    return { value: m[name], valueOf() { return m[name]; } };
};
const opA = vm.runInNewContext(blinkCode, { time: -0.45, inPoint: 0, thisLayer: { inPoint: 0, marker: mkNeg }, marker: mkNeg, effect: efNeg, value: 100 });
const opB = vm.runInNewContext(blinkCode, { time: -0.20, inPoint: 0, thisLayer: { inPoint: 0, marker: mkNeg }, marker: mkNeg, effect: efNeg, value: 100 });
assert(opA !== opB, `TIME-004: Cursor blinks (not frozen solid) before inPoint (op@-0.45=${opA}, op@-0.20=${opB})`);

if (fails > 0) { console.error(`[SMOKE][time] FAIL (${fails} failures)`); process.exit(1); }
console.log('[SMOKE][time] ALL CHECKS PASSED');
