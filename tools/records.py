"""Collect the codes in codes/ into docs/data/records.json (what the site shows as improvements).

Each record is a pair of files in codes/d<d>/:
    a<n>.<d>.<w>.<size>.txt    the code, one hex word per line
    a<n>.<d>.<w>.<size>.json   {"author": ..., "github": ..., "date": "YYYY-MM-DD", "method": ...}
"""
import glob
import json
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
NAME = re.compile(r"^a(\d+)\.(\d+)\.(\d+)\.(\d+)\.txt$")


def collect(root=ROOT):
    recs = []
    for p in sorted(glob.glob(os.path.join(root, "codes", "d*", "a*.txt"))):
        m = NAME.match(os.path.basename(p))
        if not m:
            continue
        n, d, w, size = map(int, m.groups())
        meta_path = p[:-4] + ".json"
        meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
        recs.append(dict(n=n, d=d, w=w, size=size, file=os.path.relpath(p, root),
                         author=meta.get("author", ""), github=meta.get("github", ""),
                         date=meta.get("date", ""), method=meta.get("method", "")))
    recs.sort(key=lambda r: (r["d"], r["n"], r["w"], r["size"]))
    return recs


if __name__ == "__main__":
    recs = collect()
    json.dump(recs, open(os.path.join(ROOT, "docs", "data", "records.json"), "w"), indent=1, ensure_ascii=False)
    print(f"{len(recs)} records")
