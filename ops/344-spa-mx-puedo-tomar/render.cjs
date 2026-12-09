#!/usr/bin/env node
// cs #344·AQ: one render per changed slot of spa_mx_for_eng S0630L01 through Popty's ONE audio route (tools/audio/render.cjs),
// course voice (no voice named). Target renders carry --known. The intro (role presentation, --lego) runs only with "intro"
// AFTER the text apply, because it repoints the LEGO. A refusal is recorded and held, never retried.
// usage: render.cjs dry|real [intro]
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),dry=process.argv[2]!=='real',intro=process.argv[3]==='intro',plan=require('./plan.json')
const INTRO="The Spanish for: 'can I have?', for example when asking for food or drink, is: <break time=\"300ms\"/>"
const out=path.join(__dirname,`renders-${intro?'intro-':''}${dry?'dry':'real'}.jsonl`);fs.writeFileSync(out,'')
const slots=[]
if(intro)slots.push({id:'S0630L01',role:'presentation',text:INTRO,lego:'S0630L01'})
else for(const r of plan){if(r.id==='spa_mx_for_eng:S0630L01B01')continue // B01 = the LEGO's own text: same clips
 if(r.known[0]!==r.known[1])slots.push({id:r.id,role:'known',text:r.known[1]})
 if(r.target[0]!==r.target[1])for(const role of['target1','target2'])slots.push({id:r.id,role,text:r.target[1],known:r.known[1]})}
for(const s of slots){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','spa_mx_for_eng','--role',s.role,'--text',s.text,'--job','#344','--purpose',`cs #344·AQ (Kai YES 7 Dec 09:35Z): S0630 puedo tomar as a question — ${s.id.split(':').pop()} ${s.role}`]
 if(s.known)a.push('--known',s.known); if(s.lego)a.push('--lego',s.lego); if(s.id.endsWith('S0630L01')&&s.role==='known')a.push('--approval','kai:2026-12-07:cs #344·AQ S0630L01 LEGO follows question seed (Kai YES 09:35Z)') // EXISTS_IN_LANGUAGE (xAI-only clips; xAI retired) → Cartesia course voice; if(dry)a.push('--dry-run')
 let x;try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-344'},encoding:'utf8',timeout:180000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
 fs.appendFileSync(out,JSON.stringify({...s,...x})+'\n');console.log(s.id.split(':').pop(),s.role,s.text,'->',x.ok?(x.source||'')+' '+(x.audioId||'')+' '+(x.wouldSpendChars??x.charsSpent??''):'REFUSED '+(x.code||'')+' '+(x.error||'').slice(0,200))}
