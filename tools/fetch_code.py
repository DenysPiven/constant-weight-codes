"""Download the current record code of a cell from Brouwer's site and write it as hex words.

Usage: python tools/fetch_code.py <n> <d> <w> [out.txt]
Reads the link from docs/data/table.json; handles the site's formats (hex, packed hex, 0/1 rows,
`$EXEC orbit` permutation generators, `$EXEC cycle`). The result is checked before writing.
If this repository already holds a larger code for the cell (codes/), that one is used.
"""
import glob
import json
import os
import re
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from load import load  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def main():
    n, d, w = (int(x) for x in sys.argv[1:4])
    out = sys.argv[4] if len(sys.argv) > 4 else f"a{n}.{d}.{w}.start.txt"
    mine = sorted(glob.glob(os.path.join(ROOT, "codes", f"d{d}", f"a{n}.{d}.{w}.*.txt")),
                  key=lambda p: int(re.findall(r"\.(\d+)\.txt$", p)[0]))
    cells = {(c["n"], c["d"], c["w"]): c for c in json.load(open(os.path.join(ROOT, "docs", "data", "table.json")))["cells"]}
    c = cells.get((n, d, w)) or cells.get((n, d, n - w))
    if c is None:
        sys.exit(f"A({n},{d},{w}) is not in the table")
    if mine and int(re.findall(r"\.(\d+)\.txt$", mine[-1])[0]) > c["lo"]:
        words = [int(l.split()[0], 16) for l in open(mine[-1]) if l.strip() and not l.startswith(("$", "#"))]
        print(f"using this repository's record {os.path.basename(mine[-1])}")
    else:
        if not c["link"]:
            sys.exit(f"A({n},{d},{w}) = {c['lo']}: the table links no code file for this cell")
        tmp = out + ".download"
        req = urllib.request.Request(c["link"], headers={"User-Agent": "constant-weight-codes fetch"})
        with urllib.request.urlopen(req, timeout=60) as r:
            open(tmp, "wb").write(r.read())
        try:
            words = sorted(set(load(tmp, n)))
        except ValueError as e:
            sys.exit(f"cannot read {c['link']}: {e} (generator pages like i<n>.<w> need manual work)")
        finally:
            os.remove(tmp)
        if words and all(bin(x).count("1") == n - w for x in words):
            words = [x ^ ((1 << n) - 1) for x in words]
    sys.path.insert(0, ROOT)
    from verify import min_distance
    if any(bin(x).count("1") != w for x in words):
        sys.exit("downloaded code has words of the wrong weight; not written")
    if min_distance(words) < d:
        sys.exit("downloaded code fails the distance check; not written")
    open(out, "w").write("".join("%08X\n" % x for x in words))
    print(f"A({n},{d},{w}): {len(words)} words -> {out} (table lower bound {c['lo']}, upper {c['hi']})")


if __name__ == "__main__":
    main()
