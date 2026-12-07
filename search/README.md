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
