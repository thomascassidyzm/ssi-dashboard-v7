#!/usr/bin/env python3
"""cs #897 writer-slot check (Kai's hard rule: at most 3 jobs write the SSi DB at once).
Reads the activity panel JSON on stdin; exit 0 when fewer than 3 OTHER jobs are active SSi writers.
A writer = a live job whose label reads as a write job (APPLY / apply / fix / band / splits / top-up / take full /
stated writer ids) and that is not paused (no waiting state: frozen, waking, queued)."""
import json, re, sys
KNOWN = {838, 876, 877, 879, 892, 894, 900}
WRITE = re.compile(r'\bAPPLY\b|\bapply\b|\bfix\b|\bband-\d|splits|top-up|take full', re.I)
ME = 897
d = json.load(sys.stdin)
w = [j for j in d.get('jobs', []) if j['job'] != ME and not j['label'].startswith('brief:')
     and (j['job'] in KNOWN or WRITE.search(j['label'])) and not j.get('waiting')]
print(len(w), [j['job'] for j in w])
sys.exit(0 if len(w) < 3 else 1)
