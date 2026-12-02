#!/usr/bin/env python3
"""cs #392 — ita_for_zho: re-record the LEGO intros still served by Azure Xiaochen in Cartesia zh f9a4b3a6, same words.
Kai, 1 Dec 17:42Z: "...eventually we do want to shift to retiring azure voices wherever there's a cartesia option. So since
it's so small I'd re-record just because of that".

  python3 run.py dry <N>                     dry-run N asks spread across census.json (no writes, no spend)
  python3 run.py real --conv <id> [--not-before 23:30] [--until 07:00]   the night run (times are UK); wakes <id> at the end

HTTP to Popty only — no DB code. Per census row (legoId, expectCurrent = the Azure clip the census saw, text = its words):
  1. POST :3470/api/audio/render {role presentation, text, voiceId f9a4b3a6, approval kai:...} with x-cs-conv from env
     CS_CONV_TOKEN (approval-origin.cjs verifies Kai's seat). legoId is deliberately NOT sent: the route's bindPresentation
     repoints unconditionally, and this run must never overwrite a slot that changed since the census.
  2. POST :3470/api/production/ita_for_zho/link-clip {legoId, role presentation, audioId, replace, expectCurrent}: a slot that
     moved answers a refusal and is listed, never overwritten. The answer's `before` is the undo. No clip is ever deleted.
Each ask is sent ONCE (no retries). Resume is keyed on legoId from the log: a rendered ask is never re-sent; a rendered but
unlinked ask resumes at the link step. Stops: 20,000 chars (own tally of charsSpent), any 402 / spend-cap / NOT_IN_CHAIN /
APPROVAL_UNVERIFIED / limit-shaped refusal, Tom's audio stop, 5 timeouts in a row, a load gate not green for 2 h.
Before every batch of 25: Tom's audio stop, at most 2 other known night DB writers (day9-night.sh's pattern), load gate green.
Log: ~/ssi-evidence/ssi-dashboard-v7/ops/ita-for-zho-intros-392/run.jsonl (append-only)."""
import json, os, re, subprocess, sys, time, urllib.request, urllib.error
from datetime import datetime
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
BASE = 'http://localhost:3470'; COURSE = 'ita_for_zho'; AGENT = 'kai-392'
VOICE = 'cartesia_f9a4b3a6-b44b-469f-90e3-c8e19bd30e99'
CAP = 20000; BATCH = 25; UK = ZoneInfo('Europe/London')
APPROVAL = ("kai:2026-12-01:cs #392 Kai 17:42Z: eventually shift to retiring azure voices wherever there's a cartesia option, "
            "so since it's so small I'd re-record (ita_for_zho intros Azure Xiaochen -> Cartesia f9a4b3a6)")
PURPOSE = 'cs #392 ita_for_zho intro Azure Xiaochen -> Cartesia f9a4b3a6 (Kai 1 Dec 17:42Z)'
STOP_CODES = {'DAILY_TOTAL_CAP', 'DAILY_CAP', 'POOL_SHARE', 'POOL_OVERAGE', 'PROVIDER_POOL', 'USAGE_UNREADABLE', 'LEDGER', 'TRIPPED',
              'STOPPED_BY_TOM', 'NOT_IN_CHAIN', 'APPROVAL_UNVERIFIED', 'RATE_CAPPED', 'IDENTITY_REQUIRED', 'REPEAT', 'RERECORD_NOT_PERMITTED',
              'EXISTS_IN_LANGUAGE'}
LIMIT_TEXT = re.compile(r'quota|credit|insufficient|payment|\b402\b|limit (reached|exceeded)|exceed', re.I)
WRITERS = re.compile(r'273-apply|386|389|cs198-night|sinhala|sin[-_]|pod1|374|381', re.I)
EVID = os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/ops/ita-for-zho-intros-392'); os.makedirs(EVID, exist_ok=True)

def now(): return datetime.now(UK)
def log(path, rec):
    rec.setdefault('at', datetime.now(ZoneInfo('UTC')).strftime('%Y-%m-%dT%H:%M:%SZ'))
    with open(path, 'a') as fh: fh.write(json.dumps(rec, ensure_ascii=False) + '\n')

