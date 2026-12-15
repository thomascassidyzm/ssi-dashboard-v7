// Reads the copy-read snap JSON only (no DB). Plans P26 homes for pdc_for_eng.
const s=require(process.argv[2]);
const N=t=>(t||'').toLowerCase().replace(/[^\p{L}\p{N}' ]/gu,' ').replace(/\s+/g,' ').trim();
const W=t=>N(t).split(' ').filter(Boolean);
const contains=(big,small)=>{const b={};for(const w of W(big))b[w]=(b[w]||0)+1;for(const w of W(small)){if(!b[w])return false;b[w]--}return true};
const newLegos=s.legos.filter(l=>l.is_new);
const played=new Set();const byKnown={};
const legoOf={};for(const l of s.legos)legoOf[l.seed_number+':'+l.lego_index]=l;
for(const p of s.phrases){if(p.phrase_role==='component')continue;const l=legoOf[p.seed_number+':'+p.lego_index];
 if(l&&l.is_new)played.add(N(p.known_text)+'|'+N(p.target_text));(byKnown[N(p.known_text)]=byKnown[N(p.known_text)]||[]).push({id:p.id,t:p.target_text})}
for(const l of s.legos)(byKnown[N(l.known_text)]=byKnown[N(l.known_text)]||[]).push({id:l.lego_id,t:l.target_text});
const taughtBy={};for(const l of newLegos)for(const w of W(l.target_text))if(!(w in taughtBy))taughtBy[w]=l.seed_number;
const out={add:[],collide:[],nohome:[],skip:[]};
for(const sd of s.seeds){const k=N(sd.known_text),t=N(sd.target_text);if(played.has(k+'|'+t))continue;
 if(sd.seed_number===668){out.skip.push({seed:668,why:'Doug redoing (drafted, redo 15 Dec)'});continue}
 const other=(byKnown[k]||[]).filter(x=>N(x.t)!==t);if(other.length){out.collide.push({seed:sd.seed_number,known:sd.known_text,target:sd.target_text,existing:other.slice(0,3)});continue}
 const fits=l=>contains(sd.target_text,l.target_text)&&contains(sd.known_text,l.known_text);
 let home=newLegos.filter(l=>l.seed_number===sd.seed_number&&fits(l)).pop(),how='own';
 if(!home){home=newLegos.filter(l=>l.seed_number<sd.seed_number&&fits(l)&&W(sd.target_text).every(w=>(taughtBy[w]??999)<=l.seed_number)).pop();how='earlier'}
 if(!home){home=newLegos.find(l=>l.seed_number>sd.seed_number&&fits(l));how='later'}
 if(!home){out.nohome.push({seed:sd.seed_number,known:sd.known_text,target:sd.target_text,new_legos:s.legos.filter(l=>l.seed_number===sd.seed_number).map(l=>`${l.lego_id}${l.is_new?'':'(not new)'} ${l.known_text}=${l.target_text}`)});continue}
 out.add.push({seed:sd.seed_number,home:home.lego_id,how,known:sd.known_text,target:sd.target_text})}
const c={};for(const a of out.add)c[a.how]=(c[a.how]||0)+1;
console.error('add',out.add.length,c,'collide',out.collide.length,'nohome',out.nohome.length,'skip',out.skip.length);
console.log(JSON.stringify(out,null,1));
