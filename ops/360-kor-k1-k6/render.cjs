#!/usr/bin/env node
// cs #360·AQ: one render per changed slot of the kor_for_eng K1-K6 rows (plan #327·AQ) through Popty's ONE audio route
// (tools/audio/render.cjs), course voice (no voice named). Library first is the route's own job. Target renders carry --known
// (rows are rendered BEFORE the text is written: make before break). No LEGO/intro renders in K1-K6. A refusal is recorded
// and held, never retried. Identical texts are asked for once and shared.
// usage: render.cjs dry|real [--only PID,PID]
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),dry=process.argv[2]!=='real'
const oi=process.argv.indexOf('--only'),only=oi>0?process.argv[oi+1].split(','):null
const plan=require('../plans-kai-7dec/kor_for_eng-plan.json').rows.filter(r=>r.act==='FIX'||r.act==='REWORD').filter(r=>!only||only.includes(r.pid))
const out=path.join(__dirname,`renders-${dry?'dry':'real'}.jsonl`);fs.writeFileSync(out,'')
const seen=new Map(),slots=[]
for(const r of plan){
 if(r.nk!==r.known)slots.push({pid:r.pid,role:'known',text:r.nk})
 if(r.nt!==r.target)for(const role of['target1','target2'])slots.push({pid:r.pid,role,text:r.nt,known:r.nk})}
// cs #377: EXISTS_IN_LANGUAGE grant for the 8 slots the dry run named (only retired xAI/Azure takes exist), and a hard ceiling.
const APPROVAL='kai:2026-12-07:cs #360·AQ K1-K6 apply (Kai YES 11:30Z) — EXISTS_IN_LANGUAGE only in retired xAI/Azure voices'
const EXISTS=new Set(fs.readFileSync(path.join(__dirname,'renders-dry.jsonl'),'utf8').trim().split('\n').map(JSON.parse).filter(d=>/EXISTS_IN_LANGUAGE/.test(d.error||'')).map(d=>d.pid+'|'+d.role))
const CEIL=2050
let spend=0
for(const s of slots){const key=s.role+'\u0000'+s.text+(s.known?'\u0000'+s.known:'')
 let x=seen.get(key)
 if(!x){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','kor_for_eng','--role',s.role,'--text',s.text,'--job','#360','--purpose',`cs #360·AQ (Kai YES 7 Dec 11:30Z): kor_for_eng K1-K6 (stray 교회가 / 선생님을) — ${s.pid} ${s.role}`]
  if(s.known)a.push('--known',s.known); if(dry)a.push('--dry-run'); if(EXISTS.has(s.pid+'|'+s.role))a.push('--approval',APPROVAL)
  if(!dry&&spend+[...s.text].length>CEIL){x={ok:false,code:'CEILING',error:`stopped: ${spend}+${[...s.text].length} > ${CEIL} chars`};seen.set(key,x);fs.appendFileSync(out,JSON.stringify({...s,...x})+'\n');console.log(s.pid,s.role,'HELD CEILING');continue}
  try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-360'},encoding:'utf8',timeout:180000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
  seen.set(key,x);spend+=(x.wouldSpendChars??x.charsSpent??0)}
 else x={...x,sharedWith:true,charsSpent:0,wouldSpendChars:0}
 fs.appendFileSync(out,JSON.stringify({...s,...x})+'\n');console.log(s.pid,s.role,s.text,'->',x.ok?(x.source||'')+' '+(x.audioId||'')+' '+(x.wouldSpendChars??x.charsSpent??''):'REFUSED '+(x.code||'')+' '+(x.error||'').slice(0,200))}
console.log('slots',slots.length,'chars',spend)
