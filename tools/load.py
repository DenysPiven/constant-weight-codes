"""Load a code file from Brouwer's site in any of its formats, return a list of ints.
Formats: $BASE=16 one word per line; $BASE=16 + $N=n packed hex stream; 0/1 strings;
$EXEC orbit: permutation lines (image lists or cycle notation), '..', then 0/1 base words
  written with coordinate 0 rightmost; the code is the union of their orbits;
$EXEC cycle L1 L2 ...: 0/1 words cut into blocks (by spaces, or by the given lengths);
  all blocks are rotated together, the code is the union of the orbits."""
import re


def bits_to_int(s):
    return sum(1 << i for i, ch in enumerate(s) if ch == '1')


def load(path, n):
    lines = [l.strip() for l in open(path, encoding='utf-8', errors='replace')]
    lines = [l for l in lines if l]
    if not lines or lines[0].startswith('<'):
        raise ValueError('html')
    head = lines[0]
    if head.startswith('$EXEC orbit'):
        perms, i = [], 1
        while lines[i] != '..':
            l = lines[i]
            if l.startswith('('):  # cycle notation
                p = list(range(n))
                for cyc in re.findall(r'\(([^)]*)\)', l):
                    pts = [int(x) for x in cyc.split(',')]
                    for a, b in zip(pts, pts[1:] + pts[:1]): p[a] = b
                perms.append(p)
            else:
                perms.append([int(x) for x in l.split(',')])
            i += 1
        base = [bits_to_int(re.sub(r'\s', '', l)[::-1]) for l in lines[i + 1:] if re.fullmatch(r'[01\s]+', l)]
        def ap(p, x): return sum(1 << p[j] for j in range(n) if x >> j & 1)
        out = set()
        for b in base:
            orb = {b}; fr = [b]
            while fr:
                nf = []
                for x in fr:
                    for p in perms:
                        y = ap(p, x)
                        if y not in orb: orb.add(y); nf.append(y)
                fr = nf
            out |= orb
        return sorted(out)
    if head.startswith('$EXEC cycle'):
        # one size L: blocks of length L (split at spaces, else consecutive chunks of L) rotate,
        # any other block stays fixed; several sizes: consecutive blocks of those lengths rotate
        from math import lcm
        sizes = [int(x) for x in head.split()[2:]]
        out = set()
        for l in lines[1:]:
            if not re.fullmatch(r'[01\s]+', l):
                continue
            s0 = re.sub(r'\s', '', l)
            if len(sizes) == 1:
                L = sizes[0]
                blocks = l.split() if ' ' in l else [s0[k:k + L] for k in range(0, len(s0), L)]
                moving = [len(b) == L for b in blocks]
            else:
                blocks, k = [], 0
                for z in sizes:
                    blocks.append(s0[k:k + z]); k += z
                moving = [True] * len(blocks)
                if k < len(s0):
                    blocks.append(s0[k:]); moving.append(False)
            order = 1
            for b, mv in zip(blocks, moving):
                if mv:
                    order = lcm(order, len(b))
            for t in range(order):
                out.add(bits_to_int(''.join(b[t % len(b):] + b[:t % len(b)] if mv else b
                                            for b, mv in zip(blocks, moving))))
        return sorted(out)
    if head.startswith('$BASE=16'):
        rest = [l for l in lines[1:] if not l.startswith('$')]
        N = next((int(l[3:]) for l in lines if l.startswith('$N=')), None)
        if N is not None:
            s = ''.join(rest); k = (N + 3) // 4
            return [int(s[i:i + k], 16) for i in range(0, len(s) - k + 1, k)]
        return [int(l.split()[0], 16) for l in rest]
    if re.fullmatch(r'[01\s]+', head):
        return [bits_to_int(re.sub(r'\s', '', l)) for l in lines if re.fullmatch(r'[01\s]+', l)]
    raise ValueError('unknown format: ' + head[:30])
