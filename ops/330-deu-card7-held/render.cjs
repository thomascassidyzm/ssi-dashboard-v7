#!/usr/bin/env node
'use strict'
// cs #330: clips for the 18 held card-7 rows. Popty render.cjs only (no DB code). usage: render.cjs dry|real [--cap N]
// Known = Kai grant 3 Dec 10:41Z (re-record EXISTS_IN_LANGUAGE in the course's own voice; no voiceId passed, cast decides).
// German: reuse #318's clips.json audio ids; only render a German clip if #318 never made it.
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const D=__dirname,ROOT=path.join(D,'../..'),real=process.argv[2]==='real'
const cap=+(process.argv[process.argv.indexOf('--cap')+1]||1000)
const plan=require('./plan-run.json'),old=require('../318-deu-card7-baskets/clips.json')
const mine=fs.existsSync(path.join(D,'clips.json'))?require('./clips.json'):{}
const log=path.join(D,real?'renders.jsonl':'renders-dry.jsonl'); if(!real)fs.writeFileSync(log,'')
const APPROVAL='kai:2026-12-03:Kai YES 10:41Z re-record EXISTS_IN_LANGUAGE in deu_for_eng own voice'
let spent=fs.existsSync(path.join(D,'renders.jsonl'))?fs.readFileSync(path.join(D,'renders.jsonl'),'utf8').trim().split('\n').filter(Boolean).reduce((a,l)=>a+(JSON.parse(l).charsSpent||0),0):0
let would=0;const held=[]
const key=(r,t)=>`${r}|${t}`
function call(role,o,text,dry){
  const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','deu_for_eng','--role',role,'--text',text,'--purpose',`kai: card 7 held row ${o.id} (cs #330)`,'--job','#330']
  if(role==='known')a.push('--approval',APPROVAL); else a.push('--known',o.known)
  if(dry)a.push('--dry-run')
  try{return JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-330-deu-card7-held'},encoding:'utf8',timeout:180000}))}
  catch(e){let x;try{x=JSON.parse(e.stdout)}catch{x={ok:false,error:String(e.stdout||e.message).slice(0,500)}};return x}}
for(const o of plan.ops){
  const need=[['known',o.known],['target1',o.target],['target2',o.target]].filter(([r,t])=>!old[key(r,t)]&&!mine[key(r,t)])
  let rowRes=[],rowCost=0,fail=null
  // dry-run every needed clip first; real only if the whole row fits under the cap
  for(const [r,t] of need){const x=call(r,o,t,true);rowRes.push([r,t,x]);if(!x.ok){fail=x;break};rowCost+=x.wouldSpendChars??0}
  if(fail){held.push({id:o.id,code:fail.code,error:String(fail.error||'').slice(0,200)});console.log('REFUSED',o.id,fail.code,String(fail.error||'').slice(0,160));continue}
  if(!real){would+=rowCost;console.log('DRY',o.id,rowCost,rowRes.map(([r,t,x])=>r+':'+x.source+':'+(x.wouldSpendChars??0)).join(' '));continue}
  if(spent+rowCost>cap){held.push({id:o.id,code:'JOB_CAP',rowCost});console.log('HOLD cap',o.id,spent,rowCost);continue}
  for(const [r,t] of need){const x=call(r,o,t,false)
    if(!x.ok){held.push({id:o.id,role:r,code:x.code,error:String(x.error||'').slice(0,200)});console.log('REFUSED',o.id,r,x.code);fail=x;break}
    spent+=x.charsSpent||0;mine[key(r,t)]=x.audioId;fs.writeFileSync(path.join(D,'clips.json'),JSON.stringify(mine,null,1))
    fs.appendFileSync(log,JSON.stringify({at:new Date().toISOString(),id:o.id,role:r,text:t,audioId:x.audioId,source:x.source,voice:x.voiceId||null,charsSpent:x.charsSpent||0})+'\n');console.log(o.id,r,x.source,x.charsSpent||0,x.audioId)}}
fs.writeFileSync(path.join(D,real?'renders-refused.json':'renders-dry-summary.json'),JSON.stringify({would,spent,held},null,1))
console.log(real?`spent ${spent}`:`would spend ${would}`,'held',held.length)
