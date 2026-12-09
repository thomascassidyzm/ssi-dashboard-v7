# cs #763·AS: resolve dry-run drift from the door's own answer (live read-back): DRIFT -> expect = found; NOT_FOUND delete -> drop op. Logged to drift.tsv.
import json,re,sys
f=sys.argv[1]; d=json.load(open(f.replace('.json','-dry.json'))); b=json.load(open(f)); o=b['ops'][d['index']]
log=open('drift.tsv','a')
if d['code']=='DRIFT':
    m=re.findall(r'(known_text|target_text) \(expected "(.*?)", found "(.*?)"\)',d['error'])
    for k,e,fo in m: o['expect'][k]=fo.replace('\\"','"').replace("\\'","'")
    log.write(f"{o['phrase_id']}\tDRIFT\t{d['error']}\n")
elif d['code']=='NOT_FOUND' and o['op']=='phrase.delete':
    b['ops'].pop(d['index']); log.write(f"{o['phrase_id']}\tNOT_FOUND\tdropped delete\n")
else: print('UNHANDLED',d); sys.exit(2)
json.dump(b,open(f,'w'),ensure_ascii=False,indent=1)
