# Search tools

Build with `make` in the repository root.

- `cwc n d w code.txt K out.txt`: enumerates every weight-w word of length n (all threads) and
  lists those with at most K conflicts (distance < d) with the code. K = 0 gives the words that
  can simply be added; a record code with such words is not maximal.
- `mis2 words.txt n_init iters seed out.txt t seconds`: iterated local search for a maximum
  independent set in the conflict graph of the given words (words conflict when they share more
  than t = w - d/2 ones). The first n_init words must form a valid code; free insertions,
  (1,2)-swaps and random forced insertions with undo.
- `rr.py n d w code.txt out.txt seed rounds work_dir [region_fraction] [seconds]`: ruin and
  recreate. Each round drops the code words that match a random coordinate pattern (about the
  given fraction of the code), lists every word compatible with the rest (`cwc`, K = 0), solves
  that region with `mis2`, and keeps the result if it is at least as large.

These are a baseline. They work best on large codes built by structured constructions, which
often leave room; deep local optima (codes already polished by local search) need new ideas.

## Whole-space engine (stronger)

- `hunt n d w code.txt out.txt seconds seed`: the same iterated local search, but over the whole
  space of weight-w words at once. The conflict graph is never stored: one conflict counter per
  word of the space (indexed by its combinatorial rank) and the neighbours of a word are generated
  on the fly (swap up to d/2-1 ones with zeros). Moves: free insertions, (1,2)-swaps and forced
  insertion of a word with one or two conflicts found next to a random code word, with undo.
  Needs about 6 bytes per word of the space (C(n,w)). On A(26,6,11) it went from 12548 to 12668 in
  one minute; one overnight run over the whole table raised 15 cells.
- `hunt3 n d w code.txt out.txt seconds seed [profile]`: `hunt` with candidate buckets. Every word
  outside the code with 1 to 6 conflicts sits in a bucket by its conflict count, and a forced
  insertion draws from the cheapest non-empty bucket over the whole space instead of probing next
  to a random code word. The bucket idea comes from Masoud's `hunt_cached_buckets.c`; here it works
  without the full adjacency table, so memory stays at about 10 bytes per word of the space. A
  neighbour cache is used only when it fits in `CACHE_GB` (default 4). `SNAP=prefix` writes plateau
  snapshots for a later exact repair. On A(25,6,11), three minutes from the 8734-word code:
  `hunt` stays at 8734, `hunt3` reaches 8741 to 8747. For d=4 both stop at the same sizes.
  Words are 64 bits wide, so it also covers the lists for longer codes (n up to 64, C(n,w) below
  2^32): one minute on A(40,4,5) went from 17495 to 17500.
- `vfy n d w code.txt`: checks a code by looking up every conflict neighbour of every word in a
  hash set (all pairs for small codes).

Build: `cc -O3 -march=native -o hunt hunt.c`, `cc -O3 -march=native -o hunt3 hunt3.c` and `cc -O3 -march=native -o vfy vfy.c`.
