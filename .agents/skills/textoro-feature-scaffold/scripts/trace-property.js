#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — 8-Layer Property & Controller Wiring Tracer
 * Scans all 8 architectural layers for a controller/property name or camelCase key
 * and outputs a clean coverage matrix highlighting wired vs missing layers.
 *
 * Usage:
 *   node .agents/skills/textoro-feature-scaffold/scripts/trace-property.js "Blink In Hold"
 *   node .agents/skills/textoro-feature-scaffold/scripts/trace-property.js cornerFullRound --json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

const LAYERS = [
    { id: '1_registry', label: 'Controller Registry (config/controllers)', dirs: ['config/controllers'] },
    { id: '2_contracts_defaults', label: 'Contracts & Defaults (js/generated, js/state)', files: ['js/generated/ControllerContracts.js', 'js/state/Defaults.js'] },
    { id: '3_html_subbar', label: 'UI Shell & SubBar (index.html, SubBar.js)', files: ['index.html', 'js/ui/SubBar.js'] },
    { id: '4_panels', label: 'Panels & Inspector (js/panels)', dirs: ['js/panels'] },
    { id: '5_host_managers', label: 'Host Managers (host/modules)', dirs: ['host/modules'] },
    { id: '6_presets_mogrt', label: 'Presets Schema & MOGRT', files: ['config/presets/_schema.json', 'host/modules/PresetManager.jsx', 'host/modules/MogrtManager.jsx'] },
    { id: '7_expressions', label: 'AE Expressions (host/expressions)', dirs: ['host/expressions'] },
    { id: '8_tests', label: 'Smoke, AE Harness & Chrome E2E Tests', dirs: ['tools/smoke', 'tools/ae-harness', 'tools/ui-e2e'] }
];

function walkFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) walkFiles(abs, out);
        else if (/\.(js|jsx|json|html|css)$/i.test(entry.name)) out.push(abs);
    }
    return out;
}

function buildVariants(query) {
    const q = String(query || '').trim();
    const variants = new Set([q]);
    // Convert "Blink In Hold" -> "blinkInHold", "BlinkInHold"
    if (/\s+/.test(q)) {
        const parts = q.split(/\s+/).filter(Boolean);
        const pascal = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
        const camel = pascal.charAt(0).toLowerCase() + pascal.slice(1);
        variants.add(pascal);
        variants.add(camel);
    } else if (/^[a-z][A-Za-z0-9]+$/.test(q)) {
        // Convert "cornerFullRound" -> "Corner Full Round"
        const spaced = q.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
        variants.add(spaced);
        variants.add(q.charAt(0).toUpperCase() + q.slice(1));
    }
    return Array.from(variants);
}

function traceProperty(query) {
    const variants = buildVariants(query);
    const re = new RegExp(variants.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
    const results = [];

    for (const layer of LAYERS) {
        const files = [];
        if (layer.files) {
            for (const f of layer.files) {
                const abs = path.join(ROOT, f);
                if (fs.existsSync(abs)) files.push(abs);
            }
        }
        if (layer.dirs) {
            for (const d of layer.dirs) walkFiles(path.join(ROOT, d), files);
        }

        const hits = [];
        for (const abs of files) {
            const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
            const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
            const matchedLines = [];
            for (let i = 0; i < lines.length; i++) {
                if (re.test(lines[i])) matchedLines.push(i + 1);
            }
            if (matchedLines.length > 0) {
                hits.push({ file: rel, count: matchedLines.length, lines: matchedLines.slice(0, 8) });
            }
        }

        results.push({
            id: layer.id,
            label: layer.label,
            wired: hits.length > 0,
            hits
        });
    }

    return { query, variants, layers: results };
}

if (require.main === module) {
    const argv = process.argv.slice(2);
    const asJson = argv.includes('--json');
    const query = argv.find((a) => !a.startsWith('--'));
    if (!query) {
        console.error('Usage: node trace-property.js "<Controller Name or camelCaseKey>" [--json]');
        process.exit(1);
    }
    const report = traceProperty(query);
    if (asJson) {
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        process.exit(0);
    }
    console.log(`[TRACE] Property: "${report.query}" (variants: ${report.variants.join(', ')})`);
    for (const l of report.layers) {
        const tag = l.wired ? '[WIRED]  ' : '[MISSING]';
        const filesDesc = l.hits.map((h) => `${h.file} (L${h.lines.join(',')})`).join('; ');
        console.log(`  ${tag} ${l.label}${filesDesc ? ' -> ' + filesDesc : ''}`);
    }
}

module.exports = { traceProperty, buildVariants };
