# cs #444 (1 Dec 2026): shared helpers for Auke's 1 Dec fry_for_eng fixes (eltsenien, unthalde, commas).
# POPTY HTTP ONLY: reads GET /api/production/fry_for_eng/seeds, writes POST .../edit-batch (dry run unless apply=True).
# No database access of any kind (Tom's hard rule, job #384).
import json, os, time, urllib.request, urllib.error

BASE = 'http://localhost:3470/api/production/fry_for_eng'
HDR = {'Content-Type': 'application/json', 'x-agent-id': 'kai-444-fry-auke-1dec', 'x-agent-role': 'content-fix'}
HERE = os.path.dirname(os.path.abspath(__file__))


def live():
    """Every seed, LEGO and phrase row of the course keyed SEED<n> / LEGO:<id> / <phrase id suffix>."""
    d = json.load(urllib.request.urlopen(urllib.request.Request(BASE + '/seeds', headers=HDR), timeout=300))
    rows = {}
    for s in d['seeds']:
        rows[f"SEED{s['seed_number']}"] = dict(kind='seed', ref=s['seed_number'], k=s['known_text'], t=s['target_text'],
                                               ta=s['target1_audio_id'], ka=s['known_audio_id'], pa=None, seed=s['seed_number'])
        for l in s['legos']:
            rows['LEGO:' + l['lego_id']] = dict(kind='lego', ref=l['lego_id'], k=l['known_text'], t=l['target_text'],
                                                ta=l['target1_audio_id'], ka=l['known_audio_id'], pa=l['presentation_audio_id'],
                                                comps=l['components'], is_new=l['is_new'], seed=s['seed_number'])
            for p in l['basket_phrases']:
                rows[p['id'].split(':')[-1]] = dict(kind='phrase', ref=p['id'], k=p['known_text'], t=p['target_text'],
                                                    ta=p.get('target1_audio_id'), ka=p.get('known_audio_id'),
                                                    pa=p.get('presentation_audio_id'), role=p.get('phrase_role'), seed=s['seed_number'])
    return rows


def key_of(lv):
    return {'seed': {'seed_number': lv['ref']}, 'lego': {'lego_id': lv['ref']}, 'phrase': {'phrase_id': lv['ref']}}[lv['kind']]


def update_op(lv, set_, expect):
    return {'op': f"{lv['kind']}.update", **key_of(lv), 'expect': expect, 'set': set_}


def link_op(lv, slot, audio_id):
    return {'op': 'audio.link', 'target': lv['kind'], **key_of(lv), 'slot': slot, 'audio_id': audio_id}


def post(ops, apply=False, timeout=900):
    body = {'ops': ops}
    if apply: body['apply'] = True
    req = urllib.request.Request(BASE + '/edit-batch', data=json.dumps(body).encode(), headers=HDR, method='POST')
    for attempt in range(3):
        try:
            return json.load(urllib.request.urlopen(req, timeout=timeout))
        except urllib.error.HTTPError as e:
            return {'refused': e.code, 'body': e.read().decode()[:4000]}
        except (ConnectionResetError, urllib.error.URLError) as e:
            # A reset is transport, not a refusal. An APPLY is never re-sent blind: edit-batch can commit and still
            # drop the socket (#180), so the caller must read live before retrying.
            if apply: return {'transport': str(e)}
            time.sleep(20)
    return {'transport': 'three resets'}
