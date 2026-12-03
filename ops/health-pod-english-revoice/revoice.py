#!/usr/bin/env python3
"""
Health pod English re-voice, North (cym_n_for_eng:health) — job #900·AN, for KAI'S SEAT to run.

WHY IT IS HERE AND NOT RUN: job #864·AN recast Nurse Sian as the male Nyrs Rhys and Wil Hughes as the female Gwen Hughes.
Their English stand-ins are still in the old sex's clone (Rhys in Catrin's clone, Gwen in Aran's PRO clone). Kai granted the
re-voice (2 Dec 12:32Z, thread ww-d199a4da msg 53, ~17,200 chars, dryRun first). Every one of these lines is refused
EXISTS_IN_LANGUAGE (dry run too) unless the request carries Kai's approval token, and services/shared/approval-origin.cjs
accepts a kai: token only from a conversation on KAI's seat (GET :4317/api/whoami). Job #900·AN runs on Aran's seat, so it
rendered nothing and left this for Kai's seat.

WHAT IT DOES — Popty routes only, no database code, no provider key:
  1. GET  :3470/api/pods/cym_n_for_eng/health            live lines, read AFTER #893·AN's rewording has landed
  2. picks every line of Nyrs Rhys and Gwen Hughes, plus any other line whose English changed since baseline-2026-12-02.json
     (a reworded Doctor / GP Patient line); prints the reworded ones; refuses if the total is over --max-chars (17,500)
  3. PLAN PASS ONLY (never with --go, cs #443·AO): spot-check DRY RUN (POST :3470/api/audio/render dryRun) of at most --dry lines — the route allows 100 dry runs an hour
     per caller (agent-rate-cap.cjs), so a full 234-line dry run is not possible; the voice is checked per line at step 4
  4. per line: ONE real render (no retries), then link-clip DRY to read the clip's STORED voice (course_audio.voice_id) — a
     voice that is not the character's stand-in HOLDS that line BEFORE linking and the run carries on (cs #472·AO; only a
     caller/day refusal, the load gate or a run of --max-hold-streak holds stops the run) — then link-clip for
     real, replace:true + expectCurrent (make-before-break; the old clone clip stays in course_audio, nothing is deleted)
  The voice is never named: the route resolves it from the pod line's character (pod-character-voice.cjs, #864's declared
  cast). Stand-in voices: men (Nyrs Rhys, GP Patient) cartesia_5b7a17f4 = Aran PRO; women (Gwen Hughes, Doctor)
  cartesia_130629d3 = Catrin's clone. A clip in either voice on this pod is replaceable by a same-sex booth take
  (aran-clone-standin.cjs isReplaceablePodStandIn), so Aran's and Catrin's own takes still replace these later.

RUN (from a Kai-seat conversation, in a Popty checkout; CS_CONV_TOKEN is that conversation's own token, already in its env):
  APPROVAL='kai:2026-12-02:cym_n_for_eng health pod English re-voice after the #864 recast (Kai grant 12:32Z)' \\
    python3 ops/health-pod-english-revoice/revoice.py            # plan only: lines, voices, characters
  APPROVAL=... python3 ops/health-pod-english-revoice/revoice.py --go
APPROVED REWORDINGS (cs #404·AO, 3 Dec): #917·AN applied the recast's Welsh words only. The 14 North English items Aran
approved on /d/86119c23 cannot be applied by pod.line.text (WORDS_CHANGED) and pod.line.words needs a clip of the new words,
so THIS run makes that clip. Pass them as --reworded <file>, a JSON list of {"id": "<pod line id>", "old": "<live English
the item expects>", "new": "<approved English>"}. Per item: the live known_text must equal "old" (whitespace-trimmed) — any
other text (already changed, or the item misread) is HELD, logged, and not rendered. A passing item renders "new" with
podSentenceId (the route picks the character's stand-in voice; it does not check the words against the line), the
answer's voiceId must be the stand-in, then edit-batch pod.line.words {set: {known_text: new}, clips: {known_audio_id}}
is dry-run and applied (the door refuses CLIP_TEXT_MISMATCH / CLIP_VOICE_MISMATCH itself; the pod is HELD, which the
op requires). --go REFUSES without --reworded: rendering those lines from the live text would spend characters on the
OLD words. The ceiling is recomputed with the new words. Before every line the run reads Popty's DB load gate
(GET :3470/health -> dbLoadGate.level) and waits while it is not green (bounded: --gate-wait-min, default 30, then stops).

Log (one JSON line per line, resumable — a line already linked is skipped): $REVOICE_LOG or
  ~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/run.jsonl
"""
import json, os, sys, time, urllib.request, urllib.error

