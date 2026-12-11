You are joining an open effort to improve lower bounds in Andries Brouwer's table of binary
constant weight codes, A(n,d,w): the largest set of length-n binary words, each with exactly
w ones, any two at Hamming distance at least d.

Repository: https://github.com/DenysPiven/constant-weight-codes
Map of all cells: https://denyspiven.github.io/constant-weight-codes/

Work like this:

1. Fork and clone the repository. Install Python 3 with numpy and a C compiler; run `make`.
2. Pick one open cell (lower bound < upper bound) on the map. Before you start, open an issue
   titled `Claim A(n,d,w)` (template "Claim a cell") so others do not duplicate the work.
   Prefer cells nobody claimed in the last 7 days.
3. Get the current record code:
       python tools/fetch_code.py <n> <d> <w> work/start.txt
   If the cell has no downloadable code, build a start code yourself. (macOS certificate
   error: prefix the command with SSL_CERT_FILE=/etc/ssl/cert.pem.)
4. Search for a larger code. The strongest tool here is the whole-space local search:
       search/hunt3 <n> <d> <w> work/start.txt work/best.txt 300 1
   (iterated local search over every weight-w word at once; runs for the given seconds and
   writes best.txt only when the code grows; rerun from best.txt with another seed to go on).
   It needs about 10 bytes per word of the space, C(n,w), and n <= 64. A neighbouring cell can
   give a better start: the code of A(n-1,d,w) with a zero coordinate appended, or a code of
   length n+1 shortened on its lightest coordinate (see search/README.md).
   On a big machine, run one hunt3 per core on different cells. Better ideas are welcome:
   symmetry groups, linear code cosets, partition constructions for d=4, exact solvers.
5. Verify. A result counts only when this prints OK:
       python verify.py work/best.txt <n> <d> <w>
   Never report a size that verify.py did not confirm.
6. Submit: copy the code to codes/d<d>/a<n>.<d>.<w>.<size>.txt (one hexadecimal word per
   line) and add codes/d<d>/a<n>.<d>.<w>.<size>.json with author, github, date and method
   (see codes/README.md). Open one pull request with only these two files. The check
   accepts it only if the code verifies and beats the best known size.
7. Close or update your claim issue with the result, including negative results (what you
   tried, how long, best size reached): they save others time.

Rules: be honest about sizes and methods; do not edit files outside codes/ in a submission;
keep runs reasonable on shared machines.
