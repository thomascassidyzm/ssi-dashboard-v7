#!/bin/bash
# exit 0 when fewer than 3 OTHER actors wrote a course-edit undo in the last 10 minutes
D=/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/ops/course-edit-undo
since=$(date -u -d '-10 min' +%Y-%m-%dT%H:%M:%SZ)
n=$(find $D -newermt "$since" -type f -name '*.json' -exec python3 -c 'import json,sys;[print(json.load(open(f)).get("actor")) for f in sys.argv[1:]]' {} + 2>/dev/null | grep -v '^kai-329' | sort -u | wc -l)
echo "$(date -u +%T) other writers: $n"
[ "$n" -lt 3 ]
