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


def johnson(cells):
    """Fill missing upper bounds with the iterated Johnson bound over smaller cells:
    A(n,d,w) <= floor(n/w * A(n-1,d,w-1)) and A(n,d,w) <= floor(n/(n-w) * A(n-1,d,w)),
    using the table's own upper bounds (or proven optima) wherever it has them."""
    known = {(c["n"], c["d"], c["w"]): c["hi"] for c in cells if c["hi"] is not None}
    memo = {}

    def ub(n, d, w):
        w = min(w, n - w)
        if w < 0:
            return 0
        if d > 2 * w:
            return 1
        if d == 2 * w:
            return n // w
        if (n, d, w) in known:
            return known[(n, d, w)]
        if (n, d, w) not in memo:
            memo[(n, d, w)] = min(n * ub(n - 1, d, w - 1) // w, n * ub(n - 1, d, w) // (n - w))
        return memo[(n, d, w)]

    for c in sorted(cells, key=lambda c: c["n"]):
        if c["hi"] is None:
            c["hi"] = max(ub(c["n"], c["d"], c["w"]), c["lo"])
            c["usrc"] = ["J"]


def parse_long(sec, d):
    """The per-weight tables for longer codes ('Values of A(n,8,5)' and the like): rows of lengths
    alternate with rows of values. Returns cells marked long=True."""
    out = []
    parts = re.split(r"<h3>(.*?)</h3>", sec, flags=re.S)
    for title, body in zip(parts[1::2], parts[2::2]):
        title = text_of(title)
        ws = [int(w) for dd, w in re.findall(r"A\(n,(\d+),(\d+)\)", title) if int(dd) == d]
        if not ws:
            continue
        lower_only = title.startswith("Lower bounds") or "Lower bounds only" in body[:400]
        for table in re.findall(r"<table.*?</table>", body, re.S):
            ns, want_n = None, True  # without a row header, rows alternate: lengths, then values
            for row in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
                th = [text_of(x) for x in re.findall(r"<th[^>]*>(.*?)</th>", row, re.S)]
                tds = re.findall(r"<td([^>]*)>(.*?)</td>", row, re.S)
                texts = [text_of(td) for _, td in tds]
                if not any(texts):
                    continue
                if all(re.fullmatch(r"\d+", t) for t in texts) and ((th and th[0] == "n") or (not th and want_n)):
                    ns, want_n = [int(t) for t in texts], False
                    continue
                want_n = not th
                if ns is None or len(tds) != len(ns):
                    continue
                m = re.fullmatch(r"w=(\d+)", th[0]) if th else None
                if th and not m:
                    continue
                if not th and len(ws) != 1:
                    continue
                w = int(m.group(1)) if m else ws[0]
                for n, (attrs, td) in zip(ns, tds):
                    v = cell_value(td)
                    if v is None:
                        up = re.match(r"-\s*(\d+)", text_of(td))
                        if not up:
                            continue  # empty cell
                        v = dict(lo=None, hi=int(up.group(1)), lsrc=[], usrc=[], dot=False, link="")
                    elif lower_only and not v["dot"]:
                        v["hi"] = None
                    v.update(n=n, d=d, w=w, long=True, recent=('class="nw"' in attrs or 'class="nw"' in td))
                    out.append(v)
    # a cell that only gives an upper bound: the lower bound of the previous length still holds
    by = {(c["n"], c["w"]): c for c in out}
    for c in sorted(out, key=lambda c: c["n"]):
        if c["lo"] is None:
            prev = by.get((c["n"] - 1, c["w"]))
            c["lo"] = prev["lo"] if prev and prev["lo"] is not None else 1
            c["lsrc"] = ["mono"]
    return out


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
        cells.extend(parse_long(sec, d))
        by_d[str(d)]["mono"] = "A(n,d,w) >= A(n-1,d,w): the table gives only an upper bound for this length."
    seen, uniq = set(), []
    for c in cells:
        k = (c["n"], c["d"], c["w"])
        if k not in seen:
            seen.add(k)
            row = {k2: c[k2] for k2 in ("n", "d", "w", "lo", "hi", "lsrc", "usrc", "link", "recent")}
            if c.get("long"):
                row["long"] = True
            uniq.append(row)
    uniq.sort(key=lambda c: (c["d"], c["n"], c["w"]))
    johnson(uniq)
    for d in by_d:
        by_d[d]["J"] = ("Johnson bound computed by this repository from smaller cells "
                        "(the table lists lower bounds only for this cell).")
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