POPTY = os.environ.get('POPTY_URL', 'http://localhost:3470').rstrip('/')
SURFACE = os.environ.get('CS_SURFACE_URL', 'http://127.0.0.1:4317').rstrip('/')
def _arg(name, default=None):
    a = sys.argv[1:]
    return a[a.index(name) + 1] if name in a else default
# --course cym_s_for_eng (cs #428·AO): SOUTH runs ONLY the approved --reworded lines (its English has no clips at all, so there
# is no recast re-voice to do there); the seat is the approval's prefix (kai: from Kai's seat, aran: from Aran's seat).
COURSE, POD_SLUG = _arg('--course', 'cym_n_for_eng'), 'health'
if COURSE not in ('cym_n_for_eng', 'cym_s_for_eng'): sys.exit(f'--course must be cym_n_for_eng or cym_s_for_eng, not {COURSE!r}')
NORTH = COURSE == 'cym_n_for_eng'
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'baseline-2026-12-02.json')
LOG = os.environ.get('REVOICE_LOG') or os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/' + ('run.jsonl' if NORTH else 'run-south.jsonl'))
RECAST = ('Nyrs Rhys', 'Gwen Hughes')
SEX = {'Nyrs Rhys': 'm', 'GP Patient': 'm', 'Gwen Hughes': 'f', 'Doctor': 'f'}
VOICE = {'m': 'cartesia_5b7a17f4-3850-4dee-ab54-2967a9c042ef', 'f': 'cartesia_130629d3-320c-441b-85a7-cecbd8ad8987'}
AGENT = 'cs-900-health-pod-english-revoice (Kai seat run)' if NORTH else 'cs-428-health-pod-english-recast-south (Aran seat run)'
PURPOSE = ('Kai grant 2026-12-02 12:32Z (thread ww-d199a4da msg 53): health pod English re-voiced after the #864 recast - Nyrs Rhys in Aran PRO, Gwen Hughes in Catrin clone; job #900') if NORTH else "Aran 2026-12-03 14:43Z Y: South health pod English recast wording, 14 lines (/d/86119c23 approved), men Aran PRO / women Catrin's clone; job #428·AO"
JOB = '#900·AN' if NORTH else '#428·AO'

def arg(name, default=None):
    a = sys.argv[1:]
    return a[a.index(name) + 1] if name in a else default

GO = '--go' in sys.argv
# --fill (cs #445·AO, South only): ALSO every line with NO English clip — rendered by the route (library first: words already
# voiced in the character's stand-in voice are linked free) and linked fill-only (link-clip, no replace). Aran 2026-12-03 14:55Z Y.
FILL = '--fill' in sys.argv
# --spend-cap N: a LIVE stop — the run stops before any line whose words would take the characters actually spent past N (a
# library link spends 0, so this caps what is rendered, not what is linked). Default off for North (its --max-chars governs).
SPEND_CAP = int(arg('--spend-cap', 0)) or None
MAX_CHARS = int(arg('--max-chars', 17500))
DRY_N = min(int(arg('--dry', 30)), 60)
REWORDED_FILE = arg('--reworded')
GATE_WAIT_MIN = int(arg('--gate-wait-min', 30))
TOKEN, APPROVAL = os.environ.get('CS_CONV_TOKEN', ''), os.environ.get('APPROVAL', '')

def call(method, url, body=None, headers=None, timeout=180):
    h = {'Content-Type': 'application/json', **(headers or {})}
    req = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b'{}')
        except Exception: return e.code, {}
    except Exception as e:  # no answer at all (timeout, refused): status 0, which stops the run
        return 0, {'error': f'{type(e).__name__}: {e}'}

