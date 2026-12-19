#!/usr/bin/env bash
# cs #108 read-back: are the 5 nv2 LEGO lines served as kind 'pinned' on Aran's / Catrin's booth? Read-only, Popty's
# own booth route on :3470. Prints one line per slot; exits 0 when all 5 are pinned.
T=$(mktemp -d); ok=0
for v in human_aran_cym_n human_catrinlliar_cym_n; do curl -s -m 300 "http://localhost:3470/api/recording/voice/$v?includeRecorded=1" > "$T/$v.json"; done
for p in human_aran_cym_n:aeafb682-75ab-4fd5-a5b1-1ea9be200c19:target2 human_catrinlliar_cym_n:af8ff24e-589b-4c20-bdbb-5edfad572b1e:target1 human_aran_cym_n:af8ff24e-589b-4c20-bdbb-5edfad572b1e:target2 human_aran_cym_n:9dbc12f0-5ee1-44a5-a2db-16dacb6a020e:target2 human_catrinlliar_cym_n:9a26c569-33ce-4d57-abbf-ec3ba9d42c47:target1; do
  v=${p%%:*}; id=lego:${p#*:}
  line=$(grep -o "\"id\":\"$id\"[^}]\{0,600\}" "$T/$v.json" | head -1)
  k=$(echo "$line" | grep -o '"kind":"[^"]*"'); t=$(echo "$line" | grep -o '"text":"[^"]*"')
  echo "$v $id $t $k"; echo "$k" | grep -q pinned && ok=$((ok+1))
done
rm -rf "$T"; [ "$ok" = 5 ]
