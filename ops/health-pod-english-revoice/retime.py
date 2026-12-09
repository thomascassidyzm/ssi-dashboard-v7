#!/usr/bin/env python3
"""
North health English WORD TIMINGS for the Drill cutter (cs #856, Kai seat) — re-record in place, Popty route only.

WHY: after the re-voice (#443/#472·AO) the Drill cutter (tools/pods/pod-drill/human-take-pieces.cjs) cut 154 of 376 turns
(#497): 202 turns' English clip has no course_audio.word_timings. Every one is a LIBRARY clip the re-voice linked (Rhys 104,
Gwen 98); the 4 fresh renders are timed. Word timings exist only as Cartesia's own timestamps stored at render
(services/shared/word-timings.cjs); there is no backfill route, and alignment by transcription is barred
(r-2026-11-03, tools/check-no-transcribe-in-splits.cjs). So each untimed clip is RE-RECORDED IN PLACE through
POST :3470/api/audio/render with replaceAudioId (same id, next audio_revision, same voice; the route stores the new
take's timings: audio-render-entry.cjs rerecord -> rerecordPatch). The pod rows keep pointing at the same ids; nothing is
linked or deleted. Grant: Kai 2026-12-02 12:32Z, ~17,200 chars, 183 spent before this run.

INPUT: a whole-turns.mjs --write dump from the QA copy (tools/pods/pod-drill/whole-turns.mjs cym_n_for_eng --pod=health),
  every card whose knownWordTimings is empty. Each clip is checked against the LIVE pod line (GET :3470/api/pods/...) first:
  a line whose known_audio_id is no longer that clip is HELD.
PER CLIP: load gate green -> ONE real re-record (no render dry runs: the 100/hr cap) -> the answer must be ok, source
  'rendered' (a 'library' answer points the row at another take's bytes, whose timings may be null: logged as HELD-LIBRARY)
  -> stored voice proven by link-clip DRY RUN (results[].voiceId = course_audio.voice_id), must be the speaker's stand-in.
STOPS: --spend-cap (default 17000) on chars actually spent + this clip, a caller/day refusal (revoice.GLOBAL_STOP),
  8 holds in a row. Resumable: a clip logged ok is skipped.

  python3 ops/health-pod-english-revoice/retime.py --turns <whole-turns.json>          # plan: clips, chars
  APPROVAL='kai:2026-12-02:…' python3 ops/health-pod-english-revoice/retime.py --turns <file> --go
Log: $RETIME_LOG or ~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/retime-856.jsonl
"""
import importlib.util, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('revoice', os.path.join(HERE, 'revoice.py'))
rv = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(rv)

COURSE = 'cym_n_for_eng'
AGENT = 'cs-856-health-north-timings (Kai seat)'
PURPOSE = ('cs #856: re-record North health English stand-in clip in place so Cartesia word timings are stored for the Drill '
           'cutter (Kai grant 2026-12-02 12:32Z, thread ww-d199a4da msg 53)')
LOG = os.environ.get('RETIME_LOG') or os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/retime-856.jsonl')
GO = '--go' in sys.argv
SPEND_CAP = int(rv.arg('--spend-cap', 17000))
TURNS = rv.arg('--turns')
bare_id = lambda i: str(i or '').split('.v')[0]

