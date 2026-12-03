#!/usr/bin/env node
// cs #324: PURE. Hand-built tiles (decomposition) for 3 rows from each row's own LEGOs (matched on the unvowelled skeleton); writes tiles.batch.json. No DB access.
const fs=require('fs')
const T=(legoId,known,target,salient)=>({known,legoId,target,isGhost:false,...(salient?{isSalient:true}:{})})
const G=(target)=>({known:'',legoId:null,target,isGhost:true})
const rows={
 'ara_for_eng:S0211L01U07':{text:'أَخْبَرونا أَنَّهُمْ يُريدونَ أَنْ يَعودَ لاحِقاً',blocks:[T('S0211L01','they told us that they','أَخْبَرونا أَنَّهُمْ',1),T('S0200L03','they want',' يُريدونَ'),G(' أَنْ'),T('S0016L03','he comes back',' يَعودَ'),T('S0016L01','later',' لاحِقاً')]},
 'ara_for_eng:S0228L01U06':{text:'ذٰلِكَ الرَّجُلُ بَدَأَ لِلتَّوِّ هُنا',blocks:[T('S0112L01','that','ذٰلِكَ'),T('S0226L01','the man',' الرَّجُلُ'),T('S0228L01','he has just started',' بَدَأَ لِلتَّوِّ',1),G(' هُنا')]},
 'ara_for_eng:S0664L01U05':{text:'أَرْجو أَنَّكُمْ مُسْتَعِدّونَ',blocks:[T('S0149L01','I hope','أَرْجو'),G(' أَنَّكُمْ'),G(' مُسْتَعِدّونَ')]}}
const ops=[]
for(const [id,r] of Object.entries(rows)){if(r.blocks.map(b=>b.target).join('')!==r.text)throw new Error('concat '+id)
 ops.push({op:'phrase.update',phrase_id:id,set:{decomposition:r.blocks,decomposition_course_version:1998},expect:{decomposition:null,target_text:r.text}})}
fs.writeFileSync(__dirname+'/tiles.batch.json',JSON.stringify({ops,reason:'cs #324: tiles for 3 rows the recompute door skipped (SKIP_PARENT_UNLOCATABLE), built by hand from each row\'s own LEGOs'},null,1));console.log(ops.length,'ops')
