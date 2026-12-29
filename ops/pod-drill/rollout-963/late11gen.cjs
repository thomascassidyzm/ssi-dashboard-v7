// cut11/<short>.txt -> splits/<course>.late.txt : every scene 11+ turn that needs cuts, sentence by sentence
const fs=require('fs');const {sentenceList,longPhrases,twoSentences}=require('/home/tomcassidy/.tmpbig/963-popty2/tools/pods/pod-drill/pieces/size.cjs');
const c=process.argv[2],s=c.replace('_for_eng',''),sq=x=>x.replace(/\s+/g,''),cut=x=>x.trim().split(/\s+\/\s+/);
const E=new Map(fs.readFileSync('cut11/eng.txt','utf8').split('\n').filter(Boolean).map(l=>[sq(cut(l).join('')),cut(l)]));
const C=new Map();for(const l0 of fs.readFileSync(`cut11/${s}.txt`,'utf8').split('\n').filter(Boolean)){const [l,w]=l0.split(' # ');const [t,k]=l.split(' == ');const T=cut(t);const m=w&&w.match(/^(\d) (.*)/);C.set(sq(T.join('')),{T,K:k&&cut(k),w:w&&(m?[+m[1]-1,m[2]]:[0,w])});}
const eng=k=>{if(E.has(sq(k)))return E.get(sq(k));const m=k.match(/^(I think you're ready) (to start speaking .+?) ((?:to|with) anyone who speaks .+)$/);return m&&m.slice(1);};
const used=new Set(),bad=[];let out='';const p=JSON.parse(fs.readFileSync(`all/${c}.json`));
for(const l of p.scenes.flatMap(x=>x.lines).filter(l=>l.scene_number>10)){const pr=[l.target_text||'',l.known_text||''];const id=l.id.split(':').pop();
 const whole=C.get(sq(pr[0]));const ready=/^I think you're ready|I think you're ready/.test(pr[1]);
 if(!twoSentences(c,pr)&&!longPhrases(c,pr)&&!whole&&!ready)continue;
 let T=[],K=[],W=[];const add=(t,k)=>{const x=C.get(sq(t));if(x){used.add(sq(t));const ks=x.K||(x.T.length===1?[k]:eng(k));if(!ks||ks.length!==x.T.length){bad.push(`${id} ${x.T.join(' / ')} = ${k}`);}else{if(x.w)W.push([T.length+x.w[0]+1,x.w[1]]);T.push(...x.T);K.push(...ks);return;}}
  else if(longPhrases(c,[t,k])||/^I think you're ready/.test(k))bad.push(`${id} UNCUT ${t} = ${k}`);T.push(t);K.push(k);};
 if(whole){add(pr[0],pr[1]);}else{let t=sentenceList(pr[0],c.slice(0,3)),k=sentenceList(pr[1],'eng');if(t.length!==k.length&&s==='deu')t=pr[0].split(/(?<=\.)\s+/);
  if(t.length!==k.length){bad.push(`${id} ${t.length} vs ${k.length} ${pr.join(' = ')}`);continue;}t.forEach((x,i)=>add(x,k[i]));}
 out+=`${id}\nT ${T.join(' / ')}\nK ${K.join(' / ')}\n`+W.map(([n,w])=>`W ${n} ${w}\n`).join('');}
for(const [k,x] of C)if(!used.has(k))bad.push('NOT USED '+x.T.join(' / '));
fs.writeFileSync(`splits/${c}.late.txt`,out);console.log(c,(out.match(/^SC/gm)||[]).length,'turns',bad.length,'problems');bad.forEach(b=>console.log('  '+b));