def main():
    if not TURNS: sys.exit('--turns <whole-turns.json> required')
    cards = json.load(open(TURNS))['cards']
    st, pod = rv.call('GET', f'{rv.POPTY}/api/pods/{COURSE}/health')
    if st != 200: sys.exit(f'pod read failed {st}')
    live = {x['id']: x for x in pod['sentences']}
    todo, held, seen = [], [], set()
    for c in cards:
        t = c.get('knownWordTimings')
        if t and t.get('words'): continue
        aid = bare_id(c['knownAudioId'])
        if aid in seen: continue
        x = live.get(c['id'])
        if not x or bare_id(x.get('known_audio_id')) != aid: held.append((c['id'], 'live line no longer holds this clip')); continue
        if c['speaker'] not in rv.SEX: held.append((c['id'], f'speaker {c["speaker"]} has no stand-in sex')); continue
        seen.add(aid); todo.append({'id': c['id'], 'speaker': c['speaker'], 'text': x['known_text'], 'audio': aid})
    done = set()
    if os.path.exists(LOG):
        for l in open(LOG):
            r = json.loads(l)
            if r.get('ok'): done.add(r['audio'])
    todo = [x for x in todo if x['audio'] not in done]
    total = sum(len(x['text']) for x in todo)
    print(f'untimed clips to re-record: {len(todo)} (already done {len(done)}), {total} chars; held before start {len(held)}')
    for i, why in held: print(f'  HELD {i}: {why}')
    if not GO: print('plan only — add --go'); return
    seat = rv.APPROVAL.split(':', 1)[0]
    st, who = rv.call('GET', f'{rv.SURFACE}/api/whoami', headers={'x-cs-conv': rv.TOKEN})
    if seat != 'kai' or st != 200 or who.get('id') != 'kai': sys.exit('REFUSED: needs APPROVAL=kai:… from a Kai-seat conversation (CS_CONV_TOKEN)')
    auth = {'x-agent-id': AGENT, 'x-cs-conv': rv.TOKEN}
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    log = open(LOG, 'a')
    spent, holds, streak = 0, [], 0
    for x in todo:
        want = rv.VOICE[rv.SEX[x['speaker']]]
        rec = {**x, 'expectVoice': want}
        if not rv.gate_ok(): rec['stop'] = 'load gate'; log.write(json.dumps(rec) + '\n'); break
        if spent + len(x['text']) > SPEND_CAP:
            rec['stop'] = f'spend cap {SPEND_CAP}'; log.write(json.dumps(rec) + '\n'); print(f'STOP: spend cap, {spent} spent'); break
        body = {'courseCode': COURSE, 'role': 'known', 'text': x['text'], 'podSentenceId': x['id'], 'replaceAudioId': x['audio'],
                'purpose': PURPOSE, 'approval': rv.APPROVAL, 'job': '#856'}
        st, r = rv.call('POST', f'{rv.POPTY}/api/audio/render', body, auth)
        if st == 503 and r.get('code') == 'POPTY_RESTARTING':
            time.sleep(60)
            if not rv.gate_ok(): rec['stop'] = 'Popty did not come back'; log.write(json.dumps(rec) + '\n'); break
            st, r = rv.call('POST', f'{rv.POPTY}/api/audio/render', body, auth)
        rec.update({'status': st, 'source': r.get('source'), 'charsSpent': r.get('charsSpent'), 'revision': r.get('revision'),
                    'renderVoice': r.get('voiceId'), 'code': r.get('code'), 'err': (r.get('error') or '')[:300]})
        spent += r.get('charsSpent') or 0
        outcome = 'ok'
        if st != 200 or not r.get('ok'):
            why = f'render refused ({st} {r.get("code")}): {(r.get("error") or json.dumps(r))[:300]}'
            if r.get('code') in rv.GLOBAL_STOP or st in (0, 402, 429) or st >= 500:
                rec['stop'] = why; log.write(json.dumps(rec) + '\n'); print(f'STOP on {x["id"]}: {why}'); break
            rec['hold'] = why; outcome = 'hold'
        elif r.get('source') != 'rendered':
            rec['hold'] = f'answered {r.get("source")!r}, not a fresh take: timings not guaranteed'; outcome = 'hold'
        else:
            link = {'podSentenceId': x['id'], 'role': 'known', 'audioId': x['audio'], 'replace': True, 'expectCurrent': x['audio']}
            st2, d = rv.call('POST', f'{rv.POPTY}/api/production/{COURSE}/link-clip', {'links': [link], 'dryRun': True}, auth)
            res = (d.get('results') or [{}])[0]
            rec['voiceId'] = res.get('voiceId')
            if rv.bare(res.get('voiceId')) != rv.bare(want):
                rec['hold'] = f'stored voice {res.get("voiceId")} ({st2} {res.get("code")}), expected {want}'; outcome = 'hold'
        rec['ok'] = outcome == 'ok'
        log.write(json.dumps(rec, default=str) + '\n'); log.flush()
        if outcome == 'hold':
            holds.append((x['id'], rec['hold'])); streak += 1; print(f'HELD {x["id"]}: {rec["hold"]}')
            if streak >= rv.MAX_HOLD_STREAK: print(f'STOP: {streak} holds in a row'); break
        else:
            streak = 0; print(json.dumps({k: rec.get(k) for k in ('id', 'source', 'charsSpent', 'revision', 'voiceId')}))
        time.sleep(0.2)
    print(f'held {len(holds)}; charsSpent this run {spent}; log {LOG}')

if __name__ == '__main__':
    main()
