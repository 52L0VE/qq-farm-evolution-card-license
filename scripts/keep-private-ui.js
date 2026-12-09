#!/usr/bin/env node
'use strict';
// Reapplies the deployment's private UI branding after an upstream merge.
// Upstream reintroducing a source link in the sidebar is a customization
// conflict, not a feature; this script removes it deterministically.

const fs = require('node:fs');
const path = require('node:path');

const file = path.resolve(__dirname, '../web/src/components/Sidebar.vue');
const before = fs.readFileSync(file, 'utf8');
let src = before;

const isSourceLink = (block) =>
    /github\.com/i.test(block) || /i-carbon-logo-github/.test(block) || /开源地址/.test(block);

src = src.replace(/^[ \t]*<a\b[^>]*>[\s\S]*?<\/a>[ \t]*\r?\n/gm, (block) => (isSourceLink(block) ? '' : block));
src = src.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, (block) => (isSourceLink(block) ? '' : block));
src = src.replace(/^[ \t]*<div\b[^>]*i-carbon-logo-github[^>]*\/?>[ \t]*\r?\n/gm, '');
src = src.replace(/https?:\/\/github\.com[^\s"'<>)]*/gi, '');

if (src !== before) fs.writeFileSync(file, src);

if (/github\.com|i-carbon-logo-github|开源地址/.test(src)) {
    process.stderr.write('private-ui-guard: source link still present after cleanup\n');
    process.exitCode = 1;
} else {
    process.stdout.write(src === before
        ? 'private-ui-guard: source link already hidden\n'
        : 'private-ui-guard: source link removed\n');
}
