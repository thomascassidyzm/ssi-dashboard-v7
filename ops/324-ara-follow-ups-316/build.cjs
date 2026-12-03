#!/usr/bin/env node
// cs #324: PURE. Reads a script-view dump (argv[2]) and runs the committed decomposer (no parent) over the 3 rows. Prints blocks; writes nothing to any DB.
const fs=require('fs');const {decomposeText}=require('../../services/phrase-decomposer.cjs')
const j=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const vocab=[];const rows={}
for(const s of j.seeds)for(const l of s.legos){vocab.push({lego_id:l.lego_id,target_text:l.target_text,known_text:l.known_text,seed_number:s.seed_number});for(const p of l.phrases)rows[p.id]=p}
const W={'ara_for_eng:S0211L01U07':211,'ara_for_eng:S0664L01U05':664,'ara_for_eng:S0228L01U06':228}
const out={}
for(const [id,n] of Object.entries(W)){const t=rows[id].target_text;const b=decomposeText(t,vocab.filter(v=>v.seed_number<=n));out[id]=b;console.log(id,t,'\n',JSON.stringify(b,null,0).replace(/\},/g,'},\n '));console.log('concat ok',b.map(x=>x.target).join('')===t)}
fs.writeFileSync(__dirname+'/auto.json',JSON.stringify(out,null,1))
