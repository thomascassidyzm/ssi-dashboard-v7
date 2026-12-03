#!/usr/bin/env node
// cs #323: audio.link the 3 rendered known clips via Popty POST /edit-batch (same route as #312). usage: link.cjs [--apply]
const fs=require('fs'),apply=process.argv[2]==='--apply'
const r=fs.readFileSync(__dirname+'/renders-real.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(x=>x.ok&&x.audioId)
const ops=r.map(x=>({op:'audio.link',target:'phrase',phrase_id:x.id,slot:'known',audio_id:x.audioId}))
;(async()=>{const body={ops,apply,reason:'kai: link 3 silent known clips, Kai YES 3 Dec 10:41Z (cs #323)'}
const res=await fetch('http://localhost:3470/api/production/spa_mx_for_eng/edit-batch',{method:'POST',headers:{'Content-Type':'application/json','x-agent-id':'kai-323'},body:JSON.stringify(body)})
const o=await res.json().catch(()=>null);fs.writeFileSync(__dirname+`/link-${apply?'apply':'dry'}.json`,JSON.stringify({status:res.status,request:body,response:o},null,1)+'\n')
console.log(res.status,JSON.stringify(o).slice(0,800))})()
