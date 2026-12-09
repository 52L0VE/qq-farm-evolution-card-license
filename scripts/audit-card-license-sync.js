#!/usr/bin/env node
'use strict';

// Audits the automatic upstream sync of qq-farm-evolution-card-license.
// pre  mode: before merging, detect upstream hunks likely to be shadowed by `-X ours`.
// post mode: after merging, verify the card-license feature is still intact.
// No third-party dependencies; only git and Node built-ins are used.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function parseArgs(argv) {
  const opts = {
    mode: 'auto',
    ours: 'HEAD',
    theirs: 'upstream/main',
    out: '',
    noFail: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--mode' && argv[i + 1]) opts.mode = argv[++i];
    else if (a === '--ours' && argv[i + 1]) opts.ours = argv[++i];
    else if (a === '--theirs' && argv[i + 1]) opts.theirs = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--no-fail') opts.noFail = true;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node scripts/audit-card-license-sync.js [--mode pre|post|auto] [--ours REF] [--theirs REF] [--out FILE] [--no-fail]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  if (!['pre', 'post', 'auto'].includes(opts.mode)) throw new Error(`Invalid --mode: ${opts.mode}`);
  return opts;
}

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function gitTry(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function refContent(ref, file) {
  return gitTry(['show', `${ref}:${file}`]);
}

function parseUnifiedZeroDiff(text) {
  const files = [];
  let current = null;
  let hunk = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git a\/(.*?) b\/(.*)$/.exec(line);
      current = { file: match ? match[2] : '', hunks: [] };
      files.push(current);
      hunk = null;
    } else if (line.startsWith('@@ ') && current) {
      const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!match) continue;
      hunk = {
        header: line.trim(),
        oldStart: Number(match[1]),
        oldCount: match[2] === undefined ? 1 : Number(match[2]),
        newStart: Number(match[3]),
        newCount: match[4] === undefined ? 1 : Number(match[4]),
        added: [],
        removed: [],
      };
      current.hunks.push(hunk);
    } else if (hunk) {
      if (line.startsWith('+')) hunk.added.push(line.slice(1));
      else if (line.startsWith('-')) hunk.removed.push(line.slice(1));
    }
  }
  return files;
}

function oldRange(hunk) {
  if (hunk.oldCount === 0) {
    return { start: hunk.oldStart - 1, end: hunk.oldStart, point: true };
  }
  return { start: hunk.oldStart, end: hunk.oldStart + hunk.oldCount - 1, point: false };
}

function rangesOverlap(a, b) {
  return a.start <= b.end && b.start <= a.end;
}

function meaningfulLines(lines) {
  return lines.map((l) => l.trim()).filter((l) => l.length > 0);
}

function missingRuns(addedLines, headContent) {
  if (!headContent) return [];
  const runs = [];
  let run = [];
  const flush = () => {
    // A single missing line inside an overlapping hunk can break runtime
    // (e.g. a dropped destructured parameter), so flag runs of one line too.
    if (run.length >= 1 && run.every((l) => !headContent.includes(l))) runs.push(run.slice());
    run = [];
  };
  for (const raw of addedLines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    run.push(line);
  }
  flush();
  return runs;
}

function keptRemovals(removedLines, headContent) {
  if (!headContent) return [];
  return meaningfulLines(removedLines).filter((l) => headContent.includes(l));
}

function snippet(lines, max = 14) {
  const body = lines.slice(0, max).join('\n');
  return lines.length > max ? `${body}\n... (+${lines.length - max} more)` : body;
}

