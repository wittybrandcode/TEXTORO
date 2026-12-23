#!/usr/bin/env node
/**
 * TEXTORO Smoke - Host ES5/ES3 Compliance Checker (T-03)
 *
 * ExtendScript = ECMAScript 3. Any ES5+ syntax or runtime API breaks the host.
 * Two rule sets:
 *   STRICT - host/index.jsx + host/modules/(star).jsx  : syntax + runtime APIs
 *   SYNTAX - host/expressions tree (.js)               : syntax only, because
 *            expressions may run on the modern V8 engine
 * Exit code 1 on any violation.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');

const RUNTIME_API = [
    '\\.\\s*(forEach|map|filter|reduce|reduceRight|some|every|find|findIndex|includes)',
    '\\.\\s*(startsWith|endsWith|trim|trimStart|trimEnd|repeat|padStart|padEnd|at|replaceAll)\\s*\\(',
    'Object\\.\\s*(keys|assign|entries|values|fromEntries|getOwnPropertyNames|freeze|setPrototypeOf)\\s*\\(',
    'Array\\.\\s*(isArray|from|of)\\s*\\(',
    'Number\\.\\s*(isNaN|isFinite|parseInt|parseFloat|EPSILON|MAX_SAFE_INTEGER)',
    'Math\\.\\s*(sign|trunc|log2|log10|hypot|cbrt|clz32|fround)\\b',
    'Date\\.now\\s*\\(',
    '\\bIntl\\.\\s*Segmenter\\b',
    '\\bString\\.fromCodePoint\\s*\\(',
    '\\.\\s*codePointAt\\s*\\('
].join('|');

const SYNTAX_RULES = [
    { re: /\blet\s+[A-Za-z_$]/, name: 'let' },
    { re: /\bconst\s+[A-Za-z_$]/, name: 'const' },
    { re: /=>/, name: 'arrow function' },
    { re: /`/, name: 'template literal' },
    { re: /\bclass\s+[A-Za-z_$]/, name: 'class' },
    { re: /\bfor\s*\(\s*(?:var\s+)?[A-Za-z_$][\w$]*\s+of\s+/, name: 'for..of' },
    { re: /\bfunction\s*[A-Za-z_$]*\s*\([^)]*=[^)]*\)/, name: 'default parameter' },
    { re: /\b(?:var|let|const)\s*[\{\[]/, name: 'destructuring' },
    { re: /\.\.\.[A-Za-z_$]/, name: 'spread/rest' }
];

function stripStringsAndComments(src) {
    let out = '';
    let inStr = null;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        const next = src[i + 1];
        if (inStr) {
            if (c === '\\') { i++; continue; }
            if (c === inStr) { inStr = null; out += '""'; }
            continue;
        }
        if (c === '/' && next === '*') {
            i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
                if (src[i] === '\n') out += '\n';
                i++;
            }
            i++;
            continue;
        }
        if (c === '/' && next === '/' && (i === 0 || src[i - 1] !== ':')) {
            while (i < src.length && src[i] !== '\n') i++;
            if (src[i] === '\n') out += '\n';
            continue;
        }
        if (c === '"' || c === "'") {
            inStr = c;
            continue;
        }
        out += c;
    }
    return out;
}

function listFiles(dir, exts, out) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) listFiles(p, exts, out);
        else if (exts.includes(path.extname(entry.name))) out.push(p);
    }
    return out;
}

/** Strip comments (naive; strings containing "//" may over-strip - acceptable for smoke). */
function stripComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function checkFile(file, rules, label, violations) {
    const src = stripComments(fs.readFileSync(file, 'utf8'));
    src.split('\n').forEach((line, i) => {
        for (const rule of rules) {
            if (rule.re.test(line)) {
                violations.push({ file, line: i + 1, name: rule.name || rule.re.source.slice(0, 40), label });
            }
        }
    });
}


function hasRadixArg(callStr) {
    let depth = 0, inQuote = null, commas = 0;
    for (let i = 0; i < callStr.length; i++) {
        const c = callStr[i];
        if (inQuote) {
            if (c === inQuote && callStr[i-1] !== '\\') inQuote = null;
        } else if (c === '"' || c === "'") {
            inQuote = c;
        } else if (c === '(' || c === '[' || c === '{') {
            depth++;
        } else if (c === ')' || c === ']' || c === '}') {
            depth--;
        } else if (c === ',' && depth === 0) {
            commas++;
        }
    }
    return commas >= 1;
}

