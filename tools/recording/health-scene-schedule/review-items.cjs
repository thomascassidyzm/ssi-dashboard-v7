const d=require("./scene1-proposed.json");const seen=new Map();
const items=d.sentences.map(s=>{
  const parts=s.builds.map(b=>{
    const head=`BUILD ${b.id}${b.duplicateOf?` (same as ${b.duplicateOf})`:""}: ${b.cy} = ${b.en}`;
    const ps=b.pieces.map((p,i)=>{const key=(p.introCy||p.cy)+"|"+p.en;const first=seen.get(key);if(!first)seen.set(key,b.id);
      const mut=p.introCy?`  [intro form '${p.introCy}', in the sentence '${p.cy}']`:"";
      return `${i+1}. ${p.cy} = ${p.en}${mut}\n   `+(first?`(intro as in ${first})`:`Intro: ${p.intro}`)});
    const ch=b.chains.length?`Chains: `+b.chains.map((c,i)=>`C${i+2} ${c}`).join(" · "):"Chains: none (one piece)";
    return [head,...ps,ch].join("\n");
  });
  const flags=s.builds.flatMap(b=>b.pieces.filter(p=>p.note).map(p=>`${b.id} '${p.cy}': ${p.note}`));
  const note=[...(s.id==="s01"?["Accept = keep this proposal as it stands. Own wording = write your own pieces, glosses or splits. Reject = I propose again."]:[]),...s.notes,...[...new Set(flags)]].join("\n• ");
  return {id:s.id,source:`${s.cy}\n${s.en}\n(${s.line}, Nurse Siân)`,proposed:parts.join("\n\n"),note:"• "+note};
});
for(const i of items){const L=Math.max(i.source.length,i.proposed.length,i.note.length);if(L>4000)console.error("LONG",i.id,i.proposed.length,i.note.length)}
require("fs").writeFileSync(process.argv[2]||"/dev/stdout",JSON.stringify({title:"Health scene 1: pieces and intros (accept = keep)",items},null,1));
console.log(items[0].proposed.length, items[0].proposed.slice(0,900));
