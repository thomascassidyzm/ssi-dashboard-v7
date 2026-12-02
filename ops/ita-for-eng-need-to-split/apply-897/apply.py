#!/usr/bin/env python3
"""cs #897: apply the ita_for_eng need-to/have-to split (English/known side only) through Popty.

  python3 apply.py <fresh seeds.json> <seed list e.g. 59 or 100-200> dry      # render dryRun + batch dry run, no writes
  python3 apply.py <fresh seeds.json> <seed list> real                        # render clips, then apply the batch

Input: live-plan.json (live_plan.py). Per row, in this order:
  1. re-check the row against the fresh live read (known/target == plan before) — else HELD (drift)
  2. POST /api/audio/render role known (intro: presentation + legoId, which binds the LEGO's presentation slot itself),
     course cast voice (no voiceId). A refusal HOLDS the row; never retried.
  3. ONE edit-batch per call: {seed,lego,phrase}.update known_text (expect = live before) + audio.link known slot to the
     new clip IN THE SAME TRANSACTION (the text trigger clears a changed side's clip; linking with it means no row is
     ever silent). audio.link refuses a clip whose words differ from the row (normalize_text) — that is the evidence.
LEGO rows also move the "known" of their components[] entries that carry the dovere gloss (same rule).
Writes: renders.jsonl (append), batch-<tag>-dry.json / applied-<event>.json (with undo), held.jsonl (append).
"""
import json, os, re, sys, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
COURSE = 'ita_for_eng'
AGENT = 'kai-897-need-to-split'
POPTY = 'http://localhost:3470'
PURPOSE = 'cs #897 need-to/have-to split (Kai YES 2 Dec 12:34Z)'

COMPONENT_NEW = {  # LEGO components[] known glosses that carry the dovere "need"
    ('S0059L02', 'what I need to do'): 'what I have to do',
    ('S0104L01', 'we need'): 'we have to',
    ('S0106L01', "we don't need to feel"): "we don't have to feel",
    ('S0106L03', 'we just need'): 'we just have to',
    ('S0325L01', 'he needs to'): 'he has to',
    ('S0326L01', 'needs to'): 'has to',
    ('S0395L01', 'we need to'): 'we have to',
    ('S0418L01', 'they need to'): 'they have to',
    ('S0420L01', "they don't need"): "they don't have to",
    ('S0521L03', 'we needed to stay'): 'we had to stay',
}


APPROVAL = os.environ.get('APPROVAL')  # kai:YYYY-MM-DD:<reason> — Kai's grant to re-record past EXISTS_IN_LANGUAGE


def call(method, path, body=None):
    h = {'Content-Type': 'application/json', 'x-agent-id': AGENT}
    if body and body.get('approval'):
        h['x-cs-conv'] = os.environ['CS_CONV_TOKEN']  # Popty asks the surface which seat signed the approval; never logged
    req = urllib.request.Request(POPTY + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers=h)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'{}')
        except Exception:
            return e.code, {}


def seeds_in(spec):
    out = set()
    for part in spec.split(','):
        a, _, b = part.partition('-')
        out.update(range(int(a), int(b or a) + 1))
    return out


def strip_breaks(t):
    return re.sub(r'\s*<break[^>]*/>', '', t or '').strip()


