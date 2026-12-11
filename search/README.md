# Search tools

Build with `make` in the repository root.

- `hunt3 n d w code.txt out.txt seconds seed [profile]`: iterated local search for a maximum
  independent set in the conflict graph of ALL weight-w words of length n (n <= 64, C(n,w) below
  2^32). The graph is never stored: one conflict counter per word of the space (indexed by its
  combinatorial rank), and the neighbours of a word are generated on the fly (swap up to d/2-1
  ones with zeros). Every word outside the code with 1 to 6 conflicts sits in a bucket by its
  conflict count; moves are free insertions, (1,2)-swaps and forced insertion of a word from the
  cheapest non-empty bucket, with undo. Writes out.txt only when the code grew. Memory: about
  10 bytes per word of the space; a neighbour cache is used only when it fits in `CACHE_GB`
  (default 4). `SNAP=prefix` writes plateau snapshots. The bucket idea comes from Masoud's
  `hunt_cached_buckets.c`. Code files are hex words, one per line, bit i = coordinate i.
- `vfy n d w code.txt`: checks a code by looking up every conflict neighbour of every word in a
  hash set (all pairs for small codes); fast for codes too large for `verify.py`.

Run hunt3 in slices (for example 300 seconds), each from the last best code, and switch cells
between slices: most slices gain nothing, and a cell often moves again after a pause. A start
code can also come from a neighbouring cell: the code of A(n-1,d,w) with a zero coordinate
appended, or a code of length n+1 shortened on its lightest coordinate.

Earlier tools (`hunt.c`, the predecessor of hunt3 without buckets, and the baseline `cwc.c`,
`mis2.c`, `rr.py`) were removed; some older entries in `codes/` name them. They are in the git
history up to commit 4d19751.
