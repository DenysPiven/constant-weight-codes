# Constant weight codes

An open, verifiable effort to raise the lower bounds in Andries Brouwer's
[table of bounds for binary constant weight codes](https://aeb.win.tue.nl/codes/Andw.html).

**Map and progress:** https://denyspiven.github.io/constant-weight-codes/

A(n,d,w) is the largest number of binary words of length n, each with exactly w ones, such
that any two differ in at least d positions. For most parameters only bounds are known:
a lower bound (somebody built a code that large) and an upper bound (a proof that no larger
code exists). This repository mirrors the table, shows how far apart the bounds are, and
collects new codes that beat the lower bounds, each one checked by a program.

## What is here

| Path | What it is |
|---|---|
| `docs/data/table.json` | every cell of Brouwer's table: n, d, w, lower and upper bound, source labels, link to the record code. Synced daily. |
| `docs/data/sources.json` | what each source label means (papers, emails, constructions) |
| `codes/` | new record codes submitted here, with who and how |
| `verify.py` | checks a code: length, weight, distinct words, every pair at distance >= d |
| `tools/` | table sync, record download (`fetch_code.py`), pull request check |
| `search/` | baseline search tools in C and Python |
| `docs/` | the map, served by GitHub Pages straight from this folder |
| `AGENT_PROMPT.md` | a ready prompt to point a coding agent at an open cell |

## Take part

1. Pick an open cell on the map and open a `Claim A(n,d,w)` issue.
2. `make`, then `python tools/fetch_code.py n d w work/start.txt` to get the record code.
3. Search (see `search/` and [AGENT_PROMPT.md](AGENT_PROMPT.md)).
4. `python verify.py work/best.txt n d w` must print OK.
5. Pull request with `codes/d<d>/a<n>.<d>.<w>.<size>.txt` and `.json`; the check runs the
   verifier over all pairs and accepts only codes that beat the best known size.

Details: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The table, its bounds and the record codes are the work of Andries Brouwer and of everyone
listed in its sources. This repository only mirrors them with attribution and links back to
the original page. New bounds found here are reported to the table's maintainer.

Codes first published elsewhere (other repositories, papers, posts) are added to `codes/` with
their author, date and a link to the original publication, after `verify.py` confirms them.

Where Brouwer's table lists lower bounds only (the d=4 table, A(n,4,5), A(n,8,8), A(n,12,12),
A(n,14,14)) and marks no optimum, the map shows the iterated Johnson bound computed from smaller
cells (source label `J`).

The map also covers the table's separate lists for longer codes of one fixed weight (for example
A(n,8,5) up to n = 64 and A(n,14,8) up to n = 76); in `table.json` these cells carry `"long": true`.
Where such a list gives only an upper bound for a length, the lower bound of the previous length
is used (source label `mono`). The search tools in `search/` take words of at most 32 bits, so
they do not reach these cells yet; `verify.py` and `tools/fetch_code.py` do.