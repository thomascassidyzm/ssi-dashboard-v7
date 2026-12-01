#!/usr/bin/env python3
"""cs #230 eng_for_ben — turn plan.json into Popty edit-batch ops, Popty HTTP only (no database code).

  python3 run.py resolve            dry-run every new (role, text) on POST /api/audio/render -> resolve.json
  python3 run.py render <group...>  the real render for each slot resolve.json marked 'render' -> renders.jsonl
  python3 run.py ops <group>        build the edit-batch body for one group -> ops-<group>.json and DRY-RUN it
  python3 run.py apply <group>      apply it (needs kai_go for a LEGO insert); keeps undo -> undo-<group>.json
  python3 run.py readback <group>   read every touched row back through the dry-run door; lists any empty slot

Clip choice per slot, in order: the render route's library hit (same course voice, free); else, when the route
refuses EXISTS_IN_LANGUAGE, an existing clip of those exact words in this course's own voices (the cast Cartesia
voice, else the course's legacy xAI voice for that side) — reuse, not a second performance; else one render.
"""
import json, sys, os, urllib.request, urllib.error, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
POPTY = 'http://localhost:3470'
AGENT = 'kai-cs230'
COURSE = 'eng_for_ben'
PREF = {  # voice preference per slot when reusing an existing clip
  'known': ['cartesia_cd983593-81f5-4b9d-abad-21791ee86363', 'eve', 'xai_eve'],
  'target1': ['cartesia_71a7ad14-091c-4e8e-a314-022ece01c121', 'bedd6226', 'xai_bedd6226'],
  'target2': ['cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', 'gfzdpspr5fdp', 'xai_gfzdpspr5fdp'],
}
SLOT_COL = {'known': 'known_audio_id', 'target1': 'target1_audio_id', 'target2': 'target2_audio_id', 'presentation': 'presentation_audio_id'}


