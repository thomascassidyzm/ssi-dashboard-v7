require('dotenv').config({quiet:true});
const {createClient}=require('@supabase/supabase-js');
const fs=require('fs');
const {normalizeForDb}=require('../../services/shared/text-normalize.cjs');
const {canonicalVoiceId}=require('../../services/shared/clip-identity.cjs');
const s=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_KEY);
const straight=t=>(t||'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
const nk=t=>normalizeForDb(straight(t));
const cv=v=>{try{return canonicalVoiceId(v)}catch(e){return 'RAW:'+v}};
async function all(t,sel,f){let o=[],from=0;for(;;){let q=s.from(t).select(sel).range(from,from+999);if(f)q=f(q);const{data,error}=await q;if(error)throw new Error(t+': '+error.message);o=o.concat(data);if(data.length<1000)break;from+=1000}return o}
(async()=>{
 const lines=JSON.parse(fs.readFileSync(__dirname+'/eng-lines-final.json','utf8'));
 const nonPh=lines.filter(l=>!l.placeholder);
 const raw=JSON.parse(fs.readFileSync(__dirname+'/eng-audio-raw.json','utf8')).audio;
 const ENG=new Set(['eng','en','en-GB','en-US']);
 const tvCourse=new Map(), tvAny=new Map();
 raw.filter(r=>ENG.has(r.language)).forEach(r=>{const k=nk(r.text||r.text_normalized)+'|'+cv(r.voice_id);
  if(!tvAny.has(k))tvAny.set(k,new Set()); tvAny.get(k).add(r.course_code);
  tvCourse.set(r.course_code+'|'+k,true)});
 const pods=(await all('listening_pods','id,course_code,slug,speakers')).filter(p=>/^pod-0/.test(p.slug||''));
 const sents=await all('listening_pod_sentences','pod_id,speaker,target_audio_id,known_audio_id',q=>q.in('pod_id',pods.map(p=>p.id)));
 const byPod={};sents.forEach(r=>(byPod[r.pod_id]||(byPod[r.pod_id]=[])).push(r));
 const engT=c=>/^eng_for_/.test(c);
 const ids=new Set(); pods.forEach(p=>{const f=engT(p.course_code)?'target_audio_id':'known_audio_id';(byPod[p.id]||[]).forEach(r=>{if(r[f])ids.add(r[f])})});
 let linked=[];const idl=[...ids];
 for(let i=0;i<idl.length;i+=300){const{data,error}=await s.from('course_audio').select('id,text,text_normalized,voice_id,language').in('id',idl.slice(i,i+300));if(error)throw new Error(error.message);linked=linked.concat(data)}
 const byId=new Map(linked.map(r=>[r.id,r]));
 const NOENG=new Set(['cat_for_spa','eus_for_spa','deu_for_jpn','fra_for_jpn','ita_for_jpn','spa_for_jpn','zho_for_jpn']);
 const base=n=>n.replace(/\s*\(.*\)$/,'').trim();
 const out=[];
 for(const p of pods){
  const rs=byPod[p.id]||[]; const side=engT(p.course_code)?'target':'known';
  const f=engT(p.course_code)?'target_audio_id':'known_audio_id';
  const spk=p.speakers||{};
  const voiceFor=name=>{const c=spk[name]||spk[base(name)];const v=c&&c[side];
   return v&&v.voice_id?cv((v.provider?v.provider+'_':'')+v.voice_id):null};
  const linkedSet=new Set(); rs.forEach(r=>{const id=r[f];if(!id)return;const row=byId.get(id);if(row)linkedSet.add(nk(row.text||row.text_normalized)+'|'+cv(row.voice_id))});
  let A=0,B=0,C=0,D=0,noVoice=0;
  for(const l of nonPh){
   const v=voiceFor(l.speaker); if(!v){noVoice++;D++;continue}
   const key=l.k+'|'+v;
   if(linkedSet.has(key)){A++;continue}
   if(tvCourse.has(p.course_code+'|'+key)){B++;continue}
   if(tvAny.has(key)){C++;continue}
   D++;
  }
  out.push({course:p.course_code,slug:p.slug,englishSide:NOENG.has(p.course_code)?'none':side,
    sentencesNow:rs.length, A_linkedRightVoice:A,B_inCourseUnlinked:B,C_elsewhereSameVoice:C,D_generate:D,unmappedSpeaker:noVoice});
 }
 out.sort((a,b)=>a.D_generate-b.D_generate);
 fs.writeFileSync(__dirname+'/eng-percourse2.json',JSON.stringify(out,null,1));
 console.log('course\tslug\tsents\tA linked\tB in-course\tC elsewhere\tD generate');
 out.forEach(o=>console.log([o.course,o.slug,o.sentencesNow,o.A_linkedRightVoice,o.B_inCourseUnlinked,o.C_elsewhereSameVoice,o.D_generate,o.englishSide].join('\t')));
})().catch(e=>{console.error(e.stack);process.exit(1)});
