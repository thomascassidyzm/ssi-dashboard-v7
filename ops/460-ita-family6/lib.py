# ops/460-ita-family6/lib.py — offline reader for a Popty /api/production/<course>/seeds JSON file (no database).
# Availability (canon P1/K29 + the 2026-09-27 ruling): a word, in its EXACT surface form, is available at LEGO (n, i) if it
# appears in a LEGO target or component of an earlier seed, in an earlier seed's sentence, in a LEGO of seed n with index
# <= i, or in seed n's own sentence when i is the seed's last LEGO.
import json, re

def norm(t):
    t = (t or '').lower().replace('’', "'")
    t = re.sub(r"[^\w' ]", ' ', t)
    out = []
    for w in t.split():
        # elision: dell'ultima -> dell' + ultima ; l'ho -> l' + ho
        parts = re.split(r"(?<=')", w)
        out += [p for p in parts if p and p != "'"]
    return out

class Course:
    def __init__(self, path):
        d = json.load(open(path))
        self.seeds = {s['seed_number']: s for s in d['seeds']}
        self.legos, self.order, self.ph = {}, [], {}
        for n in sorted(self.seeds):
            s = self.seeds[n]
            s['legos'].sort(key=lambda l: l['lego_index'])
            for l in s['legos']:
                self.legos[l['lego_id']] = (s, l)
                self.order.append(l['lego_id'])
                for p in l.get('basket_phrases') or []:
                    self.ph[p['id'].split(':')[-1]] = (s, l, p)
        self.first = {'target': {}, 'known': {}}
        for side in ('target', 'known'):
            f = self.first[side]
            for n in sorted(self.seeds):
                s = self.seeds[n]
                last = s['legos'][-1]['lego_index'] if s['legos'] else 0
                for l in s['legos']:
                    toks = norm(l[side + '_text'])
                    for c in l.get('components') or []:
                        toks += norm(c.get(side))
                    for p in l.get('basket_phrases') or []:
                        if p['phrase_role'] == 'component':
                            toks += norm(p[side + '_text'])
                    for w in toks:
                        f.setdefault(w, (n, l['lego_index']))
                for w in norm(s[side + '_text']):
                    f.setdefault(w, (n, last))  # usable at its seed's last LEGO, then everywhere later

    def avail(self, w, n, i, side='target'):
        f = self.first[side].get(w)
        return f is not None and (f[0] < n or (f[0] == n and f[1] <= i))

    def untaught(self, text, lego_id, side='target'):
        s, l = self.legos[lego_id]
        n, i = s['seed_number'], l['lego_index']
        return [(w, self.first[side].get(w)) for w in norm(text) if not self.avail(w, n, i, side)]

    def basket(self, lego_id):
        s, l = self.legos[lego_id]
        return [p for p in l.get('basket_phrases') or [] if p['phrase_role'] != 'component']
