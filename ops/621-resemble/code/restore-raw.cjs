// Remake the raw Resemble results that linking deleted, through Popty's own enhancer call (no database, nothing served changes).
// Same trim, same seed; a take is only made when the trimmed input hashes to the name the queue recorded.  node restore-raw.cjs <popty checkout> <workdir>
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync:x}=require('child_process'),zlib=require('zlib')
const [P,W]=process.argv.slice(2),E=require(P+'/services/shared/post-trim-enhance.cjs')
const ST=process.env.HOME+'/.local/state/popty-enhancement/',c=[__dirname+'/census.tsv.gz',__dirname+'/../census.tsv.gz'].find(f=>fs.existsSync(f))
const raw=Object.fromEntries(zlib.gunzipSync(fs.readFileSync(c)).toString().split('\n').map(l=>l.split('\t')).map(r=>[r[0],r[11]]))
fs.mkdirSync(W,{recursive:true})
;(async()=>{
  const q=JSON.parse(fs.readFileSync(ST+'queue.json')).items.filter(t=>t.cacheFile&&!fs.existsSync(ST+'cache/'+t.cacheFile))
  let ok=0,bad=0
  for(const t of q){const f=path.join(W,t.audioId)
    try{
      x('curl',['-sfo',f+'.webm','https://audio.ssicdn.com/'+raw[t.audioId]])
      x('ffmpeg',['-y','-v','error','-i',f+'.webm','-filter:a',`atrim=start=${t.cut.from.toFixed(3)}:end=${t.cut.to.toFixed(3)},asetpts=PTS-STARTPTS`,'-ac','1','-c:a','pcm_f32le',f+'.wav'])
      if(crypto.createHash('sha256').update(fs.readFileSync(f+'.wav')).digest('hex')+'.wav'!==t.cacheFile)throw new Error('trimmed input differs')
      if(!await E.serviceHealth())throw new Error('enhancer not up')
      await E.enhanceWav(f+'.wav',f+'.out.wav',{background:true});ok++
    }catch(e){bad++;console.log(t.audioId,e.message.slice(0,200))}
    console.log(`${ok} made, ${bad} failed, of ${q.length}`)}
  console.log('FINISHED')
})()
