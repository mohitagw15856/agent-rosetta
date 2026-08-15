#!/usr/bin/env node
// agent-rosetta — convert agent rules between tools, and diff their capabilities.
//
//   npx agent-rosetta convert CLAUDE.md --to cursor,copilot
//   npx agent-rosetta convert CLAUDE.md --to cursor --dry-run
//   npx agent-rosetta diff claude-code cursor
//   npx agent-rosetta list
//
// What it converts: the target path and the frontmatter each format requires.
// What it does not: your prose. Every generated file says so at the top.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, basename } from 'node:path';
import { parseYaml, parseFrontmatter } from '../lib/yaml.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const SUPPORT = { full: '✅', partial: '🟡', none: '❌' };

const features = parseYaml(readFileSync(ROOT + 'features.yml', 'utf8')).features;
const tools = Object.fromEntries(
  readdirSync(ROOT + 'tools/')
    .filter((f) => f.endsWith('.yml'))
    .map((f) => {
      const t = parseYaml(readFileSync(ROOT + 'tools/' + f, 'utf8'));
      t.slug = f.replace(/\.yml$/, '');
      return [t.slug, t];
    })
);

// ---------------------------------------------------------------------------
// Target formats. Each says where the file goes and what frontmatter it needs.
// Anything not listed here has no distinct rules format worth converting to.
// ---------------------------------------------------------------------------
const TARGETS = {
  'claude-code': {
    path: () => 'CLAUDE.md',
    frontmatter: null,
  },
  'codex-cli': {
    path: () => 'AGENTS.md',
    frontmatter: null,
  },
  opencode: {
    path: () => 'AGENTS.md',
    frontmatter: null,
  },
  'gemini-cli': {
    path: () => 'GEMINI.md',
    frontmatter: null,
  },
  cursor: {
    path: (name) => `.cursor/rules/${name}.mdc`,
    // Cursor decides when to apply a rule from this frontmatter. alwaysApply
    // true is the closest equivalent to a repo-wide CLAUDE.md; narrow it with
    // globs once you know which files the rule is actually about.
    frontmatter: (name) =>
      ['---', `description: ${name} rules, converted by agent-rosetta`, 'globs:', 'alwaysApply: true', '---'].join('\n'),
  },
  copilot: {
    path: () => '.github/copilot-instructions.md',
    frontmatter: null,
  },
  'copilot-scoped': {
    path: (name) => `.github/instructions/${name}.instructions.md`,
    // applyTo is required; '**' means every file, matching a repo-wide rule.
    frontmatter: () => ['---', "applyTo: '**'", '---'].join('\n'),
  },
  windsurf: {
    path: (name) => `.windsurf/rules/${name}.md`,
    frontmatter: null,
  },
  cline: {
    path: (name) => `.clinerules/${name}.md`,
    frontmatter: null,
  },
  aider: {
    path: () => 'CONVENTIONS.md',
    frontmatter: null,
    note: 'Aider does not auto-load this — add `read: CONVENTIONS.md` to .aider.conf.yml, or pass --read.',
  },
};

const NOTICE = (from) =>
  `<!-- Converted from ${from} by agent-rosetta. The path and frontmatter were\n` +
  `     translated; the content was not. Read it before you trust it. -->`;

// ---------------------------------------------------------------------------
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? null : argv[i + 1];
};
const has = (n) => argv.includes(`--${n}`);

function usage(code = 0) {
  console.log(`agent-rosetta — one set of rules, every agent

  convert <file> --to <targets>   comma-separated: ${Object.keys(TARGETS).join(', ')}
          [--dry-run]             print what would be written, write nothing
          [--name <slug>]         basename for formats that use one (default: derived)
  diff <toolA> <toolB>            what one has that the other does not
  list                            every tool in the matrix

${Object.keys(tools).length} tools, ${features.length} capabilities. No dependencies, no network.`);
  process.exit(code);
}

if (!cmd || has('help') || cmd === '-h') usage(cmd ? 0 : 2);

// ---------------------------------------------------------------------------
if (cmd === 'list') {
  for (const t of Object.values(tools).sort((a, b) => a.slug.localeCompare(b.slug))) {
    const yes = features.filter((f) => t.features[f.key].support === 'full').length;
    console.log(`  ${t.slug.padEnd(14)} ${String(t.name).padEnd(18)} ${yes}/${features.length} full`);
  }
  process.exit(0);
}

// ---------------------------------------------------------------------------
if (cmd === 'diff') {
  const [a, b] = [argv[1], argv[2]].map((s) => tools[s]);
  if (!a || !b) {
    console.error(`usage: agent-rosetta diff <toolA> <toolB>\nknown: ${Object.keys(tools).join(', ')}`);
    process.exit(2);
  }
  console.log(`\n  ${a.name}  vs  ${b.name}\n`);
  const rank = { full: 2, partial: 1, none: 0 };
  let differences = 0;
  for (const f of features) {
    const ca = a.features[f.key];
    const cb = b.features[f.key];
    if (ca.support === cb.support) continue;
    differences++;
    const better = rank[ca.support] > rank[cb.support] ? a : b;
    console.log(`  ${f.label}`);
    console.log(`    ${SUPPORT[ca.support]} ${a.name}: ${ca.detail}`);
    console.log(`    ${SUPPORT[cb.support]} ${b.name}: ${cb.detail}`);
    console.log(`    → ${better.name} is ahead here\n`);
  }
  if (!differences) console.log('  Identical across every axis.\n');
  else console.log(`  ${differences} of ${features.length} capabilities differ.\n`);
  process.exit(0);
}

// ---------------------------------------------------------------------------
if (cmd === 'convert') {
  const src = argv[1];
  const to = flag('to');
  if (!src || !to) usage(2);
  if (!existsSync(src)) {
    console.error(`no such file: ${src}`);
    process.exit(2);
  }

  const raw = readFileSync(src, 'utf8');
  // Strip any frontmatter the source carried — the target gets its own, and
  // leaving a stale `alwaysApply` in a CLAUDE.md is exactly the kind of quiet
  // breakage this tool exists to prevent.
  let body = raw;
  try {
    body = parseFrontmatter(raw).body;
  } catch {
    /* not frontmatter, use as-is */
  }

  const name = flag('name') || basename(src).replace(/\.(md|mdc)$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'rules';
  const targets = to.split(',').map((s) => s.trim()).filter(Boolean);

  let wrote = 0;
  for (const key of targets) {
    const t = TARGETS[key];
    if (!t) {
      console.error(`✗ unknown target "${key}" — known: ${Object.keys(TARGETS).join(', ')}`);
      continue;
    }
    const outPath = t.path(name);
    const fm = t.frontmatter ? t.frontmatter(name) + '\n\n' : '';
    const content = `${fm}${NOTICE(src)}\n\n${body.replace(/^\n+/, '')}`;

    if (has('dry-run')) {
      console.log(`\n${'─'.repeat(60)}\n  would write ${outPath}\n${'─'.repeat(60)}`);
      console.log(content.split('\n').slice(0, 14).join('\n'));
      if (content.split('\n').length > 14) console.log('  …');
    } else {
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, content);
      console.log(`✓ ${outPath}`);
      wrote++;
    }
    if (t.note) console.log(`  ⓘ ${t.note}`);
  }

  if (!has('dry-run') && wrote) {
    console.log(`\n${wrote} file(s) written. The paths and frontmatter were converted; the content was not.`);
    console.log('Read each one before committing — a rules file written for another tool rarely lands unchanged.');
  }
  process.exit(0);
}

usage(2);
