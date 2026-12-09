// cs #658·AR: before/after doc from this job's plan + the clone-fill logs (local files only). Writes $OUT or ./before-after.md (not committed).
const fs=require('fs'),os=require('os'),D=(process.env.ARAN_FILL_DIR||os.homedir()+'/ssi-evidence/ssi-dashboard-v7/ops/658-that-bo-fod-1208')+'/';
const P=require('./cym_nv2_for_eng.plan.json');
const rd=f=>fs.existsSync(D+f)?fs.readFileSync(D+f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
const all=[...rd('render.jsonl'),...rd('lego-render.jsonl')];
const last=new Map();for(const r of all.filter(r=>!r.dry))last.set(r.text,r);
const dryEIL=new Set(all.filter(r=>r.status===409).map(r=>r.text));
const st=t=>{const r=last.get(t);if(!r)return dryEIL.has(t)?'silent: already in English (other voice)':'silent: not rendered';if(r.status===200)return r.body.source==='library'?'clone (library)':'clone';if(r.body&&r.body.code==='EXISTS_IN_LANGUAGE')return'silent: already in English (other voice)';return'silent: '+((r.body&&r.body.code)||r.status)};
const esc=s=>String(s).replace(/\|/g,'\\|');
let m=`# North v2: "that" on bo’/bod/fo’/fod English + "yes, I had" (cs #658·AR, 8 Dec 2026)\n\nAran's ruling 12-08: add "that" now, before launch. Course cym_nv2_for_eng only. Applied through Popty's edit route (events 1d6238b7, ca90b581). Welsh text and Welsh audio untouched. Changed English lines are pinned on Aran's English booth under "Record these first"; his take replaces the clone.\n\n`;
const cnt={};for(const r of P.rows){const s=st(r.newKnown);cnt[s]=(cnt[s]||0)+1}
m+='## Summary\n\n'+Object.entries(cnt).map(([k,v])=>`- ${k}: ${v} rows`).join('\n')+'\n\n';
for(const [kind,title] of [['lego','LEGOs'],['seed','Seeds'],['phrase','Phrases']]){m+=`## ${title}\n\n| Row | Welsh | Before | After | English audio |\n|---|---|---|---|---|\n`;for(const r of P.rows.filter(r=>r.kind===kind))m+=`| ${r.id.replace('cym_nv2_for_eng:','')} | ${esc(r.target)} | ${esc(r.known)} | ${esc(r.newKnown)} | ${st(r.newKnown)} |\n`;m+='\n'}
m+='## Held, not changed (Aran to decide)\n\nInfinitive bod/fod, where "that" is not English:\n\n'+P.infinitive.map(r=>`- ${r.id.replace('cym_nv2_for_eng:','')}: ${esc(r.target)} = ${esc(r.known)}`).join('\n')+'\n\nOther held rows:\n\n'+P.held.map(r=>`- ${r.id.replace('cym_nv2_for_eng:','')}: ${esc(r.target||'')} = ${esc(r.known||'')} (${r.why||''})`).join('\n')+'\n\n## Intros\n\nBoth emptied by the change and pinned on Aran\'s booth for his take: "The Welsh for yes, I had is do, ges i"; "The Welsh for that we need is bo’ ni angen".\n';
const out=process.env.OUT||'./before-after.md';fs.writeFileSync(out,m);console.log(JSON.stringify(cnt),m.length,out);