function analyzePre(opts) {
  const base = git(['merge-base', opts.ours, opts.theirs]).trim();
  const upstreamDiff = parseUnifiedZeroDiff(git(['diff', '--no-color', '--unified=0', base, opts.theirs]));
  const localDiff = parseUnifiedZeroDiff(git(['diff', '--no-color', '--unified=0', base, opts.ours]));

  const localByFile = new Map();
  for (const file of localDiff) localByFile.set(file.file, file.hunks);

  const findings = [];
  for (const file of upstreamDiff) {
    const localHunks = localByFile.get(file.file) || [];
    const headContent = refContent(opts.ours, file.file);
    for (const hunk of file.hunks) {
      const upstreamRange = oldRange(hunk);
      const overlapping = localHunks.filter((h) => rangesOverlap(upstreamRange, oldRange(h)));
      // Pre-merge: only hunks overlapping card-license changes can be shadowed
      // by `-X ours`; non-overlapping upstream hunks merge cleanly.
      if (!overlapping.length) continue;

      const missing = missingRuns(hunk.added, headContent);
      const kept = keptRemovals(hunk.removed, headContent);

      const signals = ['overlap-with-card-license-change'];
      if (missing.length) signals.push('upstream-added-lines-may-be-lost');
      if (kept.length >= 2) signals.push('upstream-removed-lines-may-be-kept');

      findings.push({
        file: file.file,
        severity: missing.length || kept.length >= 2 ? 'high' : 'medium',
        signals,
        upstreamHunk: hunk.header,
        localHunks: overlapping.map((h) => h.header),
        upstreamAdded: hunk.added,
        upstreamRemoved: hunk.removed,
        missingRuns: missing,
        keptRemovals: overlapping.length ? kept : [],
      });
    }
  }

  return {
    mode: 'pre',
    base,
    stats: {
      upstreamFiles: upstreamDiff.length,
      upstreamHunks: upstreamDiff.reduce((n, f) => n + f.hunks.length, 0),
      localFiles: localDiff.length,
      findings: findings.length,
      high: findings.filter((f) => f.severity === 'high').length,
    },
    findings,
  };
}

const CRITICAL_FILES = [
  'core/src/config/license-config.js',
  'core/src/controllers/admin-card-routes.js',
  'core/src/controllers/admin-user-routes.js',
  'core/src/services/license.js',
  'web/src/components/admin/AdminCardPanel.vue',
  'web/src/components/admin/AdminUserPanel.vue',
  'web/src/composables/useAdminCards.ts',
  'web/src/composables/useAdminUsers.ts',
  'web/src/views/Renewal.vue',
];

const CRITICAL_MARKERS = [
  ['core/src/controllers/admin-card-routes.js', ['/api/card-claim/status', '/api/admin/cards']],
  ['core/src/controllers/admin-auth-routes.js', ['cardCode', 'registerUser']],
  ['core/src/models/user-store.js', ['cardCode', 'registerUser']],
];

const PRIVATE_UI_FILE = 'web/src/components/Sidebar.vue';

function analyzePost(opts, patchCommit) {
  const findings = [];
  const treeFiles = new Set(git(['ls-tree', '-r', '--name-only', opts.ours]).split('\n'));

  for (const file of CRITICAL_FILES) {
    if (!treeFiles.has(file)) {
      findings.push({
        file,
        severity: 'high',
        signals: ['critical-card-license-file-missing'],
        detail: 'File removed from the merged tree',
      });
    }
  }

  for (const [file, markers] of CRITICAL_MARKERS) {
    const content = refContent(opts.ours, file);
    if (content === null) {
      findings.push({
        file,
        severity: 'high',
        signals: ['critical-card-license-file-missing'],
        detail: 'Marker file not present in the merged tree',
      });
      continue;
    }
    const absent = markers.filter((m) => !content.includes(m));
    if (absent.length) {
      findings.push({
        file,
        severity: 'high',
        signals: ['card-license-marker-missing'],
        detail: `Missing markers: ${absent.join(', ')}`,
      });
    }
  }

  const sidebar = refContent(opts.ours, PRIVATE_UI_FILE);
  if (sidebar === null) {
    findings.push({
      file: PRIVATE_UI_FILE,
      severity: 'high',
      signals: ['private-ui-file-missing'],
      detail: 'Sidebar file not present in the merged tree',
    });
  }
  const sourceMarkers = gitTry(['grep', '-I', '-n', '-E',
    'XyhTender/qq-farm-automation-bot|i-carbon-logo-github|开源地址|Xb-Fishing/qq-farm-evolution',
    opts.ours, '--', 'web/src']);
  if (sourceMarkers) {
    findings.push({
      file: 'web/src',
      severity: 'high',
      signals: ['source-link-visible'],
      detail: 'Source-link marker found in frontend source',
    });
  }

  if (patchCommit) {
    const deletedByUpstream = gitTry(['show', '--diff-filter=D', '--name-only', '--format=', patchCommit]);
    if (deletedByUpstream) {
      for (const file of deletedByUpstream.split('\n').map((l) => l.trim()).filter(Boolean)) {
        if (!treeFiles.has(file) && !CRITICAL_FILES.includes(file)) {
          findings.push({
            file,
            severity: 'medium',
            signals: ['card-license-patch-file-missing'],
            detail: 'File deleted by upstream removal commit is absent after merge',
          });
        }
      }
    }
  }

  return {
    mode: 'post',
    base: git(['rev-parse', '--short', opts.ours]).trim(),
    stats: {
      criticalFiles: CRITICAL_FILES.length,
      privateUiChecks: 1,
      findings: findings.length,
    },
    findings,
  };
}

