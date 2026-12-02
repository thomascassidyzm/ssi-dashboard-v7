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
  3. spot-check DRY RUN (POST :3470/api/audio/render dryRun) of at most --dry lines — the route allows 100 dry runs an hour
     per caller (agent-rate-cap.cjs), so a full 234-line dry run is not possible; the voice is checked per line at step 4
  4. per line: ONE real render (no retries; any refusal stops the run and is printed verbatim), then link-clip DRY to read the
     voice the slot would hold — a voice that is not the character's stand-in stops the run BEFORE linking — then link-clip for
     real, replace:true + expectCurrent (make-before-break; the old clone clip stays in course_audio, nothing is deleted)
  The voice is never named: the route resolves it from the pod line's character (pod-character-voice.cjs, #864's declared
  cast). Stand-in voices: men (Nyrs Rhys, GP Patient) cartesia_5b7a17f4 = Aran PRO; women (Gwen Hughes, Doctor)
  cartesia_130629d3 = Catrin's clone. A clip in either voice on this pod is replaceable by a same-sex booth take
  (aran-clone-standin.cjs isReplaceablePodStandIn), so Aran's and Catrin's own takes still replace these later.

RUN (from a Kai-seat conversation, in a Popty checkout; CS_CONV_TOKEN is that conversation's own token, already in its env):
  APPROVAL='kai:2026-12-02:cym_n_for_eng health pod English re-voice after the #864 recast (Kai grant 12:32Z)' \\
    python3 ops/health-pod-english-revoice/revoice.py            # plan only: lines, voices, characters
  APPROVAL=... python3 ops/health-pod-english-revoice/revoice.py --go
Log (one JSON line per line, resumable — a line already linked is skipped): $REVOICE_LOG or
  ~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/run.jsonl
"""
import json, os, sys, time, urllib.request, urllib.error

POPTY = os.environ.get('POPTY_URL', 'http://localhost:3470').rstrip('/')
SURFACE = os.environ.get('CS_SURFACE_URL', 'http://127.0.0.1:4317').rstrip('/')
COURSE, POD_SLUG = 'cym_n_for_eng', 'health'
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'baseline-2026-12-02.json')
LOG = os.environ.get('REVOICE_LOG') or os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/ops/health-pod-english-revoice/run.jsonl')
RECAST = ('Nyrs Rhys', 'Gwen Hughes')
SEX = {'Nyrs Rhys': 'm', 'GP Patient': 'm', 'Gwen Hughes': 'f', 'Doctor': 'f'}
VOICE = {'m': 'cartesia_5b7a17f4-3850-4dee-ab54-2967a9c042ef', 'f': 'cartesia_130629d3-320c-441b-85a7-cecbd8ad8987'}
AGENT = 'cs-900-health-pod-english-revoice (Kai seat run)'
PURPOSE = 'Kai grant 2026-12-02 12:32Z (thread ww-d199a4da msg 53): health pod English re-voiced after the #864 recast - Nyrs Rhys in Aran PRO, Gwen Hughes in Catrin clone; job #900'

def arg(name, default=None):
    a = sys.argv[1:]
    return a[a.index(name) + 1] if name in a else default

GO = '--go' in sys.argv
MAX_CHARS = int(arg('--max-chars', 17500))
DRY_N = min(int(arg('--dry', 30)), 60)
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

bare = lambda v: str(v or '').replace('cartesia_', '')

def main():
    if not APPROVAL.startswith('kai:') or not TOKEN:
        sys.exit('set APPROVAL=kai:YYYY-MM-DD:<reason> and CS_CONV_TOKEN (this Kai-seat conversation\'s own token)')
    st, who = call('GET', f'{SURFACE}/api/whoami', headers={'x-cs-conv': TOKEN})
    if st != 200 or who.get('id') != 'kai':
        sys.exit(f'REFUSED: this conversation is on seat {who.get("id")!r}, not kai — the route would answer APPROVAL_UNVERIFIED. Nothing sent.')
    auth = {'x-agent-id': AGENT, 'x-cs-conv': TOKEN}

    base = {x['id']: x for x in json.load(open(BASELINE))['lines']}
    st, pod = call('GET', f'{POPTY}/api/pods/{COURSE}/{POD_SLUG}')
    if st != 200: sys.exit(f'pod read failed {st}: {pod}')
    lines = sorted(pod['sentences'], key=lambda x: x['global_order'])
    reworded = [x for x in lines if x['id'] in base and (x.get('known_text') or '') != (base[x['id']]['known_text'] or '')]
    todo = [x for x in lines if x['speaker'] in RECAST or x in reworded]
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
    if len(reworded) == 0: print('  NONE — has #893·AN landed? Its reworded lines would render with their OLD words. Check before --go.')
    if total > MAX_CHARS: sys.exit(f'STOP: {total} characters is over the {MAX_CHARS} grant ceiling. Nothing rendered.')

    sample = [x for x in todo if x in reworded] + [x for x in todo if x not in reworded]
    picked, seen = [], {}
    for x in sample:  # reworded first, then a spread across both characters
        if len(picked) >= DRY_N: break
        if x in reworded or seen.get(x['speaker'], 0) < DRY_N // 2:
            picked.append(x); seen[x['speaker']] = seen.get(x['speaker'], 0) + 1
    would = 0
    for x in picked:
        st, r = call('POST', f'{POPTY}/api/audio/render', {'courseCode': COURSE, 'role': 'known', 'text': x['known_text'], 'podSentenceId': x['id'],
                     'purpose': PURPOSE, 'approval': APPROVAL, 'dryRun': True}, auth)
        if st != 200 or not r.get('ok'): sys.exit(f'DRY RUN REFUSED on {x["id"]} ({st}): {json.dumps(r)[:600]} — stop, render nothing')
        would += r.get('wouldSpendChars') or 0
    print(f'dry run ok on {len(picked)} lines, wouldSpendChars {would}')
    if not GO: print('plan only — add --go to render'); return

    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    log = open(LOG, 'a')
    spent = {}
    for x in todo:
        want = VOICE[SEX[x['speaker']]]
        rec = {'id': x['id'], 'speaker': x['speaker'], 'text': x['known_text'], 'expectVoice': want, 'old': x.get('known_audio_id')}
        st, r = call('POST', f'{POPTY}/api/audio/render', {'courseCode': COURSE, 'role': 'known', 'text': x['known_text'], 'podSentenceId': x['id'],
                     'purpose': PURPOSE, 'approval': APPROVAL, 'job': '#900·AN'}, auth)
        rec.update({'render_status': st, 'source': r.get('source'), 'charsSpent': r.get('charsSpent'), 'audioId': r.get('audioId'), 'code': r.get('code'), 'err': (r.get('error') or '')[:500]})
        if st != 200 or not r.get('ok') or not r.get('audioId'):
            log.write(json.dumps(rec) + '\n'); log.flush(); print('REFUSED — the answer, not retried:', json.dumps(r)); break
        spent[x['speaker']] = spent.get(x['speaker'], 0) + (r.get('charsSpent') or 0)
        link = {'podSentenceId': x['id'], 'role': 'known', 'audioId': r['audioId']}
        if x.get('known_audio_id'):
            if x['known_audio_id'] == r['audioId']: rec.update({'linked': True, 'note': 'already the slot clip'}); log.write(json.dumps(rec) + '\n'); log.flush(); continue
            link.update({'replace': True, 'expectCurrent': x['known_audio_id']})
        st, d = call('POST', f'{POPTY}/api/production/{COURSE}/link-clip', {'links': [link], 'dryRun': True}, auth)
        res = (d.get('results') or [{}])[0]
        if bare(res.get('voiceId')) != bare(want):
            rec.update({'link_status': st, 'link_dry': res, 'stop': 'wrong or unknown voice — not linked'}); log.write(json.dumps(rec) + '\n'); log.flush()
            print(f'STOP: {x["id"]} clip {r["audioId"]} is {res.get("voiceId")}, expected {want}; not linked'); break
        st, d = call('POST', f'{POPTY}/api/production/{COURSE}/link-clip', {'links': [link]}, auth)
        res = (d.get('results') or [{}])[0]
        rec.update({'link_status': st, 'linked': bool(d.get('linked')), 'voiceId': res.get('voiceId'), 'link_code': res.get('code'), 'link_err': (res.get('error') or d.get('error') or '')[:300]})
        log.write(json.dumps(rec) + '\n'); log.flush()
        print(json.dumps({k: rec.get(k) for k in ('id', 'speaker', 'source', 'charsSpent', 'audioId', 'linked')}))
        if not rec['linked']: print('LINK FAILED — stop:', json.dumps(d)[:600]); break
        time.sleep(0.2)
    print(f'charsSpent by speaker: {spent} total {sum(spent.values())}; log {LOG}')

if __name__ == '__main__':
    main()
