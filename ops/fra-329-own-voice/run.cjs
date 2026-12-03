#!/usr/bin/env node
// cs #329: render 5 clips via Popty tools/audio/render.cjs only. usage: run.cjs dry|real
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),rows=require('./rows.json'),dry=process.argv[2]!=='real'
const out=path.join(__dirname,dry?'renders-dry.jsonl':'renders-real.jsonl');fs.writeFileSync(out,'')
for(const r of rows){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','fra_for_eng','--role',r.role,'--text',r.text,'--purpose',`kai: ${r.id} ${r.role} (cs #329)`,'--approval','kai:2026-12-03:Kai YES 10:41Z record in course voice past EXISTS_IN_LANGUAGE (own-voice grant)','--job','#329']
 if(r.known)a.push('--known',r.known)
 if(dry)a.push('--dry-run')
 let x;try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-329'},encoding:'utf8',timeout:180000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
 fs.appendFileSync(out,JSON.stringify({id:r.id,role:r.role,text:r.text,...x})+'\n');console.log(r.id,r.role,JSON.stringify(x).slice(0,400))}
