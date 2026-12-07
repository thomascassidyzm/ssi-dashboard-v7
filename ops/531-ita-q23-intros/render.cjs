#!/usr/bin/env node
// cs #531·AQ: Kai's 2 Dec 13:27Z ask (room 01a8304d, Q23) — the ita_for_eng "I'd like" intros say which sense each teaches.
// PR1/PR2 template ("The Italian for 'X', when …, is:"), each line describes only its own sense, never the sister.
// One render per intro through Popty's ONE audio route; role presentation + --lego writes the intro row and links it.
// usage: render.cjs dry|real   — a refusal is recorded and held, never retried.
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const ROOT=path.join(__dirname,'..','..'),dry=process.argv[2]!=='real'
const B=' <break time="300ms"/> <break time="10ms"/>'
const INTROS=[
 {lego:'S0011L01',text:"The Italian for: 'I'd like', when it's something you'd like to do, as in — 'I'd like to be able to speak after you finish', is:"+B},
 {lego:'S0634L02',text:"The Italian for: 'I'd like one of those', when it's a thing you'd like, is:"+B},
]
const out=path.join(__dirname,`renders-${dry?'dry':'real'}.jsonl`);fs.writeFileSync(out,'')
for(const s of INTROS){const a=[path.join(ROOT,'tools/audio/render.cjs'),'--course','ita_for_eng','--role','presentation','--text',s.text,'--lego',s.lego,'--job','#531',
  '--purpose',`cs #531·AQ (Kai 2 Dec 13:27Z, Q23): I'd like intro says its sense — ${s.lego}`]
 if(dry)a.push('--dry-run')
 let x;try{x=JSON.parse(execFileSync('node',a,{env:{...process.env,AGENT_ID:'kai-531'},encoding:'utf8',timeout:240000}))}catch(e){x={ok:false,error:String(e.stdout||e.message).slice(0,800)}}
 fs.appendFileSync(out,JSON.stringify({...s,...x})+'\n');console.log(JSON.stringify({...s,...x}))}
