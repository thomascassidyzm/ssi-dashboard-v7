#!/usr/bin/env node
// cs #323: read-only check of seeds 94/95/116 from a Popty GET /seeds JSON dump (argv 1). Writes readback.json. No DB code.
const fs=require('fs'),d=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),rows=require('./rows.json')
const want=new Map(rows.map(r=>[r.id,r.text])),out={target_rows:[],silent:[],rows_checked:0}
for(const s of d.seeds){if(![94,95,116].includes(s.seed_number))continue
 for(const l of s.legos)for(const p of l.basket_phrases||[]){out.rows_checked++
  for(const r of['known','target1','target2'])if(!p[r+'_audio_id'])out.silent.push(p.id+' '+r)
  if(want.has(p.id))out.target_rows.push({id:p.id,known:p.known_text,textok:p.known_text===want.get(p.id),known_audio:p.known_audio_id,target1:p.target1_audio_id,target2:p.target2_audio_id})}}
fs.writeFileSync(__dirname+'/'+(process.argv[3]||'readback.json'),JSON.stringify(out,null,1)+'\n')
console.log(JSON.stringify(out.target_rows),'checked',out.rows_checked,'silent',out.silent.length,out.silent.join('; '))
