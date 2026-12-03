#!/usr/bin/env python3
"""cs #302·AO — read a GET :3470/api/production/spa_for_jpn/seeds dump and list every LEGO / practice row missing a
known, target1 or target2 clip (the same "silent" read #297·AO used). argv: <dump.json>. Prints count + ids."""
import json, sys
d = json.load(open(sys.argv[1]))
items, slots = [], 0
for s in d['seeds']:
    for l in s.get('legos', []):
        miss = [r for r in ('known', 'target1', 'target2') if not l.get(r + '_audio_id')]
        if miss: items.append((l['lego_id'], miss)); slots += len(miss)
        for p in l.get('basket_phrases', []):
            miss = [r for r in ('known', 'target1', 'target2') if not p.get(r + '_audio_id')]
            if miss: items.append((p['id'].split(':', 1)[1], miss)); slots += len(miss)
print(json.dumps({'silentItems': len(items), 'silentSlots': slots, 'items': items}, ensure_ascii=False))
