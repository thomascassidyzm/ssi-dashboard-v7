# Builds set.json, the fixed calibration set for services/shared/speaker-agreement-guard.cjs (cs #974).
# Every row is a model answer gender prep ALREADY produced (original text + the female reading it stored or proposed)
# plus a human/agent verdict made by an earlier job. Sources (all committed or read through Popty's read route):
#   N933  ops/928-ita-addressee-feminine/plan.json "wrong"       44 ita rows #933 nulled (you / he / we / thing)  -> must stay unchanged
#   U933  same file, "unsure"                                     5 ita rows #933 left for Kai                      -> reported, not scored
#   N142  ops/female-gender-gap-142/judged-142-*.tsv verdict skip  spa/por/fra rows #142 judged not-the-speaker     -> must stay unchanged
#   P142  same files, verdict pass                                 spa/por/fra rows #142 judged speaker-agreeing     -> must be feminised
#   N241/P241 ops/female-gender-gap-241/plan-241.tsv              fra rows #241 held (HOLD: ...) / sent (ok)        -> unchanged / feminised
#   P933  ita_for_eng rows still carrying a female reading after #933's census (GET /api/production/ita_for_eng/
#         gender-expansions?contains=<probe>), which #933 judged all speaker-correct  -> must be feminised. Known texts
#         (cs #983) from GET /api/production/ita_for_eng/learning-journey/search?q=<text>: the known_text of every
#         LEGO/phrase with that exact target, as the live writers pass them (gender-haiku-service.knownTextsFor).
#   N983  two hand-written rows the guard must leave masculine (cs #983, Kai): the adjective is about "you" although
#         the sentence also says "me"/"I" ("me pareces cansado", "penso che tu sia stanco").
# Run from the repo root: python3 ops/gender-prep-calibration/build.py   (needs Popty on :3470 for P933)
import csv, json, glob, urllib.request, urllib.parse, sys
csv.field_size_limit(10**7)
rows = []
plan = json.load(open('ops/928-ita-addressee-feminine/plan.json'))
for r in plan['wrong']:
    rows.append(dict(group='N933', lang='ita', course=r['course'], original=r['text'], female=r['expanded_f'], known=[k for k in r.get('known') or [] if k], expect='unchanged', reason='#933: refers to ' + r['ref']))
for r in plan['unsure']:
    rows.append(dict(group='U933', lang='ita', course=r['course'], original=r['text'], female=r['expanded_f'], known=[k for k in r.get('known') or [] if k], expect='unsure', reason='#933 unsure'))
for f in sorted(glob.glob('ops/female-gender-gap-142/judged-142-*.tsv')):
    course = f.split('judged-142-')[1][:-4]
    for r in csv.DictReader(open(f), delimiter='\t'):
        if r['verdict'] not in ('pass', 'skip'): continue
        rows.append(dict(group='P142' if r['verdict'] == 'pass' else 'N142', lang=course[:3], course=course, original=r['stored_text'], female=r['female_text'], known=[r['known']] if r['known'] else [], expect='feminise' if r['verdict'] == 'pass' else 'unchanged', reason='#142: ' + r['reason']))
for r in csv.DictReader(open('ops/female-gender-gap-241/plan-241.tsv'), delimiter='\t'):
    if r['label'] == r['send']: continue
    ok = r['status'] == 'ok'
    rows.append(dict(group='P241' if ok else 'N241', lang='fra', course='fra_for_eng', original=r['label'], female=r['send'], known=[r['known']] if r['known'] else [], expect='feminise' if ok else 'unchanged', reason='#241: ' + r['status']))
excl = {r['gender_id'] for r in plan['wrong'] + plan['unsure']}
def known_of(course, text):
    u = 'http://localhost:3470/api/production/' + course + '/learning-journey/search?' + urllib.parse.urlencode({'q': text})
    out = []
    def walk(o):
        if isinstance(o, dict):
            t, k = o.get('target_text'), o.get('known_text')
            if isinstance(t, str) and isinstance(k, str) and t.strip().lower() == text.strip().lower(): out.append(k)
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(json.load(urllib.request.urlopen(u, timeout=60)))
    return sorted(set(out))
seen = {}
for p in ['sono ', 'sarei', 'ero ', 'mi sento', 'pronto', 'stanco', 'sicuro', 'contento', 'stato ', 'andato']:
    u = 'http://localhost:3470/api/production/ita_for_eng/gender-expansions?' + urllib.parse.urlencode({'contains': p})
    for r in json.load(urllib.request.urlopen(u))['rows']:
        if r.get('expanded_f') and r['expanded_f'] != r['original_text'] and r['id'] not in excl: seen[r['id']] = r
for r in sorted(seen.values(), key=lambda r: r['original_text']):
    rows.append(dict(group='P933', lang='ita', course='ita_for_eng', original=r['original_text'], female=r['expanded_f'], known=known_of('ita_for_eng', r['original_text']), expect='feminise', reason='#933 census: speaker-correct', id=r['id']))
rows.append(dict(group='N983', lang='spa', course='(hand-written)', original='me pareces cansado', female='me pareces cansada', known=['you seem tired to me'], expect='unchanged', reason='#983: the adjective is about you (me = to me)'))
rows.append(dict(group='N983', lang='ita', course='(hand-written)', original='penso che tu sia stanco', female='penso che tu sia stanca', known=["I think you're tired"], expect='unchanged', reason='#983: I thinks, you are tired'))
# one row per (lang, original, female): the same text judged twice counts once
uniq = {}
for r in rows: uniq.setdefault((r['lang'], r['original'], r['female']), r)
rows = list(uniq.values())
json.dump(rows, open('ops/gender-prep-calibration/set.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(Counter(r['group'] for r in rows))
