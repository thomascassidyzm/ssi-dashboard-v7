"""cs #300 (spa_for_zho aquí apply) — index a GET :3470/api/production/spa_for_zho/seeds dump: seeds, LEGOs, phrases by id."""
import json
def load(path):
    d = json.load(open(path))
    S, L, P = {}, {}, {}
    for s in d['seeds']:
        S[s['seed_number']] = s
        for l in s.get('legos', []):
            L[l['lego_id']] = (s, l)
            for p in l.get('basket_phrases', []):
                P[p['id'].split(':', 1)[1]] = (s, l, p)
    return S, L, P