def post(path, body, timeout, approval=False):
    h = {'Content-Type': 'application/json', 'x-agent-id': AGENT}
    if approval: h['x-cs-conv'] = os.environ['CS_CONV_TOKEN']
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers=h)
    try: return 200, json.loads(urllib.request.urlopen(req, timeout=timeout).read())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b'{}')
        except Exception: return e.code, {'ok': False, 'error': f'HTTP {e.code} (no JSON)'}
    except Exception as e: return 0, {'ok': False, 'error': 'TIMEOUT' if 'timed out' in str(e) else str(e)}

def stop_reason(http, j):
    if http == 402: return f"HTTP 402: {j.get('error') or j.get('code')}"
    if j.get('code') in STOP_CODES: return f"{j.get('code')}: {str(j.get('error', ''))[:300]}"
    if j.get('ok') is False and LIMIT_TEXT.search(str(j.get('error', ''))): return f"limit-shaped ({j.get('code') or http}): {j.get('error')}"
    if http >= 500 and http != 503: return f"HTTP {http}: {j.get('code', '')} {str(j.get('error', ''))[:300]}"
    return None

def gate():
    try: return json.loads(urllib.request.urlopen(BASE + '/health', timeout=5).read()).get('dbLoadGate', {}).get('level', 'unreadable')
    except Exception: return 'unreachable'

def tts_stop():
    out = subprocess.run(['node', 'tools/tts-stop.cjs', 'status'], cwd=REPO, capture_output=True, text=True).stdout
    m = re.search(r'stop is .*', out); return m.group(0) if m else 'unreadable'

def other_writers():
    out = subprocess.run(['systemctl', '--user', 'list-units', '--state=active', '--no-legend', '--plain', '*.service'], capture_output=True, text=True).stdout
    return [l.split()[0] for l in out.splitlines() if l.strip() and WRITERS.search(l.split()[0]) and '392' not in l]

def preflight():
    """None when the next batch may go, else why the run stops."""
    s = tts_stop()
    if 'IS ON' in s.upper(): return f"Tom's audio stop: {s}"
    for i in range(180):
        w = other_writers()
        if len(w) <= 2: break
        if i == 0: print(now(), 'waiting:', len(w), 'other night writers', w, flush=True)
        time.sleep(60)
    else: return f'{len(w)} other night DB writers still active after 3 h: {w}'
    end = time.time() + 7200
    while (g := gate()) != 'green':
        if time.time() > end: return f'load gate not green for 2 h (last {g})'
        print(now(), 'load gate', g, flush=True); time.sleep(30)
    return None

def ask_body(row, dry):
    return {'courseCode': COURSE, 'role': 'presentation', 'text': row['text'], 'voiceId': VOICE, 'purpose': PURPOSE,
            'approval': APPROVAL, 'dryRun': dry}

def link(row, audio_id, dry=False):
    return post(f'/api/production/{COURSE}/link-clip', {'dryRun': dry, 'links': [
        {'legoId': row['legoId'], 'role': 'presentation', 'audioId': audio_id, 'replace': True, 'expectCurrent': row['expectCurrent']}]}, 60)

def hhmm(s): h, m = map(int, s.split(':')); return h * 60 + m

