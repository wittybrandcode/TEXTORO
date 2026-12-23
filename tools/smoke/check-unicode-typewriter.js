#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - ES3 Unicode, Arabic BiDi, Live Text & Typewriter (TXT-001..007)
 * Reproduces and guards against:
 *  - TXT-001: UTF-16 surrogate pair, Emoji ZWJ/modifier/flag, and Arabic Tashkeel splitting
 *  - TXT-002: Emoji cursor Range Selector drift & Smoothness=0 & first-match CURSOR_CHAR
 *  - TXT-003: Live Text mixed Arabic/Latin BiDi flip ("AE " -> "AE مرحبا") & accented Latin
 *  - TXT-004: Always-present dormant Type Blur & Cursor Blink animators
 *  - TXT-005: Keyframed Source Text numKeys guard & empty Live Text fallback
 *  - TXT-006: Reverse Char vs Word off-by-one & short-duration Blur settle cap
 *  - TXT-007: Word Mode NBSP (\u00A0), 1-word reveal, Blink In Hold=0 with BLINK_START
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

function readText(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function makeMarkers(arr) {
    return { numKeys: arr.length, key(i) { return { time: arr[i - 1].t, comment: arr[i - 1].c, value: { comment: arr[i - 1].c } }; } };
}
function makeEffects(map) {
    return function(name) {
        if (!(name in map)) throw new Error('Missing effect: ' + name);
        const val = map[name];
        return function() {
            const cur = typeof val === 'function' ? val(0) : val;
            return { value: cur, valueOf() { return cur; }, valueAtTime(t) { return typeof val === 'function' ? val(t) : val; } };
        };
    };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const linear = (t, a, b, c, d) => (b === a ? (t < a ? c : d) : c + (d - c) * clamp((t - a) / (b - a), 0, 1));

const stCode = readText('host/expressions/typewriter/v1.4/sourceText.js');

function evalSourceText(str, pPct, extraEff) {
    const mk = makeMarkers([{ t: 0, c: 'TW_TEXT:' + str }, { t: 0, c: 'IN_START' }, { t: 10, c: 'IN_END' }]);
    const eff = makeEffects(Object.assign({
        'Live Text': 0, 'TW Auto': 0, 'TW Progress': pPct, 'TW Reverse': 0, 'Word Mode': 0,
        'Easing Type': 0, 'Easing Strength': 100, 'Random Speed': 0, 'Show Cursor': 0, 'Type Blur': 0,
        'Cursor Spacing': 0, 'Cursor Before Text': 0, 'Cursor Type': 0
    }, extraEff || {}));
    return vm.runInNewContext(stCode, {
        time: 5, inPoint: 0, thisLayer: { inPoint: 0, marker: mk }, marker: mk, effect: eff,
        value: str, text: { sourceText: { value: str, toString: () => str } }, clamp, linear
    });
}

function hasLoneSurrogate(s) {
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c >= 0xD800 && c <= 0xDBFF) {
            const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
            if (next < 0xDC00 || next > 0xDFFF) return true;
            i++;
        } else if (c >= 0xDC00 && c <= 0xDFFF) return true;
    }
    return false;
}

console.log('[SMOKE][unicode-tw] Verifying Unicode Graphemes, Arabic BiDi, Live Text & Typewriter...');

// TXT-001a: Emoji surrogate pair, skin-tone modifier, ZWJ family, flag pair
for (const sample of ['Hi 🚀!', 'A👍🏽B', '👨‍👩‍👧X', '🇺🇸🇫🇷']) {
    let broken = false;
    for (let p = 0; p <= 100; p += 5) {
        const out = String(evalSourceText(sample, p));
        if (hasLoneSurrogate(out) || out.endsWith('\u200D')) { broken = true; break; }
    }
    assert(!broken, `TXT-001: Zero lone surrogates or trailing ZWJ across p=0..100 for "${sample}"`);
}

// TXT-001b: Arabic Tashkeel must never detach combining mark from its base letter
const tashkeel = 'بِسْمِ'; // 3 grapheme clusters: بِ , سْ , مِ
let tashkeelOk = true;
const seen = new Set();
for (let p = 0; p <= 100; p += 2) {
    const out = String(evalSourceText(tashkeel, p));
    seen.add(out);
    if (out !== '' && out !== 'بِ' && out !== 'بِسْ' && out !== 'بِسْمِ') {
        tashkeelOk = false;
    }
}
assert(tashkeelOk && seen.has('بِ') && seen.has('بِسْ') && seen.has('بِسْمِ'), `TXT-001: Arabic Tashkeel slices strictly on grapheme clusters (seen=${JSON.stringify([...seen])})`);

// TXT-002: Cursor Range Smoothness=0 & non-drifting emoji cursor range
const tmSrc = readText('host/modules/TypewriterManager.jsx');
assert(/ADBE Text Selector Smoothness/.test(tmSrc), 'TXT-002: TypewriterManager sets ADBE Text Selector Smoothness = 0 on Cursor animator');

