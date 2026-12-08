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
- `vfy n d w code.txt`: checks a code by looking up every conflict neighbour of every word in a
  hash set (all pairs for small codes).

Build: `cc -O3 -march=native -o hunt hunt.c` and `cc -O3 -march=native -o vfy vfy.c`.
