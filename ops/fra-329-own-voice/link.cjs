#!/usr/bin/env node
// cs #329: text/tiles for S0534L03U03 + audio.link of 5 clips through Popty POST /edit-batch. usage: link.cjs [--apply]
const fs=require('fs'),apply=process.argv[2]==='--apply'
const r=fs.readFileSync(__dirname+'/renders-real.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(x=>x.ok&&x.audioId)
const slot={known:'known',target1:'target1',target2:'target2'}
const ops=[{op:'phrase.update',phrase_id:'fra_for_eng:S0534L03U03',set:{known_text:"let's not go outside with her",target_text:"n'allons pas dehors avec elle",known_audio_id:null,target1_audio_id:null,target2_audio_id:null,
 decomposition:[{known:"let's not go outside",legoId:'S0534L03',target:"n'allons pas dehors",isGhost:false,isSalient:true},{known:'',legoId:null,target:' avec',isGhost:true},{known:'',legoId:null,target:' elle',isGhost:true}]}},
 ...r.map(x=>({op:'audio.link',target:'phrase',phrase_id:x.id,slot:slot[x.role],audio_id:x.audioId}))]
;(async()=>{const body={ops,apply,reason:'kai: own-voice known clips + S0534L03U03 reword, Kai YES 3 Dec (cs #329, follows #311)'}
const res=await fetch('http://localhost:3470/api/production/fra_for_eng/edit-batch',{method:'POST',headers:{'Content-Type':'application/json','x-agent-id':'kai-329'},body:JSON.stringify(body)})
const o=await res.json().catch(()=>null);fs.writeFileSync(__dirname+`/link-${apply?'apply':'dry'}.json`,JSON.stringify({status:res.status,request:body,response:o},null,1)+'\n')
console.log(res.status,JSON.stringify(o).slice(0,1500))})()
