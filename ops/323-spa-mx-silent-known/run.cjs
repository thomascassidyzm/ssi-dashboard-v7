#!/usr/bin/env node
// cs #323: render 3 silent known slots (Kai YES 3 Dec 10:41Z). Popty render.cjs only; no DB code. usage: run.cjs dry|real
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),rows=require('./rows.json'),dry=process.argv[2]!=='real'
const out=path.join(__dirname,dry?'renders-dry.jsonl':'renders-real.jsonl');fs.writeFileSync(out,'')
for(const r of rows){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','spa_mx_for_eng','--role','known','--text',r.text,'--purpose',`kai: silent known slot ${r.id} (cs #323)`,'--approval','kai:2026-12-03:Kai YES 10:41Z record silent spa_mx known slots in course voice (EXISTS_IN_LANGUAGE grant)','--job','#323']
 if(dry)a.push('--dry-run')
 let x;try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-323'},encoding:'utf8',timeout:180000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
 fs.appendFileSync(out,JSON.stringify({id:r.id,text:r.text,...x})+'\n');console.log(r.id,JSON.stringify(x).slice(0,300))}
