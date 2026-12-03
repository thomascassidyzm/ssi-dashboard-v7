#!/usr/bin/env bash
# cs #316: one render per slot in needs.json through Popty's one audio route (tools/audio/render.cjs); no retries; a refusal is recorded, not re-asked.
cd "$(dirname "$0")"
export AGENT_ID=kai-316-ara-untaught-apply
P="cs #316 ara_for_eng card 6 untaught-word fix (plan cs #309·AO, Kai YES 3 Dec 10:40Z)"
node -e 'for (const n of require("./needs.json")) console.log(JSON.stringify(n))' | while IFS= read -r n; do
  key=$(node -e 'const n=JSON.parse(process.argv[1]);console.log((n.phrase_id||n.lego_id)+"|"+n.slot)' "$n")
  grep -q "\"key\":\"$key\"" renders.jsonl 2>/dev/null && continue
  mapfile -t A < <(node -e 'const n=JSON.parse(process.argv[1]);const a=["--course","ara_for_eng","--role",n.role,"--text",n.text,"--purpose",process.argv[2]];if(n.known)a.push("--known",n.known);if(n.lego_id)a.push("--lego",n.lego_id);for(const x of a)console.log(x)' "$n" "$P")
  out=$(node ../../tools/audio/render.cjs "${A[@]}" 2>&1); rc=$?
  node -e 'let r;try{r=JSON.parse(process.argv[3])}catch{r={raw:process.argv[3]}};console.log(JSON.stringify({key:process.argv[1],rc:+process.argv[2],res:r}))' "$key" "$rc" "$out" >> renders.jsonl
  echo "$key rc=$rc"
done
