#!/usr/bin/env python3
"""cs #987 (brief dir 984) — ita_for_eng "it was" fix. Kai YES 2 Dec 2026 ~13:53Z:
seeds 130/522(/523) è stato/è stata -> era (Italian re-recorded, English stays "it was");
è stato elsewhere -> "it's been" (English re-said, Italian unchanged); drop S0219L01U04, S0543L01U05,
S0619L01U04; delete clash row S0373L01U03. No "as in" explanation added anywhere (S0219L01's EXISTING
as-in intro is re-said with the new English, canon O13).

Reads Popty only (GET /api/production/ita_for_eng/seeds). Renders through tools/audio/render.cjs (the one
audio route). Writes through POST /api/production/ita_for_eng/edit-batch. No database code here.

  itwas.py plan                 live pre-check vs #979 table -> plan.json (drift = held)
  itwas.py gender               gender.insert null guard rows for every new era target text -> gender-ops.json
  itwas.py render [--dry]       one call per distinct clip -> render-dry.jsonl / renders.jsonl
  itwas.py batch                plan + renders -> batch-ops.json (expect on every text op)
  itwas.py readback             live rows + served clip ids -> readback.json
"""
import json, os, re, subprocess, sys, urllib.request, unicodedata, time

DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(DIR))
COURSE, POPTY, AGENT = 'ita_for_eng', 'http://localhost:3470', 'kai-987'
PURPOSE = 'cs #987 ita_for_eng it-was fix (Kai YES 2 Dec 13:53Z)'
APPROVAL = "kai:2026-12-02:cs987 ita_for_eng it-was fix (Kai YES 2 Dec 13:53Z) - perform in the course's own cast voice"
INTRO = "The Italian for: '{k}', as in — '{a}', is: <break time=\"300ms\"/> <break time=\"10ms\"/>"
F = lambda n: os.path.join(DIR, n)


def norm(t):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', str(t or '')).replace('’', "'")).strip()


def get(url):
    req = urllib.request.Request(url, headers={'x-agent-id': AGENT + '-read'})
    return json.load(urllib.request.urlopen(req, timeout=120))


def rewrites():
    out = []
    for line in open(F('rewrites.tsv'), encoding='utf8'):
        if line.startswith('#') or not line.strip():
            continue
        c = (line.rstrip('\n').split('\t') + ['', '', '', ''])[:4]
        out.append({'id': c[0], 'action': c[1], 'known': norm(c[2]) or None, 'target': norm(c[3]) or None})
    return out


def table979():
    """#979's published table (branch cs/979-read-only-ita-for-eng-stato-vs-e, 096da597): id -> (target, known)."""
    md = subprocess.run(['git', 'show', 'origin/cs/979-read-only-ita-for-eng-stato-vs-e:ops/cs-979/stato-vs-era.md'],
                        cwd=ROOT, capture_output=True, text=True, check=True).stdout
    t = {}
    for line in md.split('\n'):
        c = [x.strip() for x in line.split('|')]
        if len(c) > 6 and re.match(r'^(ita_for_eng:)?S\d{4}', c[1]) and c[1] not in t:
            t[c[1].replace(' †', '')] = (norm(c[3]), norm(c[4]))
    return t


def live_index():
    d = get(f'{POPTY}/api/production/{COURSE}/seeds')
    ix = {}
    for s in d['seeds']:
        ix[s['seed_id']] = ('seed', s, None)
        for l in s['legos']:
            ix[l['lego_id']] = ('lego', l, s)
            for p in l.get('basket_phrases') or []:
                ix[p['id']] = ('phrase', p, l)
    return d, ix


def slots(row):
    return {k: row.get(f'{k}_audio_id') for k in ('known', 'target1', 'target2')}


# Seed 130's English was already fixed ("that was a surrpise" -> "it was a surprise") by #921 (family 9, table d/0aed36d2; edit event 3782e496, known clip 665cae90) at
# 2 Dec 13:53:34Z, after #979 read the course. That drift is the very typo fix this ruling asked for, and this job
# only changes the Italian there, with expect = the live (fixed) English — so the newer fix is kept, never overwritten.
KNOWN_DRIFT_OK = {('S0130', "it was a surprise, because he's my friend"),
                  ('ita_for_eng:S0130L02U09', "it was a surprise, because he's my friend")}


