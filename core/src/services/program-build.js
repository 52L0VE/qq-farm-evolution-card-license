'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Offline checks and dependency preparation run outside the live manager.
function offlineEnv(env = process.env) {
    const result = { NODE_OPTIONS: '' };
    for (const [key, value] of Object.entries(env)) {
        if (/^(?:FARM_|QQ_|BARK_|GH_|GITHUB_|OPENAI_|ANTHROPIC_|GIT_CONFIG_|VITE_)/i.test(key)) continue;
        if (/(?:^|_)(?:TOKEN|SECRET|PASSWORD|API_KEY|AUTH_TOKEN|PRIVATE_KEY|ACCESS_KEY|NODE_OPTIONS)$/i.test(key)) continue;
        result[key] = value;
    }
    return result;
}

function linkDependencies(source, target) {
    const planned = [];
    for (const relative of ['node_modules', 'core/node_modules', 'web/node_modules']) {
        const from = path.join(source, relative);
        const to = path.join(target, relative);
        if (!fs.existsSync(from) || path.resolve(from) === path.resolve(to)) continue;
        const directory = fs.realpathSync(from);
        if (!fs.statSync(directory).isDirectory()) throw new Error('dependency_source_not_directory');
        const previous = fs.lstatSync(to, { throwIfNoEntry: false });
        if (previous && !previous.isSymbolicLink()) throw new Error('dependency_destination_not_link');
        if (previous && fs.existsSync(to) && fs.realpathSync(to) === directory) continue;
        if (!fs.statSync(path.dirname(to), { throwIfNoEntry: false })?.isDirectory()) {
            throw new Error('dependency_destination_parent_missing');
        }
        planned.push({ to, directory, previous });
    }
    // Discover a conflicting real directory before replacing any existing link.
    for (const { to, directory, previous } of planned) {
        if (!previous) {
            fs.symlinkSync(directory, to, 'dir');
            continue;
        }
        // Keep the old link usable if preparing its replacement fails.
        const temp = fs.mkdtempSync(path.join(path.dirname(to), '.dependency-'));
        try {
            const link = path.join(temp, 'next');
            fs.symlinkSync(directory, link, 'dir');
            fs.renameSync(link, to);
        } finally {
            fs.rmSync(temp, { recursive: true, force: true });
        }
    }
}

// The bot runs with umask 077 to protect runtime data, but dependency
// installation inherits that mask: pnpm's .bin shims and native esbuild
// binaries then lack execute bits (600) and web builds fail with EACCES.
// Restore executable bits on every dependency tree we reuse or install,
// without touching package sources or secrets.
function ensureDependencyExecutables(root) {
    let changed = 0;
    const seen = new Set();
    const makeExecutable = file => {
        try {
            const stat = fs.statSync(file);
            if (!stat.isFile() || (stat.mode & 0o111) === 0o111) return;
            fs.chmodSync(file, stat.mode | 0o111);
            changed += 1;
        } catch { /* best-effort permission repair */ }
    };
    const walk = dir => {
        let real;
        try { real = fs.realpathSync(dir); } catch { return; }
        if (seen.has(real)) return;
        seen.add(real);
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        const dirName = path.basename(dir);
        const inBin = dirName === '.bin';
        for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isSymbolicLink()) {
                if (entry.name === '.bin') walk(full);
                else if (inBin) makeExecutable(full);
                continue;
            }
            if (entry.isDirectory()) { walk(full); continue; }
            if (!entry.isFile()) continue;
            if (inBin) { makeExecutable(full); continue; }
            if (dirName === 'bin' && entry.name === 'esbuild'
                && /(?:^|[\/])(?:@esbuild|esbuild@)/.test(full)) makeExecutable(full);
        }
    };
    for (const relative of ['node_modules', 'core/node_modules', 'web/node_modules']) {
        const dir = path.join(root, relative);
        try { if (fs.statSync(dir).isDirectory()) walk(dir); } catch { /* missing dependency tree */ }
    }
    return changed;
}

module.exports = { offlineEnv, linkDependencies, ensureDependencyExecutables };
