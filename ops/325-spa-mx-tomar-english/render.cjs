#!/usr/bin/env node
// cs #325: one render per slot emptied by event b9bdbddd, through Popty's ONE audio route (tools/audio/render.cjs), course voice
// (no voice named). Target renders carry --known. A refusal is recorded and held, never retried. usage: render.cjs dry|real
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),dry=process.argv[2]!=='real',plan=require('./plan.json')
const out=path.join(__dirname,dry?'renders-dry.jsonl':'renders-real.jsonl');fs.writeFileSync(out,'')
const slots=[]
for(const r of plan){if(r.known[0]!==r.known[1])slots.push({id:r.id,role:'known',text:r.known[1]})
 if(r.target[0]!==r.target[1])for(const role of['target1','target2'])slots.push({id:r.id,role,text:r.target[1],known:r.known[1]})}
for(const s of slots){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','spa_mx_for_eng','--role',s.role,'--text',s.text,'--job','#325','--purpose',`cs #325 (Kai YES 3 Dec 11:27Z): tomar row ${s.id.split(':')[1]} reworded to point at tomar/tardar`]
 if(s.known)a.push('--known',s.known); if(dry)a.push('--dry-run')
 let x;try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-325'},encoding:'utf8',timeout:180000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
 fs.appendFileSync(out,JSON.stringify({...s,...x})+'\n');console.log(s.id.split(':')[1],s.role,s.text,'->',x.ok?(x.source||'')+' '+(x.audioId||'')+' '+(x.wouldSpendChars??x.charsSpent??''):'REFUSED '+(x.code||'')+' '+(x.error||'').slice(0,200))}