function renderReport(result, opts) {
  const now = new Date().toISOString();
  const lines = [
    '# 卡密授权自动同步审查报告',
    '',
    `- 生成时间：${now}`,
    `- 审查模式：${result.mode}`,
    `- 本地分支（ours）：\`${opts.ours}\``,
    `- 上游分支（theirs）：\`${opts.theirs}\``,
    `- 比较基线：\`${result.base}\``,
    '',
    '## 摘要',
    '',
  ];

  if (result.mode === 'pre') {
    lines.push(
      `- 上游改动文件：${result.stats.upstreamFiles}，hunk：${result.stats.upstreamHunks}`,
      `- 本地卡密侧改动文件：${result.stats.localFiles}`,
      `- 与卡密改动重叠的上游 hunk：${result.stats.findings}（其中高风险 ${result.stats.high}）`,
      '',
      '> 说明：本报告在合并前生成。只列出与卡密补丁改动行范围重叠的上游 hunk——这些是 `-X ours` 可能吞掉上游修复的位置；未重叠的上游改动会被正常合并，不需要审查。',
      '',
    );
  } else {
    lines.push(
      `- 关键文件检查：${result.stats.criticalFiles} 项`,
      `- 私密界面检查：${result.stats.privateUiChecks} 项`,
      `- 异常：${result.stats.findings}`,
      '',
      '> 说明：本报告在合并后生成，验证卡密授权核心文件、关键路由以及侧边栏源码链接是否已隐藏。',
      '',
    );
  }

  if (!result.findings.length) {
    lines.push('未发现可疑项。', '');
  } else {
    lines.push('## 可疑项', '');
    for (const [i, finding] of result.findings.entries()) {
      lines.push(
        `### ${i + 1}. \`${finding.file}\` — ${finding.severity}`,
        '',
        `- 信号：${finding.signals.join(', ')}`,
      );
      if (finding.detail) lines.push(`- 详情：${finding.detail}`);
      if (finding.upstreamHunk) lines.push(`- 上游 hunk：\`${finding.upstreamHunk}\``);
      if (finding.localHunks && finding.localHunks.length) {
        lines.push(`- 本地重叠 hunk：${finding.localHunks.map((h) => `\`${h}\``).join(', ')}`);
      }
      if (finding.missingRuns && finding.missingRuns.length) {
        lines.push('- 上游新增但卡密侧未出现的代码段：', '', '```diff');
        for (const run of finding.missingRuns) lines.push(...run.map((l) => `+${l}`));
        lines.push('```', '');
      }
      if (finding.upstreamAdded && finding.upstreamAdded.length) {
        lines.push('- 上游 hunk 新增行：', '', '```diff');
        lines.push(snippet(finding.upstreamAdded).split('\n').map((l) => `+${l}`).join('\n'));
        lines.push('```', '');
      }
      if (finding.upstreamRemoved && finding.upstreamRemoved.length) {
        lines.push('- 上游 hunk 删除行：', '', '```diff');
        lines.push(snippet(finding.upstreamRemoved).split('\n').map((l) => `-${l}`).join('\n'));
        lines.push('```', '');
      }
      if (finding.keptRemovals && finding.keptRemovals.length) {
        lines.push('- 上游已删除但卡密侧仍保留的行：', '', '```diff');
        lines.push(snippet(finding.keptRemovals).split('\n').map((l) => `-${l}`).join('\n'));
        lines.push('```', '');
      }
      lines.push('');
    }
  }

  return `${lines.join('\n')}\n`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const isAncestor = gitTry(['merge-base', '--is-ancestor', opts.theirs, opts.ours]) !== null;
  let mode = opts.mode;
  if (mode === 'auto') mode = isAncestor ? 'post' : 'pre';

  const patchCommit = gitTry(['rev-list', '--all', '--grep=^fix: remove paid account and packaging features$', '-n', '1']);
  const result = mode === 'pre' ? analyzePre(opts) : analyzePost(opts, patchCommit ? patchCommit.trim() : '');
  const report = renderReport(result, opts);

  if (opts.out) {
    const dir = path.dirname(path.resolve(opts.out));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(opts.out, report, 'utf8');
  }
  process.stdout.write(report);

  const high = result.findings.filter((f) => f.severity === 'high').length;
  if (high > 0 && !opts.noFail) process.exitCode = 1;
}

try {
  main();
} catch (err) {
  process.stderr.write(`audit failed: ${err && err.message ? err.message : String(err)}\n`);
  process.exitCode = 2;
}
