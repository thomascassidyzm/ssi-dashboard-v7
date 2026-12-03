#!/usr/bin/env python3
"""cs #308·AO — P1/P2 check against a seeds dump (JSON file; no DB). Taught-by-seed-N = every token of every LEGO target
and LEGO component target (only when inside its LEGO) at seed <= N (P2: a word met inside a chunk may be used). Exact surface tokens (K21), lowercased;
elisions split (m'emmener -> m' + emmener), hyphens split (pouvez-vous -> pouvez + vous).
argv: <dump.json> <seed_N> <target text> [<extra taught tokens, comma-sep>]  -> prints untaught tokens, or OK."""
import json, re, sys
def toks(t):
    t = t.lower().replace('’', "'")
    t = re.sub(r"([a-zàâçéèêëîïôûùüÿñæœ]')", r"\1 ", t)
    return [w for w in re.split(r"[\s\-¿?¡!.,;:«»\"()]+", t) if w]
def taught(d, n):
    T = set()
    for s in d['seeds']:
        if s['seed_number'] > n: continue
        for l in s.get('legos', []):
            T.update(toks(l['target_text'] or ''))
            lt = toks(l['target_text'] or '')
            for c in (l.get('components') or []):   # a component counts only if it sits inside its own LEGO (stale comps exist:
                ct = toks(c.get('target') or '') if isinstance(c, dict) else []   # fra S0219L01 'c'était agréable de' carries 'savait')
                if ct and all(w in lt for w in ct): T.update(ct)
    return T
if __name__ == '__main__':
    d = json.load(open(sys.argv[1])); T = taught(d, int(sys.argv[2]))
    if len(sys.argv) > 4: T.update(sys.argv[4].split(','))
    miss = [w for w in toks(sys.argv[3]) if w not in T]
    print('OK' if not miss else 'UNTAUGHT ' + ' '.join(miss))
