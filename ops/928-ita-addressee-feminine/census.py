# Census of course_gender_expansions rows with a non-null expanded_f, read ONLY through Popty's read route
# GET /api/production/:course/gender-expansions?contains=  (no database code). The route caps a query at 200 rows,
# so each probe is a short context string; a capped probe is reported, never trusted as complete.
import json, sys, urllib.request, urllib.parse
course = sys.argv[1]; out = sys.argv[2]
PROBES = sys.argv[3].split('|') if len(sys.argv) > 3 else []
rows, capped = {}, []
def q(s):
    u = f"http://localhost:3470/api/production/{course}/gender-expansions?" + urllib.parse.urlencode({'contains': s})
    d = json.load(urllib.request.urlopen(u))
    if d.get('capped'): capped.append(s)
    for r in d['rows']:
        if r.get('expanded_f') and r['expanded_f'] != r['original_text']: rows[r['id']] = r
    return d['count']
for p in PROBES: print(p, q(p), file=sys.stderr)
json.dump({'course': course, 'probes': PROBES, 'capped': capped, 'rows': sorted(rows.values(), key=lambda r: r['original_text'])}, open(out, 'w'), ensure_ascii=False, indent=1)
print(len(rows), 'rows with a female form; capped:', capped)
