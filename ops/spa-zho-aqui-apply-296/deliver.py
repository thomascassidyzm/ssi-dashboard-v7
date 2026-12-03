#!/usr/bin/env python3
"""cs #300 — deliverables from the committed apply answers (no DB access; S3 public read of served clips only).
argv: table <live-after.json> <out.md> | listen <clipdir> <spec.json>
table: counts, events, held items (with reasons), slots left empty (from the live read-back), then every applied op
(before -> after from the edit door's own answers). listen: a clip-page spec of every clip this job RENDERED."""
import collections, glob, json, os, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
from load_live import load
renders = [json.loads(l) for l in open('renders.jsonl')]
drift = json.load(open('drift.json'))
batches = sorted(glob.glob('batches/b*.json')) + ['lego.json']
def ans(f): return json.load(open('undo/' + os.path.basename(f).replace('.json', '.apply.json')))

def table(live, out):
    S, L, P = load(live)
    ev = [ans(f)['event_id'][:8] for f in batches]
    links = [json.load(open(f)) for f in sorted(glob.glob('undo/link.real.*.json'))]
    lev = [(a.get('event_id') or a.get('eventId'))[:8] for a in links if a.get('event_id') or a.get('eventId')]
    nlink = sum(1 for a in links for r in a.get('results', []) if r.get('ok'))
    tot = sum(r['res'].get('charsSpent') or 0 for r in renders)
    byrole = collections.Counter()
    for r in renders: byrole['Chinese' if r['item']['role'] == 'known' else 'Spanish'] += r['res'].get('charsSpent') or 0
    src = collections.Counter(r['res'].get('source') or r['res'].get('code') for r in renders)
    # slots still empty on the rows this job wrote (live read-back)
    empty = []
    for f in batches:
        for o in json.load(open(f)):
            if o['op'] == 'phrase.update':
                pid = o['phrase_id'].split(':', 1)[1]; row = P[pid][2]
            elif o['op'] == 'lego.update':
                pid = o['lego_id']; row = L[pid][1]
            else: continue
            slots = [s for s in ('known', 'target1', 'target2') + (('presentation',) if o['op'] == 'lego.update' else ()) if not row.get(f'{s}_audio_id')]
            if slots: empty.append((pid, slots, row['known_text'], row['target_text']))
    why = {}
    for r in renders:
        if not r['res'].get('ok'):
            k = r['item'].get('phraseId') or r['item'].get('legoId'); why.setdefault(k, set()).add(r['res'].get('code'))
    sil = {'seeds': 0, 'legos': 0, 'phrases': 0}
    for s in S.values(): sil['seeds'] += any(not s.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
    for _, l in L.values(): sil['legos'] += any(not l.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
    for *_, p in P.values(): sil['phrases'] += any(not p.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
    T = ['# spa_for_zho stray aquí fix — what was applied (cs #300, 3 Dec)', '',
         'Plan: cs #193 (d/4a111d69), Kai "Y" 3 Dec 09:44Z. Every planned row was checked against the live text first: **0 drift**. '
         'Rows were written first, audio after.', '',
         f'- **Rows changed: {len(drift["apply_update"])}**. 271 DROP aquí, 26 THERE (24 Chinese 那里→这里 + S0289L01 #4; S0258 drops its trailing aquí), '
         'and 1 KEEP row (S0276L01 #4 loses its second aquí). The 6 plan rewordings are included.',
         f'- **Rows deleted: {len(drift["apply_delete"])}**: 18 that became exact duplicates of a sibling (sibling confirmed live), plus S0246L01U03.',
         '- **LEGOs: 2**. S0051L03 西班牙语→**朋友**|amigo, S0122L02 主意→**好**|buena.',
         f'- **Held by ruling: 4** 来/来了 rows, untouched: {", ".join(h["id"] for h in drift["held_ruling"])}.',
         f'- **Edit events:** {", ".join(ev)}. **Link events:** {", ".join(lev) or "—"} ({nlink} slots linked).',
         f'- **Audio:** {tot:,} characters ({byrole["Spanish"]:,} Spanish, {byrole["Chinese"]:,} Chinese), Cartesia, course cast voices. '
         f'Answers: {dict(src)}. Every new clip is **UNHEARD**.',
         f'- **Silent before → after (live reads):** phrases {drift["silent"]["phrases"]} → {sil["phrases"]}, LEGOs {drift["silent"]["legos"]} → {sil["legos"]}, '
         f'seeds {drift["silent"]["seeds"]} → {sil["seeds"]} (the seed sentences carry no clips in this course; this job touched none).', '',
         '**Tiles.** A phrase text edit does not refresh its tiles, so every op also wrote the row\'s tiles with the dropped aquí taken out. '
         'For the 6 rewordings and S0181L04U02 ("están aquí" was one LEGO tile), each LEGO tile still in the sentence was kept and the other words became plain (ghost) tiles. '
         'After the LEGO edits, Popty refreshed 64 tiles. It could not place 2 rows and flagged them for a person: S0123L03C01, S0124L01C03.', '',
         '## Slots left empty (refusals are the answer; none retried)', '',
         '| row | empty | Chinese | Spanish | why |', '|---|---|---|---|---|']
    for pid, slots, k, t in empty:
        w = ', '.join(sorted(c for c in why.get(pid, []) if c)) or 'not rendered'
        if 'EXISTS_IN_LANGUAGE' in w: w += ': this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai\'s token). Linking the Azure take was refused (VOICE_MISMATCH).'
        if 'VOICE_NOT_CAST' in w: w += ': the course config names Azure Xiaochen for intros, and zho is cast in Cartesia. Which Cartesia voice reads spa_for_zho intros is the course\'s call, so it was not picked here.'
        T.append(f'| {pid} | {", ".join(slots)} | {k} | {t} | {w} |')
    T += ['', '## Applied, op by op', '', '| op | id | before (Chinese / Spanish) | after |', '|---|---|---|---|']
    for f in batches:
        for o, r in zip(json.load(open(f)), ans(f)['results']):
            b, a = r.get('before') or {}, r.get('after') or {}
            key = (o.get('phrase_id') or o.get('lego_id')).replace('spa_for_zho:', '')
            at = '(deleted)' if o['op'].endswith('delete') else f"{a.get('known_text', b.get('known_text'))} / {a.get('target_text', b.get('target_text'))}"
            T.append(f"| {o['op']} | {key} | {b.get('known_text')} / {b.get('target_text')} | {at} |")
    open(out, 'w').write('\n'.join(T) + '\n'); print(out, len(T), 'lines', tot, 'chars', 'silent', sil, 'empty rows', len(empty))

def listen(d, spec):
    os.makedirs(d, exist_ok=True); clips = []
    for r in renders:
        res, it = r['res'], r['item']
        if res.get('source') != 'rendered': continue
        f = os.path.join(d, res['audioId'] + '.mp3')
        if not os.path.exists(f):
            open(f, 'wb').write(urllib.request.urlopen('https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/' + res['s3Key'], timeout=60).read())
        clips.append({'label': f"{it.get('phraseId') or it.get('legoId')} {it['role']} — {it['text']} · clip {res['audioId'][:8]} · UNHEARD", 'file': f})
    json.dump({'title': f'spa_for_zho aquí fix — {len(clips)} new clips (UNHEARD)', 'review': False,
               'intro': 'Every clip cs #300 recorded in spa_for_zho on 3 Dec for the stray-aquí fix: Spanish target1/target2 for re-worded rows, Chinese prompts for the 那里→这里 rows. Library reuses are not repeated. Nothing has been heard.',
               'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
    print(spec, len(clips), 'clips')

if sys.argv[1] == 'table': table(sys.argv[2], sys.argv[3])
else: listen(sys.argv[2], sys.argv[3])
