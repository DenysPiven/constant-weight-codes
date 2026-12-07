# Codes

New records, one pair of files per code, in the folder of its distance:

    codes/d<d>/a<n>.<d>.<w>.<size>.txt    one word per line, hexadecimal (bit i = coordinate i)
    codes/d<d>/a<n>.<d>.<w>.<size>.json   who, when, how

Example `codes/d6/a26.6.11.12514.json`:

```json
{
  "author": "Your Name",
  "github": "your-handle",
  "date": "2026-12-07",
  "method": "Two or three sentences: start code, search method, run time.",
  "previous": 12504,
  "link": "optional: where the code was first posted"
}
```

`previous` is the best known size before your code (the map shows it); `link` is for codes
first posted elsewhere (a paper, a repository, a post), so the original author is credited.
Your entry on the site's leaderboard is keyed by `github` (or `author` if empty).

Only weights w <= n/2 are listed in the table; a code of weight n - w counts for the same cell.
The pull request check (`tools/check_pr.py`) runs `verify.py` over all pairs and accepts a code
only when it beats the best value known so far.
