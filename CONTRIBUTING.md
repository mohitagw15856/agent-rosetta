# Contributing

## Correct a cell (most valuable)

Every entry ships `verified: null` — written from documentation and marked as
unchecked rather than presented as confirmed. If you use one of these tools
daily, you know which cells are wrong. Fix the cell, set `verified` to today,
and the matrix gets more trustworthy.

## Add a tool

One file in `tools/`. **It must answer every axis in `features.yml`** — a
missing cell fails CI. That rule exists because a matrix with holes is worse
than no matrix: readers assume a blank means "no" and act on it.

```yaml
name: Some Agent
vendor: Someone
docs: https://example.com/docs      # must resolve; checked monthly
features:
  project_rules:
    support: full                   # full | partial | none
    detail: "`.someagent/rules.md`"  # required — a ✅ with no path is not an answer
  # ... one entry per key in features.yml
verified: 2026-08-15
```

### Calibrating `support`

- **full** — works the way a user of the other tools would expect, with a documented path or command.
- **partial** — exists but with a real caveat: a different model, a narrower scope, requires manual invocation.
- **none** — no equivalent. Say what the tool does *instead* in `detail`; that is usually the interesting part.

Resist grading generously. The matrix is only useful if 🟡 means something.

## Add a capability axis

`features.yml`, then fill it in for **every** existing tool in the same PR —
CI enforces this. Adding an axis is a bigger change than adding a tool, so the
bar is higher: it should be a question a team genuinely has to answer when
adopting a second agent, not a feature one vendor happens to market.

## Add a conversion target

`TARGETS` in `bin/rosetta.mjs`: the output path and the frontmatter the format
requires. Keep the converter honest — it translates paths and frontmatter, not
prose, and every file it writes says so. Do not add "smart" rewriting; a
converter that silently edits your instructions is worse than a copy-paste.

## Local commands

```bash
node scripts/build.mjs                                  # validate + regenerate the matrix
node bin/rosetta.mjs diff claude-code cursor
node bin/rosetta.mjs convert CLAUDE.md --to cursor --dry-run
```

No dependencies.