// TXT-003: Mixed Arabic/Latin BiDi must NOT flip mid-typing under Live Text == 1
const posCode = readText('host/expressions/box/v1.0/position.js');
function evalMixedPos(visibleTxt, fullTxt) {
    const p = {
        name: 'tx_bidi', inPoint: 0, outPoint: 10,
        marker: makeMarkers([{ t: 0, c: 'IN_START' }, { t: 2, c: 'IN_END' }]),
        effect: makeEffects({
            'Padding Left': 20, 'Padding Right': 20, 'Padding Top': 10, 'Padding Bottom': 10,
            'Lock Box Size': 0, 'Locked Width': 0, 'Locked Height': 0, 'Locked Left': 0, 'Locked Top': 0,
            'Type Blur': 40, 'Blur Out': 0, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0, 'Live Text': 1, 'Box RTL': 1
        }),
        text: {
            sourceText: {
                value: visibleTxt,
                toString: () => visibleTxt,
                valueOf: () => visibleTxt,
                valueAtTime(t) {
                    if (arguments.length > 1) throw new Error('AE Expression valueAtTime only accepts 1 argument');
                    return t >= 2 ? fullTxt : visibleTxt;
                }
            }
        },
        sourceRectAtTime(t) { return t >= 2 ? { left: -200, top: -40, width: 200, height: 40 } : { left: -120, top: -40, width: 100, height: 40 }; }
    };
    return vm.runInNewContext(posCode, {
        time: 0.5, thisComp: { frameDuration: 1 / 24 }, parent: p, hasParent: true, value: [0, 0], clamp, linear
    });
}
const posA = evalMixedPos('AE', 'AE مرحبا بكم');
const posB = evalMixedPos('AE مرحبا', 'AE مرحبا بكم');
assert(Math.abs(posA[0] - posB[0]) < 0.01, `TXT-003: Live Text BiDi does not flip mid-typing (at "AE": ${posA[0]}, at "AE مرحبا": ${posB[0]})`);

// TXT-004: Always create dormant Type Blur & Cursor Blink animators
assert(!/if\s*\(\s*typeBlur\s*>\s*0\s*\)\s*\{\s*[\r\n]+\s*_createTypeBlurAnimator/.test(tmSrc), 'TXT-004: TypewriterManager creates dormant Type Blur animator unconditionally');

// TXT-005: Keyframed Source Text safety (no raw textProp.setValue without numKeys check)
const rawSetValues = tmSrc.match(/textProp\.setValue\(/g) || [];
assert(rawSetValues.length === 0 || /numKeys\s*>\s*0/.test(tmSrc), 'TXT-005: TypewriterManager guards textProp.setValue with numKeys > 0');

// TXT-006: Reverse Char vs Word parity at p=1% AND short-duration Blur settle cap
const revChar = evalSourceText('Hello World', 1, { 'TW Reverse': 1, 'Word Mode': 0 });
const revWord = evalSourceText('Hello World', 1, { 'TW Reverse': 1, 'Word Mode': 1 });
assert(revChar === 'Hello World' && revWord === 'Hello World', `TXT-006: Reverse Char & Word match at p=1% (char="${revChar}", word="${revWord}")`);

const blurAmtCode = readText('host/expressions/typewriter/v1.4/blurAmount.js');
const mkShort = makeMarkers([{ t: 1, c: 'IN_START' }, { t: 1.10, c: 'IN_END' }]);
const blurPeak = vm.runInNewContext(blurAmtCode, {
    time: 1.05, inPoint: 0, thisLayer: { inPoint: 0, marker: mkShort }, marker: mkShort,
    effect: makeEffects({ 'Type Blur': 40, 'Blur Out': 1, 'TW Auto': 1, 'TW Progress': 0, 'TW Reverse': 0 }),
    value: [0, 0], linear, clamp
});
assert(blurPeak[0] >= 39.9, `TXT-006: Short IN duration (0.10s) reaches full peak blur 40 at midpoint (got ${blurPeak[0].toFixed(2)})`);

// TXT-007: Word Mode NBSP splits into 2 words; 1-word reveals at p=50%
const nbspMid = evalSourceText('One\u00A0Word', 60, { 'Word Mode': 1 });
assert(nbspMid.trim() === 'One', `TXT-007: Word Mode splits NBSP \\u00A0 (at 60% got "${nbspMid}")`);
const oneWordMid = evalSourceText('Hello', 60, { 'Word Mode': 1 });
assert(oneWordMid === 'Hello', `TXT-007: Single-word Word Mode reveals smoothly before 100% (at 60% got "${oneWordMid}")`);

if (fails > 0) { console.error(`[SMOKE][unicode-tw] FAIL (${fails} failures)`); process.exit(1); }
console.log('[SMOKE][unicode-tw] ALL CHECKS PASSED');
