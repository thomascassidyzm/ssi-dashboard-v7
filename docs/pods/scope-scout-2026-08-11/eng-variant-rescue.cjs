require('dotenv').config({quiet:true});
const {createClient}=require('@supabase/supabase-js');
const fs=require('fs');
const {normalizeForDb,normalizeForAudio}=require('../../services/shared/text-normalize.cjs');
const {canonicalVoiceId}=require('../../services/shared/clip-identity.cjs');
const s=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_KEY);
const cv=v=>{try{return canonicalVoiceId(v)}catch(e){return v}};
const ENG=new Set(['eng','en','en-GB','en-US']);
// punctuation/quote variants that render audibly identically
function variants(t){
  const out=new Set();
  const seeds=[t, t.replace(/'/g,'’'), t.replace(/[‘’]/g,"'")];
  for(const s0 of seeds){
    out.add(s0);
    out.add(s0.replace(/ - /g,' — ')); out.add(s0.replace(/ - /g,' – '));
    out.add(s0.replace(/ — /g,' - ')); out.add(s0.replace(/ – /g,' - '));
    out.add(s0.replace(/ - /g,'—')); out.add(s0.replace(/\.\.\./g,'…'));
  }
  const keys=new Set();
  out.forEach(v=>{keys.add(normalizeForDb(v));keys.add(normalizeForAudio(v))});
  return [...keys].filter(Boolean);
}
(async()=>{
 const lines=JSON.parse(fs.readFileSync(__dirname+'/eng-lines-final.json','utf8')).filter(l=>!l.placeholder);
 const F='xai_bedd6226',M='xai_gfzdpspr5fdp';
 const gaps=lines.filter(l=>{const want=l.gender==='f'?F:M;return !(want===F?l.hasF:l.hasM)});
 const noClipAtAll=lines.filter(l=>!l.anyClip);
 const probe=[...new Set([...gaps,...noClipAtAll])];
 const hits=[];
 for(const l of probe){
  const {data,error}=await s.from('course_audio').select('course_code,text,voice_id,language').in('text_normalized',variants(l.text)).limit(400);
  if(error){console.error(l.go,error.message);continue}
  const m=(data||[]).filter(r=>ENG.has(r.language));
  if(m.length){const vs=[...new Set(m.map(r=>cv(r.voice_id)))];
   const want=l.gender==='f'?F:M;
   hits.push({go:l.go,scene:l.scene,carried:l.carried,exactHadClip:l.anyClip,text:l.text,found:m[0].text,voices:vs,wantedVoice:want,wantedPresent:vs.includes(want)});}
 }
 const newHits=hits.filter(h=>!h.exactHadClip);
 console.log('probed:',probe.length,'| variant-match found:',hits.length,'| among lines with NO exact clip:',newHits.length,
   '| of those in the wanted clone voice:',newHits.filter(h=>h.wantedPresent).length);
 newHits.forEach(h=>console.log(' ',h.go,'s'+h.scene,h.wantedPresent?'VOICE-OK':'other-voice',JSON.stringify(h.text),'~',JSON.stringify(h.found),h.voices.join(',')));
 fs.writeFileSync(__dirname+'/eng-variant-rescue.json',JSON.stringify(hits,null,1));
})().catch(e=>{console.error(e.stack);process.exit(1)});
