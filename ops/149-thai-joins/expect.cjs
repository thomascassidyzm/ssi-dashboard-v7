// Offline, saved files only: builds joins.json in the tool's format, then asks the unedited rowSwitch what each Thai line would do.
const fs=require('fs');const J=f=>JSON.parse(fs.readFileSync(f));const B=__dirname+'/../../'
const {readJoins}=require('/home/tomcassidy/.tmpbig/149-joins/tools/pods/sentence-joins.cjs')
const P='/home/tomcassidy/SSi/ssi-dashboard-v7-clean-prod/tools/pods/'
const {rowSwitch}=require(P+'pod-rerecord.cjs');const {sentencesOf}=require(P+'drill-cuts.cjs')
const a=J(__dirname+'/joins-74.json'),t=J(B+'five/tha.json').lines,ch=J(B+'tha/final/changes.json')
const live=new Map(J(__dirname+'/copy-read.json').lines.filter(x=>/^tha_for_eng:pod-1:/.test(x.id)).map(x=>[x.id.split(':').pop(),x]))
const d={podId:'tha_for_eng:pod-1-new-voices',lines:Object.fromEntries(a.map(x=>[x.id,(x.corrected?x.proposed_pieces:x.old_pieces).map(s=>s.trim())]))}
// Lines whose own text shows several sentences go in as its sentences; 139's four pieces were read by #821 (31 Dec): CERTAIN.
const L139=['นี่คือการฝึกแบบที่ฉันต้องการพอดีเลย','ฉันรู้สึกว่ามันกำลังเปลี่ยนสมองฉันขณะที่เราคุยกันอยู่!','ฉันขอบคุณความช่วยเหลือของคุณมากจริงๆ','แต่มันน่าแปลกใจที่ฉันรู้สึกเหนื่อยเวลาพูดภาษาที่ฉันไม่ได้พูดเก่งมาก']
for(const x of t)if(!d.lines[x.id]){const s=x.g===139?L139:sentencesOf(x.target_text);if(s.length>1)d.lines[x.id]=s.map(p=>p.trim())}
d.whole=Object.fromEntries(t.filter(x=>!d.lines[x.id]).map(x=>[x.id,x.target_text]))
const m=readJoins(d,d.podId,t.map(x=>({id:x.id,target_text:x.target_text})))
fs.writeFileSync(__dirname+'/joins.json',JSON.stringify(d,null,1)+'\n')
console.log('split',Object.keys(d.lines).length,'whole',Object.keys(d.whole).length)
console.log('live',live.size,'joins',m.size,'known_text in changes',Object.values(ch).filter(c=>c.known_text).length,Object.keys(Object.values(ch)[0]))
for(const attachSplits of [false,true])for(const j of [m,new Map()]){const whole=[],pieces=[],left=[]
 for(const x of t){const l=live.get(x.k);const r={...l,takeg_audio_ids:l.takeg_audio_ids||null,atom_map_fine:null,sentence_audio_ids:x.corrected?null:l.sentence_audio_ids}
  const s=j.get(x.id)||sentencesOf(x.target_text);const w=rowSwitch(r,s,'T',i=>'P'+i,{attachSplits,wholeIfUnmatched:true,emptyTakeg:true})
  const had=(l.sentence_audio_ids||[]).filter(Boolean).length,eng=(l.sentence_known_audio_ids||[]).filter(Boolean).length
  if(w.left)left.push(x.g);else{const n=('sentence_audio_ids'in w.after?w.after.sentence_audio_ids:r.sentence_audio_ids||[]);if((n||[]).length>1)pieces.push(x.g);else if(had>1||eng>1||s.length>1)whole.push(x.g+(had>1?'*':''))}}
 console.log('attach',attachSplits,'joins',j.size,'| pieces',pieces.length,'| whole',whole.length,whole.join(),'| left',left.length)}
