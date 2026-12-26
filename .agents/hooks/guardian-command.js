#!/usr/bin/env node
/**
 * TEXTORO AI DevKit v2.0 — PreToolUse Shell Command Guard
 * Protects against:
 *   1. Touching the stale forbidden folder `Documents\TEXTORO`
 *   2. Unconfirmed destructive git operations (`git push --force`, `git reset --hard`, `git clean -fd`)
 *   3. Destructive recursive deletions of core TEXTORO source directories
 *
 * Contract: Antigravity PreToolUse strict camelCase JSON on stdout.
 */
'use strict';

function emit(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
    process.exit(0);
}

function allow() {
    emit({ decision: 'allow' });
}

function deny(reason) {
    emit({ decision: 'deny', reason: '[TEXTORO Command Guard] ' + reason });
}

function ask(reason) {
    emit({ decision: 'ask', reason: '[TEXTORO Command Guard] ' + reason });
}

function checkCommand(cmd) {
    if (!cmd || typeof cmd !== 'string') return null;

    // 1. Hard block any operation touching Documents\TEXTORO
    if (/[\\\/]documents[\\\/]textoro\b/i.test(cmd)) {
        return {
            decision: 'deny',
            reason: 'Commands targeting the stale `Documents\\TEXTORO` copy are strictly forbidden. Work exclusively in `C:\\Program Files (x86)\\Common Files\\Adobe\\CEP\\extensions\\TEXTORO`.'
        };
    }

    // 2. Require explicit confirmation for destructive git history rewrites
    if (/\bgit\s+push\b[^\r\n]*(\s--force\b|\s--force-with-lease\b|\s-f\b)/i.test(cmd)) {
        return {
            decision: 'ask',
            reason: 'Force-pushing git history requires explicit user confirmation.'
        };
    }
    if (/\bgit\s+reset\s+--hard\b/i.test(cmd) || /\bgit\s+clean\s+-[a-z]*f[a-z]*d/i.test(cmd)) {
        return {
            decision: 'ask',
            reason: 'Destructive git reset/clean discards uncommitted work and requires explicit user confirmation.'
        };
    }

    // 3. Require explicit confirmation before recursively deleting core project folders
    if (/(Remove-Item|rm\s+-rf|rmdir\s+\/s)[^\r\n]*(host|js|config|css|CSXS|\.git)\b/i.test(cmd)) {
        return {
            decision: 'ask',
            reason: 'Recursive deletion touching core TEXTORO directories requires explicit user confirmation.'
        };
    }

    return null;
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
    try {
        if (!raw.trim()) return allow();
        const payload = JSON.parse(raw);
        const toolCall = payload && payload.toolCall;
        const cmd = toolCall && toolCall.args && (toolCall.args.CommandLine || toolCall.args.command || '');
        const verdict = checkCommand(String(cmd || ''));
        if (!verdict) return allow();
        if (verdict.decision === 'deny') return deny(verdict.reason);
        if (verdict.decision === 'ask') return ask(verdict.reason);
        return allow();
    } catch (_e) {
        return allow();
    }
});