function checkParseIntRadix(file, src, violations) {
    let idx = 0;
    while ((idx = src.indexOf('parseInt(', idx)) !== -1) {
        let start = idx + 'parseInt('.length;
        let depth = 1, inQuote = null, end = -1;
        for (let j = start; j < src.length; j++) {
            const c = src[j];
            if (inQuote) {
                if (c === inQuote && src[j-1] !== '\\') inQuote = null;
            } else if (c === '"' || c === "'") {
                inQuote = c;
            } else if (c === '(') {
                depth++;
            } else if (c === ')') {
                depth--;
                if (depth === 0) { end = j; break; }
            }
        }
        if (end !== -1) {
            const args = src.slice(start, end);
            if (!hasRadixArg(args)) {
                // Find line number
                const line = src.slice(0, idx).split('\n').length;
                violations.push({ file, line, name: 'parseInt missing radix: parseInt(' + args.trim() + ')', label: 'RADIX' });
            }
            idx = end + 1;
        } else {
            idx += 9;
        }
    }
}

function rel(p) { return path.relative(ROOT, p); }

// --- Collect targets ---
const strictFiles = [path.join(ROOT, 'host', 'index.jsx')]
    .concat(listFiles(path.join(ROOT, 'host', 'modules'), ['.jsx'], []));
const exprFiles = listFiles(path.join(ROOT, 'host', 'expressions'), ['.js'], []);

const violations = [];

for (const f of strictFiles) {
    const raw = fs.readFileSync(f, 'utf8');
    const src = stripComments(raw);
    src.split('\n').forEach((line, i) => {
        for (const r of SYNTAX_RULES) {
            if (r.re.test(line)) violations.push({ file: f, line: i + 1, name: r.name, label: 'STRICT' });
        }
        let m;
        const apiRe = new RegExp(RUNTIME_API, 'g');
        while ((m = apiRe.exec(line)) !== null) {
            violations.push({ file: f, line: i + 1, name: ('runtime API: ' + m[0]).trim(), label: 'STRICT' });
            apiRe.lastIndex = m.index + 1;
        }
    });
    const codeOnly = stripStringsAndComments(raw);
    let tm;
    const trailRe = /,\s*[\}\]]/g;
    while ((tm = trailRe.exec(codeOnly)) !== null) {
        const lineNo = codeOnly.slice(0, tm.index).split('\n').length;
        violations.push({ file: f, line: lineNo, name: 'ES3 trailing comma', label: 'STRICT' });
    }
    // ExtendScript ES3 regex literal parser terminates regex early on unescaped '/' inside [...] (e.g. /[\\/]/ fails; must be /[\\\/]/)
    raw.split(/\r?\n/).forEach((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        const m = line.match(/\/[^\/\n]*\[(?:[^\]\\]|\\.)*\]/g);
        if (!m) return;
        for (const seg of m) {
            const openIdx = seg.indexOf('[');
            const cls = seg.slice(openIdx + 1, -1);
            let esc = false;
            for (let k = 0; k < cls.length; k++) {
                const ch = cls[k];
                if (esc) { esc = false; continue; }
                if (ch === '\\') { esc = true; continue; }
                if (ch === '/') {
                    violations.push({ file: f, line: i + 1, name: 'ES3 unescaped "/" inside regex [...] (use \\/)', label: 'STRICT' });
                    break;
                }
            }
        }
    });
}

for (const f of strictFiles) {
    const raw = fs.readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    checkParseIntRadix(f, stripped, violations);
}

for (const f of exprFiles) {
    checkFile(f, SYNTAX_RULES, 'SYNTAX', violations);
    const rawExpr = fs.readFileSync(f, 'utf8');
    const exprNoComments = stripStringsAndComments(rawExpr);
    exprNoComments.split('\n').forEach((line, i) => {
        let m;
        const apiRe = new RegExp(RUNTIME_API, 'g');
        while ((m = apiRe.exec(line)) !== null) {
            violations.push({ file: f, line: i + 1, name: ('expression ES3-unsafe API: ' + m[0]).trim(), label: 'EXPR-ES3' });
            apiRe.lastIndex = m.index + 1;
        }
    });
}

// --- JS Syntax Parsing Pass (Catches malformed syntax / unclosed braces in host modules AND expression files) ---
for (const f of strictFiles) {
    try {
        const raw = fs.readFileSync(f, 'utf8');
        // Comment out ExtendScript #include directives for JS engine syntax parsing
        const stripped = raw.replace(/^\s*#include\b[^\r\n]*/gm, '// [stripped include]');
        new Function(stripped);
    } catch (err) {
        violations.push({ file: f, line: 0, name: 'JS SyntaxError: ' + err.message, label: 'SYNTAX' });
    }
}
for (const f of exprFiles) {
    try {
        new Function(fs.readFileSync(f, 'utf8'));
    } catch (err) {
        violations.push({ file: f, line: 0, name: 'Expression SyntaxError: ' + err.message, label: 'SYNTAX' });
    }
}

if (violations.length) {
    console.error(`[SMOKE][es5-host] FAIL - ${violations.length} violation(s):`);
    for (const v of violations) {
        console.error(`  ${v.label}  ${rel(v.file)}:${v.line}  ${v.name}`);
    }
    process.exit(1);
}
console.log(`[SMOKE][es5-host] PASS - checked ${strictFiles.length} host file(s), ${exprFiles.length} expression file(s).`);
