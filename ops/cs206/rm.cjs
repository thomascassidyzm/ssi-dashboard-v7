// rm.cjs <lego_id> <exact Welsh> ... : drop a kept draft the author withdraws on review (grammar), so the slot reopens
const fs=require("fs");const a=process.argv.slice(2);
for(let i=0;i<a.length;i+=2){const f=(process.env.NV2_OUT||__dirname+"/drafts/nv2")+"/"+a[i]+".json";const j=JSON.parse(fs.readFileSync(f));const n=j.drafts.length;j.drafts=j.drafts.filter(x=>x.target!==a[i+1]);if(j.drafts.length!==n-1)throw new Error("not found: "+a[i]+" "+a[i+1]);fs.writeFileSync(f,JSON.stringify(j,null,1)+"\n");}
