#!/usr/bin/env python3
"""cs #897 writer-slot check: exit 0 when fewer than 3 OTHER jobs are actively writing the SSi DB.
Reads the activity panel JSON on stdin. A writer = a known writer job id, or any job whose label starts "APPLY"
(not "brief:"), that is live and not frozen by the load sensor / rulebook."""
import json, sys
KNOWN = {838, 876, 877, 879, 892, 894, 900}
ME = 897
d = json.load(sys.stdin)
w = [j for j in d.get('jobs', []) if j['job'] != ME and (j['job'] in KNOWN or j['label'].startswith('APPLY'))
     and (j.get('waiting') or {}).get('on') != 'frozen']
print(len(w), [j['job'] for j in w])
sys.exit(0 if len(w) < 3 else 1)
