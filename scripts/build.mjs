#!/usr/bin/env node
// Validates tools/*.yml against features.yml and regenerates README.md.
// Run: node scripts/build.mjs

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseYaml } from '../lib/yaml.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const SUPPORT = { full: '✅', partial: '🟡', none: '❌' };

const features = parseYaml(readFileSync(ROOT + 'features.yml', 'utf8')).features;
const tools = readdirSync(ROOT + 'tools/')
  .filter((f) => f.endsWith('.yml'))
  .sort()
  .map((f) => {
    const t = parseYaml(readFileSync(ROOT + 'tools/' + f, 'utf8'));
    t.slug = f.replace(/\.yml$/, '');
    t.__file = `tools/${f}`;
    return t;
  });

// --- validate
const errs = [];
for (const t of tools) {
  if (!t.name) errs.push(`${t.__file}: missing "name"`);
  if (!/^https?:\/\//.test(String(t.docs || ''))) errs.push(`${t.__file}: "docs" must be a URL`);
  for (const f of features) {
    const cell = t.features?.[f.key];
    if (!cell) {
      errs.push(`${t.__file}: missing feature "${f.key}" — every tool must answer every axis`);
      continue;
    }
    if (!SUPPORT[cell.support]) {
      errs.push(`${t.__file}: features.${f.key}.support must be full | partial | none`);
    }
    if (!cell.detail) {
      errs.push(`${t.__file}: features.${f.key}.detail is required — a ✅ with no path is not an answer`);
    }
  }
  for (const key of Object.keys(t.features || {})) {
    if (!features.some((f) => f.key === key)) {
      errs.push(`${t.__file}: unknown feature "${key}" — add it to features.yml first`);
    }
  }
}
if (errs.length) {
  console.error(`✗ ${errs.length} problem(s):\n`);
  for (const e of errs) console.error('  ' + e);
  process.exit(1);
}

const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
const anchor = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const out = [];
out.push('<div align="center">');
out.push('');
out.push('<img src="assets/banner.svg" alt="agent-rosetta — one set of rules, every coding agent" width="820">');
out.push('');
out.push(
  `![tools](https://img.shields.io/badge/tools-${tools.length}-blue) ` +
    `![axes](https://img.shields.io/badge/capabilities-${features.length}-blue) ` +
    '![deps](https://img.shields.io/badge/dependencies-0-brightgreen)'
);
out.push('');
out.push('<img src="assets/demo.gif" alt="agent-rosetta in action" width="820">');
out.push('');
out.push('</div>');
out.push('');
out.push('');
out.push('**You run three coding agents. You maintain three copies of the same rules by hand.**');
out.push('');
out.push(
  'A capability matrix for AI coding agents — what each one calls its rules file, where MCP ' +
    'config lives, which support skills, subagents, hooks and headless runs. Plus a converter, ' +
    'because the answer to "we added Cursor" should not be copy-paste.'
);
out.push('');
out.push('');
out.push('```bash');
out.push('npx github:mohitagw15856/agent-rosetta convert CLAUDE.md --to cursor,copilot,codex-cli');
out.push('npx github:mohitagw15856/agent-rosetta diff claude-code cursor');
out.push('```');
out.push('');
out.push('Runs straight from this repo — nothing published to npm yet, nothing to install.');
out.push('');
out.push('---');
out.push('');
out.push('## The matrix');
out.push('');
out.push(`| Capability | ${tools.map((t) => `[${esc(t.name)}](#${anchor(t.name)})`).join(' | ')} |`);
out.push(`| --- | ${tools.map(() => ':-:').join(' | ')} |`);
for (const f of features) {
  out.push(
    `| **${esc(f.label)}** | ${tools
      .map((t) => SUPPORT[t.features[f.key].support])
      .join(' | ')} |`
  );
}
out.push('');
out.push('✅ full · 🟡 partial · ❌ none — the detail behind each cell is below, because ' +
  '"supports MCP" without the config path has never once helped anyone.');
out.push('');

out.push('## What each capability means');
out.push('');
out.push('| Capability | The question it answers |');
out.push('| --- | --- |');
for (const f of features) out.push(`| **${esc(f.label)}** | ${esc(f.question)} |`);
out.push('');

out.push('---');
out.push('');
for (const t of tools) {
  out.push(`## ${esc(t.name)}`);
  out.push('');
  out.push(`${esc(t.vendor)} · [docs](${t.docs})${t.verified ? ` · verified \`${t.verified}\`` : ' · ⚠️ unverified'}`);
  out.push('');
  out.push('| Capability | | Detail |');
  out.push('| --- | :-: | --- |');
  for (const f of features) {
    const c = t.features[f.key];
    out.push(`| ${esc(f.label)} | ${SUPPORT[c.support]} | ${esc(c.detail)} |`);
  }
  out.push('');
  out.push('<sub>[⬆ back to the matrix](#the-matrix)</sub>');
  out.push('');
}

out.push('---');
out.push('');
out.push('## Converting rules between tools');
out.push('');
out.push('```bash');
out.push('# one rules file to several targets');
out.push('npx github:mohitagw15856/agent-rosetta convert CLAUDE.md --to cursor,copilot');
out.push('');
out.push('# see what a conversion would write, without writing it');
out.push('npx github:mohitagw15856/agent-rosetta convert CLAUDE.md --to cursor --dry-run');
out.push('');
out.push('# what does tool A have that tool B does not?');
out.push('npx github:mohitagw15856/agent-rosetta diff claude-code cursor');
out.push('```');
out.push('');
out.push('The converter handles the parts that are mechanical and easy to get wrong: the target ' +
  'path, and the frontmatter each format requires (Cursor `.mdc` wants `description`/`globs`/' +
  '`alwaysApply`; Copilot `.instructions.md` wants `applyTo`). It does **not** rewrite your prose, ' +
  'and it says so in a header comment on every file it produces — a converted rules file is a ' +
  'starting point, not a finished one.');
out.push('');
out.push('### What does not convert');
out.push('');
out.push('- **Skills** have no equivalent in most tools. Converting one flattens it into always-on rules, which is usually wrong.');
out.push('- **Hooks** are per-tool executable config, not instructions. There is nothing to translate.');
out.push('- **MCP config** is close to portable but the file path and schema differ per tool. Listed above; not auto-converted.');
out.push('- **Subagent definitions** assume a delegation model most tools do not have.');
out.push('');
out.push('## A note on AGENTS.md');
out.push('');
out.push('`AGENTS.md` is the closest thing to a cross-tool standard, and the column above is the ' +
  'honest picture: several tools read it, most still prefer their own filename, and "reads it" ' +
  'covers a range from full parity to a fallback when the native file is missing. If you are ' +
  'starting fresh, `AGENTS.md` is the best single bet — and this matrix is how you check whether ' +
  'that bet still holds for the tools your team actually uses.');
out.push('');
out.push('## Contributing');
out.push('');
out.push('One file per tool in `tools/`. Every tool must answer **every** axis — a missing cell fails ' +
  'CI, because an incomplete matrix is worse than no matrix. See [CONTRIBUTING.md](CONTRIBUTING.md).');
out.push('');
out.push('## Licence');
out.push('');
out.push('Code MIT, data CC0.');
out.push('');
out.push('<sub>Generated by `scripts/build.mjs`. Do not edit this file directly.</sub>');

mkdirSync(ROOT + 'data', { recursive: true });
writeFileSync(ROOT + 'README.md', out.join('\n') + '\n');
writeFileSync(
  ROOT + 'data/matrix.json',
  JSON.stringify({ features, tools: tools.map(({ __file, ...t }) => t) }, null, 2) + '\n'
);
const unverified = tools.filter((t) => !t.verified).length;
console.log(
  `✓ built README.md + data/matrix.json — ${tools.length} tools × ${features.length} capabilities` +
    (unverified ? ` (${unverified} unverified)` : '')
);
