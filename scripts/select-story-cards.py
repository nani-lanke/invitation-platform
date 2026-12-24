"""Pick the most distinct cards of each category for the story videos
(user 2026-12-23: "around 300 videos, the best invitations and unique design cards").

stdin : {"rows": [{slug, cat, name, pop}], "quota": {cat: n}, "force": [slug, ...]}
stdout: {cat: [slug, ...]} in pick order (most popular / most distinct first)

Each card's look = its gallery thumbnail (images/templates/<slug>.webp) shrunk
to a 12x18 colour grid plus a hue/brightness histogram. Greedy pick: the next
card is the one furthest from everything already picked, weighted by
popularity, so near-identical designs are left out. Names that repeat another
pick ("Cap And Gown" / "Cap & Gown", "Until We Meet" / "Until We Meet Again")
are skipped, and a festival appears at most twice.
"""
import json, re, sys, os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
STOP = set('the a an of to our and with for in on is my your birthday party wedding celebration ceremony day event events '
           'graduation farewell retirement naming shower baby home housewarming festival school college community '
           'anniversary engagement reception'.split())
FEST_GROUPS = [('diwali', 'deepavali', 'diya', 'lamp', 'lakshmi'), ('holi', 'gulal'), ('navratri', 'garba', 'dussehra', 'vijayadashami'),
               ('eid', 'ramadan'), ('christmas', 'bethlehem', 'candy cane'), ('onam',), ('pongal', 'sankranti'), ('ganpati', 'ganesh'),
               ('durga',), ('shiv',), ('ram navami',), ('easter', 'good friday'), ('hanukkah',), ('halloween',), ('thanksgiving',),
               ('nowruz',), ('new year',), ("baby's first", 'baby’s first'), ('ramadan',)]


def feat(slug):
    im = Image.open(os.path.join(ROOT, 'images', 'templates', slug + '.webp')).convert('RGB')
    grid = np.asarray(im.resize((12, 18), Image.BILINEAR), dtype=np.float32).ravel() / 255.0
    hsv = np.asarray(im.resize((60, 90)).convert('HSV'), dtype=np.float32).reshape(-1, 3) / 255.0
    hist = np.histogram2d(hsv[:, 0], hsv[:, 2], bins=(12, 4), range=((0, 1), (0, 1)), weights=hsv[:, 1] + 0.15)[0].ravel()
    hist = hist / (hist.sum() + 1e-9)
    return np.concatenate([grid / np.sqrt(len(grid)), hist * 2.0])


def tokens(name):
    n = name.lower().replace('&', ' and ').replace('’', "'")
    return frozenset(w for w in re.findall(r"[a-z0-9']+", n) if w not in STOP)


def same_name(a, b):
    if not a or not b: return False
    if a == b: return True
    small, big = (a, b) if len(a) <= len(b) else (b, a)
    return len(small) >= 2 and small <= big


def fest_group(name):
    n = name.lower()
    for g in FEST_GROUPS:
        if any(k in n for k in g): return g[0]
    return None


def main():
    req = json.load(sys.stdin)
    rows, quota, force = req['rows'], req['quota'], set(req.get('force', []))
    out = {}
    for cat, q in quota.items():
        cand = [r for r in rows if r['cat'] == cat]
        if not cand: out[cat] = []; continue
        F = {r['slug']: feat(r['slug']) for r in cand}
        pops = np.array([r['pop'] for r in cand], dtype=np.float32)
        lo, hi = pops.min(), pops.max()
        pw = {r['slug']: 0.55 + 0.45 * ((r['pop'] - lo) / (hi - lo) if hi > lo else 1) for r in cand}
        picked, ptok, groups = [], [], {}
        def take(r):
            picked.append(r); ptok.append(tokens(r['name']))
            g = fest_group(r['name']) if cat == 'festival' else None
            if g: groups[g] = groups.get(g, 0) + 1
        for r in sorted([r for r in cand if r['slug'] in force], key=lambda r: -r['pop']): take(r)
        if not picked: take(max(cand, key=lambda r: (r['pop'], -rows.index(r))))
        while len(picked) < min(q, len(cand)):
            best, bs = None, -1
            P = np.stack([F[p['slug']] for p in picked])
            for r in cand:
                if r in picked: continue
                t = tokens(r['name'])
                if any(same_name(t, u) for u in ptok): continue
                g = fest_group(r['name']) if cat == 'festival' else None
                if g and groups.get(g, 0) >= 2: continue
                d = float(np.min(np.linalg.norm(P - F[r['slug']], axis=1)))
                s = d * pw[r['slug']]
                if s > bs: best, bs = r, s
            if best is None: break
            take(best)
        out[cat] = [p['slug'] for p in picked]
    print(json.dumps(out))


main()
