// cs #295 replacement gate: LEGO contained, no dal, not an exact duplicate of a live row (read-only, from the seeds export).
const R=require("./replacements.json");
const live=require(process.env.HOME+"/.tmpbig/295/nv2.json");
const n=s=>s.toLowerCase().replace(/[’'?.,!]/g,"").replace(/\s+/g," ").trim();
const seen=new Set();
JSON.stringify(live,(k,v)=>{if(v&&typeof v==="object"&&typeof v.target_text==="string")seen.add(n(v.target_text));return v});
let bad=0;
for(const r of R){const b=[];if(!r.target.includes(r.lego))b.push("NO-LEGO");if(/\bdal\b/.test(r.target))b.push("DAL");if(seen.has(n(r.target)))b.push("DUP");if(b.length){bad++;console.log(r.id,b.join(","),r.target)}}
console.log(R.length,"checked;",bad,"flagged; live rows",seen.size);