def post(path, body):
  req = urllib.request.Request(POPTY + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-agent-id': AGENT})
  try:
    return json.load(urllib.request.urlopen(req, timeout=900))
  except urllib.error.HTTPError as e:
    t = e.read().decode()
    try: return json.loads(t)
    except Exception: return {'ok': False, 'status': e.code, 'error': t[:500]}


def load(name, default=None):
  p = os.path.join(HERE, name)
  return json.load(open(p)) if os.path.exists(p) else default


def plan():
  return load('plan.json')['groups']


def lego_id_of(pid):
  return pid[:8]


def slots_for(e):
  """(slot, role, text) the entry needs a clip for, or None when it reuses another row's clips."""
  out = []
  if 'same_as' in e: return out
  if e.get('k'): out.append(('known', 'known', e['k']))
  if e.get('t'): out += [('target1', 'target1', e['t']), ('target2', 'target2', e['t'])]
  if e.get('intro'): out.append(('presentation', 'presentation', e['intro']))
  return out


def resolve(groups=None):
  res = load('resolve.json', {})
  for g, entries in plan().items():
    if groups and g not in groups: continue
    for e in entries:
      for slot, role, text in slots_for(e):
        key = f'{role}|{text}'
        if key in res and res[key].get('audioId'): continue
        r = post('/api/audio/render', {'courseCode': COURSE, 'role': role, 'text': text, 'purpose': f'cs #230 {g}', 'dryRun': True})
        if r.get('ok') and r.get('source') == 'library':
          res[key] = {'how': 'library', 'audioId': r['audioId']}
        elif r.get('ok'):
          res[key] = {'how': 'render', 'chars': r.get('charsSpent') or len(text), 'dry': {k: r.get(k) for k in ('source', 'charsSpent', 'voiceId')}}
        elif r.get('code') == 'EXISTS_IN_LANGUAGE':
          ex = r.get('existing') or []
          pick = None
          for v in PREF.get(role, []):
            pick = next((x for x in ex if x.get('voiceId') == v), None)
            if pick: break
          res[key] = {'how': 'reuse', 'audioId': pick['audioId'], 'voice': pick['voiceId'], 'from': pick['courseCode']} if pick else {'how': 'HOLD', 'why': 'EXISTS_IN_LANGUAGE, no clip in a course voice', 'existing': ex[:6]}
        else:
          res[key] = {'how': 'HOLD', 'why': r.get('code') or r.get('error')}
        print(g, role, res[key]['how'], text)
  json.dump(res, open(os.path.join(HERE, 'resolve.json'), 'w'), ensure_ascii=False, indent=1)
  todo = [v for v in res.values() if v['how'] == 'render']
  print('to render:', len(todo), 'chars', sum(v['chars'] for v in todo), '| holds:', sum(1 for v in res.values() if v['how'] == 'HOLD'))


def render(groups):
  res = load('resolve.json')
  want = {f'{role}|{text}' for g in groups for e in plan()[g] for _, role, text in slots_for(e)}
  with open(os.path.join(HERE, 'renders.jsonl'), 'a') as f:
    for key, v in res.items():
      if v['how'] != 'render' or key not in want: continue
      role, text = key.split('|', 1)
      # library first again: a render whose answer was lost to a client timeout is already in the library
      d = post('/api/audio/render', {'courseCode': COURSE, 'role': role, 'text': text, 'purpose': 'cs #230 recheck', 'dryRun': True})
      if d.get('ok') and d.get('source') == 'library':
        v.update({'how': 'library', 'audioId': d['audioId']}); print('library (already there)', role, text); continue
      r = post('/api/audio/render', {'courseCode': COURSE, 'role': role, 'text': text, 'purpose': 'cs #230 eng_for_ben re-gloss/re-cut'})
      f.write(json.dumps({'at': datetime.datetime.utcnow().isoformat() + 'Z', 'role': role, 'text': text, 'ok': r.get('ok'), 'source': r.get('source'), 'audioId': r.get('audioId'), 'charsSpent': r.get('charsSpent'), 'code': r.get('code'), 'error': r.get('error')}, ensure_ascii=False) + '\n')
      if r.get('ok') and r.get('audioId'):
        v.update({'how': 'rendered', 'audioId': r['audioId'], 'charsSpent': r.get('charsSpent')})
      else:
        v.update({'how': 'HOLD', 'why': r.get('code') or r.get('error')})
      print(v['how'], role, r.get('charsSpent'), text, flush=True)
      json.dump(res, open(os.path.join(HERE, 'resolve.json'), 'w'), ensure_ascii=False, indent=1); f.flush()
  json.dump(res, open(os.path.join(HERE, 'resolve.json'), 'w'), ensure_ascii=False, indent=1)


def clip(res, role, text):
  v = res.get(f'{role}|{text}') or {}
  if not v.get('audioId'): raise SystemExit(f'no clip for {role} {text!r}: {v}')
  return v['audioId']


def build(group):
  res = load('resolve.json')
  before = load('rows-before.json')  # basket rows read live before the edit
  seeds = load('clips-of-seeds.json')
  ops, links, clips_of = [], [], {}
  for e in plan()[group]:
    if 'lego' in e or 'insert_lego' in e:
      lid = e.get('lego') or e['insert_lego']
      c = {}
      if e.get('k'): c['known'] = clip(res, 'known', e['k'])
      if e.get('t'): c['target1'] = clip(res, 'target1', e['t']); c['target2'] = clip(res, 'target2', e['t'])
      if e.get('intro'): c['presentation'] = clip(res, 'presentation', e['intro'])
      clips_of[f'lego:{lid}'] = c
      if 'lego' in e:
        s = {k2: e[k1] for k1, k2 in (('k', 'known_text'), ('t', 'target_text'), ('components', 'components')) if k1 in e}
        ops.append({'op': 'lego.update', 'lego_id': lid, 'set': s})
      else:
        ops.append({'op': 'lego.insert', 'row': {'seed_number': int(lid[1:5]), 'lego_index': int(lid[6:8]), 'known_text': e['k'], 'target_text': e['t'],
                    'type': e['type'], 'is_new': True, 'components': e['components'], 'status': 'draft'}})
      for slot, aid in c.items():
        links.append({'op': 'audio.link', 'target': 'lego', 'lego_id': lid, 'slot': slot, 'audio_id': aid})
    elif 'delete' in e:
      ops.append({'op': 'phrase.delete', 'phrase_id': f'{COURSE}:{e["delete"]}'})
    else:
      pid = e.get('phrase') or e['insert_phrase']
      fid = f'{COURSE}:{pid}'
      if 'same_as' in e:
        kind, ref = e['same_as'].split(':', 1)
        if kind == 'lego': c = dict(clips_of[e['same_as']]); c.pop('presentation', None)
        elif kind == 'seed': c = {k: v for k, v in seeds[ref].items() if k in ('target1', 'target2')}
        else:
          b = before[f'{COURSE}:{ref}']; c = {s: b[SLOT_COL[s]] for s in ('known', 'target1', 'target2')}
        if not e.get('k'): c.pop('known', None)
      else:
        c = {}
        if e.get('k'): c['known'] = clip(res, 'known', e['k'])
        if e.get('t'): c['target1'] = clip(res, 'target1', e['t']); c['target2'] = clip(res, 'target2', e['t'])
      if 'phrase' in e:
        s = {k2: e[k1] for k1, k2 in (('k', 'known_text'), ('t', 'target_text')) if k1 in e}
        ops.append({'op': 'phrase.update', 'phrase_id': fid, 'set': s})
      else:
        seed, li = int(pid[1:5]), int(pid[6:8])
        pos = 1 + sum(1 for x in plan()[group] if (x.get('insert_phrase') or '').startswith(pid[:8]) and x['insert_phrase'] < pid)
        ops.append({'op': 'phrase.insert', 'row': {'id': fid, 'course_code': COURSE, 'seed_number': seed, 'lego_index': li, 'position': pos,
                    'known_text': e['k'], 'target_text': e['t'], 'phrase_role': e['role'], 'status': 'draft', 'introduce': True,
                    'metadata': e.get('metadata') or {'buildup': 'lego' if e['role'] == 'build' else 'use'},
                    'lego_position': 'middle', 'connected_lego_ids': []}})
      for slot, aid in c.items():
        links.append({'op': 'audio.link', 'target': 'phrase', 'phrase_id': fid, 'slot': slot, 'audio_id': aid})
  return ops + links


def ops_cmd(group, apply=False):
  body = {'ops': build(group)}
  if apply:
    body['apply'] = True
    if any(o['op'] == 'lego.insert' for o in body['ops']):
      body['kai_go'] = load('kai-go.json')['kai_go']
  json.dump(body, open(os.path.join(HERE, f'ops-{group}.json'), 'w'), ensure_ascii=False, indent=1)
  r = post(f'/api/production/{COURSE}/edit-batch', body)
  ok = r.get('ok')
  print('ok' if ok else 'REFUSED', r.get('applied'), r.get('event_id'), r.get('undo_file'), '' if ok else json.dumps(r, ensure_ascii=False)[:1500])
  if apply and ok:
    json.dump({'event_id': r.get('event_id'), 'undo_file': r.get('undo_file'), 'undo_ops': r.get('undo_ops')}, open(os.path.join(HERE, f'undo-{group}.json'), 'w'), ensure_ascii=False, indent=1)
  return r


def readback(group):
  out, empty = [], 0
  for e in plan()[group]:
    if 'delete' in e: continue
    if 'lego' in e or 'insert_lego' in e:
      lid = e.get('lego') or e['insert_lego']
      op = {'op': 'lego.update', 'lego_id': lid, 'set': {'type': e.get('type', 'M') if 'insert_lego' in e else None}}
      op['set'] = {'hand_edit_held': None}
    else:
      op = {'op': 'phrase.update', 'phrase_id': f'{COURSE}:{e.get("phrase") or e["insert_phrase"]}', 'set': {'hand_edit_held': None}}
    r = post(f'/api/production/{COURSE}/edit-batch', {'ops': [op]})
    b = (r.get('results') or [{}])[0].get('before') or {}
    row = {k: b.get(k) for k in ('lego_id', 'id', 'known_text', 'target_text', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id')}
    need = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'] + (['presentation_audio_id'] if ('lego' in e or 'insert_lego' in e) else [])
    miss = [k for k in need if not b.get(k)]
    empty += len(miss)
    row['missing'] = miss
    out.append(row)
    print(row.get('lego_id') or row.get('id'), 'EMPTY ' + ','.join(miss) if miss else 'all slots linked', '|', row['known_text'], '|', row['target_text'])
  json.dump(out, open(os.path.join(HERE, f'readback-{group}.json'), 'w'), ensure_ascii=False, indent=1)
  print('empty slots:', empty)


if __name__ == '__main__':
  cmd = sys.argv[1]
  if cmd == 'resolve': resolve(sys.argv[2:])
  elif cmd == 'render': render(sys.argv[2:])
  elif cmd == 'ops': ops_cmd(sys.argv[2])
  elif cmd == 'apply': ops_cmd(sys.argv[2], apply=True)
  elif cmd == 'readback': readback(sys.argv[2])
