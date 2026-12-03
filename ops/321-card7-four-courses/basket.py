# cs #321 read-back basket view: played rows, full-form share (>=50%?), floor, silent slots. Reads a saved Popty read. No DB code.
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from ff import load,played,full
course,path=sys.argv[1],sys.argv[2]; d,L,R=load(path); bad=0
for lid in sys.argv[3:]:
    if lid not in L: print(f'== {lid} NOT LIVE'); continue
    l=L[lid][1]; rows=played(R,lid); n=sum(full(l['target_text'],p['target_text'],course) for p in rows)
    sil=[p['id'].split(':')[1] for p in rows if any(not p.get(r+'_audio_id') for r in('known','target1','target2'))]
    ok=n*2>=len(rows); bad+=(not ok)+(len(rows)<5)+len(sil)
    print(f"== {lid} {l['known_text']} = {l['target_text']}: played {len(rows)}{' BELOW FLOOR' if len(rows)<5 else ''}, full-form {n} ({n*100//max(1,len(rows))}%){'' if ok else ' BELOW 50%'}, silent {' '.join(sil) if sil else 0}")
print('baskets/rows needing attention:',bad)