def main():
    census = json.load(open(os.path.join(HERE, 'census.json')))
    mode = sys.argv[1]
    if mode == 'dry':
        n = int(sys.argv[2]); pick = [census[round(i * (len(census) - 1) / max(n - 1, 1))] for i in range(n)]
        for row in pick:
            http, j = post('/api/audio/render', ask_body(row, True), 120, approval=True)
            log(os.path.join(HERE, 'dryrun.jsonl'), {'legoId': row['legoId'], 'text': row['text'], 'http': http, 'res': j})
            print(row['legoId'], http, j.get('ok'), j.get('source'), j.get('code'), j.get('wouldSpendChars'), str(j.get('error', ''))[:200])
        return
    a = sys.argv; conv = a[a.index('--conv') + 1]
    nb = hhmm(a[a.index('--not-before') + 1]) if '--not-before' in a else hhmm('23:30')
    until = hhmm(a[a.index('--until') + 1]) if '--until' in a else hhmm('07:00')
    def in_window():
        m = now().hour * 60 + now().minute
        return m >= nb or m < until
    while not in_window():
        time.sleep(60)
    LOG = os.path.join(EVID, 'run.jsonl')
    done = {}
    if os.path.exists(LOG):
        for l in open(LOG):
            r = json.loads(l); done.setdefault(r['legoId'], []).append(r)
    spent = sum(r.get('charsSpent', 0) for rs in done.values() for r in rs if r['kind'] == 'render')
    counts = {}; stop = None; timeouts = 0; sent = 0
    def tally(k): counts[k] = counts.get(k, 0) + 1
    for i, row in enumerate(census):
        prev = done.get(row['legoId'], [])
        if any(r['kind'] == 'link' for r in prev): tally('already-logged'); continue
        rend = next((r for r in prev if r['kind'] == 'render'), None)
        if rend and not rend.get('audioId'): tally('earlier-refused-or-timeout'); continue
        if sent % BATCH == 0 and not rend:
            if not in_window(): stop = 'night window ended (07:00 UK); resume next night'; break
            stop = preflight()
            if stop: break
        if not rend:
            if spent + row['chars'] > CAP: stop = f'20,000-char cap: {spent} spent, next ask {row["chars"]}'; break
            http, j = post('/api/audio/render', ask_body(row, False), 120, approval=True); sent += 1
            c = int(j.get('charsSpent') or 0)
            if j.get('ok') and j.get('source') == 'rendered' and c <= 0: c = row['chars']   # never under-count a paid render
            spent += c
            rend = {'kind': 'render', 'legoId': row['legoId'], 'http': http, 'ok': j.get('ok'), 'source': j.get('source'), 'code': j.get('code'),
                    'charsSpent': c, 'audioId': j.get('audioId') if j.get('ok') else None, 'voiceId': j.get('voiceId'),
                    'error': None if j.get('ok') else str(j.get('error', ''))[:400]}
            log(LOG, rend); tally('render-' + (j.get('source') or j.get('code') or str(http)))
            timeouts = timeouts + 1 if j.get('error') == 'TIMEOUT' else 0
            why = stop_reason(http, j)
            if why and not rend['audioId']: stop = f"{row['legoId']}: {why}"; break
            if timeouts >= 5: stop = '5 timeouts in a row'; break
            if not rend['audioId']: continue
        http, j = link(row, rend['audioId'])
        res = (j.get('results') or [{}])[0]
        log(LOG, {'kind': 'link', 'legoId': row['legoId'], 'http': http, 'ok': bool(j.get('ok') and res.get('ok')), 'audioId': rend['audioId'],
                  'before': res.get('before'), 'voiceId': res.get('voiceId'), 'eventId': j.get('eventId'), 'code': res.get('code') or j.get('code'),
                  'error': None if res.get('ok') else str(res.get('error') or j.get('error') or '')[:400]})
        tally('linked' if j.get('ok') and res.get('ok') else 'link-' + str(res.get('code') or j.get('code') or http))
        if http in (401, 403): stop = f"link-clip refused identity (HTTP {http}): {j.get('error')}"; break
    msg = f"WAKE: cs #392 ita_for_zho intros run {'STOPPED: ' + stop if stop else 'finished'}; chars spent (all runs) {spent}; this run {json.dumps(counts)}; log {LOG}"
    print(msg, flush=True)
    subprocess.run(['node', os.path.expanduser('~/command-surface/tools/cs-wake-send.cjs'), conv, msg[:1800]])

if __name__ == '__main__':
    try: main()
    except Exception as e:
        if '--conv' in sys.argv:
            subprocess.run(['node', os.path.expanduser('~/command-surface/tools/cs-wake-send.cjs'), sys.argv[sys.argv.index('--conv') + 1],
                            f'WAKE: cs #392 run CRASHED: {type(e).__name__}: {str(e)[:500]}'])
        raise
