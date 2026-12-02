# Draws the HOLD-OUT sample for services/shared/speaker-agreement-guard.cjs (cs #983): stored female readings from
# fra_ca_for_eng and spa_mx_for_eng that are NOT in set.json, with the known texts each target is paired with.
# Read-only, through Popty's own routes only (no DB code):
#   GET /api/production/<course>/gender-expansions?contains=<probe>     original_text + expanded_f
#   GET /api/production/<course>/learning-journey/search?q=<text>       the known_text of every LEGO/phrase with that exact target
# Deterministic: rows are ordered by sha1(id) and the first PER_COURSE taken, so a rerun draws the same sample while
# the stored rows do not change. Writes holdout-draw.json (rows WITHOUT verdicts); verdicts are added by hand to
# holdout.json, frozen before any rule change, and never tuned against.
# Run from the repo root: python3 ops/gender-prep-calibration/holdout_fetch.py   (needs Popty on :3470)
import json, hashlib, urllib.request, urllib.parse
PER_COURSE = 50
PROBES = {
    'fra_ca_for_eng': ['prêt', 'fatigué', 'content', 'sûr', 'heureux', 'occupé', 'nerveux', 'désolé', 'seul', 'surpris', 'inquiet', 'allé', 'venu', 'parti', 'perdu'],
    'spa_mx_for_eng': ['listo', 'cansado', 'contento', 'seguro', 'ocupado', 'nervioso', 'solo', 'emocionado', 'preocupado', 'encantado', 'cansada', 'perdido', 'aburrido', 'sorprendido'],
}
BASE = 'http://localhost:3470/api/production/'
def get(path, **q):
    return json.load(urllib.request.urlopen(BASE + path + '?' + urllib.parse.urlencode(q), timeout=60))
set_keys = {(r['lang'], r['original']) for r in json.load(open('ops/gender-prep-calibration/set.json'))}
def pairs(o, out):
    if isinstance(o, dict):
        t, k = o.get('target_text') or o.get('targetText'), o.get('known_text') or o.get('knownText')
        if isinstance(t, str) and isinstance(k, str): out.append((t, k))
        for v in o.values(): pairs(v, out)
    elif isinstance(o, list):
        for v in o: pairs(v, out)
rows = []
for course, probes in PROBES.items():
    lang = course[:3]
    seen = {}
    for p in probes:
        for r in get(course + '/gender-expansions', contains=p)['rows']:
            if r.get('expanded_f') and r['expanded_f'] != r['original_text'] and (lang, r['original_text']) not in set_keys:
                seen[r['id']] = r
    picked = sorted(seen.values(), key=lambda r: hashlib.sha1(str(r['id']).encode()).hexdigest())[:PER_COURSE]
    for r in picked:
        found = []
        pairs(get(course + '/learning-journey/search', q=r['original_text']), found)
        known = sorted({k for t, k in found if t.strip().lower() == r['original_text'].strip().lower()})
        rows.append(dict(group='H' + course[:6], lang=lang, course=course, id=r['id'], original=r['original_text'], female=r['expanded_f'], known=known))
    print(course, 'pool', len(seen), 'picked', len(picked))
json.dump(rows, open('ops/gender-prep-calibration/holdout-draw.json', 'w'), ensure_ascii=False, indent=1)