def main():
    seeds_file, spec, mode = sys.argv[1:4]
    real = mode == 'real'
    want = seeds_in(spec)
    plan = json.load(open(os.path.join(HERE, 'live-plan.json')))
    api = json.load(open(seeds_file))['seeds']
    S, L, P = {}, {}, {}
    for s in api:
        S[s['seed_number']] = s
        for l in s.get('legos') or []:
            L[l['lego_id']] = l
            for p in l.get('basket_phrases') or []:
                P[p['id'].split(':')[-1]] = p
    rows = [r for r in plan['apply'] if r['seed'] in want]
    held, ops, notes, spent, would = [], [], [], 0, 0
    tag = spec.replace(',', '_')
    renders = open(os.path.join(HERE, 'renders.jsonl'), 'a')
    for r in rows:
        kind, rid = r['row_type'], r['id']
        before, new = r['known_old'], r['known_new']
        # 1. fresh live check
        if kind == 'seed':
            live = S.get(r['seed']); lk, lt = live and live['known_text'], live and live['target_text']
        elif kind == 'lego':
            live = L.get(r['lego']); lk, lt = live and live['known_text'], live and live['target_text']
        elif kind == 'intro':
            st, pres = call('GET', f'/api/production/{COURSE}/presentation/{r["lego"]}')
            live = pres if pres.get('exists') else None; lk, lt = live and strip_breaks(pres['text']), r['target_unchanged']
        else:
            live = P.get(rid); lk, lt = live and live['known_text'], live and live['target_text']
        if not live or lk != before or lt != r['target_unchanged']:
            if live and lk == new:
                notes.append({'id': rid, 'kind': kind, 'status': 'already', 'after': new}); continue
            held.append({'id': rid, 'kind': kind, 'live_known': lk, 'live_target': lt, 'why': 'DRIFT at apply time'}); continue
        # 2. clip
        body = {'courseCode': COURSE, 'role': 'presentation' if kind == 'intro' else 'known', 'text': new,
                'purpose': PURPOSE, 'dryRun': not real}
        if kind == 'intro':
            body['legoId'] = r['lego']
        st, res = call('POST', '/api/audio/render', body)
        if st == 409 and res.get('code') == 'EXISTS_IN_LANGUAGE' and APPROVAL and real:
            body = {**body, 'approval': APPROVAL}
            st, res = call('POST', '/api/audio/render', body)
        renders.write(json.dumps({'id': rid, 'kind': kind, 'req': body, 'status': st, 'res': res}, ensure_ascii=False) + '\n')
        if st != 200 or not res.get('ok'):
            held.append({'id': rid, 'kind': kind, 'live_known': lk, 'why': f'RENDER REFUSED {st} {res.get("code")} {res.get("error")}'})
            continue
        chars = res.get('charsSpent') or 0
        w = res.get('wouldSpendChars', chars) or 0
        spent += chars; would += w
        aid = res.get('audioId')
        note = {'id': rid, 'kind': kind, 'seed': r['seed'], 'lego': r['lego'], 'before': before, 'after': new,
                'italian': r['target_unchanged'], 'old_clip': r.get('live_known_audio_id'), 'clip': aid,
                'source': res.get('source'), 'chars': chars, 'would': w, 'rederived': bool(r.get('rederived'))}
        if kind == 'intro':
            note['status'] = 'applied' if (real and res.get('legoLinked')) else ('dry' if not real else 'held')
            if real and not res.get('legoLinked'):
                held.append({'id': rid, 'kind': kind, 'why': f'presentation clip {aid} rendered but not bound'})
            notes.append(note); continue
        # 3. text + link ops
        expect = {'known_text': before, 'target_text': r['target_unchanged']}
        if kind == 'seed':
            ops.append({'op': 'seed.update', 'seed_number': r['seed'], 'set': {'known_text': new}, 'expect': expect})
            link = {'op': 'audio.link', 'target': 'seed', 'seed_number': r['seed'], 'slot': 'known'}
        elif kind == 'lego':
            s = {'known_text': new}
            comps = live.get('components') or []
            if any((r['lego'], c.get('known')) in COMPONENT_NEW for c in comps):
                s['components'] = [{**c, 'known': COMPONENT_NEW.get((r['lego'], c.get('known')), c.get('known'))} for c in comps]
                note['components'] = s['components']
            ops.append({'op': 'lego.update', 'lego_id': r['lego'], 'set': s, 'expect': expect})
            link = {'op': 'audio.link', 'target': 'lego', 'lego_id': r['lego'], 'slot': 'known'}
        else:
            pid = live['id']
            ops.append({'op': 'phrase.update', 'phrase_id': pid, 'set': {'known_text': new}, 'expect': expect})
            link = {'op': 'audio.link', 'target': 'phrase', 'phrase_id': pid, 'slot': 'known'}
        if aid:
            ops.append({**link, 'audio_id': aid})
        elif real:
            held.append({'id': rid, 'kind': kind, 'why': 'render answered with no audioId'}); ops.pop(); continue
        notes.append(note)
    renders.close()
    print(f'seeds {spec}: {len(rows)} rows, {len(ops)} ops, {len(held)} held, chars {"spent" if real else "would spend"} {spent if real else would}')
    for h in held:
        print('  HELD', json.dumps(h, ensure_ascii=False))
    with open(os.path.join(HERE, 'held.jsonl'), 'a') as f:
        for h in held:
            f.write(json.dumps({**h, 'batch': tag, 'mode': mode}, ensure_ascii=False) + '\n')
    if not ops:
        json.dump({'notes': notes, 'held': held}, open(os.path.join(HERE, f'batch-{tag}-{mode}-noops.json'), 'w'), indent=1, ensure_ascii=False)
        return
    st, dry = call('POST', f'/api/production/{COURSE}/edit-batch', {'ops': ops} if real else {'ops': ops})
    json.dump({'status': st, 'ops': ops, 'notes': notes, 'held': held, 'response': dry},
              open(os.path.join(HERE, f'batch-{tag}-dry.json'), 'w'), indent=1, ensure_ascii=False)
    print(f'  batch dry run {st} {dry.get("code", "")} {dry.get("error", "")}')
    if st != 200 or not real:
        return
    st, ap = call('POST', f'/api/production/{COURSE}/edit-batch', {'ops': ops, 'apply': True})
    ev = ap.get('event_id') or 'failed'
    json.dump({'status': st, 'ops': ops, 'notes': notes, 'held': held, 'response': ap},
              open(os.path.join(HERE, f'applied-{tag}-{ev}.json'), 'w'), indent=1, ensure_ascii=False)
    print(f'  APPLIED {st} event {ev} {ap.get("code", "")} {ap.get("error", "")}')


if __name__ == '__main__':
    main()
