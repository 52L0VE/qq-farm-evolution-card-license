#!/usr/bin/env node
'use strict';
// Reapplies the deployment's private UI branding after an upstream merge.
// Any source-code entry point reintroduced by upstream is a customization
// conflict, not a feature; this script removes it deterministically.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../web/src');
const MARKERS = /XyhTender\/qq-farm-automation-bot|i-carbon-logo-github|开源地址|Xb-Fishing\/qq-farm-evolution/i;
const SOURCE_URL = /https?:\/\/github\.com\/(?:XyhTender\/qq-farm-automation-bot|Xb-Fishing\/qq-farm-evolution)[^\s"'<>)]*/gi;
const EXTENSIONS = new Set(['.vue', '.ts', '.js', '.html', '.css']);

function walk(dir) {
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (EXTENSIONS.has(path.extname(entry.name))) files.push(full);
    }
    return files;
}

let changed = 0;
let remaining = 0;
for (const file of walk(ROOT)) {
    const before = fs.readFileSync(file, 'utf8');
    let src = before;

    src = src.replace(/^[ \t]*<a\b[^>]*>[\s\S]*?<\/a>[ \t]*\r?\n/gm, (block) => (MARKERS.test(block) ? '' : block));
    src = src.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, (block) => (MARKERS.test(block) ? '' : block));
    src = src.replace(/^[ \t]*<div\b[^>]*i-carbon-logo-github[^>]*\/?>[ \t]*\r?\n/gm, '');
    src = src.replace(SOURCE_URL, '');

    if (src !== before) {
        fs.writeFileSync(file, src);
        changed += 1;
    }
    if (MARKERS.test(src)) {
        remaining += 1;
        process.stderr.write(`private-ui-guard: source link still present in ${path.relative(ROOT, file)}\n`);
    }
}

if (remaining) {
    process.exitCode = 1;
} else {
    process.stdout.write(changed
        ? `private-ui-guard: source link removed from ${changed} file(s)\n`
        : 'private-ui-guard: source link already hidden\n');
}
