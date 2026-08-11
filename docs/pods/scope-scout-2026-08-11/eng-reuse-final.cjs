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
 const canon=await all('canonical_pod_scenarios','*',q=>q.eq('pod_slug','pod-0').order('global_order'));
 const per=JSON.parse(fs.readFileSync(__dirname+'/eng-perline.json','utf8'));
 const carried=new Map(per.map(p=>[nk(p.text),p.carried]));
 const raw=JSON.parse(fs.readFileSync(__dirname+'/eng-audio-raw.json','utf8')).audio;
 const ENG=new Set(['eng','en','en-GB','en-US']);
 const eng=raw.filter(r=>ENG.has(r.language));
 const tv=new Map(); // text|voice -> rows
 const byText=new Map();
 eng.forEach(r=>{const k=nk(r.text||r.text_normalized);const V=cv(r.voice_id);
  const kk=k+'|'+V; if(!tv.has(kk))tv.set(kk,[]);tv.get(kk).push(r);
  if(!byText.has(k))byText.set(k,new Set()); byText.get(k).add(V)});
 // speaker genders observed across all pods
 const pods=await all('listening_pods','id,course_code,slug,speakers');
 const genders={};
 pods.forEach(p=>Object.entries(p.speakers||{}).forEach(([n,c])=>{if(c&&c.gender)(genders[n]=genders[n]||new Set()).add(c.gender)}));
 const baseName=n=>n.replace(/\s*\(.*\)$/,'').trim();
 const F='xai_bedd6226',M='xai_gfzdpspr5fdp';
 const lines=canon.map(r=>{
  const k=nk(r.english_text); const b=baseName(r.speaker);
  const g=[...(genders[b]||genders[r.speaker]||[])][0]||null;
  return {go:r.global_order,scene:r.scene_number,speaker:r.speaker,base:b,gender:g,k,text:r.english_text,
   placeholder:/\[target language\]/i.test(r.english_text||''),
   carried:carried.get(k)===true,
   anyClip:byText.has(k), voices:[...(byText.get(k)||[])],
   hasF:tv.has(k+'|'+F), hasM:tv.has(k+'|'+M)};
 });
 const nonPh=lines.filter(l=>!l.placeholder);
 const sum=f=>nonPh.filter(f).length;
 const rep={
  total:lines.length, placeholders:lines.filter(l=>l.placeholder).length, nonPlaceholder:nonPh.length,
  carried:sum(l=>l.carried), new:sum(l=>!l.carried),
  anyEnglishClipAnywhere:sum(l=>l.anyClip),
  carried_anyClip:sum(l=>l.carried&&l.anyClip), new_anyClip:sum(l=>!l.carried&&l.anyClip),
  hasCloneFemale:sum(l=>l.hasF), hasCloneMale:sum(l=>l.hasM),
  hasBothClones:sum(l=>l.hasF&&l.hasM), hasNeitherClone:sum(l=>!l.hasF&&!l.hasM),
  carried_bothClones:sum(l=>l.carried&&l.hasF&&l.hasM), new_bothClones:sum(l=>!l.carried&&l.hasF&&l.hasM),
  speakerGenderUnknown:sum(l=>!l.gender),
 };
 // two-clone-voice standardisation: each line needs its own speaker's gendered voice
 const need=[];
 nonPh.forEach(l=>{const want=l.gender==='f'?F:l.gender==='m'?M:null;
  const have=want===F?l.hasF:want===M?l.hasM:(l.hasF||l.hasM);
  if(!have)need.push(l)});
 rep.twoVoiceStandard_needGeneration=need.length;
 rep.twoVoiceStandard_carriedNeed=need.filter(l=>l.carried).length;
 rep.twoVoiceStandard_newNeed=need.filter(l=>!l.carried).length;
 console.log(JSON.stringify(rep,null,1));
 fs.writeFileSync(__dirname+'/eng-lines-final.json',JSON.stringify(lines,null,1));
 // voice-by-voice coverage of the 226
 const voices=['xai_bedd6226','xai_gfzdpspr5fdp','xai_leo','azure_en-GB-SoniaNeural','azure_en-GB-LibbyNeural','azure_en-GB-RyanNeural','azure_en-GB-HollieNeural','azure_en-GB-ThomasNeural','azure_en-GB-AlfieNeural'];
 console.log('\nvoice\tcovers of 226\tcarried(140)\tnew(86)');
 voices.forEach(v=>{const c=nonPh.filter(l=>tv.has(l.k+'|'+v));
  console.log(v+'\t'+c.length+'\t'+c.filter(l=>l.carried).length+'\t'+c.filter(l=>!l.carried).length)});
})().catch(e=>{console.error(e.stack);process.exit(1)});