def clip_voices(d):
    """Every clip_voice in an edit-batch answer (pod.line.words reports one per changed side)."""
    out = []
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'clip_voice' and v: out.append(v)
                else: walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(d)
    return out


bare = lambda v: str(v or '').replace('cartesia_', '')
norm = lambda t: ' '.join(str(t or '').split())

def gate_ok():
    """Popty's live-DB load gate: True when green; waits (bounded) while it is not; False = stop."""
    waited = 0
    while True:
        st, h = call('GET', f'{POPTY}/health', timeout=30)
        level = ((h or {}).get('dbLoadGate') or {}).get('level') if st == 200 else None
        if level == 'green': return True
        if waited >= GATE_WAIT_MIN * 60:
            print(f'STOP: load gate {level!r} (http {st}) for {GATE_WAIT_MIN} min — nothing more sent'); return False
        print(f'load gate {level!r} (http {st}) — waiting 30 s'); time.sleep(30); waited += 30

# A refusal with one of these codes (or HTTP 402/429/5xx / no answer) is about the CALLER or the day, not the line: the whole
# run stops. Any other single-line failure (a per-line refusal, a clip whose stored voice is not the stand-in, a door that
# refuses one line) HOLDS that line — logged with its reason, not linked, never retried — and the run carries on, so one bad
# line never leaves the pod half-switched again (cs #472·AO, 3 Dec: #443·AO's --go stopped at line 37 of 234).
GLOBAL_STOP = {'DAILY_TOTAL_CAP', 'DAILY_CAP', 'LEDGER', 'STOPPED_BY_TOM', 'TOM_STOP', 'TRIPPED', 'RATE_CAPPED', 'BULK_DRY_RUN_ON_LIVE',
               'JOB_RESERVATION_GONE', 'JOB_RESERVATION_EXPIRED', 'JOB_RESERVATION_EXCEEDED', 'JOB_HOLD_LIVE', 'POOL_SHARE',
               'APPROVAL_UNVERIFIED', 'NOT_IN_CHAIN', 'THREW'}
MAX_HOLD_STREAK = int(arg('--max-hold-streak', 8))

