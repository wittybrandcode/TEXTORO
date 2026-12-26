#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Bundled Phosphor-Bold Icon Verifier
 * Ensures every `ph-*` icon class referenced in `index.html`, `js/`, `host/`,
 * and `config/presets/` exists in the trimmed Phosphor-Bold subset
 * (`css/phosphor/bold/style.css`) and bans AI/magic/cartoon cliché icons.
 *
 * Usage:
 *   node tools/smoke/check-phosphor-icons.js           # Verify 0 missing & 0 cliché icons
 *   node tools/smoke/check-phosphor-icons.js --list    # Print all bundled icons
 *   node tools/smoke/check-phosphor-icons.js --json    # Machine-readable JSON output
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

const UTILITY_CLASSES = new Set([
    'ph-bold', 'ph-regular', 'ph-fill', 'ph-duotone', 'ph-light', 'ph-thin',
    'ph-spin', 'ph-sm', 'ph-lg', 'ph-xl', 'ph-2x', 'ph-3x'
]);

const BANNED_CLICHE_ICONS = new Set([
    'ph-sparkle',
    'ph-star-four',
    'ph-shooting-star',
    'ph-magic-wand',
    'ph-basketball',
    'ph-barbell',
    'ph-rocket-launch',
    'ph-door-open'
]);

function walkFiles(dir, extRe, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) walkFiles(abs, extRe, out);
        else if (extRe.test(entry.name)) out.push(abs);
    }
    return out;
}

function getBundledIcons() {
    const cssPath = path.join(ROOT, 'css', 'phosphor', 'bold', 'style.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    const set = new Set();
    const re = /\.(ph-[a-z0-9-]+):before\b/g;
    let m;
    while ((m = re.exec(css)) !== null) set.add(m[1]);
    return Array.from(set).sort();
}

function scanUsedIcons() {
    const bundled = new Set(getBundledIcons());
    const used = new Map(); // icon -> Set(relFile)
    const missing = [];
    const banned = [];

    for (const cls of bundled) {
        if (BANNED_CLICHE_ICONS.has(cls)) {
            banned.push({ icon: cls, file: 'css/phosphor/bold/style.css' });
        }
    }

    const targets = [path.join(ROOT, 'index.html')]
        .concat(walkFiles(path.join(ROOT, 'js'), /\.js$/i))
        .concat(walkFiles(path.join(ROOT, 'host', 'modules'), /\.jsx$/i))
        .concat(walkFiles(path.join(ROOT, 'config', 'presets'), /\.json$/i));

    for (const abs of targets) {
        const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
        const src = fs.readFileSync(abs, 'utf8');
        // Match explicit `ph-bold ph-xyz` pairs AND icon string references like `'ph-xyz'` in icon class contexts
        const pairRe = /\bph-bold\s+(ph-[a-z0-9-]+)\b/g;
        let m;
        while ((m = pairRe.exec(src)) !== null) {
            const cls = m[1];
            if (UTILITY_CLASSES.has(cls)) continue;
            if (!used.has(cls)) used.set(cls, new Set());
            used.get(cls).add(rel);
            if (BANNED_CLICHE_ICONS.has(cls)) {
                banned.push({ icon: cls, file: rel });
            }
            if (!bundled.has(cls)) {
                missing.push({ icon: cls, file: rel });
            }
        }
        // Also catch className assignments setting `ph-xyz` individually when assigned to icon elements
        const singleRe = /['"](ph-[a-z0-9-]+)['"]/g;
        while ((m = singleRe.exec(src)) !== null) {
            const cls = m[1];
            if (UTILITY_CLASSES.has(cls) || cls === 'ph-') continue;
            if (!used.has(cls)) used.set(cls, new Set());
            used.get(cls).add(rel);
            if (BANNED_CLICHE_ICONS.has(cls)) {
                banned.push({ icon: cls, file: rel });
            }
            if (!bundled.has(cls)) {
                missing.push({ icon: cls, file: rel });
            }
        }
    }

    // Deduplicate missing & banned
    const dedup = (arr) => {
        const out = [];
        const seen = new Set();
        for (const item of arr) {
            const k = item.icon + '@' + item.file;
            if (!seen.has(k)) {
                seen.add(k);
                out.push(item);
            }
        }
        return out;
    };

    return {
        bundledCount: bundled.size,
        bundledIcons: Array.from(bundled).sort(),
        usedCount: used.size,
        missing: dedup(missing),
        banned: dedup(banned)
    };
}

if (require.main === module) {
    const args = new Set(process.argv.slice(2));
    const report = scanUsedIcons();

    if (args.has('--json')) {
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        process.exit((report.missing.length > 0 || report.banned.length > 0) ? 1 : 0);
    }

    if (args.has('--list')) {
        console.log(`[PHOSPHOR] ${report.bundledCount} bundled icons in css/phosphor/bold/style.css:`);
        console.log(report.bundledIcons.join(', '));
        process.exit(0);
    }

    if (report.banned.length > 0) {
        console.error(`[SMOKE][phosphor-icons] FAIL - ${report.banned.length} banned cliché icon(s) found:`);
        for (const b of report.banned) {
            console.error(`  - ${b.icon} in ${b.file}`);
        }
        process.exit(1);
    }

    if (report.missing.length > 0) {
        console.error(`[SMOKE][phosphor-icons] FAIL - ${report.missing.length} unbundled icon(s) referenced:`);
        for (const m of report.missing) {
            console.error(`  - ${m.icon} in ${m.file}`);
        }
        process.exit(1);
    }

    console.log(`[SMOKE][phosphor-icons] PASS - all ${report.usedCount} referenced icon(s) exist in the ${report.bundledCount}-icon Phosphor-Bold subset (0 cliché icons).`);
}

module.exports = { getBundledIcons, scanUsedIcons, BANNED_CLICHE_ICONS };
