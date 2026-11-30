// Hand classification of the 30 Nov rescan. Every row below was read; DECISIONS holds the judgement per row.
const fs=require('fs');const [dumpF,candF,oldF,outDir]=process.argv.slice(2);
const d=JSON.parse(fs.readFileSync(dumpF));const c=JSON.parse(fs.readFileSync(candF));
const parse=l=>{const r=[];let cur='',q=false;for(const ch of l){if(ch=='"'){q=!q;continue}if(ch==','&&!q){r.push(cur);cur='';continue}cur+=ch}r.push(cur);return r};
const old=new Map();for(const l of fs.readFileSync(oldF,'utf8').trim().split('\n').slice(1)){const r=parse(l);old.set(r[0],r)}
// Hand judgements that differ from, or are absent in, #225 (all other unchanged rows: re-read and #225's class + draft confirmed)
const OVR={
 'S0510L03B03':['a-EN',"she's gone to look for a place before"], // ことがある experience; English said a one-off "she's gone"
 'S0586L03B02':['b',''],'S0586L03U03':['b',''], // fixed live by #214 on 24 Nov; now mirror
};
const ACT={'a-DEL':'delete row','a-EN':'edit English (say what the Japanese says)','c':'edit English (add the open end)','b':'keep','hold':'hold for Kai'};
const legos=new Map(d.legos.map(l=>[l.lego_id,l]));const ph=new Map(d.phrases.map(p=>[p.id.replace(/^.*:/,''),p]));
const rows=[];
for(const x of c){ if(x.role==='component') continue;
 const p=ph.get(x.id);const L=legos.get(x.id.slice(0,8));const played=L&&L.is_new?'yes':'no (not-new LEGO)';
 let cls,en='';const o=old.get(x.id);
 if(OVR[x.id]) [cls,en]=OVR[x.id];
 else if(x.prev.startsWith('same')){cls=o[5];en=o[9];}
 else cls='b'; // new rows from the #247/#338 rebuild: each read, all mirror the open end (see doc)
 rows.push({phrase_id:x.id,seed:x.seed,role:x.role,played_P25:played,family:x.fam,class:cls,action:ACT[cls],english_now:x.en,japanese:x.ja,english_new:en,en_chars:en.length,hold:'',source:x.prev.startsWith('same')?'unchanged since 24 Nov census':(x.prev==='new'?'new row from rebuild':'changed since 24 Nov'),lego_updated:L?L.updated_at:'',phrase_updated:p.updated_at});
}
// ZUT: each new English vs every remaining non-component known_text (phrases, LEGOs, seeds) and vs the other drafts
const del=new Set(rows.filter(r=>r.class==='a-DEL').map(r=>r.phrase_id));const edited=new Set(rows.filter(r=>r.english_new).map(r=>r.phrase_id));
const known=new Map();const add=(k,t,id)=>{k=k.trim().toLowerCase();if(!known.has(k))known.set(k,[]);known.get(k).push([t,id])};
for(const p of d.phrases){const id=p.id.replace(/^.*:/,'');if(p.phrase_role==='component'||del.has(id)||edited.has(id))continue;add(p.known_text,p.target_text,id)}
for(const l of d.legos)add(l.known_text,l.target_text,l.lego_id);for(const s of d.seeds)add(s.known_text,s.target_text,'seed'+s.seed_number);
for(const r of rows)if(r.english_new)add(r.english_new,r.japanese,r.phrase_id+'*');
const zut=[];let libHit=0;
for(const r of rows){if(!r.english_new)continue;const hits=(known.get(r.english_new.toLowerCase())||[]).filter(([t,id])=>id!==r.phrase_id+'*');
 const clash=hits.filter(([t])=>t!==r.japanese);if(clash.length)zut.push([r.phrase_id,r.english_new,r.japanese,clash]);
 if(hits.some(([t,id])=>t===r.japanese&&!id.endsWith('*')))libHit++;}
// also: kept rows' "said" English vs と言ってた rows with the same English
const zutKept=[];for(const r of rows){if(r.class!=='b')continue;const hits=(known.get(r.english_now.toLowerCase())||[]).filter(([t,id])=>t!==r.japanese&&id!==r.phrase_id);if(hits.length)zutKept.push([r.phrase_id,r.english_now,r.japanese,hits]);}
const cols=['phrase_id','seed','role','played_P25','family','class','action','english_now','japanese','english_new','en_chars','hold'];
const q=v=>/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v);
fs.writeFileSync(outDir+'/rows.csv',[cols.join(','),...rows.map(r=>cols.map(k=>q(r[k])).join(','))].join('\n')+'\n');
// ops in the apply-346 shape
const op=(r,kind)=>{const p=ph.get(r.phrase_id);const e={seed_number:p.seed_number,lego_index:p.lego_index,known_text:p.known_text,target_text:p.target_text};
 return kind==='del'?{op:'phrase.delete',phrase_id:p.id,expect:e}:{op:'phrase.update',phrase_id:p.id,set:{known_text:r.english_new},expect:e}};
fs.writeFileSync(outDir+'/ops-deletes.json',JSON.stringify(rows.filter(r=>r.class==='a-DEL').map(r=>op(r,'del')),null,1)+'\n');
fs.writeFileSync(outDir+'/ops-rewords.json',JSON.stringify(rows.filter(r=>r.class==='a-EN').map(r=>op(r)),null,1)+'\n');
fs.writeFileSync(outDir+'/ops-addend.json',JSON.stringify(rows.filter(r=>r.class==='c').map(r=>op(r)),null,1)+'\n');
const t={};for(const r of rows){const k=r.family+'/'+r.class;t[k]=(t[k]||0)+1;t[r.class]=(t[r.class]||0)+1;}
const ch=k=>rows.filter(r=>r.class===k).reduce((a,r)=>a+r.en_chars,0);const chp=k=>rows.filter(r=>r.class===k&&r.played_P25==='yes').reduce((a,r)=>a+r.en_chars,0);
const src={};for(const r of rows){const k=r.source+'/'+r.class;src[k]=(src[k]||0)+1}
const summary={rows:rows.length,tally:t,by_source:src,chars:{aEN:ch('a-EN'),c:ch('c'),total:ch('a-EN')+ch('c'),played:chp('a-EN')+chp('c')},same_text_same_course_known_hits:libHit,zut,zutKept,
 played:{fix:rows.filter(r=>r.class!=='b'&&r.played_P25==='yes').length,fix_notplayed:rows.filter(r=>r.class!=='b'&&r.played_P25!=='yes').length},
 lego_touched_after_24nov:rows.filter(r=>r.class!=='b'&&r.lego_updated>'2026-11-24').map(r=>r.phrase_id)};
fs.writeFileSync(outDir+'/summary.json',JSON.stringify(summary,null,1)+'\n');console.log(JSON.stringify(summary,null,1));
