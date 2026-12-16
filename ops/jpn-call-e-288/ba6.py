# ba6.py: before→after markdown for named baskets (uses plan.csv + seeds.json)
import json,csv,os,sys
S=json.load(open(os.environ['SEEDS']))['seeds']
live={l['lego_id']:(l,l.get('basket_phrases') or []) for x in S for l in x['legos']}
P=list(csv.DictReader(open('plan.csv')))
for lid in sys.argv[1:]:
    l,bp=live[lid]; dele={r['row_id'] for r in P if r['lego_id']==lid and r['action']=='delete'}
    print(f"\n### {lid} — {l['known_text']} = {l['target_text']}\n\n**Before ({len(bp)})**\n")
    for p in sorted(bp,key=lambda p:p['id']):
        rid=p['id'].split(':')[1]; print(f"- {'~~' if rid in dele else ''}{p['known_text']} = {p['target_text']}{'~~ (delete)' if rid in dele else ''}")
    after=[p for p in bp if p['id'].split(':')[1] not in dele]
    adds=[r for r in P if r['lego_id']==lid and r['action']=='add']
    print(f"\n**After ({len(after)+len(adds)})**\n")
    for p in sorted(after,key=lambda p:p['id']): print(f"- {p['known_text']} = {p['target_text']}")
    for r in adds: print(f"- **new:** {r['new_known']} = {r['new_target']}"+(f" ({r['k57']})" if r['k57'] else ''))
