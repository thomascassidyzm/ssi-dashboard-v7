#!/usr/bin/env python3
"""Re-judge held v4 baskets against TODAY's door, with no model call (cs #957).

Reads the hold store (append-only JSONL, latest record per key, released keys dropped),
keeps the holds of ONE course on seeds that are not saved yet (seed-grid route), and POSTs each
held basket to POST /api/phrases/v4/revalidate/:course (course-builder :3471), which runs every
gate, the declaration floors and the drop-one-phrase step and WRITES NOTHING.

Earlier unsaved siblings are passed as seed_legos only when the hold key recorded them (":with:").

Usage: revalidate-holds.py <course> [--seeds 91,112] [--out results.jsonl] [--concurrency 2]
Output: one JSON line per hold: {key, seed, lego, ok, dropped[], failing_gates, decl_floor_failures, build, use}
"""
import json, os, sys, urllib.request, argparse, concurrent.futures

HOLDS = os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/services/course-builder/phrase-holds.jsonl')
API = os.environ.get('POPTY_COURSE_BUILDER', 'http://localhost:3471/api')


def get(path):
    with urllib.request.urlopen(API + path, timeout=60) as r:
        return json.load(r)


def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'x-agent-id': 'cs-957-slk-rework'})
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.load(r)


def live_holds(course):
    # The hold store is a file on the host running course-builder; from any other worker read it
    # through GET /api/phrases/held/:course (same records, released keys already dropped).
    if not os.path.exists(HOLDS):
        return get(f'/phrases/held/{course}')['holds']
    m = {}
    for line in open(HOLDS, encoding='utf8'):
        if not line.strip():
            continue
        try:
            r = json.loads(line)
        except ValueError:
            continue
        if r.get('released'):
            m.pop(r['key'], None)
        elif r.get('course_code') == course:
            m[r['key']] = r
    return list(m.values())


def seed_legos_from_key(key):
    if ':with:' not in key:
        return None
    out = []
    for part in key.split(':with:', 1)[1].split(';'):
        idx, rest = part.split('=', 1)
        known, target = rest.split('|', 1)
        out.append({'lego_index': int(idx[1:]), 'known': known, 'target': target})
    return out


def judge(course, h):
    body = {'seed': h['seed'], 'lego': h['lego'], 'build': h['build'], 'use': h['use']}
    if h.get('lego_known') and h.get('lego_target'):
        body.update(lego_known=h['lego_known'], lego_target=h['lego_target'])
    sl = seed_legos_from_key(h['key'])
    if sl:
        body['seed_legos'] = sl
    try:
        d = post(f'/phrases/v4/revalidate/{course}', body)
    except Exception as e:  # a refusal is an answer, recorded as such
        return {'key': h['key'], 'seed': h['seed'], 'lego': h['lego'], 'ok': False, 'error': str(e)}
    dc = d.get('declarationCheck') or {}
    return {'key': h['key'], 'seed': h['seed'], 'lego': h['lego'], 'ok': bool(d.get('ok')), 'error': d.get('error'),
            'dropped': d.get('dropped') or [], 'failing_gates': (d.get('gate') or {}).get('failingGates'),
            'decl_floor_failures': dc.get('floor_failures'), 'reasons': [r for a in d.get('attempts', []) for r in a.get('reasons', [])][:12],
            'build': d.get('build'), 'use': d.get('use'), 'staged_rows': d.get('staged_rows')}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('course')
    ap.add_argument('--seeds')
    ap.add_argument('--out')
    ap.add_argument('--concurrency', type=int, default=2)
    a = ap.parse_args()
    saved = {s['seed'] for s in get(f'/build/seed-grid/{a.course}')['seeds'] if s.get('legos', 0) > 0}
    holds = [dict(h, seed=int(h['seed']), lego=int(h['lego'])) for h in live_holds(a.course)]
    holds = [h for h in holds if h['seed'] not in saved]
    if a.seeds:
        want = {int(x) for x in a.seeds.split(',')}
        holds = [h for h in holds if h['seed'] in want]
    holds.sort(key=lambda h: (h['seed'], h['lego']))
    out = open(a.out, 'a', encoding='utf8') if a.out else sys.stdout
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, min(3, a.concurrency))) as ex:
        for res in ex.map(lambda h: judge(a.course, h), holds):
            out.write(json.dumps(res, ensure_ascii=False) + '\n'); out.flush()
            print(f"S{res['seed']}L{res['lego']} {'PASS' if res['ok'] else 'held'}"
                  f"{' dropped ' + str(len(res.get('dropped') or [])) if res.get('dropped') else ''}", file=sys.stderr)


if __name__ == '__main__':
    main()
