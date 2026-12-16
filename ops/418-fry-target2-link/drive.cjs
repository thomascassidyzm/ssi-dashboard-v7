// Sends fry.changeset.jsonl ops (audio.link) through tools/agent-admin/call.cjs, 25 per batch, resumable via ledger.
// No DB code: only the signed Popty edit door. Gate answer re-sent with gateAck on 423/warning.
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const dir=__dirname,ops=fs.readFileSync(path.join(dir,'fry.changeset.jsonl'),'utf8').trim().split('\n').slice(1).map(JSON.parse);
const led=path.join(dir,'ledger.jsonl');const done=new Set(fs.existsSync(led)?fs.readFileSync(led,'utf8').trim().split('\n').filter(Boolean).flatMap(l=>JSON.parse(l).batch_ops):[]);
const key=o=>o.target+':'+(o.seed_number||o.lego_id||o.phrase_id);
const todo=ops.filter(o=>!done.has(key(o)));const ACK="Kai's yes 16 Dec 15:54Z: put Auke's clips in for target 2";
const sleep=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
console.log('todo',todo.length);
for(let i=0;i<todo.length;i+=25){const b=todo.slice(i,i+25);let ack=false;
 for(let t=0;t<8;t++){const f=path.join(process.env.CS_SCRATCH||'/tmp','b.json');
  fs.writeFileSync(f,JSON.stringify({ops:b,apply:true,kai_go:"Kai yes 16 Dec 15:54Z",...(ack?{gateAck:ACK}:{})}));
  const r=spawnSync('node',['tools/agent-admin/call.cjs','--key','kai','--agent','kai-418-fry','POST','/api/admin/course-edit/fry_for_eng/edit-batch','--body-file',f],{encoding:'utf8',maxBuffer:1<<28});
  let j;try{j=JSON.parse(r.stdout)}catch(e){console.log('unparsable',r.stdout.slice(0,200),r.stderr.slice(0,200));process.exit(1)}
  if(j.ok&&j.applied){fs.appendFileSync(led,JSON.stringify({event:j.event_id,undo:j.undo_file,batch_ops:b.map(key),n:b.length,changed:j.results.filter(x=>x.changed).length})+'\n');console.log('ok',i,j.event_id);break}
  if(j.code==='TEXT_MISMATCH'&&Number.isInteger(j.index)){const x=b.splice(j.index,1)[0];fs.appendFileSync(path.join(dir,'skipped.jsonl'),JSON.stringify({op:x,why:j.error})+'\n');console.log('skip',key(x));t--;if(!b.length)break;continue}
  if(j.code==='POPTY_RESTARTING'){console.log('restarting, wait');sleep(120000);t--;continue}
  console.log('refused',JSON.stringify(j).slice(0,300));
  if(j.code==='LOAD_GATE'||/gate|423|warn/i.test(JSON.stringify(j))){ack=true;sleep(5000);continue}
  if(t>=2)process.exit(1);sleep(10000)}
 sleep(1500)}