def one_line(x, want, rec, auth, spent):
    """Render, PROVE THE VOICE FROM THE STORED ROW, link. Returns 'ok' | 'hold' | 'stop'; fills rec.

    The voice proof never reads the render answer (it carries no voiceId: audio-render-entry spreads the stored row without
    it — #443·AO and #445·AO both stopped on voiceId None). It is course_audio.voice_id of the clip, as read by the door that
    links it: link-clip's dry run answers results[].voiceId = clip.voice_id (services/shared/link-clip.cjs), and pod.line.words'
    dry run answers sides[].clip_voice = course_audio.voice_id (services/shared/pod-edit-ops.cjs runLineWords). Each must be the
    stand-in of the speaker's sex, or the line is HELD before anything is written."""
    body = {'courseCode': COURSE, 'role': 'known', 'text': x['known_text'], 'podSentenceId': x['id'], 'purpose': PURPOSE, 'approval': APPROVAL, 'job': JOB}
    st, r = call('POST', f'{POPTY}/api/audio/render', body, auth)
    if st == 503 and r.get('code') == 'POPTY_RESTARTING':
        # A deploy drain answers "nothing was rendered, applied or spent: send this same call again" — not a refusal of the
        # line. Wait (bounded, as the load gate) for Popty to be green again and send the call that never ran (cs #472·AO:
        # the first North --go stopped here at 16:05Z when a push to main restarted Popty).
        print(f'{x["id"]}: Popty restarting for a deploy — waiting for it, then sending the call that never ran')
        time.sleep(60)
        if not gate_ok(): rec['stop'] = 'Popty did not come back from a deploy restart'; return 'stop'
        st, r = call('POST', f'{POPTY}/api/audio/render', body, auth)
    rec.update({'render_status': st, 'source': r.get('source'), 'charsSpent': r.get('charsSpent'), 'audioId': r.get('audioId'), 'code': r.get('code'), 'err': (r.get('error') or '')[:500]})
    if st != 200 or not r.get('ok') or not r.get('audioId'):
        why = f'render refused ({st} {r.get("code")}): {(r.get("error") or json.dumps(r))[:300]}'
        if r.get('code') in GLOBAL_STOP or st in (0, 402, 429) or st >= 500: rec['stop'] = why; return 'stop'
        rec['hold'] = why; return 'hold'
    spent[x['speaker']] = spent.get(x['speaker'], 0) + (r.get('charsSpent') or 0)
    rec['renderVoice'] = r.get('voiceId')
    if x.get('reworded'):
        # NEW WORDS: pod.line.words carries the clip of the new words onto the line (make before break).
        op = {'op': 'pod.line.words', 'line_id': x['id'], 'set': {'known_text': x['known_text']}, 'clips': {'known_audio_id': r['audioId']}}
        st, d = call('POST', f'{POPTY}/api/production/{COURSE}/edit-batch', {'ops': [op]}, auth)
        if st != 200 or d.get('error') or d.get('ok') is False:
            rec.update({'link_status': st, 'words_dry': d}); rec['hold'] = f'pod.line.words dry run refused ({st}): {json.dumps(d, default=str)[:300]}'; return 'hold'
        cv = clip_voices(d)
        rec['voiceId'] = cv[0] if len(cv) == 1 else cv
        if not cv or any(bare(v) != bare(want) for v in cv):
            rec['words_dry'] = d; rec['hold'] = f'clip {r["audioId"]} stored voice {cv or "(none)"}, expected {want}'; return 'hold'
        st, d = call('POST', f'{POPTY}/api/production/{COURSE}/edit-batch', {'ops': [op], 'apply': True}, auth)
        ok = st == 200 and d.get('applied') is True
        rec.update({'link_status': st, 'linked': ok, 'words_event': d.get('event_id') or d.get('eventId'), 'undo_file': d.get('undo_file'), 'link_err': (d.get('error') or '')[:300]})
        if not ok: rec['hold'] = f'pod.line.words apply failed ({st}): {json.dumps(d, default=str)[:300]}'; return 'hold'
        return 'ok'
    link = {'podSentenceId': x['id'], 'role': 'known', 'audioId': r['audioId']}
    if x.get('known_audio_id'): link.update({'replace': True, 'expectCurrent': x['known_audio_id']})
    st, d = call('POST', f'{POPTY}/api/production/{COURSE}/link-clip', {'links': [link], 'dryRun': True}, auth)
    res = (d.get('results') or [{}])[0]
    rec['voiceId'] = res.get('voiceId')
    if bare(res.get('voiceId')) != bare(want):
        rec.update({'link_status': st, 'link_dry': res}); rec['hold'] = f'clip {r["audioId"]} stored voice {res.get("voiceId")} ({res.get("code")}), expected {want}'; return 'hold'
    if x.get('known_audio_id') == r['audioId']:
        rec.update({'linked': True, 'note': 'already the slot clip, stored voice proven'}); return 'ok'
    st, d = call('POST', f'{POPTY}/api/production/{COURSE}/link-clip', {'links': [link]}, auth)
    res = (d.get('results') or [{}])[0]
    rec.update({'link_status': st, 'linked': bool(d.get('linked')), 'link_code': res.get('code'), 'link_err': (res.get('error') or d.get('error') or '')[:300]})
    if not rec['linked']: rec['hold'] = f'link-clip failed ({st} {res.get("code")}): {rec["link_err"]}'; return 'hold'
    return 'ok'

