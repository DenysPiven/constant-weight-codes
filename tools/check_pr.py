"""Check a pull request that submits codes. Run from the repository root:

    python tools/check_pr.py <base-ref>        # e.g. origin/main

Rules: the pull request only adds files under codes/d<d>/, in pairs a<n>.<d>.<w>.<size>.txt
and .json; every code passes verify.py; its size beats the best known value (the table's
lower bound and every code already in codes/) and does not exceed the table's upper bound;
the .json names an author, a date and a method. Prints ACCEPTED or REJECTED with reasons.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from records import collect  # noqa: E402


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else "origin/main"
    diff = subprocess.run(["git", "diff", "--name-status", f"{base}...HEAD"], capture_output=True, text=True, cwd=ROOT)
    if diff.returncode:
        sys.exit("REJECTED: cannot diff against " + base + ": " + diff.stderr.strip())
    changes = [l.split("\t") for l in diff.stdout.strip().splitlines() if l.strip()]
    problems, codes = [], []
    for ch in changes:
        status, path = ch[0], ch[-1]
        m = re.match(r"^codes/d(\d+)/a(\d+)\.(\d+)\.(\d+)\.(\d+)\.(txt|json)$", path)
        if not status.startswith("A"):
            problems.append(f"{path}: only new files are accepted (status {status})")
        elif not m:
            problems.append(f"{path}: not a code file (codes/d<d>/a<n>.<d>.<w>.<size>.txt or .json)")
        elif m.group(1) != m.group(3):
            problems.append(f"{path}: folder d{m.group(1)} does not match d={m.group(3)}")
        elif m.group(6) == "txt":
            codes.append((path, *map(int, m.group(2, 3, 4, 5))))
    if not changes:
        problems.append("the pull request changes nothing")
    table = {(c["n"], c["d"], c["w"]): c for c in json.load(open(os.path.join(ROOT, "docs", "data", "table.json")))["cells"]}
    existing = [r for r in collect() if r["file"] not in {c[0] for c in codes}]
    for path, n, d, w, size in codes:
        cell = table.get((n, d, w)) or table.get((n, d, n - w))
        if cell is None:
            problems.append(f"{path}: A({n},{d},{w}) is not a cell of the table")
            continue
        best = max([cell["lo"]] + [r["size"] for r in existing if (r["n"], r["d"]) == (n, d) and r["w"] in (w, n - w)])
        if size <= best:
            problems.append(f"{path}: {size} does not beat the best known {best}")
        if size > cell["hi"]:
            problems.append(f"{path}: {size} exceeds the upper bound {cell['hi']}; the code must be wrong")
        meta = path[:-4] + ".json"
        if not os.path.exists(os.path.join(ROOT, meta)):
            problems.append(f"{path}: missing {meta}")
        else:
            try:
                info = json.load(open(os.path.join(ROOT, meta)))
                for k in ("author", "date", "method"):
                    if not str(info.get(k, "")).strip():
                        problems.append(f"{meta}: field '{k}' is empty")
            except ValueError as e:
                problems.append(f"{meta}: not valid JSON ({e})")
        r = subprocess.run([sys.executable, os.path.join(ROOT, "verify.py"), os.path.join(ROOT, path)], capture_output=True, text=True)
        print(r.stdout.strip() or r.stderr.strip())
        if r.returncode:
            problems.append(f"{path}: verification failed")
    for ch in changes:
        if ch[-1].endswith(".json") and not os.path.exists(os.path.join(ROOT, ch[-1][:-5] + ".txt")):
            problems.append(f"{ch[-1]}: no matching .txt code")
    if problems:
        print("REJECTED:")
        for p in problems:
            print("  - " + p)
        sys.exit(1)
    print(f"ACCEPTED: {len(codes)} new record(s)")


if __name__ == "__main__":
    main()
