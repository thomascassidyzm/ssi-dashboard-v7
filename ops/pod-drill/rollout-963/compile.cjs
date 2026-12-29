// splits/<course>.txt -> ops/pod-drill/small-pieces/<course>.json, refusing anything that does not join back or is oversize with no reason.
const fs=require('fs');const P='/home/tomcassidy/.tmpbig/963-popty2/',c=process.argv[2],V=process.argv.includes('-v');
const {sizeFaults,overSize,sizeOf,twoSentences,longPhrases}=require(P+'tools/pods/pod-drill/pieces/size.cjs');const sq=s=>s.replace(/\s+/g,'');
const L=new Map(JSON.parse(fs.readFileSync(`all/${c}.json`)).scenes.flatMap(s=>s.lines).map(l=>[l.id.split(':').pop(),l]));
let f=P+`ops/pod-drill/served/${c}.json`;const S=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)).turns:{};
const turns=[],red=[];let t;
for(const l of (fs.readFileSync(`splits/${c}.txt`,'utf8')+'\n'+(fs.existsSync(`splits/${c}.late.txt`)?fs.readFileSync(`splits/${c}.late.txt`,'utf8'):'')).split('\n')){if(/^SC\d/.test(l)){t={course:c,id:l.trim()};turns.push(t);}
 else if(/^[TK] /.test(l))t[l[0]]=l.slice(2).split(/\s+\/\s+/).map(x=>x.trim());else if(/^W /.test(l)){const m=l.match(/^W (\d+) (.+)$/);(t.W=t.W||{})[+m[1]-1]=m[2];}else if(l.trim())red.push('odd line '+l);}
for(const t of turns){const l=L.get(t.id);if(!l){red.push(t.id+' not in pod');continue;}
 if(t.T.length!==t.K.length){red.push(`${t.id} ${t.T.length} vs ${t.K.length}`);continue;}
 if(sq(t.T.join(''))!==sq(l.target_text))red.push(`${t.id} T: ${l.target_text}`);if(sq(t.K.join(''))!==sq(l.known_text))red.push(`${t.id} K: ${l.known_text}`);
 t.pieces=t.T.map((x,i)=>t.W&&t.W[i]?[x,t.K[i],t.W[i]]:[x,t.K[i]]);red.push(...sizeFaults(c,t.pieces,t.pieces.map(p=>p[2]),l.scene_number).map(x=>t.id+' '+x));
 t.pieces.forEach((p,i)=>{if(p[2]&&!(l.scene_number>10?longPhrases(c,p):overSize(c,[p]).length))delete t.W[i],p.length=2,console.log('unneeded reason dropped',t.id,i+1,sizeOf(c,p));});}
const DF=`dropped/${c}.txt`;const done=new Set([...turns.map(t=>t.id),...(fs.existsSync(DF)?fs.readFileSync(DF,'utf8').match(/^SC\d\d-S\d+/gm)||[]:[])]);for(const [id,l] of L){const ps=S[l.id]||[[l.target_text,l.known_text]];if((l.scene_number>10?ps.some(p=>twoSentences(c,p)||longPhrases(c,p)):overSize(c,ps).length||ps.some(p=>twoSentences(c,p)))&&!done.has(id))red.push('missing '+id);}
const n=turns.reduce((n,t)=>n+(t.pieces||[]).length,0);console.log(c,turns.length,'turns',n,'pieces',turns.flatMap(t=>t.pieces||[]).filter(p=>p[2]).length,'long with a reason;',red.length,'faults');red.forEach(r=>console.log('  '+r));
if(!red.length)fs.writeFileSync(P+`ops/pod-drill/small-pieces/${c}.json`,JSON.stringify({note:'cs #963 roll-out, Tom 2026-12-29: small matched pieces, same sense and same order in both languages. A piece is [target, known] or [target, known, why it cannot be shorter].',turns:turns.filter(t=>L.get(t.id).scene_number<=10).map(({course,id,pieces})=>({course,id,pieces})),whole:Object.fromEntries((fs.existsSync(DF)?fs.readFileSync(DF,'utf8').match(/^SC\d\d-S\d+/gm)||[]:[]).map(id=>[id,'the two sides do not say the same thing, and no cut cures it: plays whole']))},null,1)+'\n');

if(!red.length){fs.mkdirSync('late',{recursive:true});fs.writeFileSync(`late/${c}.json`,JSON.stringify({turns:turns.filter(t=>L.get(t.id).scene_number>10).map(({course,id,pieces})=>({course,id,pieces}))},null,1)+'\n');}