def main():
    seat = APPROVAL.split(':', 1)[0]
    if seat not in ('kai', 'aran') or not TOKEN:
        sys.exit('set APPROVAL=kai:|aran:YYYY-MM-DD:<reason> and CS_CONV_TOKEN (this conversation\'s own token)')
    st, who = call('GET', f'{SURFACE}/api/whoami', headers={'x-cs-conv': TOKEN})
    if st != 200 or who.get('id') != seat:
        sys.exit(f'REFUSED: this conversation is on seat {who.get("id")!r}, not {seat} — the route would answer APPROVAL_UNVERIFIED. Nothing sent.')
    auth = {'x-agent-id': AGENT, 'x-cs-conv': TOKEN}

    base = {x['id']: x for x in json.load(open(BASELINE))['lines']} if NORTH else {}
    st, pod = call('GET', f'{POPTY}/api/pods/{COURSE}/{POD_SLUG}')
    if st != 200: sys.exit(f'pod read failed {st}: {pod}')
    lines = sorted(pod['sentences'], key=lambda x: x['global_order'])
    reworded = [x for x in lines if x['id'] in base and (x.get('known_text') or '') != (base[x['id']]['known_text'] or '')]
    if GO and not REWORDED_FILE:
        sys.exit('REFUSED: --go needs --reworded <file> (the approved North English items); without it those lines render their OLD words.')
    approved, held = {}, []
    if REWORDED_FILE:
        items = json.load(open(REWORDED_FILE))
        by_id = {x['id']: x for x in lines}
        for it in items:
            x = by_id.get(it['id'])
            if not it['id'].startswith(f'{COURSE}:{POD_SLUG}:'): held.append((it, f'not a {COURSE} health line'))
            elif x is None: held.append((it, 'no such live line'))
            elif norm(x['known_text']) != norm(it['old']): held.append((it, f'live English is {x["known_text"]!r}, not the expected old words'))
            elif not norm(it['new']) or norm(it['new']) == norm(it['old']): held.append((it, 'new words empty or unchanged'))
            else: approved[it['id']] = it['new']
        print(f'approved rewordings: {len(items)} in file, {len(approved)} pass the live pre-check, {len(held)} HELD')
        for it, why in held: print(f'  HELD {it["id"]}: {why}')
        for i, new in approved.items(): print(f'  NEW  {i}: {by_id[i]["known_text"]!r} -> {new!r}')
        # the run renders the approved words; nothing else about the line changes
        lines = [dict(x, known_text=approved[x['id']], old_known_text=x['known_text'], reworded=True) if x['id'] in approved else x for x in lines]
    held_ids = {it['id'] for it, _ in held}
    if FILL and NORTH: sys.exit('--fill is South only (cym_s_for_eng): North has its English clips')
    todo = [x for x in lines if x['id'] not in held_ids and ((NORTH and x['speaker'] in RECAST) or x['id'] in {r['id'] for r in reworded} or x.get('reworded')
            or (FILL and not x.get('known_audio_id')))]
    unknown = [x for x in todo if x['speaker'] not in SEX]
    if unknown: sys.exit(f'speaker with no stand-in sex: {sorted({x["speaker"] for x in unknown})} — stop')
    done = set()
    if os.path.exists(LOG):
        for l in open(LOG):
            r = json.loads(l)
            if r.get('linked'): done.add((r['id'], r['text']))
    todo = [x for x in todo if (x['id'], x['known_text']) not in done]
    chars = {}
    for x in todo: chars[x['speaker']] = chars.get(x['speaker'], 0) + len(x['known_text'] or '')
    total = sum(chars.values())
    print(f'lines to re-voice: {len(todo)} ({", ".join(f"{k} {sum(1 for x in todo if x["speaker"]==k)}" for k in chars)})')
    print(f'characters (upper bound; a line whose words are already a clip in its voice is a free library link): {chars} total {total}')
    print(f'reworded since baseline ({len(reworded)}):')
    for x in reworded: print(f'  {x["id"]} {x["speaker"]}: {base[x["id"]]["known_text"]!r} -> {x["known_text"]!r}')
    if len(reworded) == 0 and not approved: print('  NONE — #917·AN applied Welsh only; pass the approved English as --reworded <file>.')
    if total > MAX_CHARS: sys.exit(f'STOP: {total} characters is over the {MAX_CHARS} grant ceiling. Nothing rendered.')

    first = lambda x: x.get('reworded') or x['id'] in {r['id'] for r in reworded}
    sample = [x for x in todo if first(x)] + [x for x in todo if not first(x)]
    picked, seen = [], {}
    for x in sample:  # reworded first, then a spread across both characters
        if len(picked) >= DRY_N: break
        if first(x) or seen.get(x['speaker'], 0) < DRY_N // 2:
            picked.append(x); seen[x['speaker']] = seen.get(x['speaker'], 0) + 1
    would = 0
    # --go sends NO render dry runs (cs #443·AO, 3 Dec): BULK_DRY_RUN_ON_LIVE (agent-rate-cap.cjs, Tom 2026-11-05) gives a
    # caller 100 dry-run /api/audio/render calls a rolling hour, and three 30-line plan passes spent them, so #435·AO's --go
    # was refused on its first line. The plan pass already proved voice resolution; in --go each REAL render's returned
    # voiceId is checked before anything is linked. link-clip / edit-batch dry runs are not render calls and are not
    # counted by that cap (it lives only on /api/audio/render and phase8 /render). Render dry runs in --go: 0.
    if GO: picked = []
    for x in picked:
        st, r = call('POST', f'{POPTY}/api/audio/render', {'courseCode': COURSE, 'role': 'known', 'text': x['known_text'], 'podSentenceId': x['id'],
                     'purpose': PURPOSE, 'approval': APPROVAL, 'dryRun': True}, auth)
        if st != 200 or not r.get('ok'): sys.exit(f'DRY RUN REFUSED on {x["id"]} ({st}): {json.dumps(r)[:600]} — stop, render nothing')
        if r.get('voiceId') and bare(r.get('voiceId')) != bare(VOICE[SEX[x['speaker']]]): sys.exit(f'DRY RUN on {x["id"]} names voice {r.get("voiceId")}, expected {VOICE[SEX[x["speaker"]]]} — stop, render nothing')
        would += r.get('wouldSpendChars') or 0
    if not GO: print(f'dry run ok on {len(picked)} lines, wouldSpendChars {would}'); print('plan only — add --go to render'); return
    print('--go: no pre-render dry run (the plan pass proved voice resolution; each real render\'s voice is checked) — render dry runs this pass: 0')

    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    log = open(LOG, 'a')
    spent, holds, streak = {}, [], 0
    for x in todo:
        want = VOICE[SEX[x['speaker']]]
        rec = {'id': x['id'], 'speaker': x['speaker'], 'text': x['known_text'], 'expectVoice': want, 'old': x.get('known_audio_id')}
        if x.get('reworded'): rec.update({'reworded': True, 'oldText': x['old_known_text']})
        if not gate_ok(): rec['stop'] = 'load gate'; log.write(json.dumps(rec) + '\n'); log.flush(); break
        if SPEND_CAP and sum(spent.values()) + len(x['known_text'] or '') > SPEND_CAP:
            rec['stop'] = f'spend cap {SPEND_CAP}'; log.write(json.dumps(rec) + '\n'); log.flush()
            print(f'STOP: {sum(spent.values())} spent; {x["id"]} ({len(x["known_text"] or "")} chars) could pass the {SPEND_CAP} cap — nothing more sent'); break
        outcome = one_line(x, want, rec, auth, spent)
        log.write(json.dumps(rec, default=str) + '\n'); log.flush()
        if outcome == 'stop':
            print(f'STOP on {x["id"]}: {rec.get("stop")} — nothing more sent'); break
        if outcome == 'hold':
            holds.append((x['id'], rec.get('hold'))); streak += 1
            print(f'HELD {x["id"]}: {rec.get("hold")} — not linked, the run carries on')
            if streak >= MAX_HOLD_STREAK:
                print(f'STOP: {streak} lines held in a row — something is systemic, nothing more sent'); break
        else:
            streak = 0
            print(json.dumps({k: rec.get(k) for k in ('id', 'speaker', 'reworded', 'source', 'charsSpent', 'audioId', 'voiceId', 'linked')}))
        time.sleep(0.2)
    print(f'held {len(holds)}:')
    for i, why in holds: print(f'  HELD {i}: {why}')
    print(f'charsSpent by speaker: {spent} total {sum(spent.values())}; log {LOG}')

if __name__ == '__main__':
    main()
