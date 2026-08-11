require('dotenv').config({quiet:true});
const {createClient}=require('@supabase/supabase-js');
const {audioKeyCandidates,normalizeForDb,normalizeForAudio}=require('../../services/shared/text-normalize.cjs');
const s=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_KEY);
const fs=require('fs');
// straighten curly apostrophes/quotes before normalising (parent's norm did this)
const straight=t=>(t||'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
const keys=t=>[...new Set([...audioKeyCandidates(straight(t)),...audioKeyCandidates(t)])];
async function all(table,sel,filt){let out=[],from=0;for(;;){let q=s.from(table).select(sel).range(from,from+999);if(filt)q=filt(q);const{data,error}=await q;if(error)throw new Error(table+': '+error.message);out=out.concat(data);if(data.length<1000)break;from+=1000;}return out;}
(async()=>{
 const canon=await all('canonical_pod_scenarios','*',q=>q.eq('pod_slug','pod-0').order('global_order'));
 const old=JSON.parse(fs.readFileSync(__dirname+'/../../docs/pods/pod0-live-snapshot-2026-08-06.json','utf8'));
 const oldSet=new Set(old.map(r=>normalizeForDb(straight(r.english_text))));
 // classify
 const lines=canon.map(r=>({go:r.global_order,scene:r.scene_number,speaker:r.speaker,text:r.english_text,
   nk:normalizeForDb(straight(r.english_text)),
   placeholder:/\[target language\]/i.test(r.english_text||'')}));
 lines.forEach(l=>l.carried=oldSet.has(l.nk));
 // distinct texts
 const byText=new Map();
 lines.forEach(l=>{if(!byText.has(l.nk))byText.set(l.nk,{...l,occurrences:0});byText.get(l.nk).occurrences++;});
 // fetch course_audio for all candidate keys
 const allKeys=[...new Set(lines.flatMap(l=>keys(l.text)))];
 let audio=[];
 for(let i=0;i<allKeys.length;i+=60){
   const batch=allKeys.slice(i,i+60);
   let from=0;
   for(;;){
     const {data,error}=await s.from('course_audio').select('id,course_code,text,text_normalized,language,role,voice_id,origin,s3_key,duration_ms').in('text_normalized',batch).range(from,from+999);
     if(error)throw new Error('course_audio: '+error.message);
     audio=audio.concat(data); if(data.length<1000)break; from+=1000;
   }
 }
 // index audio by normalized-straightened key
 const aIdx=new Map();
 audio.forEach(r=>{const k=normalizeForDb(straight(r.text||r.text_normalized));(aIdx.get(k)||aIdx.set(k,[]).get(k)).push(r);});
 fs.writeFileSync(__dirname+'/eng-audio-raw.json',JSON.stringify({canonCount:canon.length,audioRows:audio.length,audio},null,0));
 // language spellings seen
 const langCount={},voiceCount={},origCount={};
 audio.forEach(r=>{langCount[r.language]=(langCount[r.language]||0)+1;voiceCount[r.voice_id]=(voiceCount[r.voice_id]||0)+1;origCount[r.origin]=(origCount[r.origin]||0)+1;});
 const ENG=new Set(['eng','en','en-GB','en-US','en-AU','en-IE','en-gb','en-us','English']);
 const engAudio=audio.filter(r=>ENG.has(r.language));
 const engIdx=new Map();
 engAudio.forEach(r=>{const k=normalizeForDb(straight(r.text||r.text_normalized));if(!engIdx.has(k))engIdx.set(k,[]);engIdx.get(k).push(r);});
 let covered=0,coveredA=0,coveredB=0,totA=0,totB=0;
 const perLine=[];
 for(const [k,l] of byText){
   const rows=engIdx.get(k)||[];
   if(l.carried)totA++;else totB++;
   if(rows.length){covered++; if(l.carried)coveredA++;else coveredB++;}
   perLine.push({go:l.go,scene:l.scene,carried:l.carried,placeholder:l.placeholder,text:l.text,clips:rows.length,
     courses:[...new Set(rows.map(r=>r.course_code))],voices:[...new Set(rows.map(r=>r.voice_id))],origins:[...new Set(rows.map(r=>r.origin))]});
 }
 console.log(JSON.stringify({
  canonRows:canon.length, distinctTexts:byText.size,
  placeholderLines:lines.filter(l=>l.placeholder).length,
  placeholderDistinct:[...byText.values()].filter(l=>l.placeholder).length,
  carriedLines:lines.filter(l=>l.carried).length, newLines:lines.filter(l=>!l.carried).length,
  oldSnapshotRows:old.length,
  audioRowsMatchingAnyText:audio.length, engAudioRows:engAudio.length,
  langSpellings:langCount, origins:origCount,
  topVoices:Object.entries(voiceCount).sort((a,b)=>b[1]-a[1]).slice(0,15),
  coverage:{distinctCovered:covered,of:byText.size,carriedCovered:coveredA+'/'+totA,newCovered:coveredB+'/'+totB}
 },null,1));
 fs.writeFileSync(__dirname+'/eng-perline.json',JSON.stringify(perLine,null,1));
})().catch(e=>{console.error(e.stack);process.exit(1)});
