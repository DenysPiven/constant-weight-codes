# Upper bounds

`bounds.json` lists published upper bounds that are lower than the upper bound in Brouwer's table.
Each entry: `n, d, w, bound` (A(n,d,w) <= bound), `previous` (the table's upper bound when it was
added), `author`, `github`, `date`, `method` and `link` (where the proof or certificate is).

Upper bounds are proofs, not codes, so this repository does not check them; the `method` field says
how each was obtained and that it was not re-verified here. `tools/records.py` copies the entries to
`docs/data/upper.json` for the site.