def plan():
    T, (_, ix) = table979(), live_index()
    rows, held = [], []
    for r in rewrites():
        kind, row, parent = ix.get(r['id'], (None, None, None))
        if not row:
            held.append({**r, 'why': 'not served live'}); continue
        lk, lt = norm(row['known_text']), norm(row['target_text'])
        exp = T.get(r['id'])
        if not exp:
            held.append({**r, 'why': 'not in #979 table'}); continue
        drift = []
        if lt != exp[0]: drift.append(f'target live "{lt}" vs #979 "{exp[0]}"')
        if lk != exp[1] and (r['id'], lk) not in KNOWN_DRIFT_OK: drift.append(f'known live "{lk}" vs #979 "{exp[1]}"')
        if drift:
            held.append({**r, 'why': '; '.join(drift)}); continue
        rec = {**r, 'kind': kind, 'from': {'known_text': row['known_text'], 'target_text': row['target_text']},
               'before_audio': slots(row), 'known_drift_kept': lk != exp[1]}
        if kind == 'lego':
            rec['from']['components'] = row.get('components')
            rec['before_audio']['presentation'] = row.get('presentation_audio_id')
        if kind == 'phrase':
            rec['lego'] = parent['lego_id']; rec['role'] = row.get('phrase_role')
        rows.append(rec)
    json.dump({'course': COURSE, 'job': 'cs #987', 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
               'source': 'live GET /seeds vs #979 table (096da597)', 'rows': rows, 'held': held},
              open(F('plan.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'plan: {len(rows)} rows, {len(held)} held')
    for h in held: print('  HELD', h['id'], h['why'])
    for r in rows:
        if r['known_drift_kept']: print('  known drift kept (target-only change):', r['id'])


def wanted():
    P = json.load(open(F('plan.json')))
    w = []
    def add(role, text, lego=None):
        if text and not any(x['role'] == role and x['text'] == text for x in w):
            w.append({'role': role, 'text': text, 'lego': lego})
    for r in P['rows']:
        if r['action'] == 'era':
            add('target1', r['target']); add('target2', r['target'])
        elif r['action'] == 'been':
            add('known', r['known'])
            if r['kind'] == 'lego':
                add('presentation', intro_for(r), None)
    return P, w


def intro_for(r):
    # the existing hand-authored as-in (S0219L01: 'it was important to do it') re-said in the new English
    return INTRO.format(k=r['known'], a="it's been important to do it")


def render(dry):
    _, w = wanted()
    out = F('render-dry.jsonl' if dry else 'renders.jsonl')
    done = {} if dry or not os.path.exists(out) else {(x['role'], x['text']): x for x in map(json.loads, open(out)) if x.get('ok')}
    if dry and os.path.exists(out): os.remove(out)
    total = 0
    env = {**os.environ, 'AGENT_ID': AGENT}
    for x in w:
        if (x['role'], x['text']) in done: continue
        args = ['node', os.path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', x['role'], '--text', x['text'],
                '--purpose', PURPOSE]
        if x['role'] != 'presentation': args += ['--approval', APPROVAL]
        if dry: args.append('--dry-run')
        for attempt in range(10):
            p = subprocess.run(args, capture_output=True, text=True, env=env, timeout=1200)
            try: a = json.loads(p.stdout)
            except Exception: a = {'ok': False, 'code': 'NO_JSON', 'error': (p.stdout + p.stderr)[:300]}
            if a.get('code') != 'POPTY_RESTARTING': break
            print('POPTY_RESTARTING: the call never ran; waiting 120 s'); time.sleep(120)
        c = int((a.get('wouldSpendChars') if dry else a.get('charsSpent')) or 0); total += c
        rec = {'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'dry': dry, 'role': x['role'], 'text': x['text'],
               'ok': bool(a.get('ok')), 'source': a.get('source'), 'audioId': a.get('audioId'), 's3Key': a.get('s3Key'), 'chars': c,
               'genderPrep': a.get('genderPrep'), 'renderText': a.get('renderText'), 'code': a.get('code'), 'error': str(a.get('error') or '')[:300] or None}
        open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
        print(f"{x['role']:12} {'ok' if rec['ok'] else 'NO'} {rec['source'] or rec['code']} {c}c {rec['genderPrep'] or ''} {rec['audioId'] or ''} {x['text'][:70]}"
              + ('' if rec['ok'] else ' :: ' + (rec['error'] or '')[:160]))
        if not rec['ok'] and not dry and re.search(r'402|CAP|NOT_IN_CHAIN|REPEAT|STOP|BUDGET', f"{rec['code']} {rec['error']}"):
            print(f"STOPPED on refusal {rec['code']} — the refusal is the answer"); break
    print(f"render{' (dry)' if dry else ''}: {len(w)} distinct clips, {total} chars")


def gender():
    P, _ = wanted()
    texts = sorted({r['target'] for r in P['rows'] if r['action'] == 'era'})
    ops, have = [], []
    for t in texts:
        q = get(f'{POPTY}/api/production/{COURSE}/gender-expansions?text=' + urllib.parse.quote(t))
        if q['count']:
            have.append({'text': t, 'rows': q['rows']}); continue
        ops.append({'op': 'gender.insert', 'row': {'course_code': COURSE, 'original_text': t, 'language': 'ita', 'text_side': 'target',
                                                   'expanded_f': None, 'expanded_m': None}})
    json.dump({'ops': ops, 'reason': "cs #987: era/è stato here is about 'it', never the speaker — no female form (Kai YES 2 Dec 13:53Z)"},
              open(F('gender-ops.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'gender: {len(ops)} null guard rows to insert, {len(have)} texts already have a row')
    for h in have: print('  exists', h['text'], [(r['expanded_f'], r['expanded_m']) for r in h['rows']])


def batch():
    P = json.load(open(F('plan.json')))
    clip = {(x['role'], x['text']): x['audioId'] for x in map(json.loads, open(F('renders.jsonl'))) if x.get('ok')}
    ops, held = [], []
    for r in P['rows']:
        i, fr = r['id'], r['from']
        if r['action'] == 'delete':
            ops.append({'op': 'phrase.delete', 'phrase_id': i}); continue
        setx, need = {}, {}
        if r['action'] == 'era':
            setx['target_text'] = r['target']
            need = {'target1': clip.get(('target1', r['target'])), 'target2': clip.get(('target2', r['target']))}
        else:
            setx['known_text'] = r['known']
            need = {'known': clip.get(('known', r['known']))}
            if r['kind'] == 'lego': need['presentation'] = clip.get(('presentation', intro_for(r)))
        if not all(need.values()):
            held.append({'id': i, 'why': 'no clip for every changed slot: ' + ','.join(k for k, v in need.items() if not v)}); continue
        expect = {'known_text': fr['known_text'], 'target_text': fr['target_text']}
        if r['kind'] == 'seed':
            ops.append({'op': 'seed.update', 'seed_number': int(i[1:]), 'set': setx, 'expect': expect}); tgt = {'target': 'seed', 'seed_number': int(i[1:])}
        elif r['kind'] == 'lego':
            comps = fr.get('components') or []
            if r['action'] == 'era':
                comps = [{**c, 'target': 'era una sorpresa'} if norm(c.get('target')) == 'è stata una sorpresa' else c for c in comps]
            else:
                comps = [{**c, 'known': "it's been"} if norm(c.get('known')) == 'it was' and norm(c.get('target')) == 'è stato' else c for c in comps]
            setx['components'] = comps; expect['components'] = fr.get('components')
            ops.append({'op': 'lego.update', 'lego_id': i, 'set': setx, 'expect': expect}); tgt = {'target': 'lego', 'lego_id': i}
        else:
            ops.append({'op': 'phrase.update', 'phrase_id': i, 'set': setx, 'expect': expect}); tgt = {'target': 'phrase', 'phrase_id': i}
        for slot, aid in need.items():
            ops.append({'op': 'audio.link', **tgt, 'slot': slot, 'audio_id': aid})
    json.dump({'ops': ops, 'reason': 'cs #987: ita_for_eng it-was fix — seeds 130/522/523 è stato -> era; è stato elsewhere "it\'s been"; '
               'drop S0219L01U04/S0543L01U05/S0619L01U04; delete S0373L01U03 (Kai YES 2 Dec 13:53Z)'},
              open(F('batch-ops.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'batch: {len(ops)} ops, held {held}')


def readback():
    P = json.load(open(F('plan.json')))
    clip = {(x['role'], x['text']): x['audioId'] for x in map(json.loads, open(F('renders.jsonl'))) if x.get('ok')}
    d, ix = live_index()
    out = {'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'rows': [], 'silent': [], 'wrong': [], 'baskets': {}}
    for r in P['rows']:
        kind, row, _ = ix.get(r['id'], (None, None, None))
        if r['action'] == 'delete':
            out['rows'].append({'id': r['id'], 'action': 'delete', 'gone': row is None})
            if row is not None: out['wrong'].append(f"{r['id']} still served")
            continue
        if not row: out['wrong'].append(f"{r['id']} not served"); continue
        want_k = r['known'] or norm(r['from']['known_text']); want_t = r['target'] or norm(r['from']['target_text'])
        served = slots(row)
        if kind == 'lego': served['presentation'] = row.get('presentation_audio_id')
        ok = norm(row['known_text']) == want_k and norm(row['target_text']) == want_t
        if not ok: out['wrong'].append(f"{r['id']} text live \"{row['known_text']} | {row['target_text']}\"")
        for s, v in served.items():
            if not v: out['silent'].append(f"{r['id']} {s}")
        exp = {'target1': clip.get(('target1', want_t)), 'target2': clip.get(('target2', want_t))} if r['action'] == 'era' else {'known': clip.get(('known', want_k))}
        if kind == 'lego' and r['action'] == 'been': exp['presentation'] = clip.get(('presentation', intro_for(r)))
        for s, v in exp.items():
            if served.get(s) != v: out['wrong'].append(f"{r['id']} {s} serves {served.get(s)} not new clip {v}")
        out['rows'].append({'id': r['id'], 'action': r['action'], 'text_ok': ok, 'known': row['known_text'], 'target': row['target_text'], 'served': served})
    for L in ('S0219L01', 'S0543L01', 'S0619L01', 'S0373L01', 'S0130L01', 'S0522L02'):
        l = ix[L][1]; c = {}
        for p in l.get('basket_phrases') or []: c[p['phrase_role']] = c.get(p['phrase_role'], 0) + 1
        out['baskets'][L] = c
    # ZUT after: every live row whose English is exactly "it was" / "it was beautiful", with its Italian
    z = {}
    for s in d['seeds']:
        for l in s['legos']:
            for row in [l] + (l.get('basket_phrases') or []):
                k = norm(row['known_text']).lower()
                if k in ('it was', 'it was beautiful', "it's been", 'it was a surprise', 'it was stupid'):
                    z.setdefault(k, set()).add(norm(row['target_text']))
    out['zut'] = {k: sorted(v) for k, v in z.items()}
    json.dump(out, open(F('readback.json'), 'w'), ensure_ascii=False, indent=1)
    print(f"readback: {len(out['rows'])} rows, {len(out['silent'])} silent, {len(out['wrong'])} wrong", out['silent'][:10], out['wrong'][:10])
    print('baskets', out['baskets']); print('zut', out['zut'])


if __name__ == '__main__':
    import urllib.parse
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'plan': plan, 'gender': gender, 'render': lambda: render('--dry' in sys.argv), 'batch': batch, 'readback': readback}.get(
        cmd, lambda: sys.exit(__doc__))()
