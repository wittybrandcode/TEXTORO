#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — Node VM After Effects Expression Evaluator
 * Runs any TEXTORO expression (host/expressions/**\/*.js) in a sandboxed VM
 * with realistic AE globals (time, inPoint, outPoint, thisComp, thisLayer, parent,
 * effect(), sourceRectAtTime(), createPath(), linear/ease/clamp/length).
 *
 * Usage:
 *   node eval-expression-vm.js host/expressions/cursor/v1.0/blink.js --time 4.0 --effects '{"Blink In Hold":0}'
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

const DEFAULT_MARKERS = [
    { comment: 'BLINK_START', time: 1 },
    { comment: 'IN_START', time: 2 },
    { comment: 'IN_END', time: 3 },
    { comment: 'OUT_START', time: 6 },
    { comment: 'OUT_END', time: 7 },
    { comment: 'BLINK_END', time: 9 }
];

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

function linear(t, tMin, tMax, v1, v2) {
    if (tMax === tMin) return v1;
    const p = clamp((t - tMin) / (tMax - tMin), 0, 1);
    return v1 + (v2 - v1) * p;
}

function evalExpression(relExprPath, opts) {
    opts = opts || {};
    const abs = path.resolve(ROOT, relExprPath);
    if (!abs.startsWith(path.join(ROOT, 'host', 'expressions'))) {
        throw new Error('Expression path must be inside host/expressions/: ' + relExprPath);
    }
    if (!fs.existsSync(abs)) {
        throw new Error('Expression file not found: ' + relExprPath);
    }

    const src = fs.readFileSync(abs, 'utf8');
    const time = typeof opts.time === 'number' ? opts.time : 2.5;
    const frameDuration = typeof opts.frameDuration === 'number' ? opts.frameDuration : 0.04;
    const rect = Object.assign({ left: 0, top: -40, width: 400, height: 60 }, opts.rect || {});
    const effects = Object.assign({
        'Show Cursor': 1, 'Cursor Before': 0, 'Cursor Type': 0, 'Cursor Spacing': 0,
        'Blink Speed': 2, 'Blink In Hold': 1, 'TW Auto': 1, 'TW Progress': 100,
        'TW Reverse': 0, 'TW Word Mode': 0, 'Random Speed': 0, 'Type Blur': 0,
        'Blur Out': 1, 'Easing Type': 1, 'Easing Strength': 100, 'Font Size': 0,
        'Padding Left': 40, 'Padding Right': 40, 'Padding Top': 20, 'Padding Bottom': 20,
        'Corner Radius': 12, 'Corner Full Round': 0, 'Corner TL': 12, 'Corner TR': 12,
        'Corner BR': 12, 'Corner BL': 12, 'Lock Box Size': 0, 'Fill Opacity': 100,
        'Stroke Opacity': 100, 'Stroke Width': 2, 'Box Opacity': 100, 'Hide When Empty': 1
    }, opts.effects || {});
    const markers = Array.isArray(opts.markers) ? opts.markers : DEFAULT_MARKERS;
    const rawText = typeof opts.text === 'string' ? opts.text : 'Unleash the Text';
    const baseVal = opts.value !== undefined ? opts.value : [960, 540];

    const makeEffectFn = () => (name) => {
        if (!(name in effects)) {
            throw new Error('Effect not found: ' + name);
        }
        const v = effects[name];
        const fn = () => ({ value: v, valueAtTime: () => v });
        fn.value = v;
        return fn;
    };

    const markerObj = {
        numKeys: markers.length,
        key: (i) => markers[i - 1]
    };

    const layerObj = {
        name: opts.layerName || 'TestText',
        inPoint: opts.inPoint !== undefined ? opts.inPoint : 0,
        outPoint: opts.outPoint !== undefined ? opts.outPoint : 10,
        marker: markerObj,
        effect: makeEffectFn(),
        sourceRectAtTime: () => ({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }),
        text: {
            sourceText: {
                value: rawText,
                valueAtTime: () => rawText,
                style: {
                    setFontSize: function(sz) { return Object.assign({}, this, { _fontSize: sz }); },
                    setAutoLeading: function(b) { return Object.assign({}, this, { _autoLeading: b }); },
                    setLeading: function(l) { return Object.assign({}, this, { _leading: l }); },
                    setText: function(t) { return Object.assign({}, this, { text: t }); }
                }
            }
        }
    };

    let createdPath = null;
    const ctx = vm.createContext({
        Math, Number, String, Array, Object, Boolean, RegExp, parseInt, parseFloat, isNaN, isFinite,
        time,
        value: baseVal,
        inPoint: layerObj.inPoint,
        outPoint: layerObj.outPoint,
        hasParent: opts.hasParent !== undefined ? Boolean(opts.hasParent) : true,
        parent: layerObj,
        thisLayer: layerObj,
        thisComp: {
            width: 1920,
            height: 1080,
            frameDuration,
            duration: 10,
            layer: () => layerObj
        },
        effect: makeEffectFn(),
        text: layerObj.text,
        clamp,
        linear,
        ease: linear,
        easeIn: linear,
        easeOut: linear,
        createPath: (pts, inT, outT, closed) => {
            createdPath = { pts, inT, outT, closed };
            return createdPath;
        }
    });

    const t0 = Date.now();
    const result = vm.runInContext(src, ctx, { timeout: 2000 });
    const elapsedMs = Date.now() - t0;

    return {
        expression: relExprPath.replace(/\\/g, '/'),
        time,
        frameDuration,
        elapsedMs,
        result: result !== undefined ? result : createdPath
    };
}

if (require.main === module) {
    const argv = process.argv.slice(2);
    const exprPath = argv[0];
    if (!exprPath || exprPath.startsWith('--')) {
        console.error('Usage: node eval-expression-vm.js <host/expressions/...js> [--time 2.5] [--effects \'{"Key":1}\'] [--text "Hello"]');
        process.exit(1);
    }
    const opts = {};
    for (let i = 1; i < argv.length; i++) {
        if (argv[i] === '--time' && argv[i + 1]) opts.time = parseFloat(argv[++i]);
        else if (argv[i] === '--fd' && argv[i + 1]) opts.frameDuration = parseFloat(argv[++i]);
        else if (argv[i] === '--text' && argv[i + 1]) opts.text = argv[++i];
        else if (argv[i] === '--effects' && argv[i + 1]) opts.effects = JSON.parse(argv[++i]);
        else if (argv[i] === '--rect' && argv[i + 1]) opts.rect = JSON.parse(argv[++i]);
        else if (argv[i] === '--markers' && argv[i + 1]) opts.markers = JSON.parse(argv[++i]);
    }
    const out = evalExpression(exprPath, opts);
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}

module.exports = { evalExpression };
