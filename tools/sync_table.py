"""Fetch Andries Brouwer's table of bounds for binary constant weight codes and write
docs/data/table.json (every cell with its bounds, labels and record-code link) and
docs/data/sources.json (what each label means).

Usage: python tools/sync_table.py [--html saved_page.html]
"""
import datetime
import html as htmllib
import json
import os
import re
import sys
import urllib.request

URL = "https://aeb.win.tue.nl/codes/Andw.html"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def fetch(path=None):
    if path:
        return open(path, encoding="utf-8", errors="replace").read()
    req = urllib.request.Request(URL, headers={"User-Agent": "constant-weight-codes table sync"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def text_of(fragment):
    t = re.sub(r"<!--.*?-->", "", fragment, flags=re.S)
    t = re.sub(r"<br\s*/?>", " ", t)
    t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\s+", " ", htmllib.unescape(t)).strip()


def labels(fragment):
    """Map 'Abc' -> description, from lines of the page that start with 'Abc:'."""
    out, cur, buf = {}, None, []
    body = re.sub(r"<!--.*?-->", "", fragment, flags=re.S)

    def flush():
        if cur and cur not in out:
            out[cur] = text_of(" ".join(buf))

    for line in body.split("\n"):
        raw = line.strip()
        m = re.match(r"^(?:<p>\s*)?([A-Za-zÀ-žĀ-ſ]{1,6}):\s*(.*)$", raw)
        if m and not raw.lower().startswith(("http", "<a")):
            flush(); cur, buf = m.group(1), [m.group(2)]
        elif cur and raw and not raw.startswith(("<p>", "</blockquote", "<h", "<blockquote")):
            buf.append(raw)
        else:
            flush(); cur, buf = None, []
    flush()
    return out


def cell_value(td):
    clean = re.sub(r"<!--.*?-->", "", td, flags=re.S)
    link = re.search(r'href="([^"]+)"', clean)
    plain = text_of(re.sub(r"<sup>.*?</sup>", "", clean))
    m = re.match(r"(\d+)(\.?)\s*(?:-\s*(\d+))?", plain)
    if not m:
        return None
    lo = int(m.group(1))
    hi = int(m.group(3)) if m.group(3) else lo
    halves = clean.split("-", 1) if m.group(3) else [clean, ""]
    def labs(part):
        return [x for sup in re.findall(r"<sup>(.*?)</sup>", part) for x in re.split(r"[\s,]+", text_of(sup)) if x]
    lsrc, usrc = labs(halves[0]), labs(halves[1])
    return dict(lo=lo, hi=hi, lsrc=lsrc, usrc=usrc, dot=bool(m.group(2)),
                link=("https://aeb.win.tue.nl/codes/" + link.group(1)) if link else "")


def johnson_d4(cells):
    """Fill missing d=4 upper bounds with the iterated Johnson bound over smaller cells:
    A(n,4,w) <= floor(n/w * A(n-1,4,w-1)) and A(n,4,w) <= floor(n/(n-w) * A(n-1,4,w)),
    using the proven optima (dotted values) where the table has them."""
    exact = {(c["n"], c["w"]): c["hi"] for c in cells if c["d"] == 4 and c["hi"] is not None}
    memo = {}

    def ub(n, w):
        w = min(w, n - w)
        if w <= 1:
            return 1
        if w == 2:
            return n // 2
        if (n, w) in exact:
            return exact[(n, w)]
        if (n, w) not in memo:
            memo[(n, w)] = min(n * ub(n - 1, w - 1) // w, n * ub(n - 1, w) // (n - w))
        return memo[(n, w)]

    for c in cells:
        if c["d"] == 4 and c["hi"] is None:
            c["hi"] = max(ub(c["n"], c["w"]), c["lo"])
            c["usrc"] = ["J"]


def parse(page):
    cells, by_d = [], {}
    first = page.find('<h1><a name="d4">')
    glob = labels(page[page.find("<h1>Sources</h1>"):first])
    for m in re.finditer(r'<h1><a name="d(\d+)">', page):
        d = int(m.group(1))
        end = page.find("<h1>", m.end())
        sec = page[m.end(): end if end > 0 else None]
        by_d[str(d)] = labels(re.sub(r"<table.*?</table>", "", sec, flags=re.S))
        for table in re.findall(r"<table.*?</table>", sec, re.S):
            ws = None
            for row in re.findall(r"<tr>(.*?)</tr>", table, re.S):
                ths = re.findall(r"<th>(.*?)</th>", row, re.S)
                tds = re.findall(r"<td([^>]*)>(.*?)</td>", row, re.S)
                if not tds:
                    if len(ths) > 1 and ws is None:
                        ws = [int(re.sub(r"\D", "", x)) for x in ths[1:]]
                    continue
                if ws is None or not ths:
                    continue
                n = int(re.sub(r"\D", "", ths[0]))
                for w, (attrs, td) in zip(ws, tds):
                    v = cell_value(td)
                    if v is None:
                        continue
                    if d == 4 and not v["dot"]:
                        v["hi"] = None  # the d=4 table gives lower bounds only; a dot marks an optimum
                    v.update(n=n, d=d, w=w, recent=('class="nw"' in attrs or 'class="nw"' in td))
                    cells.append(v)
    seen, uniq = set(), []
    for c in cells:
        k = (c["n"], c["d"], c["w"])
        if k not in seen:
            seen.add(k)
            uniq.append({k2: c[k2] for k2 in ("n", "d", "w", "lo", "hi", "lsrc", "usrc", "link", "recent")})
    uniq.sort(key=lambda c: (c["d"], c["n"], c["w"]))
    johnson_d4(uniq)
    by_d.setdefault("4", {})["J"] = ("Johnson bound computed by this repository from smaller cells "
                                     "(Brouwer's d=4 table lists lower bounds only).")
    return uniq, {"global": glob, "by_d": by_d}


def main():
    src = sys.argv[sys.argv.index("--html") + 1] if "--html" in sys.argv else None
    cells, sources = parse(fetch(src))
    if len(cells) < 500:
        sys.exit(f"parsed only {len(cells)} cells; page layout changed? nothing written")
    path = os.path.join(ROOT, "docs", "data", "table.json")
    old = json.load(open(path)) if os.path.exists(path) else {}
    out = {"source": URL, "fetched": old.get("fetched"), "cells": cells}
    if old.get("cells") != cells or not old.get("fetched"):
        out["fetched"] = datetime.date.today().isoformat()
    json.dump(out, open(path, "w"), indent=0, ensure_ascii=False)
    json.dump(sources, open(os.path.join(ROOT, "docs", "data", "sources.json"), "w"), indent=1, ensure_ascii=False)
    open_cells = sum(c["lo"] < c["hi"] for c in cells)
    print(f"{len(cells)} cells, {open_cells} open, {len(sources['global'])} labels; fetched {out['fetched']}")


if __name__ == "__main__":
    main()
