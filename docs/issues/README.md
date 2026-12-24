# Issues

Known problems, one file each: `0001-short-name.md`, with the next free number. Numbers are never used twice, so fixed issues keep their file.

The repo is public: no buyers' data, order numbers, passwords or tokens.

What's open: `grep -rL "^Status: fixed" docs/issues --include="0*.md"`

## Status

- `open`: not fixed yet.
- `planned`: has an approved plan, with its path.
- `fixed`: with the date. Set it in the commit that has the fix.

## Template

```md
# What goes wrong, in one sentence

Status: open
Found: 2026-12-24, how, and whether it was tested or only read in the code

**What happens:** what staff see, and when.

**Until it's fixed:** what staff can do meanwhile.

**Why:** the cause, with the function or file.

**Fix:** what to do, or "To decide:" with the options.
```
