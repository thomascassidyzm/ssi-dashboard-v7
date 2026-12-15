const s=require(process.argv[2]);
const rows=[...s.phrases.filter(p=>p.phrase_role!=='component').map(p=>({id:p.id.replace('pdc_for_eng:',''),seed:p.seed_number,k:p.known_text,t:p.target_text})),...s.legos.map(l=>({id:l.lego_id,seed:l.seed_number,k:l.known_text,t:l.target_text}))];
const mid={};
for(const x of [...rows,...s.seeds.map(d=>({t:d.target_text}))]){const ws=(x.t||'').split(/\s+/);ws.slice(1).forEach((w,i)=>{const prev=ws[i];if(/[.?!]$/.test(prev))return;const c=w.replace(/[^\p{L}'-]/gu,'');if(!c)return;const lc=c.toLowerCase();mid[lc]=mid[lc]||{up:0,low:0};if(/^\p{Lu}/u.test(c))mid[lc].up++;else mid[lc].low++})}
const tgt=[],kn=[];const fam={};
for(const x of rows){const f=(x.t||'').split(/\s+/)[0].replace(/[^\p{L}'-]/gu,'');if(f&&/^\p{Ll}/u.test(f)){const m=mid[f];if(m&&m.up>=2&&m.low===0){tgt.push(x);fam[f]=(fam[f]||0)+1}}
 const kf=(x.k||'').split(/\s+/)[0];if(/^(i|i'm|i've|i'd|i'll|pennsylvania|english|german|italy|america)$/.test(kf))kn.push(x)}
const seeds=a=>[...new Set(a.map(x=>x.seed))];
console.error('target lowercased nouns',tgt.length,'seeds',seeds(tgt).length,JSON.stringify(Object.entries(fam).sort((a,b)=>b[1]-a[1]).slice(0,30)));
console.error('known lowercase proper/I',kn.length,'seeds',seeds(kn).length);
console.log(JSON.stringify({tgt,kn,fam},null,0));
