#!/usr/bin/env python3
"""cs #201·AO — deliverables from the committed apply answers (no DB access; S3 public read of served clips only).
argv: table <out.md> | listen <clipdir> <spec.json>
table: one row per applied op (before -> after from the edit door's own answer), plus held items and silent slots.
listen: a clip-page spec of every clip this job RENDERED (library reuses are listed in the table, not re-played)."""
import json, os, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
plan = json.load(open('../ita-for-zho-second-pass/plan.json'))
what = {i['id']: i['what'] for f in plan['families'].values() for i in f}
FAM = {'1': 'Q1 same Chinese, two Italian', '2': 'Q2 untaught words', '3': 'Q3 duplicate tiles', '4': 'Q4 gapped LEGOs'}
EV = {'q3': '862341bb', 'q1': 'd7877f6a', 'q2q4': '25d1804a'}
renders = [json.loads(l) for l in open('renders.jsonl')]
chars = {}
for r in renders:
    chars[r['item']['item']] = chars.get(r['item']['item'], 0) + (r['res'].get('charsSpent') or 0)
SILENT = [('2.02', 'S0041L01', 'known', '我感觉'), ('4.04', 'S0254L01', 'known', '从早上')]


def short(row, keys=('known_text', 'target_text')):
    if not row: return '—'
    return ' / '.join(str(row.get(k)) for k in keys if row.get(k) is not None) or '—'


def table(out):
    L = ['# ita_for_zho second pass — what was applied (cs #201·AO, 3 Dec)', '',
         'Plan #954·AN families Q1–Q4, Kai "2. Yes" 3 Dec 00:24Z. Every op was checked against the live text before writing '
         '(77/77 plan items matched live, 0 drift). Edit events: Q3 862341bb, Q1 d7877f6a, Q2+Q4 25d1804a; clips linked in '
         '36c1f932. Seeds 174/265 (family 5) and H1/H2/H3 stay held, untouched.', '']
    tot = sum(chars.values())
    nren = sum(1 for r in renders if r['res'].get('source') == 'rendered')
    nlib = sum(1 for r in renders if r['res'].get('source') == 'library')
    L += [f'**Audio:** {tot} characters, {nren} clips recorded, {nlib} reused from the library. '
          f'**Held:** 1 item (1.l03). **Silent:** 0 slots ({len(SILENT)} filled with an existing Azure take). Every new clip is UNHEARD.', '']
    L += ['## Held / silent', '', '| item | what | why |', '|---|---|---|',
          '| 1.l03 | S0203L01 → cosa faresti (merge) | refused by the database: S0203L01 would be left with only its bare echo row (DEBUT_WITHOUT_PRACTICE). Not forced; nothing written. |']
    for it, lid, role, txt in SILENT:
        L.append(f'| {it} | {lid} {role} 「{txt}」 | not silent: a new Cartesia take was refused (EXISTS_IN_LANGUAGE), so the existing Azure Xiaochen take is linked (ev 90b2e90c). The voice differs from the course\'s Cartesia prompts; re-record with a grant later if wanted. |')
    L += ['', '## Applied, op by op', '', '| family | item | op | id | before | after |', '|---|---|---|---|---|---|']
    for b in ('q3', 'q1', 'q2q4'):
        ops = json.load(open(f'batch-{b}.json'))
        res = json.load(open(f'undo/batch-{b}.apply.json'))['results']
        for o, r in zip(ops, res):
            if o['op'] == 'audio.link': continue
            assert o['op'] == r['op'], (b, o['op'], r['op'])
            it = o['_item']; fam = FAM[it.split('.')[0]]
            key = r['key'].get('id') or r['key'].get('lego_id') or json.dumps(r['key'])
            key = str(key).replace('ita_for_zho:', '')
            before, after = r.get('before'), r.get('after')
            st = o.get('set') or {}
            if o['op'] == 'lego.update' and set(st) == {'components'}:
                bt, at = short(before, ('components',)), short(after, ('components',))
            else:
                bt, at = short(before), short(after)
                if before and after and before.get('components') and not after.get('components'): bt += ' (tiles: ' + ', '.join(c['known'].strip('"') for c in before['components']) + ')'
            if o['op'].endswith('delete'): at = '(deleted)'
            if o['op'].endswith('insert'): bt = '(new)'
            L.append(f'| {fam} | {it} | {o["op"]} | {key} | {bt} | {at} |'.replace('\n', ' '))
    L += ['', '## Intros re-recorded (presentation clips, Cartesia zh f9a4b3a6)', '', '| LEGO | line | clip | source |', '|---|---|---|---|']
    for r in renders:
        if r['item']['role'] == 'presentation':
            L.append(f"| {r['item']['legoId']} | {r['item']['text']} | {r['res']['audioId'][:8]} | {r['res'].get('source')} |")
    L += ['', 'Characters per item: ' + ', '.join(f'{k} {v}' for k, v in chars.items() if v) + '.', '', 'What each item was fixing (plan wording):', '']
    seen = []
    for b in ('q3', 'q1', 'q2q4'):
        for o in json.load(open(f'batch-{b}.json')):
            if o['_item'] not in seen: seen.append(o['_item'])
    for it in seen + ['1.l03']:
        L.append(f'- **{it}** — {what.get(it, "")}')
    open(out, 'w').write('\n'.join(L) + '\n')
    print(out, len(L), 'lines;', tot, 'chars')


def listen(d, spec):
    os.makedirs(d, exist_ok=True); clips = []
    for r in renders:
        res, it = r['res'], r['item']
        if res.get('source') != 'rendered': continue
        f = os.path.join(d, res['audioId'] + '.mp3')
        if not os.path.exists(f):
            open(f, 'wb').write(urllib.request.urlopen('https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/' + res['s3Key'], timeout=60).read())
        clips.append({'label': f"{it['item']} {it.get('legoId') or it.get('phraseId')} {it['role']} — {it['text']} · clip {res['audioId'][:8]} · UNHEARD", 'file': f})
    json.dump({'title': f'ita_for_zho second pass — {len(clips)} new clips (UNHEARD)', 'review': True,
               'intro': 'Every clip cs #201·AO recorded in ita_for_zho on 3 Dec: re-recorded LEGO intros (Cartesia zh f9a4b3a6) and new Chinese prompts. Reused library clips are not repeated here. Nothing has been heard.',
               'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
    print(spec, len(clips), 'clips')


if sys.argv[1] == 'table': table(sys.argv[2])
else: listen(sys.argv[2], sys.argv[3])
