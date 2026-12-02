// run a cleaned wav through Popty's own take mastering (trim + level), output mp3. No DB, no S3.
const fs=require('fs');const p=require(process.env.HOME+'/SSi/ssi-dashboard-v7-clean-prod/services/audio-processor.cjs');
(async()=>{const [i,o]=process.argv.slice(2);const r=await p.processRecordingBuffer(fs.readFileSync(i),{inputFormat:'wav'});fs.writeFileSync(o,r.buffer);console.log(o, JSON.stringify(r.metadata).slice(0,200))})().catch(e=>{console.error(e.message);process.exit(1)});
