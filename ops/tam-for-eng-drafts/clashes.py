#!/usr/bin/env python3
"""ZUT clash detector for the tam_for_eng drafts: one known (English) LEGO gloss -> more than one Tamil form.
usage: python3 clashes.py <seeds.json> [-v]   (-v lists every seed carrying each clashing gloss)
Kinship seeds are counted like any other (they are not edited; their clashes are Kai's open call)."""
import json, collections, sys, re

def clashes(seeds):
    g = collections.defaultdict(lambda: collections.defaultdict(list))
    for k, s in seeds.items():
        for l in s['legos']:
            g[l[1].strip().lower()][l[0]].append(int(k))
    return {gl: dict(v) for gl, v in g.items() if len(v) > 1}

if __name__ == '__main__':
    d = json.load(open(sys.argv[1]))
    c = clashes(d)
    print('ZUT clashes', len(c))
    for gl, v in sorted(c.items()):
        print('  ', gl, '→', ' / '.join(f'{ta} {sorted(set(ns))}' for ta, ns in sorted(v.items())))
        if '-v' in sys.argv:
            for n in sorted({n for ns in v.values() for n in ns}):
                s = d[str(n)]; print('       ', n, s['en'], '||', ' · '.join(f'{l[0]}={l[1]}' for l in s['legos']))
