const fs=require('fs');const {sentenceList}=require('/home/tomcassidy/.tmpbig/963-popty2/tools/pods/pod-drill/pieces/size.cjs');
for(const f of fs.readdirSync('dropped')){const c=f.replace('.txt','');const p=JSON.parse(fs.readFileSync(`pods/${c}.json`));const L=new Map(p.scenes.flatMap(s=>s.lines).map(l=>[l.id.split(':').pop(),l]));
for(const id of fs.readFileSync('dropped/'+f,'utf8').match(/^SC\d\d-S\d+/gm)||[]){const l=L.get(id);const t=sentenceList(l.target_text,c.slice(0,3)),k=sentenceList(l.known_text,'eng');console.log(c,id,t.length,k.length,'\n T',t.join(' | '),'\n K',k.join(' | '));}}
