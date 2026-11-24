# Domain Docs

Single context: one `GLOSSARY.md` and `docs/adr/` at the repo root.

## Before exploring, read these

- **`GLOSSARY.md`**: the project's vocabulary.
- **`docs/adr/`**: ADRs touching the area you're about to work in.
- **`docs/*.md`**: design notes (`backlog.md` shipped, `timetable.md`
  planned) when they cover the area.

Proceed silently when a file is missing; `/domain-modeling` creates them
lazily when terms or decisions get resolved.

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor
proposal, a hypothesis, a commit), use the glossary term, never a word from
its _Avoid_ list. A concept missing from the glossary is a signal: either
you're inventing language the project doesn't use (reconsider) or there's a
real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

When your output contradicts an ADR, say so explicitly:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
